import assert from 'node:assert/strict';
import {
  isValidGstin,
  isValidPan,
  getEntityTypeFromPan,
  getIndianFinancialYear,
  getIndianFinancialYearLabel,
  calculateCheckoutTaxSplit,
  calculateCreditNoteBreakdown,
} from '../src/services/gstInvoice.service.js';
import { calculatePartnerSettlementMetrics } from '../src/services/payoutSettlement.service.js';

const platformConfig = {
  platformLegalName: 'GYMEZY Technologies Pvt Ltd',
  platformGstin: '33AABCG1234F1Z5',
  platformState: 'Tamil Nadu',
  platformSacCode: '998599',
  convenienceFeePercent: 2,
  convenienceFeeMinInr: 0,
  convenienceFeeFlatInr: 0,
  defaultCommissionRatePercent: 10,
};

// 1. GSTIN / PAN / FY helpers
assert.equal(isValidGstin('33AABCG1234F1Z5'), true);
assert.equal(isValidGstin('INVALID'), false);
assert.equal(isValidPan('AAAPA1234F'), true);
assert.equal(getEntityTypeFromPan('AAAPA1234F'), 'INDIVIDUAL');
assert.equal(getEntityTypeFromPan('AAAHA1234F'), 'HUF');
assert.equal(getEntityTypeFromPan('AAACA1234F'), 'COMPANY');
assert.equal(getIndianFinancialYear(new Date('2026-03-15')), '2526');
assert.equal(getIndianFinancialYear(new Date('2026-04-01')), '2627');
assert.equal(getIndianFinancialYearLabel(new Date('2026-04-01')), '2026-27');

// 2. Two-Invoice Checkout Split: GST-registered gym (₹1,050 gross -> ₹1,000 taxable + ₹25 CGST + ₹25 SGST; + 2% platform fee ₹21 + 18% GST)
const registeredGym = {
  gstNumber: '33AAACG1111A1Z1',
  state: 'Tamil Nadu',
};
const splitReg = calculateCheckoutTaxSplit({
  gymGrossPaise: 105000,
  gym: registeredGym,
  platformConfig,
  includeConvenienceFee: true,
});
assert.equal(splitReg.supplier.hasValidGstin, true);
assert.equal(splitReg.supplier.documentType, 'TAX_INVOICE');
assert.equal(splitReg.supplier.sacCode, '999723');
assert.equal(splitReg.supplier.gstRatePercent, 5);
assert.equal(splitReg.supplier.taxableValuePaise, 100000);
assert.equal(splitReg.supplier.cgstPaise, 2500);
assert.equal(splitReg.supplier.sgstPaise, 2500);
assert.equal(splitReg.supplier.totalTaxPaise, 5000);
assert.equal(splitReg.supplier.grossAmountPaise, 105000);

assert.equal(splitReg.platform.documentType, 'PLATFORM_TAX_INVOICE');
assert.equal(splitReg.platform.sacCode, '998599');
assert.equal(splitReg.platform.gstRatePercent, 18);
assert.equal(splitReg.platform.taxableValuePaise, 2100); // 2% of 105000 = 2100 paise (₹21)
assert.equal(splitReg.platform.cgstPaise, 189);
assert.equal(splitReg.platform.sgstPaise, 189);
assert.equal(splitReg.platform.totalTaxPaise, 378);
assert.equal(splitReg.platform.grossAmountPaise, 2478);
assert.equal(splitReg.totalCustomerPayablePaise, 107478);

// 3. Unregistered gym: 0% Bill of Supply + separate 18% Platform Fee Invoice
const unregisteredGym = { gstNumber: '', state: 'Karnataka' };
const splitUnreg = calculateCheckoutTaxSplit({
  gymGrossPaise: 100000,
  gym: unregisteredGym,
  platformConfig,
  includeConvenienceFee: true,
});
assert.equal(splitUnreg.supplier.hasValidGstin, false);
assert.equal(splitUnreg.supplier.documentType, 'BILL_OF_SUPPLY');
assert.equal(splitUnreg.supplier.gstRatePercent, 0);
assert.equal(splitUnreg.supplier.taxableValuePaise, 100000);
assert.equal(splitUnreg.supplier.totalTaxPaise, 0);
assert.equal(splitUnreg.platform.gstRatePercent, 18);
assert.equal(splitUnreg.platform.taxableValuePaise, 2000);

