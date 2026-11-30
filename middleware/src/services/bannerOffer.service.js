export const BANNER_OFFER_TIERS = [
  'ALL',
  'Monthly',
  'Quarterly',
  'Half Yearly',
  'Annual',
  'Custom',
  'SINGLE_SESSION',
  'GROUP_CLASS',
];

export const BANNER_DISCOUNT_TYPES = ['PERCENT', 'FLAT'];

export function normalizeBannerOffer(rawOffer) {
  if (!rawOffer || !rawOffer.enabled) {
    return {
      enabled: false,
      targetTier: 'ALL',
      targetPlanId: '',
      discountType: 'PERCENT',
      discountValue: 0,
    };
  }
  const targetTier = BANNER_OFFER_TIERS.includes(rawOffer.targetTier) ? rawOffer.targetTier : 'ALL';
  const discountType = BANNER_DISCOUNT_TYPES.includes(rawOffer.discountType) ? rawOffer.discountType : 'PERCENT';
  const discountValue = Math.max(0, Number(rawOffer.discountValue || 0));
  return {
    enabled: true,
    targetTier,
    targetPlanId: String(rawOffer.targetPlanId || '').trim(),
    discountType,
    discountValue,
  };
}

export function validateBannerOffer(offer) {
  if (!offer?.enabled) return { valid: true };
  if (!Number.isFinite(offer.discountValue) || offer.discountValue <= 0) {
    return { valid: false, message: 'Offer discount value must be greater than 0.' };
  }
  if (offer.discountType === 'PERCENT' && offer.discountValue > 95) {
    return { valid: false, message: 'Percentage discount cannot exceed 95%.' };
  }
  return { valid: true };
}

/**
 * Authoritative discount calculation for a banner offer.
 * Applies ONLY to the base plan / session / class subtotal (trainer add-ons are not discounted).
 */
export function computeBannerDiscount({
  basePrice,
  targetType,
  planId = '',
  gymId = null,
  banner,
  now = new Date(),
}) {
  const numericBase = Math.max(0, Number(basePrice || 0));
  const noDiscount = {
    applied: false,
    discountAmount: 0,
    finalBasePrice: numericBase,
    bannerId: null,
  };

  if (!banner || !banner.isActive || !banner.offer?.enabled || numericBase <= 0) {
    return noDiscount;
  }

  if (banner.validUntil && new Date(banner.validUntil) < now) {
    return noDiscount;
  }

  if (gymId && banner.gymId && String(banner.gymId._id || banner.gymId) !== String(gymId._id || gymId)) {
    return noDiscount;
  }

  const offer = banner.offer;
  const targetTier = offer.targetTier || 'ALL';
  const tierMatches =
    targetTier === 'ALL' ||
    (targetTier === targetType &&
      (targetTier !== 'Custom' || !offer.targetPlanId || String(offer.targetPlanId) === String(planId || '')));

  if (!tierMatches) {
    return noDiscount;
  }

  const val = Math.max(0, Number(offer.discountValue || 0));
  if (val <= 0) return noDiscount;

  let discountAmount = 0;
  if (offer.discountType === 'PERCENT') {
    const clampedPct = Math.min(95, val);
    discountAmount = Math.round((numericBase * clampedPct) / 100);
  } else {
    discountAmount = Math.min(numericBase - 1, Math.round(val));
  }

  discountAmount = Math.max(0, Math.min(numericBase - 1, discountAmount));
  const finalBasePrice = Math.max(1, numericBase - discountAmount);

  return {
    applied: discountAmount > 0,
    discountAmount,
    finalBasePrice,
    bannerId: banner._id ? String(banner._id) : null,
    discountType: offer.discountType,
    discountValue: val,
    targetTier,
  };
}
