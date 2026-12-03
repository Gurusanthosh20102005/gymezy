import mongoose from 'mongoose';
import { Coupon } from '../models/coupon.model.js';
import { Gym } from '../models/gym.model.js';
import { ApiError } from '../utils/apiError.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { USER_ROLES } from '../models/user.model.js';
import { Banner } from '../models/banner.model.js';
import { computeBannerDiscount } from '../services/bannerOffer.service.js';
import {
  COUPON_DISCOUNT_TYPES,
  COUPON_SCOPES,
  COUPON_VISIBILITY,
  COUPON_CODE_REGEX,
  COUPON_MAX_PERCENT,
  generateCouponCode,
  normalizeCouponCode,
  normalizeTargetScope,
  validateAndComputeCoupon,
} from '../services/coupon.service.js';

/**
 * Resolves the Gym document owned by the authenticated user (or requested by Super Admin).
 */
async function resolveAuthorizedOwnerGym(req, requestedGymId) {
  const userId = req.user?.userId || req.user?._id || req.user?.id;
  const isSuperAdmin = req.user?.role === USER_ROLES.SUPER_ADMIN;

  let gym = null;
  if (requestedGymId) {
    if (mongoose.Types.ObjectId.isValid(requestedGymId)) {
      gym = await Gym.findById(requestedGymId).select('_id ownerId userId email name partnerId');
    } else {
      gym = await Gym.findOne({ partnerId: requestedGymId }).select('_id ownerId userId email name partnerId');
    }
  } else if (req.user?.gymId && mongoose.Types.ObjectId.isValid(req.user.gymId)) {
    gym = await Gym.findById(req.user.gymId).select('_id ownerId userId email name partnerId');
  } else if (userId || req.user?.email) {
    gym = await Gym.findOne({
      $or: [
        userId ? { ownerId: userId } : null,
        userId ? { userId } : null,
        req.user?.email ? { email: req.user.email } : null,
      ].filter(Boolean),
    }).select('_id ownerId userId email name partnerId');
  }

  if (!gym) {
    throw ApiError.notFound('Gym not found.');
  }

  if (!isSuperAdmin) {
    const ownsByOwnerId = gym.ownerId && userId && String(gym.ownerId) === String(userId);
    const ownsByUserId = gym.userId && userId && String(gym.userId) === String(userId);
    const ownsByGymId = req.user?.gymId && String(req.user.gymId) === String(gym._id);
    const ownsByEmail = gym.email && req.user?.email && gym.email.toLowerCase() === req.user.email.toLowerCase();
    if (!ownsByOwnerId && !ownsByUserId && !ownsByGymId && !ownsByEmail) {
      throw ApiError.forbidden('You do not have permission to manage coupons for this gym.');
    }
  }

  return gym;
}

async function resolvePublicGymId(gymIdInput) {
  if (!gymIdInput) throw ApiError.badRequest('Gym ID is required.');
  if (mongoose.Types.ObjectId.isValid(gymIdInput)) {
    const gym = await Gym.findById(gymIdInput).select('_id').lean();
    if (!gym) throw ApiError.notFound('Gym not found.');
    return gym._id;
  }
  const gym = await Gym.findOne({ $or: [{ partnerId: gymIdInput }, { slug: gymIdInput }] }).select('_id').lean();
  if (!gym) throw ApiError.notFound('Gym not found.');
  return gym._id;
}

function getCouponLifecycleStatus(coupon, now = new Date()) {
  if (!coupon.isActive) return 'Disabled';
  if (coupon.validUntil && now > new Date(coupon.validUntil)) return 'Expired';
  if (coupon.validFrom && now < new Date(coupon.validFrom)) return 'Scheduled';
  if (coupon.usageLimit !== null && coupon.usageLimit !== undefined && Number(coupon.usedCount || 0) >= Number(coupon.usageLimit)) {
    return 'Exhausted';
  }
  return 'Active';
}

/**
 * POST /api/v1/coupons
 * Gym Owner creates a coupon bound strictly to their gym.
 */
