import Counter from '../models/counter.model.js';
import { Invoice } from '../models/invoice.model.js';
import { getPlatformConfig } from '../models/platformConfig.model.js';

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

export function isValidGstin(gstin) {
  return GSTIN_REGEX.test(String(gstin || '').trim().toUpperCase());
}

export function isValidPan(pan) {
  return PAN_REGEX.test(String(pan || '').trim().toUpperCase());
}

export function getEntityTypeFromPan(pan) {
  const clean = String(pan || '').trim().toUpperCase();
  if (!isValidPan(clean)) return 'UNKNOWN';
  const ch = clean[3];
  if (ch === 'P') return 'INDIVIDUAL';
  if (ch === 'H') return 'HUF';
  if (ch === 'C') return 'COMPANY';
  if (ch === 'F') return 'PARTNERSHIP';
  return 'UNKNOWN';
}

export function getIndianFinancialYear(date = new Date()) {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = d.getMonth() + 1; // 1..12
  const startYear = month >= 4 ? year : year - 1;
  const endYearShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${String(startYear).slice(-2)}${endYearShort}`;
}

export function getIndianFinancialYearLabel(date = new Date()) {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  const startYear = month >= 4 ? year : year - 1;
  const endYearShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endYearShort}`;
}

async function nextSequenceNumber(prefix, fyCode) {
  const seqKey = `${prefix}_${fyCode}`;
  const counter = await Counter.findOneAndUpdate(
    { _id: seqKey },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return `${prefix}-${fyCode}-${String(counter.seq).padStart(4, '0')}`;
}

/**
 * Pure GST & Two-Invoice split calculator (paise).
 * - Supplier (Gym/Trainer): 5% GST without ITC (2.5% CGST + 2.5% SGST, Place of Supply = gym state)
 *   if valid GSTIN, back-calculated as gross / 1.05; otherwise 0% Bill of Supply.
 * - Platform Convenience Fee: 18% GST under Platform GSTIN on a strictly separate Tax Invoice.
 */
export function calculateCheckoutTaxSplit({
  gymGrossPaise = 0,
  gym = {},
  platformConfig = {},
  includeConvenienceFee = true,
}) {
  const safeGymGross = Math.max(0, Math.round(Number(gymGrossPaise) || 0));
  const hasSupplierGstin = isValidGstin(gym?.gstNumber);
  const supplierState = String(gym?.state || 'Tamil Nadu').trim() || 'Tamil Nadu';

  let supplierTaxablePaise = safeGymGross;
  let supplierTotalTaxPaise = 0;
  let supplierCgstPaise = 0;
  let supplierSgstPaise = 0;
  let supplierGstRatePercent = 0;
  let supplierDocumentType = 'BILL_OF_SUPPLY';

  if (hasSupplierGstin && safeGymGross > 0) {
    supplierGstRatePercent = 5;
    supplierDocumentType = 'TAX_INVOICE';
    supplierTaxablePaise = Math.round(safeGymGross / 1.05);
    supplierTotalTaxPaise = safeGymGross - supplierTaxablePaise;
    supplierCgstPaise = Math.floor(supplierTotalTaxPaise / 2);
    supplierSgstPaise = supplierTotalTaxPaise - supplierCgstPaise;
  }

  let feeTaxablePaise = 0;
  let feeCgstPaise = 0;
  let feeSgstPaise = 0;
  let feeIgstPaise = 0;
  let feeTotalTaxPaise = 0;
  let feeGrossPaise = 0;

  if (includeConvenienceFee && safeGymGross > 0) {
    const feePercent = Math.max(0, Number(platformConfig?.convenienceFeePercent ?? 0));
    const feeFlatPaise = Math.max(0, Math.round(Number(platformConfig?.convenienceFeeFlatInr ?? 0) * 100));
    const feeMinPaise = Math.max(0, Math.round(Number(platformConfig?.convenienceFeeMinInr ?? 0) * 100));
    const computedFee = Math.round((safeGymGross * feePercent) / 100) + feeFlatPaise;
    feeTaxablePaise = feePercent > 0 || feeFlatPaise > 0 ? Math.max(feeMinPaise, computedFee) : feeMinPaise;

    if (feeTaxablePaise > 0) {
      feeTotalTaxPaise = Math.round(feeTaxablePaise * 0.18);
      const platformState = String(platformConfig?.platformState || 'Tamil Nadu').trim().toLowerCase();
      const isIntraState = supplierState.toLowerCase() === platformState;
      if (isIntraState) {
        feeCgstPaise = Math.floor(feeTotalTaxPaise / 2);
        feeSgstPaise = feeTotalTaxPaise - feeCgstPaise;
      } else {
        feeIgstPaise = feeTotalTaxPaise;
      }
      feeGrossPaise = feeTaxablePaise + feeTotalTaxPaise;
    }
  }

  return {
    supplier: {
      documentType: supplierDocumentType,
      sacCode: '999723',
      isItcEligible: false,
      hasValidGstin: hasSupplierGstin,
      gstin: hasSupplierGstin ? String(gym.gstNumber).trim().toUpperCase() : '',
      placeOfSupplyState: supplierState,
      gstRatePercent: supplierGstRatePercent,
      taxableValuePaise: supplierTaxablePaise,
      cgstPaise: supplierCgstPaise,
      sgstPaise: supplierSgstPaise,
      igstPaise: 0,
      totalTaxPaise: supplierTotalTaxPaise,
      grossAmountPaise: safeGymGross,
    },
    platform: {
      documentType: 'PLATFORM_TAX_INVOICE',
      sacCode: String(platformConfig?.platformSacCode || '998599'),
      platformLegalName: String(platformConfig?.platformLegalName || 'GYMEZY Technologies Pvt. Ltd.'),
      platformGstin: String(platformConfig?.platformGstin || '').trim().toUpperCase(),
      placeOfSupplyState: supplierState,
      gstRatePercent: feeTaxablePaise > 0 ? 18 : 0,
      taxableValuePaise: feeTaxablePaise,
      cgstPaise: feeCgstPaise,
      sgstPaise: feeSgstPaise,
      igstPaise: feeIgstPaise,
      totalTaxPaise: feeTotalTaxPaise,
      grossAmountPaise: feeGrossPaise,
    },
    totalCustomerPayablePaise: safeGymGross + feeGrossPaise,
  };
}

/**
 * Issue strictly separate Supplier Invoice (5% GST or 0% Bill of Supply)
 * and Platform Convenience Fee Tax Invoice (18% GST).
 */
export async function issueTwoInvoicesForTransaction({
  txn = null,
  gym,
  userId = null,
  referenceId = null,
  referenceModel = '',
  description = 'Gym Service',
  taxSplit = null,
}) {
  const platformConfig = await getPlatformConfig();
  const split =
    taxSplit ||
    calculateCheckoutTaxSplit({
      gymGrossPaise: txn?.amountPaise || 0,
      gym,
      platformConfig,
      includeConvenienceFee: false,
    });

  const fyCode = getIndianFinancialYear();
  const fyLabel = getIndianFinancialYearLabel();
  const partnerCode = String(gym?.partnerId || String(gym?._id || 'GYM').slice(-4)).toUpperCase();

  const supPrefix = split.supplier.documentType === 'TAX_INVOICE' ? `INV-${partnerCode}` : `BOS-${partnerCode}`;
  const supNumber = await nextSequenceNumber(supPrefix, fyCode);

  const supplierInvoice = await Invoice.create({
    invoiceNumber: supNumber,
    documentType: split.supplier.documentType,
    issuerType: 'SUPPLIER',
    financialYear: fyLabel,
    gymId: gym._id,
    userId,
    paymentTransactionId: txn?._id || null,
    referenceId,
    referenceModel,
    supplierLegalName: gym?.name || 'Partner Gym',
    supplierGstin: split.supplier.gstin,
    supplierState: split.supplier.placeOfSupplyState,
    platformLegalName: platformConfig.platformLegalName,
    platformGstin: platformConfig.platformGstin,
    placeOfSupplyState: split.supplier.placeOfSupplyState,
    sacCode: split.supplier.sacCode,
    isItcEligible: false,
    gstRatePercent: split.supplier.gstRatePercent,
    taxableValuePaise: split.supplier.taxableValuePaise,
    cgstPaise: split.supplier.cgstPaise,
    sgstPaise: split.supplier.sgstPaise,
    igstPaise: 0,
    totalTaxPaise: split.supplier.totalTaxPaise,
    grossAmountPaise: split.supplier.grossAmountPaise,
    lineItems: [
      {
        description,
        sacCode: split.supplier.sacCode,
        quantity: 1,
        taxableValuePaise: split.supplier.taxableValuePaise,
        gstRatePercent: split.supplier.gstRatePercent,
        cgstPaise: split.supplier.cgstPaise,
        sgstPaise: split.supplier.sgstPaise,
        igstPaise: 0,
        totalAmountPaise: split.supplier.grossAmountPaise,
      },
    ],
  });

  let platformInvoice = null;
  if (split.platform.grossAmountPaise > 0) {
    const pltNumber = await nextSequenceNumber('PLT', fyCode);
    platformInvoice = await Invoice.create({
      invoiceNumber: pltNumber,
      documentType: 'PLATFORM_TAX_INVOICE',
      issuerType: 'PLATFORM',
      financialYear: fyLabel,
      gymId: gym._id,
      userId,
      paymentTransactionId: txn?._id || null,
      referenceId,
      referenceModel,
      supplierLegalName: gym?.name || 'Partner Gym',
      supplierGstin: split.supplier.gstin,
      supplierState: split.supplier.placeOfSupplyState,
      platformLegalName: split.platform.platformLegalName,
      platformGstin: split.platform.platformGstin,
      placeOfSupplyState: split.platform.placeOfSupplyState,
      sacCode: split.platform.sacCode,
      isItcEligible: true,
      gstRatePercent: 18,
      taxableValuePaise: split.platform.taxableValuePaise,
      cgstPaise: split.platform.cgstPaise,
      sgstPaise: split.platform.sgstPaise,
      igstPaise: split.platform.igstPaise,
      totalTaxPaise: split.platform.totalTaxPaise,
      grossAmountPaise: split.platform.grossAmountPaise,
      lineItems: [
        {
          description: 'Platform Convenience & Booking Handling Fee',
          sacCode: split.platform.sacCode,
          quantity: 1,
          taxableValuePaise: split.platform.taxableValuePaise,
          gstRatePercent: 18,
          cgstPaise: split.platform.cgstPaise,
          sgstPaise: split.platform.sgstPaise,
          igstPaise: split.platform.igstPaise,
          totalAmountPaise: split.platform.grossAmountPaise,
        },
      ],
    });
  }

  return { supplierInvoice, platformInvoice };
}

/**
 * Compute Credit Note breakdown for cancellations / downgrades.
 * Reverses GST on the refunded portion while retaining 5% GST (fee / 1.05) on any gym cancellation fee.
 */
export function calculateCreditNoteBreakdown({
  refundGrossPaise = 0,
  retentionFeePaise = 0,
  gstRatePercent = 5,
}) {
  const safeRefund = Math.max(0, Math.round(Number(refundGrossPaise) || 0));
  const safeRetention = Math.max(0, Math.round(Number(retentionFeePaise) || 0));
  const isTaxable = Number(gstRatePercent) === 5;

  const refundTaxablePaise = isTaxable ? Math.round(safeRefund / 1.05) : safeRefund;
  const refundTaxPaise = safeRefund - refundTaxablePaise;
  const refundCgstPaise = isTaxable ? Math.floor(refundTaxPaise / 2) : 0;
  const refundSgstPaise = isTaxable ? refundTaxPaise - refundCgstPaise : 0;

  const retentionTaxablePaise = isTaxable ? Math.round(safeRetention / 1.05) : safeRetention;
  const retentionTaxPaise = safeRetention - retentionTaxablePaise;

  return {
    gstRatePercent: isTaxable ? 5 : 0,
    taxableValuePaise: refundTaxablePaise,
    cgstPaise: refundCgstPaise,
    sgstPaise: refundSgstPaise,
    totalTaxPaise: refundTaxPaise,
    grossAmountPaise: safeRefund,
    retentionFee: {
      grossAmountPaise: safeRetention,
      taxableValuePaise: retentionTaxablePaise,
      totalTaxPaise: retentionTaxPaise,
    },
  };
}

/**
 * Issue a persisted GST Credit Note referencing the original Supplier Invoice.
 */
export async function issueCreditNote({
  originalInvoice = null,
  gym,
  userId = null,
  paymentTransactionId = null,
  referenceId = null,
  referenceModel = '',
  refundGrossPaise = 0,
  retentionFeePaise = 0,
  reason = 'Cancellation / Plan Adjustment Refund',
}) {
  const safeRefund = Math.max(0, Math.round(Number(refundGrossPaise) || 0));
  if (safeRefund <= 0) return null;

  const gstRate = originalInvoice
    ? Number(originalInvoice.gstRatePercent || 0)
    : isValidGstin(gym?.gstNumber)
    ? 5
    : 0;

  const breakdown = calculateCreditNoteBreakdown({
    refundGrossPaise: safeRefund,
    retentionFeePaise,
    gstRatePercent: gstRate,
  });

  const fyCode = getIndianFinancialYear();
  const fyLabel = getIndianFinancialYearLabel();
  const cnNumber = await nextSequenceNumber('CN', fyCode);
  const placeOfSupply = originalInvoice?.placeOfSupplyState || gym?.state || 'Tamil Nadu';

  const creditNote = await Invoice.create({
    invoiceNumber: cnNumber,
    documentType: 'CREDIT_NOTE',
    issuerType: 'SUPPLIER',
    financialYear: fyLabel,
    gymId: gym?._id || originalInvoice?.gymId,
    userId: userId || originalInvoice?.userId || null,
    paymentTransactionId: paymentTransactionId || originalInvoice?.paymentTransactionId || null,
    referenceId: referenceId || originalInvoice?.referenceId || null,
    referenceModel: referenceModel || originalInvoice?.referenceModel || '',
    originalInvoiceId: originalInvoice?._id || null,
    originalInvoiceNumber: originalInvoice?.invoiceNumber || '',
    supplierLegalName: gym?.name || originalInvoice?.supplierLegalName || 'Partner Gym',
    supplierGstin: originalInvoice?.supplierGstin || (isValidGstin(gym?.gstNumber) ? String(gym.gstNumber).trim().toUpperCase() : ''),
    supplierState: placeOfSupply,
    placeOfSupplyState: placeOfSupply,
    sacCode: '999723',
    isItcEligible: false,
    gstRatePercent: breakdown.gstRatePercent,
    taxableValuePaise: breakdown.taxableValuePaise,
    cgstPaise: breakdown.cgstPaise,
    sgstPaise: breakdown.sgstPaise,
    igstPaise: 0,
    totalTaxPaise: breakdown.totalTaxPaise,
    grossAmountPaise: breakdown.grossAmountPaise,
    reason,
    lineItems: [
      {
        description: reason,
        sacCode: '999723',
        quantity: 1,
        taxableValuePaise: breakdown.taxableValuePaise,
        gstRatePercent: breakdown.gstRatePercent,
        cgstPaise: breakdown.cgstPaise,
        sgstPaise: breakdown.sgstPaise,
        igstPaise: 0,
        totalAmountPaise: breakdown.grossAmountPaise,
      },
    ],
  });

  return creditNote;
}
