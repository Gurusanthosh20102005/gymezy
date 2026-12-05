/**
 * Mirrors middleware's calculateCheckoutTaxSplit convenience fee + 18% GST calculation
 * so user-facing Price Details match the exact Razorpay payable amount.
 */
export const DEFAULT_CHECKOUT_FEE_CONFIG = {
  convenienceFeePercent: 2,
  convenienceFeeMinInr: 0,
  convenienceFeeFlatInr: 0,
  gstRatePercent: 18,
};

export const calculateCheckoutFeeBreakdown = (basePayableInr = 0, feeConfig = DEFAULT_CHECKOUT_FEE_CONFIG) => {
  const safeGymGrossPaise = Math.max(0, Math.round((Number(basePayableInr) || 0) * 100));
  if (safeGymGrossPaise <= 0) {
    return {
      convenienceFeeInr: 0,
      convenienceFeeGstInr: 0,
      totalFeeInr: 0,
      totalPayableInr: 0,
    };
  }

  const cfg = feeConfig || DEFAULT_CHECKOUT_FEE_CONFIG;
  const feePercent = Math.max(0, Number(cfg.convenienceFeePercent ?? 2));
  const feeFlatPaise = Math.max(0, Math.round(Number(cfg.convenienceFeeFlatInr ?? 0) * 100));
  const feeMinPaise = Math.max(0, Math.round(Number(cfg.convenienceFeeMinInr ?? 0) * 100));

  const computedFee = Math.round((safeGymGrossPaise * feePercent) / 100) + feeFlatPaise;
  const feeTaxablePaise = feePercent > 0 || feeFlatPaise > 0 ? Math.max(feeMinPaise, computedFee) : feeMinPaise;
  const feeGstPaise = feeTaxablePaise > 0 ? Math.round(feeTaxablePaise * 0.18) : 0;
  const totalPayablePaise = safeGymGrossPaise + feeTaxablePaise + feeGstPaise;

  return {
    convenienceFeeInr: feeTaxablePaise / 100,
    convenienceFeeGstInr: feeGstPaise / 100,
    totalFeeInr: (feeTaxablePaise + feeGstPaise) / 100,
    totalPayableInr: totalPayablePaise / 100,
  };
};

export const formatInr = (amount) => {
  const num = Number(amount || 0);
  if (!Number.isFinite(num)) return '0';
  const roundedPaise = Math.round(num * 100);
  if (roundedPaise % 100 === 0) {
    return String(Math.round(roundedPaise / 100));
  }
  return (roundedPaise / 100).toFixed(2);
};