// 4. Credit Note with cancellation retention fee (₹105 retained -> ₹100 taxable + ₹5 GST; ₹945 refunded -> ₹900 taxable + ₹45 GST)
const cn = calculateCreditNoteBreakdown({
  refundGrossPaise: 94500,
  retentionFeePaise: 10500,
  gstRatePercent: 5,
});
assert.equal(cn.taxableValuePaise, 90000);
assert.equal(cn.cgstPaise, 2250);
assert.equal(cn.sgstPaise, 2250);
assert.equal(cn.totalTaxPaise, 4500);
assert.equal(cn.retentionFee.taxableValuePaise, 10000);
assert.equal(cn.retentionFee.totalTaxPaise, 500);

// 5. Partner Payout Settlements:
// 5a. GST-registered Company -> 0.5% TCS on net monthly taxable value + 0.1% TDS on gross
const settleCompany = calculatePartnerSettlementMetrics({
  gym: { gstNumber: '33AAACG1111A1Z1', panNumber: 'AAACG1111A', commissionRate: 10 },
  bookingsGrossPaise: 210000, // ₹2,100 gross -> ₹2,000 taxable
  cancellationsRefundsPaise: 105000, // ₹1,050 refund -> ₹1,000 taxable
  platformConfig,
  priorFyGrossPaise: 0,
});
assert.equal(settleCompany.netMonthlyTaxableValuePaise, 100000);
assert.equal(settleCompany.gstTcsRatePercent, 0.5);
assert.equal(settleCompany.gstTcsPaise, 500); // 0.5% of ₹1,000 = ₹5 (500 paise)
assert.equal(settleCompany.tdsRatePercent, 0.1);
assert.equal(settleCompany.tdsPaise, 210); // 0.1% of ₹2,100 = ₹2.10 (210 paise)
assert.equal(settleCompany.platformCommissionPaise, 10000); // 10% of net taxable ₹1,000
assert.equal(settleCompany.commissionGstPaise, 1800); // 18% GST on commission

// 5b. Unregistered Individual below ₹5L FY threshold -> 0% TCS + 0% TDS (exemption applied)
const settleIndUnder = calculatePartnerSettlementMetrics({
  gym: { gstNumber: '', panNumber: 'AAAPA1234F', commissionRate: 10 },
  bookingsGrossPaise: 10000000, // ₹1,00,000
  cancellationsRefundsPaise: 0,
  platformConfig,
  priorFyGrossPaise: 20000000, // ₹2,00,000 -> total ₹3,00,000 <= ₹5,00,000
});
assert.equal(settleIndUnder.gstTcsRatePercent, 0);
assert.equal(settleIndUnder.gstTcsPaise, 0);
assert.equal(settleIndUnder.tdsExemptionApplied, true);
assert.equal(settleIndUnder.tdsRatePercent, 0);
assert.equal(settleIndUnder.tdsPaise, 0);

// 5c. Individual crossing ₹5L threshold -> 0.1% TDS applies
const settleIndOver = calculatePartnerSettlementMetrics({
  gym: { gstNumber: '', panNumber: 'AAAPA1234F', commissionRate: 10 },
  bookingsGrossPaise: 10000000, // ₹1,00,000
  cancellationsRefundsPaise: 0,
  platformConfig,
  priorFyGrossPaise: 45000000, // ₹4,50,000 -> total ₹5,50,000 > ₹5,00,000
});
assert.equal(settleIndOver.tdsExemptionApplied, false);
assert.equal(settleIndOver.tdsRatePercent, 0.1);
assert.equal(settleIndOver.tdsPaise, 5000); // 0.1% on ₹50,000 excess above ₹5,00,000 threshold

// 5d. Missing PAN -> 5% TDS
const settleNoPan = calculatePartnerSettlementMetrics({
  gym: { gstNumber: '', panNumber: '', commissionRate: 10 },
  bookingsGrossPaise: 100000,
  cancellationsRefundsPaise: 0,
  platformConfig,
  priorFyGrossPaise: 0,
});
assert.equal(settleNoPan.tdsRatePercent, 5);
assert.equal(settleNoPan.tdsPaise, 5000);

console.log('ALL GST, TWO-INVOICE, CREDIT-NOTE & ECO SETTLEMENT ASSERTIONS PASSED');