export const createCoupon = asyncHandler(async (req, res) => {
  const {
    gymId: requestedGymId,
    code: rawCode,
    autoGenerate = false,
    title = '',
    discountType = 'PERCENT',
    discountValue,
    maxDiscountAmount = null,
    minOrderAmount = 0,
    applicableTo = 'ALL',
    visibility = 'PUBLIC',
    validFrom,
    validUntil,
    usageLimit = null,
    perUserLimit = 1,
  } = req.body || {};

  const gym = await resolveAuthorizedOwnerGym(req, requestedGymId);

  let code = normalizeCouponCode(rawCode);
  if (autoGenerate || !code) {
    code = generateCouponCode(gym.name || 'GYM');
  }

  if (!COUPON_CODE_REGEX.test(code)) {
    throw ApiError.badRequest('Coupon code must be 3 to 24 uppercase letters, numbers, hyphens, or underscores.');
  }

  if (!COUPON_DISCOUNT_TYPES.includes(discountType)) {
    throw ApiError.badRequest('Discount type must be PERCENT or FLAT.');
  }

  const numericDiscount = Number(discountValue);
  if (!Number.isFinite(numericDiscount) || numericDiscount < 1) {
    throw ApiError.badRequest('Discount value must be at least 1.');
  }
  if (discountType === 'PERCENT' && numericDiscount > COUPON_MAX_PERCENT) {
    throw ApiError.badRequest(`Percentage discount cannot exceed ${COUPON_MAX_PERCENT}%.`);
  }

  const resolvedScope = COUPON_SCOPES.includes(applicableTo) ? applicableTo : 'ALL';
  const resolvedVisibility = COUPON_VISIBILITY.includes(visibility) ? visibility : 'PUBLIC';

  const start = validFrom ? new Date(validFrom) : new Date();
  const end = validUntil ? new Date(validUntil) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    throw ApiError.badRequest('Valid from and valid until dates are required.');
  }
  start.setHours(0, 0, 0, 0);
  end.setHours(23, 59, 59, 999);
  if (end < start) {
    throw ApiError.badRequest('Expiry date must be on or after the start date.');
  }

  const existing = await Coupon.findOne({ gymId: gym._id, code }).lean();
  if (existing) {
    throw ApiError.conflict(`Coupon code "${code}" already exists for this gym.`);
  }

  const userId = req.user?.userId || req.user?._id || req.user?.id || null;
  const coupon = await Coupon.create({
    gymId: gym._id,
    code,
    title: String(title || '').trim(),
    discountType,
    discountValue: Math.round(numericDiscount),
    maxDiscountAmount:
      discountType === 'PERCENT' && maxDiscountAmount !== null && maxDiscountAmount !== '' && Number(maxDiscountAmount) > 0
        ? Math.round(Number(maxDiscountAmount))
        : null,
    minOrderAmount: Math.max(0, Math.round(Number(minOrderAmount || 0))),
    applicableTo: resolvedScope,
    visibility: resolvedVisibility,
    validFrom: start,
    validUntil: end,
    usageLimit: usageLimit !== null && usageLimit !== '' && Number(usageLimit) > 0 ? Math.round(Number(usageLimit)) : null,
    perUserLimit: Math.max(1, Math.round(Number(perUserLimit || 1))),
    isActive: true,
    createdBy: userId,
  });

  return res.status(201).json(
    ApiResponse.created(
      {
        coupon: {
          ...coupon.toObject(),
          lifecycleStatus: getCouponLifecycleStatus(coupon),
        },
      },
      `Coupon "${coupon.code}" created successfully.`
    )
  );
});

/**
 * GET /api/v1/coupons/gym/:gymId
 * List all coupons for the authorized Gym Owner's gym.
 */
export const getOwnerGymCoupons = asyncHandler(async (req, res) => {
  const gym = await resolveAuthorizedOwnerGym(req, req.params.gymId);
  const coupons = await Coupon.find({ gymId: gym._id }).sort({ createdAt: -1 }).lean();
  const now = new Date();

  const enriched = coupons.map((c) => ({
    ...c,
    id: c._id.toString(),
    lifecycleStatus: getCouponLifecycleStatus(c, now),
  }));

  return res.status(200).json(
    ApiResponse.success({ coupons: enriched }, 'Gym coupons retrieved successfully.')
  );
});

