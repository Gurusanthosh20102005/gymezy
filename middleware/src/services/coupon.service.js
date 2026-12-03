import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  Coupon,
  CouponRedemption,
  COUPON_DISCOUNT_TYPES,
  COUPON_SCOPES,
  COUPON_VISIBILITY,
  COUPON_CODE_REGEX,
  COUPON_MAX_PERCENT,
} from '../models/coupon.model.js';
import { ApiError } from '../utils/apiError.js';

export {
  COUPON_DISCOUNT_TYPES,
  COUPON_SCOPES,
  COUPON_VISIBILITY,
  COUPON_CODE_REGEX,
  COUPON_MAX_PERCENT,
};

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates a cryptographically random 8-character uppercase coupon code.
 */
export function generateCouponCode(prefix = 'GYM') {
  const cleanPrefix = String(prefix || 'GYM')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);
  let suffix = '';
  const suffixLen = Math.max(4, 8 - cleanPrefix.length);
  for (let i = 0; i < suffixLen; i += 1) {
    suffix += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
  }
  return `${cleanPrefix}${suffix}`;
}

export function normalizeCouponCode(code) {
  return String(code ?? '').trim().toUpperCase();
}

export function computeCouponDiscountAmount(coupon, baseAmount) {
  const numericBase = Math.max(0, Number(baseAmount || 0));
  if (!coupon || numericBase <= 1) return 0;

  let discount = 0;
  if (coupon.discountType === 'PERCENT') {
    const pct = Math.min(COUPON_MAX_PERCENT, Math.max(0, Number(coupon.discountValue || 0)));
    discount = Math.round((numericBase * pct) / 100);
    if (coupon.maxDiscountAmount && Number(coupon.maxDiscountAmount) > 0) {
      discount = Math.min(discount, Math.round(Number(coupon.maxDiscountAmount)));
    }
  } else {
    discount = Math.round(Math.max(0, Number(coupon.discountValue || 0)));
  }

  // Razorpay minimum order amount is ₹1 (100 paise)
  return Math.max(0, Math.min(numericBase - 1, discount));
}

export function normalizeTargetScope(targetType) {
  const upper = String(targetType || '').trim().toUpperCase();
  if (upper === 'MEMBERSHIP' || upper === 'MEMBERSHIP_PURCHASE') return 'MEMBERSHIP';
  if (upper === 'GROUP_CLASS' || upper === 'SECTION') return 'GROUP_CLASS';
  if (upper === 'GYM_SESSION' || upper === 'SINGLE_SESSION' || upper === 'BOOKING_PASS') return 'GYM_SESSION';
  return 'ALL';
}

/**
 * Authoritative server-side coupon validation and discount computation.
 * Strictly scopes coupon lookup to `gymId` so Gym A coupons never work on Gym B.
 */
export async function validateAndComputeCoupon({
  code,
  gymId,
  userId = null,
  targetType = 'ALL',
  baseAmount = 0,
  bannerDiscountAmount = 0,
  now = new Date(),
}) {
  const normalizedCode = normalizeCouponCode(code);
  if (!normalizedCode) {
    throw ApiError.badRequest('Coupon code is required.');
  }
  if (!gymId || !mongoose.Types.ObjectId.isValid(gymId)) {
    throw ApiError.badRequest('Valid gym ID is required to apply a coupon.');
  }
  if (Number(bannerDiscountAmount || 0) > 0) {
    throw ApiError.badRequest('Coupons cannot be combined with an active banner offer.');
  }

  const numericBase = Math.max(0, Number(baseAmount || 0));
  if (numericBase <= 0) {
    throw ApiError.badRequest('Order amount must be greater than zero to apply a coupon.');
  }

  // Strict per-gym lookup
  const coupon = await Coupon.findOne({
    gymId: new mongoose.Types.ObjectId(gymId),
    code: normalizedCode,
  }).lean();

  if (!coupon) {
    throw ApiError.notFound('Invalid coupon code for this gym.');
  }
  if (!coupon.isActive) {
    throw ApiError.badRequest('This coupon is currently inactive.');
  }
  if (coupon.validFrom && now < new Date(coupon.validFrom)) {
    throw ApiError.badRequest('This coupon is not active yet.');
  }
  if (coupon.validUntil && now > new Date(coupon.validUntil)) {
    throw ApiError.badRequest('This coupon has expired.');
  }

  const normalizedScope = normalizeTargetScope(targetType);
  if (coupon.applicableTo !== 'ALL' && normalizedScope !== 'ALL' && coupon.applicableTo !== normalizedScope) {
    const scopeNames = {
      MEMBERSHIP: 'memberships',
      GYM_SESSION: 'session bookings',
      GROUP_CLASS: 'group classes',
    };
    throw ApiError.badRequest(`This coupon is valid only for ${scopeNames[coupon.applicableTo] || coupon.applicableTo}.`);
  }

  if (numericBase < Number(coupon.minOrderAmount || 0)) {
    throw ApiError.badRequest(`Minimum order amount of ₹${coupon.minOrderAmount} is required for this coupon.`);
  }

  if (coupon.usageLimit !== null && coupon.usageLimit !== undefined && Number(coupon.usedCount || 0) >= Number(coupon.usageLimit)) {
    throw ApiError.badRequest('This coupon has reached its maximum usage limit.');
  }

  if (userId && mongoose.Types.ObjectId.isValid(userId)) {
    const userUses = await CouponRedemption.countDocuments({
      couponId: coupon._id,
      userId: new mongoose.Types.ObjectId(userId),
    });
    if (userUses >= Number(coupon.perUserLimit || 1)) {
      throw ApiError.badRequest('You have already reached the usage limit for this coupon.');
    }
  }

  const discountAmount = computeCouponDiscountAmount(coupon, numericBase);
  const finalBasePrice = Math.max(1, numericBase - discountAmount);

  return {
    applied: discountAmount > 0,
    coupon,
    couponId: coupon._id,
    couponCode: coupon.code,
    discountAmount,
    finalBasePrice,
  };
}

/**
 * Atomically increments `usedCount` (respecting `usageLimit`) and records redemption.
 */
export async function redeemCouponAtomically({
  couponId,
  gymId,
  userId,
  orderType,
  referenceId,
  code,
  discountAmount,
}) {
  if (!couponId || !gymId || !userId || !referenceId) return null;

  const updated = await Coupon.findOneAndUpdate(
    {
      _id: new mongoose.Types.ObjectId(couponId),
      gymId: new mongoose.Types.ObjectId(gymId),
      isActive: true,
      $or: [
        { usageLimit: null },
        { usageLimit: { $exists: false } },
        { $expr: { $lt: ['$usedCount', '$usageLimit'] } },
      ],
    },
    { $inc: { usedCount: 1 } },
    { new: true }
  );

  if (!updated) {
    throw ApiError.conflict('Coupon usage limit was just reached or coupon became inactive.');
  }

  await CouponRedemption.create({
    couponId: updated._id,
    gymId: updated.gymId,
    userId: new mongoose.Types.ObjectId(userId),
    orderType,
    referenceId: new mongoose.Types.ObjectId(referenceId),
    code: updated.code || normalizeCouponCode(code),
    discountAmount: Math.max(0, Number(discountAmount || 0)),
  });

  return updated;
}
