import Counter from '../models/counter.model.js';
import Gym from '../models/gym.model.js';
import { Invoice } from '../models/invoice.model.js';
import { PaymentTransaction } from '../models/paymentTransaction.model.js';
import { PayoutSettlement } from '../models/payoutSettlement.model.js';
import { getPlatformConfig } from '../models/platformConfig.model.js';
import {
  isValidGstin,
  isValidPan,
  getEntityTypeFromPan,
  getIndianFinancialYear,
  getIndianFinancialYearLabel,
} from './gstInvoice.service.js';

const FY_INDIVIDUAL_HUF_TDS_THRESHOLD_PAISE = 500000 * 100; // ₹5,00,000

/**
 * Pure ECO Payout Settlement calculation (Section 52 GST TCS + Section 194-O TDS + 18% GST Commission).
 */
export function calculatePartnerSettlementMetrics({
  gym = {},
  bookingsGrossPaise = 0,
  cancellationsRefundsPaise = 0,
  platformConfig = {},
  priorFyGrossPaise = 0,
}) {
  const safeGross = Math.max(0, Math.round(Number(bookingsGrossPaise) || 0));
  const safeRefunds = Math.max(0, Math.round(Number(cancellationsRefundsPaise) || 0));
  const netBookingGrossPaise = Math.max(0, safeGross - safeRefunds);

  const hasValidGstin = isValidGstin(gym?.gstNumber);
  const netMonthlyTaxableValuePaise = hasValidGstin
    ? Math.round(netBookingGrossPaise / 1.05)
    : netBookingGrossPaise;
  const supplierGstCollectedPaise = netBookingGrossPaise - netMonthlyTaxableValuePaise;

  const platformCommissionRatePercent = Math.max(
    0,
    Number(gym?.commissionRate ?? platformConfig?.defaultCommissionPercent ?? 10)
  );
  const platformCommissionPaise = Math.round(
    (netMonthlyTaxableValuePaise * platformCommissionRatePercent) / 100
  );
  const commissionGstPaise = Math.round(platformCommissionPaise * 0.18);

  // 0.5% GST TCS (Section 52) on net monthly taxable value for GST-registered suppliers only
  const gstTcsRatePercent = hasValidGstin ? 0.5 : 0;
  const gstTcsPaise = hasValidGstin
    ? Math.round((netMonthlyTaxableValuePaise * 0.5) / 100)
    : 0;

  // 0.1% Income-Tax TDS (Section 194-O) on gross booking value (5% if PAN missing; ₹5L FY exemption for Ind/HUF)
  const hasValidPan = isValidPan(gym?.panNumber);
  const supplierEntityType = getEntityTypeFromPan(gym?.panNumber);
  const isIndividualOrHuf = supplierEntityType === 'INDIVIDUAL' || supplierEntityType === 'HUF';
  const cumulativeFyGrossPaise = Math.max(0, Math.round(Number(priorFyGrossPaise) || 0)) + safeGross;

  let tdsRatePercent = 0.1;
  let tdsPaise = 0;
  let tdsExemptionApplied = false;

  if (!hasValidPan) {
    tdsRatePercent = 5;
    tdsPaise = Math.round((safeGross * 5) / 100);
  } else if (isIndividualOrHuf && cumulativeFyGrossPaise <= FY_INDIVIDUAL_HUF_TDS_THRESHOLD_PAISE) {
    tdsRatePercent = 0;
    tdsPaise = 0;
    tdsExemptionApplied = true;
  } else if (
    isIndividualOrHuf &&
    priorFyGrossPaise < FY_INDIVIDUAL_HUF_TDS_THRESHOLD_PAISE &&
    cumulativeFyGrossPaise > FY_INDIVIDUAL_HUF_TDS_THRESHOLD_PAISE
  ) {
    const excessPaise = cumulativeFyGrossPaise - FY_INDIVIDUAL_HUF_TDS_THRESHOLD_PAISE;
    tdsRatePercent = 0.1;
    tdsPaise = Math.round((excessPaise * 0.1) / 100);
  } else {
    tdsRatePercent = 0.1;
    tdsPaise = Math.round((safeGross * 0.1) / 100);
  }

  const netPayableToPartnerPaise = Math.max(
    0,
    netBookingGrossPaise - platformCommissionPaise - commissionGstPaise - gstTcsPaise - tdsPaise
  );

  return {
    supplierGstin: hasValidGstin ? String(gym.gstNumber).trim().toUpperCase() : '',
    supplierPan: hasValidPan ? String(gym.panNumber).trim().toUpperCase() : '',
    supplierEntityType,
    grossBookingPaise: safeGross,
    cancellationsRefundsPaise: safeRefunds,
    netBookingGrossPaise,
    netMonthlyTaxableValuePaise,
    supplierGstCollectedPaise,
    platformCommissionRatePercent,
    platformCommissionPaise,
    commissionGstPaise,
    gstTcsRatePercent,
    gstTcsPaise,
    tdsRatePercent,
    tdsPaise,
    cumulativeFyGrossPaise,
    tdsExemptionApplied,
    netPayableToPartnerPaise,
  };
}

/**
 * Generate (or refresh DRAFT) monthly ECO Partner Payout Settlement + B2B Commission Tax Invoice.
 */