/**
 * PATCH /api/v1/coupons/:id/toggle
 * Toggle active/inactive status for an owner's coupon.
 */
export const toggleCouponStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest('Invalid coupon ID.');
  }

  const coupon = await Coupon.findById(id);
  if (!coupon) {
    throw ApiError.notFound('Coupon not found.');
  }

  await resolveAuthorizedOwnerGym(req, coupon.gymId);
  coupon.isActive = !coupon.isActive;
  await coupon.save();

  return res.status(200).json(
    ApiResponse.success(
      {
        coupon: {
          ...coupon.toObject(),
          id: coupon._id.toString(),
          lifecycleStatus: getCouponLifecycleStatus(coupon),
        },
      },
      `Coupon "${coupon.code}" ${coupon.isActive ? 'activated' : 'deactivated'}.`
    )
  );
});

/**
 * DELETE /api/v1/coupons/:id
 * Delete a coupon owned by the gym.
 */
export const deleteCoupon = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest('Invalid coupon ID.');
  }

  const coupon = await Coupon.findById(id);
  if (!coupon) {
    throw ApiError.notFound('Coupon not found.');
  }

  await resolveAuthorizedOwnerGym(req, coupon.gymId);
  await Coupon.deleteOne({ _id: coupon._id });

  return res.status(200).json(
    ApiResponse.success({ deletedId: id }, `Coupon "${coupon.code}" deleted.`)
  );
});

/**
 * GET /api/v1/coupons/public/:gymId
 * List active PUBLIC coupons strictly for the given gym (user checkout discovery).
 */
export const getPublicGymCoupons = asyncHandler(async (req, res) => {
  const resolvedGymId = await resolvePublicGymId(req.params.gymId);
  const scope = normalizeTargetScope(req.query.targetType);
  const now = new Date();

  const query = {
    gymId: resolvedGymId,
    isActive: true,
    visibility: 'PUBLIC',
    validFrom: { $lte: now },
    validUntil: { $gte: now },
    $or: [
      { usageLimit: null },
      { usageLimit: { $exists: false } },
      { $expr: { $lt: ['$usedCount', '$usageLimit'] } },
    ],
  };

  if (scope !== 'ALL') {
    query.applicableTo = { $in: ['ALL', scope] };
  }

  const coupons = await Coupon.find(query)
    .select('code title discountType discountValue maxDiscountAmount minOrderAmount applicableTo validUntil')
    .sort({ createdAt: -1 })
    .lean();

  return res.status(200).json(
    ApiResponse.success({ coupons }, 'Available gym coupons retrieved.')
  );
});

/**
 * POST /api/v1/coupons/validate
 * User checkout preview endpoint — validates gym-scoped eligibility & computes discount.
 */
export const validateCouponForCheckout = asyncHandler(async (req, res) => {
  const { code, gymId, targetType = 'ALL', baseAmount = 0, bannerId = null, planId = '' } = req.body || {};
  const resolvedGymId = await resolvePublicGymId(gymId);
  const userId = req.user?.userId || req.user?._id || req.user?.id || null;

  let bannerDiscountAmount = 0;
  if (bannerId && mongoose.Types.ObjectId.isValid(bannerId)) {
    const banner = await Banner.findById(bannerId).lean();
    const offerRes = computeBannerDiscount({
      basePrice: Number(baseAmount || 0),
      targetType,
      planId,
      gymId: resolvedGymId,
      banner,
    });
    bannerDiscountAmount = offerRes.discountAmount;
  }

  const result = await validateAndComputeCoupon({
    code,
    gymId: resolvedGymId,
    userId,
    targetType,
    baseAmount,
    bannerDiscountAmount,
  });

  return res.status(200).json(
    ApiResponse.success(
      {
        valid: result.applied,
        couponCode: result.couponCode,
        discountType: result.coupon.discountType,
        discountValue: result.coupon.discountValue,
        discountAmount: result.discountAmount,
        finalBasePrice: result.finalBasePrice,
      },
      `Coupon "${result.couponCode}" applied! You save ₹${result.discountAmount}.`
    )
  );
});