export async function generateMonthlyPartnerSettlement({
  gymId,
  periodMonth,
  settledBy = 'SUPER_ADMIN',
  markSettled = false,
}) {
  const gym = await Gym.findById(gymId).lean();
  if (!gym) throw new Error('Gym not found.');

  const [yearStr, monthStr] = String(periodMonth).split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (!year || !month || month < 1 || month > 12) {
    throw new Error('periodMonth must be in YYYY-MM format.');
  }

  const periodStart = new Date(year, month - 1, 1, 0, 0, 0, 0);
  const periodEnd = new Date(year, month, 0, 23, 59, 59, 999);
  const fyLabel = getIndianFinancialYearLabel(periodStart);
  const fyCode = getIndianFinancialYear(periodStart);

  const txns = await PaymentTransaction.find({
    gymId: gym._id,
    status: { $in: ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'] },
    createdAt: { $gte: periodStart, $lte: periodEnd },
  }).lean();

  let bookingsGrossPaise = 0;
  let cancellationsRefundsPaise = 0;
  let platformConvenienceFeePaise = 0;

  for (const t of txns) {
    const supplierGross =
      t.taxBreakdown?.supplier?.grossAmountPaise != null
        ? Number(t.taxBreakdown.supplier.grossAmountPaise)
        : Number(t.amountPaise || 0);
    const feeGross = Number(t.taxBreakdown?.platform?.grossAmountPaise || 0);
    bookingsGrossPaise += supplierGross;
    platformConvenienceFeePaise += feeGross;
    const refunded = (t.refunds || [])
      .filter((r) => r.status !== 'FAILED')
      .reduce((s, r) => s + Number(r.amountPaise || 0), 0);
    cancellationsRefundsPaise += refunded;
  }

  // Prior FY gross bookings for Individual/HUF ₹5L threshold tracking
  const priorSettlements = await PayoutSettlement.find({
    gymId: gym._id,
    financialYear: fyLabel,
    periodMonth: { $lt: periodMonth },
  }).lean();
  const priorFyGrossPaise = priorSettlements.reduce(
    (sum, s) => sum + Number(s.grossBookingPaise || 0),
    0
  );

  const platformConfig = await getPlatformConfig();
  const metrics = calculatePartnerSettlementMetrics({
    gym,
    bookingsGrossPaise,
    cancellationsRefundsPaise,
    platformConfig,
    priorFyGrossPaise,
  });

  const existing = await PayoutSettlement.findOne({ gymId: gym._id, periodMonth });
  let b2bInvoiceId = existing?.b2bCommissionInvoiceId || null;

  if (!b2bInvoiceId && metrics.platformCommissionPaise > 0) {
    const seq = await Counter.findOneAndUpdate(
      { _id: `B2B_${fyCode}` },
      { $inc: { seq: 1 } },
      { new: true, upsert: true }
    );
    const b2bNum = `B2B-${fyCode}-${String(seq.seq).padStart(4, '0')}`;
    const isIntra =
      String(gym.state || 'Tamil Nadu').trim().toLowerCase() ===
      String(platformConfig.platformState || 'Tamil Nadu').trim().toLowerCase();
    const cgst = isIntra ? Math.floor(metrics.commissionGstPaise / 2) : 0;
    const sgst = isIntra ? metrics.commissionGstPaise - cgst : 0;
    const igst = isIntra ? 0 : metrics.commissionGstPaise;

    const b2bInv = await Invoice.create({
      invoiceNumber: b2bNum,
      documentType: 'B2B_COMMISSION_INVOICE',
      issuerType: 'PLATFORM',
      financialYear: fyLabel,
      gymId: gym._id,
      supplierLegalName: gym.name,
      supplierGstin: metrics.supplierGstin,
      supplierState: gym.state || 'Tamil Nadu',
      platformLegalName: platformConfig.platformLegalName,
      platformGstin: platformConfig.platformGstin,
      placeOfSupplyState: gym.state || 'Tamil Nadu',
      sacCode: platformConfig.platformSacCode || '998599',
      isItcEligible: true,
      gstRatePercent: 18,
      taxableValuePaise: metrics.platformCommissionPaise,
      cgstPaise: cgst,
      sgstPaise: sgst,
      igstPaise: igst,
      totalTaxPaise: metrics.commissionGstPaise,
      grossAmountPaise: metrics.platformCommissionPaise + metrics.commissionGstPaise,
      lineItems: [
        {
          description: `Marketplace Commission (${metrics.platformCommissionRatePercent}%) for ${periodMonth}`,
          sacCode: platformConfig.platformSacCode || '998599',
          quantity: 1,
          taxableValuePaise: metrics.platformCommissionPaise,
          gstRatePercent: 18,
          cgstPaise: cgst,
          sgstPaise: sgst,
          igstPaise: igst,
          totalAmountPaise: metrics.platformCommissionPaise + metrics.commissionGstPaise,
        },
      ],
    });
    b2bInvoiceId = b2bInv._id;
  }

  const settlementId = existing?.settlementId || `SET-${gym.partnerId || 'GYM'}-${periodMonth.replace('-', '')}`;
  const doc = await PayoutSettlement.findOneAndUpdate(
    { gymId: gym._id, periodMonth },
    {
      $set: {
        settlementId,
        gymId: gym._id,
        gymPartnerId: gym.partnerId || '',
        gymName: gym.name || '',
        financialYear: fyLabel,
        periodMonth,
        transactionCount: txns.length,
        platformConvenienceFeePaise,
        b2bCommissionInvoiceId: b2bInvoiceId,
        transactionIds: txns.map((t) => t._id),
        status: markSettled ? 'SETTLED' : existing?.status || 'DRAFT',
        settledAt: markSettled ? new Date() : existing?.settledAt || null,
        settledBy: markSettled ? settledBy : existing?.settledBy || '',
        ...metrics,
      },
    },
    { new: true, upsert: true }
  ).populate('b2bCommissionInvoiceId');

  return doc;
}
