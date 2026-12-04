import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { Membership, MEMBERSHIP_TIERS } from '../models/membership.model.js';
import { Attendance } from '../models/attendance.model.js';
import { MembershipSwitchRequest } from '../models/membershipSwitchRequest.model.js';
import { MembershipCancellation } from '../models/membershipCancellation.model.js';
import { Wallet } from '../models/wallet.model.js';
import { PaymentTransaction } from '../models/paymentTransaction.model.js';
import { Invoice } from '../models/invoice.model.js';
import { issueCreditNote } from '../services/gstInvoice.service.js';
import Gym from '../models/gym.model.js';
import Employee from '../models/employee.model.js';
import User, { USER_ROLES } from '../models/user.model.js';
import Counter from '../models/counter.model.js';
import { ProrationEngine } from '../services/proration.service.js';
import {
  calculateCancellationQuote,
  createCancellationRequestId,
} from '../services/cancellationNegotiation.service.js';
import { ApiError } from '../utils/apiError.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { notifyUser } from '../services/notification.service.js';
import { getSearchTerm, escapeRegex } from '../utils/searchHelper.js';
import {
  tokenizeAndNormalize,
  isFuzzyMatch,
  getDidYouMeanSuggestion,
} from '../utils/fuzzySearchEngine.js';
import { findOrCreateWalkInCustomer } from '../utils/walkInHelper.js';
import { sanitizeDocument } from '../utils/responseTransformer.js';
import { refundPaymentForReference, fetchRazorpayPaymentMethod } from '../services/razorpay.service.js';
import { Banner } from '../models/banner.model.js';
import { computeBannerDiscount } from '../services/bannerOffer.service.js';
import { validateAndComputeCoupon, redeemCouponAtomically } from '../services/coupon.service.js';

const TIER_DURATION_DAYS = {
  Monthly: 30,
  Quarterly: 90,
  'Half Yearly': 180,
  Annual: 365,
};

const TIER_PRICE_KEYS = {
  Monthly: 'monthly',
  Quarterly: 'quarterly',
  'Half Yearly': 'halfYearly',
  Annual: 'annual',
};

/**
 * Helper to calculate base gym price for a given tier
 */
const getGymBasePrice = (gym, tier) => {
  const priceKey = TIER_PRICE_KEYS[tier];
  if (gym?.pricingPlans && typeof gym.pricingPlans[priceKey] === 'number' && gym.pricingPlans[priceKey] > 0) {
    return Number(gym.pricingPlans[priceKey]);
  }
  return 0;
};

/**
 * Helper to calculate trainer fee for a given tier or custom plan (0 means not available)
 */
export const getTrainerFeeForPlan = (trainer, tier, paidMonths = 1) => {
  if (!trainer) return 0;
  if (tier === 'Custom') {
    const monthlyFee = Number(trainer.trainerPricing?.monthly || 0);
    return monthlyFee > 0 ? Math.round(monthlyFee * Math.max(1, Number(paidMonths || 1))) : 0;
  }
  const priceKey = TIER_PRICE_KEYS[tier];
  const tierFee = trainer.trainerPricing?.[priceKey];
  if (typeof tierFee === 'number' && tierFee > 0) {
    return tierFee;
  }
  return 0;
};

/**
 * Resolve purchase plan details (supports both standard tiers and custom promo plans like 8+2 Months)
 */
export const resolvePlanForPurchase = (gym, membershipTier, planId) => {
  const customList = Array.isArray(gym?.customPricingPlans) ? gym.customPricingPlans : [];
  const matchedPlan = planId
    ? customList.find((p) => String(p.id || '') === String(planId) || String(p.name || '') === String(planId))
    : customList.find((p) => (p.tierId || '').toLowerCase() === String(membershipTier || '').toLowerCase());

  if (matchedPlan && (matchedPlan.isCustom || matchedPlan.tierId === 'custom' || membershipTier === 'Custom')) {
    const paidMonths = Math.max(1, Number(matchedPlan.paidMonths || matchedPlan.months || 1));
    const freeMonths = Math.max(0, Number(matchedPlan.freeMonths || 0));
    const totalMonths = paidMonths + freeMonths;
    const durationDays = Math.max(1, Number(matchedPlan.durationDays) || totalMonths * 30);
    return {
      isCustom: true,
      planId: matchedPlan.id || String(planId || ''),
      planName: matchedPlan.name || `${paidMonths}${freeMonths > 0 ? `+${freeMonths}` : ''} Months Plan`,
      membershipTier: 'Custom',
      basePrice: Number(matchedPlan.price || 0),
      durationDays,
      paidMonths,
      freeMonths,
      assignedTrainers: Array.isArray(matchedPlan.assignedTrainers) ? matchedPlan.assignedTrainers : [],
    };
  }

  const basePrice = getGymBasePrice(gym, membershipTier);
  const durationDays = TIER_DURATION_DAYS[membershipTier] || 30;
  return {
    isCustom: false,
    planId: matchedPlan?.id || '',
    planName: matchedPlan?.name || `${membershipTier} Plan`,
    membershipTier,
    basePrice,
    durationDays,
    paidMonths: Math.max(1, Math.round(durationDays / 30)),
    freeMonths: 0,
    assignedTrainers: Array.isArray(matchedPlan?.assignedTrainers) ? matchedPlan.assignedTrainers : [],
  };
};

/**
 * Generate sequential membership ID formatted as MEM00{counter} scoped to the gym
 */
const generateGymMembershipId = async (gym) => {
  const gymSeqKey = `mem_${gym.partnerId || gym._id}`;
  let seq = await Counter.getNextSequence(gymSeqKey, 1);
  let id = `MEM00${seq}`;
  while (await Membership.exists({ gymId: gym._id, membershipId: id })) {
    seq = await Counter.getNextSequence(gymSeqKey, 1);
    id = `MEM00${seq}`;
  }
  return id;
};

/**
 * Purchase/Create Membership
 * POST /api/v1/memberships
 */
export const createMembership = async (req, res, next) => {
  try {
    const {
      gymId,
      membershipTier,
      planId,
      bannerId,
      startDate,
      trainerId,
      trainerSlot,
      paymentMethod = 'UPI',
      transactionId,
    } = req.body;

    // 1. Validate required fields
    if (!gymId) {
      throw ApiError.badRequest('Gym ID is required.');
    }
    if (!membershipTier || !MEMBERSHIP_TIERS.includes(membershipTier)) {
      throw ApiError.badRequest(`Invalid membership tier. Allowed values: ${MEMBERSHIP_TIERS.join(', ')}.`);
    }
    if (membershipTier === 'Custom' && !planId) {
      throw ApiError.badRequest('planId is required for a Custom membership plan.');
    }
    if (!startDate) {
      throw ApiError.badRequest('Start date is required.');
    }

    // 2. Resolve User ID (from JWT authenticated user or request)
    const rawUserId = req.user?.userId || req.user?.id || req.body.userId;
    let resolvedUserId = null;

    if (rawUserId && mongoose.Types.ObjectId.isValid(rawUserId)) {
      resolvedUserId = rawUserId;
    } else {
      const foundUser = await User.findOne({
        $or: [
          { email: req.user?.email || req.body.email || '' },
          { phone: req.user?.phone || req.body.phone || '' },
        ],
      });
      if (foundUser) {
        resolvedUserId = foundUser._id;
      } else {
        const anyUser = await User.findOne();
        resolvedUserId = anyUser ? anyUser._id : new mongoose.Types.ObjectId();
      }
    }

    if (resolvedUserId && mongoose.Types.ObjectId.isValid(resolvedUserId)) {
      const userDoc = await User.findById(resolvedUserId);
      if (userDoc && !userDoc.customerId) {
        userDoc.customerId = await User.generateCustomerId();
        await userDoc.save();
      }
    }

    // 3. Validate Gym
    const isObjectId = mongoose.Types.ObjectId.isValid(gymId);
    const gym = await Gym.findOne(
      isObjectId ? { $or: [{ _id: gymId }, { partnerId: gymId }] } : { partnerId: gymId }
    );
    if (!gym) {
      throw ApiError.notFound('Gym not found.');
    }

    const resolvedPlan = resolvePlanForPurchase(gym, membershipTier, planId);
    if (resolvedPlan.basePrice <= 0) {
      throw ApiError.badRequest('Selected membership plan pricing is not configured for this gym.');
    }

    // 4. Validate Trainer (if selected)
    let trainer = null;
    let trainerFee = 0;
    if (trainerId && trainerId !== 'No Personal Trainer') {
      const isTrainerObjectId = mongoose.Types.ObjectId.isValid(trainerId);
      trainer = await Employee.findOne(
        isTrainerObjectId
          ? { $or: [{ _id: trainerId }, { employeeId: trainerId }] }
          : { employeeId: trainerId }
      );
      if (!trainer) {
        throw ApiError.badRequest('Selected personal trainer does not exist.');
      }
      if (trainer.status !== 'Active') {
        throw ApiError.badRequest('Selected trainer is currently inactive.');
      }

      trainerFee = getTrainerFeeForPlan(trainer, resolvedPlan.membershipTier, resolvedPlan.paidMonths);
      if (trainerFee <= 0) {
        throw ApiError.badRequest('Selected personal trainer is not available for this membership plan tier.');
      }
    }

    // 5. Calculate Pricing & Dates (with optional Promotional Banner Offer or Gym Coupon)
    const durationDays = resolvedPlan.durationDays;
    let basePrice = resolvedPlan.basePrice;
    let discountAmount = 0;
    let appliedBannerId = null;
    let appliedCoupon = null;

    if (bannerId && mongoose.Types.ObjectId.isValid(bannerId)) {
      const banner = await Banner.findById(bannerId).lean();
      const offerRes = computeBannerDiscount({
        basePrice: resolvedPlan.basePrice,
        targetType: resolvedPlan.membershipTier,
        planId: resolvedPlan.planId,
        gymId: gym._id,
        banner,
      });
      if (offerRes.applied) {
        basePrice = offerRes.finalBasePrice;
        discountAmount = offerRes.discountAmount;
        appliedBannerId = banner._id;
      }
    }

    if (req.body?.couponCode) {
      const couponRes = await validateAndComputeCoupon({
        code: req.body.couponCode,
        gymId: gym._id,
        userId: resolvedUserId,
        targetType: 'MEMBERSHIP',
        baseAmount: resolvedPlan.basePrice,
        bannerDiscountAmount: discountAmount,
      });
      if (couponRes.applied) {
        basePrice = couponRes.finalBasePrice;
        discountAmount = couponRes.discountAmount;
        appliedCoupon = couponRes;
      }
    }

    const totalAmount = basePrice + trainerFee;

    const parsedStart = new Date(startDate);
    if (Number.isNaN(parsedStart.getTime())) {
      throw ApiError.badRequest('Invalid start date format.');
    }
    parsedStart.setHours(0, 0, 0, 0);

    const parsedEnd = new Date(parsedStart.getTime() + durationDays * 24 * 60 * 60 * 1000);

    // Contract Duration Safeguard for Temporary Trainers
    if (trainer && trainer.type === 'Temporary' && trainer.schedule?.endDate) {
      const contractEnd = new Date(trainer.schedule.endDate);
      contractEnd.setHours(23, 59, 59, 999);
      if (parsedEnd > contractEnd) {
        const contractEndFormatted = contractEnd.toISOString().split('T')[0];
        throw ApiError.badRequest(
          `Selected trainer is on a temporary contract ending on ${contractEndFormatted}. The ${durationDays}-day membership plan extends beyond their available period.`
        );
      }
    }

    const now = new Date();
    const status = parsedStart > now ? 'Upcoming' : 'Active';

    // 6. Generate sequential Membership ID
    const membershipId = await generateGymMembershipId(gym);

    const totalAmountPaise = Math.round(totalAmount * 100);
    const { applyWallet, useWallet, appliedWalletAmount } = req.body;
    const isWalletMethod = (paymentMethod || '').toLowerCase() === 'wallet';
    const isWalletRequested = Boolean(applyWallet || useWallet || isWalletMethod);

    let appliedWalletPaise = 0;
    let debitedWallet = null;

    // Gym-specific wallet payment & partial split debit handling
    if (isWalletRequested && totalAmountPaise > 0) {
      const userWallet = await Wallet.findOne({ userId: resolvedUserId, gymId: gym._id });
      const currentWalletBalancePaise = userWallet?.balancePaise || 0;

      if (isWalletMethod && currentWalletBalancePaise < totalAmountPaise) {
        const availINR = (currentWalletBalancePaise / 100).toFixed(2);
        throw ApiError.badRequest(
          `Insufficient wallet balance at ${gym.name} to cover full payment. Required: ₹${totalAmount}, Available: ₹${availINR}. Please select a secondary payment method for the remainder.`
        );
      }

      const requestedPaise = appliedWalletAmount !== undefined && appliedWalletAmount !== null
        ? Math.round(Number(appliedWalletAmount) * 100)
        : currentWalletBalancePaise;

      appliedWalletPaise = Math.min(currentWalletBalancePaise, totalAmountPaise, Math.max(0, requestedPaise));

      if (appliedWalletPaise > 0 && userWallet) {
        const newBalancePaise = userWallet.balancePaise - appliedWalletPaise;
        userWallet.balancePaise = newBalancePaise;
        const walletTxnId = `WAL_MEM_${Date.now()}_${crypto.randomInt(100, 999)}`;
        userWallet.history.push({
          transactionId: walletTxnId,
          type: 'DEBIT',
          source: 'MEMBERSHIP_PURCHASE',
          amountPaise: appliedWalletPaise,
          balanceAfterPaise: newBalancePaise,
          description: `Payment towards ${membershipTier} Membership at ${gym.name}${appliedWalletPaise < totalAmountPaise ? ' (Partial Wallet Split)' : ''}`,
          createdAt: new Date(),
        });
        await userWallet.save();
        debitedWallet = userWallet;
      }
    }

    // 7. Create Membership Record
    const membership = new Membership({
      membershipId,
      gymId: gym._id,
      gymPartnerId: gym.partnerId || '',
      userId: resolvedUserId,
      trainerId: trainer ? trainer._id : null,
      hasTrainer: Boolean(trainer),
      trainerSlot: trainer ? trainerSlot || 'General Slot' : null,
      membershipTier: resolvedPlan.membershipTier,
      planId: resolvedPlan.planId,
      planName: resolvedPlan.planName,
      paidMonths: resolvedPlan.paidMonths,
      freeMonths: resolvedPlan.freeMonths,
      durationDays,
      startDate: parsedStart,
      endDate: parsedEnd,
      pricing: {
        basePrice,
        trainerFee,
        discountAmount,
        couponCode: appliedCoupon?.couponCode || null,
        bannerId: appliedBannerId,
        totalAmount,
        currency: 'INR',
      },
      payment: {
        method: appliedWalletPaise >= totalAmountPaise ? 'Wallet' : (paymentMethod || 'UPI'),
        status: 'Completed',
        walletAmountApplied: appliedWalletPaise / 100,
        transactionId: transactionId || (debitedWallet ? debitedWallet.history[debitedWallet.history.length - 1].transactionId : `TXN${Date.now()}${Math.floor(100 + Math.random() * 900)}`),
        paidAt: new Date(),
      },
      status,
    });

    try {
      await membership.save();
    } catch (saveErr) {
      if (debitedWallet && appliedWalletPaise > 0) {
        debitedWallet.balancePaise += appliedWalletPaise;
        debitedWallet.history.pop();
        await debitedWallet.save();
      }
      throw saveErr;
    }

    if (appliedCoupon) {
      await redeemCouponAtomically({
        couponId: appliedCoupon.couponId,
        gymId: gym._id,
        userId: resolvedUserId,
        orderType: 'MEMBERSHIP',
        referenceId: membership._id,
        code: appliedCoupon.couponCode,
        discountAmount: appliedCoupon.discountAmount,
      });
    }

    const populatedMembership = await Membership.findById(membership._id)
      .populate('gymId', 'name partnerId address location images phone email')
      .populate('trainerId', 'name employeeId specialty profilePicture rating reviewsCount')
      .populate('userId', 'fullName email phone avatar profilePicture');

    return res.status(201).json(ApiResponse.created(populatedMembership, 'Membership purchased successfully.'));
  } catch (error) {
    next(error);
  }
};

/**
 * Helper to extract primary logo/image for a gym document
 */
const resolveGymLogo = (gym) => {
  if (!gym) return null;
  if (typeof gym.logo === 'string' && gym.logo.trim()) return gym.logo.trim();
  if (gym.logo?.fileData && typeof gym.logo.fileData === 'string') return gym.logo.fileData.trim();
  if (gym.logoUrl && typeof gym.logoUrl === 'string') return gym.logoUrl.trim();
  if (gym.coverPhoto?.fileData && typeof gym.coverPhoto.fileData === 'string') return gym.coverPhoto.fileData.trim();
  if (gym.coverPhotoUrl && typeof gym.coverPhotoUrl === 'string') return gym.coverPhotoUrl.trim();
  if (gym.image && typeof gym.image === 'string') return gym.image.trim();
  if (Array.isArray(gym.images) && gym.images.length > 0) return gym.images[0];
  return null;
};

/**
 * Helper to resolve plan description from gym pricing plans
 */
const resolvePlanDescription = (gym, tier) => {
  if (!gym || !tier) return 'Enjoy unlimited access to all gym facilities during your membership period.';
  const tierClean = String(tier).toLowerCase().replace(/[^a-z0-9]/g, '');

  if (Array.isArray(gym.customPricingPlans) && gym.customPricingPlans.length > 0) {
    const customMatch = gym.customPricingPlans.find((p) => {
      const pTierId = String(p.tierId || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const pName = String(p.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const pBadge = String(p.badge || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      return (
        pTierId === tierClean ||
        pName.includes(tierClean) ||
        tierClean.includes(pTierId) ||
        pBadge === tierClean
      );
    });
    if (customMatch?.description && customMatch.description.trim()) {
      return customMatch.description.trim();
    }
  }

  if (gym.pricingPlans) {
    const directMatch = gym.pricingPlans[tierClean] || gym.pricingPlans[tier];
    if (typeof directMatch === 'object' && directMatch?.description) {
      return directMatch.description.trim();
    }
  }

  return 'Enjoy unlimited access to all gym facilities during your membership period.';
};

/**
 * Get Memberships for Logged-In User
 * GET /api/v1/memberships/my
 */
export const getMyMemberships = async (req, res, next) => {
  try {
    const rawUserId = req.user?.userId || req.user?.id || req.user?._id || req.query?.userId;
    if (!rawUserId) {
      return res.status(200).json(ApiResponse.success([], 'My memberships retrieved successfully.'));
    }

    const filter = mongoose.Types.ObjectId.isValid(rawUserId)
      ? { userId: new mongoose.Types.ObjectId(rawUserId) }
      : { userId: rawUserId };

    const memberships = await Membership.find(filter)
      .populate('gymId', 'name partnerId address location logo coverPhoto image images phone email pricingPlans customPricingPlans')
      .populate('trainerId', 'name employeeId specialty profilePicture rating reviewsCount')
      .sort({ createdAt: -1 })
      .lean()
      .maxTimeMS(8000);

    const membershipIds = (memberships || []).map((m) => m._id);
    const pendingReviews = await MembershipSwitchRequest.find({
      membershipId: { $in: membershipIds },
      status: { $in: ['PENDING_GYM_APPROVAL', 'PENDING_SUPER_ADMIN_APPROVAL'] },
    })
      .select('membershipId')
      .lean();

    const pendingMembershipIdSet = new Set(
      pendingReviews
        .filter((r) => r.membershipId)
        .map((r) => r.membershipId.toString())
    );

    const now = new Date();
    const formattedMemberships = (memberships || []).map((m) => {
      const logoUrl = resolveGymLogo(m.gymId);
      const planDesc = resolvePlanDescription(m.gymId, m.membershipTier);
      const isNonStandardStatus = ['Cancelled', 'Switched', 'PendingDowngrade', 'Terminated', 'Completed'].includes(m.status);
      const isFuture = m.startDate && new Date(m.startDate) > now;
      const isPast = m.endDate && new Date(m.endDate) < now;
      const isUnderReview = pendingMembershipIdSet.has(m._id?.toString());

      let currentStatus = m.status;
      if (!isNonStandardStatus) {
        if (isFuture) {
          currentStatus = 'Upcoming';
        } else if (isPast) {
          currentStatus = 'Expired';
        } else {
          currentStatus = 'Active';
        }
      }

      const isStrictlyActive = currentStatus === 'Active' && !isFuture && !isPast && !isUnderReview;

      let otp = null;
      if (isStrictlyActive) {
        otp = m.entryOtp;
        if (!otp && m._id) {
          otp = crypto.randomInt(100000, 1000000).toString();
          Membership.updateOne({ _id: m._id }, { status: 'Active', entryOtp: otp }).catch(() => {});
        } else if (m.status !== 'Active' && m._id) {
          Membership.updateOne({ _id: m._id }, { status: 'Active' }).catch(() => {});
        }
      } else if (m.entryOtp && m._id) {
        Membership.updateOne({ _id: m._id }, { status: currentStatus, entryOtp: null }).catch(() => {});
      } else if (m.status !== currentStatus && m._id && !isNonStandardStatus) {
        Membership.updateOne({ _id: m._id }, { status: currentStatus }).catch(() => {});
      }

      return {
        ...m,
        status: currentStatus,
        isUnderReview,
        entryOtp: isUnderReview ? null : otp,
        gymLogo: logoUrl,
        gymImageUrl: logoUrl || (m.gymId?.images?.[0] || null),
        planDescription: planDesc,
      };
    });

    return res.status(200).json(ApiResponse.success(formattedMemberships, 'My memberships retrieved successfully.'));
  } catch (error) {
    console.warn('[GET MY MEMBERSHIPS ERROR]:', error.message);
    return res.status(200).json(ApiResponse.success([], 'My memberships retrieved successfully.'));
  }
};

/**
 * Get Single Membership Details
 * GET /api/v1/memberships/:id
 */
export const getMembershipById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const isObjectId = mongoose.Types.ObjectId.isValid(id);

    const query = isObjectId ? { $or: [{ _id: id }, { membershipId: id }] } : { membershipId: id };
    const membership = await Membership.findOne(query)
      .populate('gymId', 'name partnerId address location logo coverPhoto image images phone email pricingPlans customPricingPlans')
      .populate('trainerId', 'name employeeId specialty profilePicture rating reviewsCount')
      .populate('userId', 'fullName email phone avatar profilePicture customerProfile')
      .lean();

    if (!membership) {
      throw ApiError.notFound('Membership not found.');
    }

    const pendingReview = await MembershipSwitchRequest.findOne({
      membershipId: membership._id,
      status: { $in: ['PENDING_GYM_APPROVAL', 'PENDING_SUPER_ADMIN_APPROVAL'] },
    }).lean();

    const isUnderReview = Boolean(pendingReview);

    const now = new Date();
    const isNonStandardStatus = ['Cancelled', 'Switched', 'PendingDowngrade', 'Terminated', 'Completed'].includes(membership.status);
    const isFuture = membership.startDate && new Date(membership.startDate) > now;
    const isPast = membership.endDate && new Date(membership.endDate) < now;

    let currentStatus = membership.status;
    if (!isNonStandardStatus) {
      if (isFuture) {
        currentStatus = 'Upcoming';
      } else if (isPast) {
        currentStatus = 'Expired';
      } else {
        currentStatus = 'Active';
      }
    }

    const isStrictlyActive = currentStatus === 'Active' && !isFuture && !isPast && !isUnderReview;

    let otp = null;
    if (isStrictlyActive) {
      otp = membership.entryOtp;
      if (!otp && membership._id) {
        otp = crypto.randomInt(100000, 1000000).toString();
        Membership.updateOne({ _id: membership._id }, { status: 'Active', entryOtp: otp }).catch(() => {});
      } else if (membership.status !== 'Active' && membership._id) {
        Membership.updateOne({ _id: membership._id }, { status: 'Active' }).catch(() => {});
      }
    } else if (membership.entryOtp && membership._id) {
      Membership.updateOne({ _id: membership._id }, { status: currentStatus, entryOtp: null }).catch(() => {});
    } else if (membership.status !== currentStatus && membership._id && !isNonStandardStatus) {
      Membership.updateOne({ _id: membership._id }, { status: currentStatus }).catch(() => {});
    }

    const logoUrl = resolveGymLogo(membership.gymId);
    const planDesc = resolvePlanDescription(membership.gymId, membership.membershipTier);
    const formatted = {
      ...membership,
      status: currentStatus,
      isUnderReview,
      entryOtp: isUnderReview ? null : otp,
      gymLogo: logoUrl,
      gymImageUrl: logoUrl || (membership.gymId?.images?.[0] || null),
      planDescription: planDesc,
    };

    return res.status(200).json(ApiResponse.success(formatted, 'Membership details retrieved successfully.'));
  } catch (error) {
    next(error);
  }
};

/**
 * Get Memberships for a Gym (Gym Owner Portal & Gym Owner Mobile App)
 * GET /api/v1/memberships/gym/:gymId
 */
export const getGymMemberships = async (req, res, next) => {
  try {
    const { gymId } = req.params;
    const { status, tier, search, source, startDate, endDate, page = 1, limit = 50 } = req.query;

    const isObjectId = mongoose.Types.ObjectId.isValid(gymId);
    const gym = await Gym.findOne(
      isObjectId ? { $or: [{ _id: gymId }, { partnerId: gymId }] } : { partnerId: gymId }
    );

    if (!gym) {
      throw ApiError.notFound('Gym not found.');
    }

    // Build filter
    const andConditions = [{ gymId: gym._id }];
    if (status && status !== 'All' && status !== 'ALL') {
      if (status === 'Expiring Soon') {
        const now = new Date();
        const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
        andConditions.push({
          $or: [
            { status: 'Expiring Soon' },
            { status: 'Active', endDate: { $gte: now, $lte: in30Days } },
          ],
        });
      } else {
        andConditions.push({ status });
      }
    }
    if (tier && tier !== 'All' && tier !== 'ALL') {
      andConditions.push({ membershipTier: tier });
    }
    if (source && source !== 'All' && source !== 'ALL') {
      andConditions.push({ source: source.toUpperCase() });
    }
    if (startDate || endDate) {
      const createdAtRange = {};
      if (startDate) createdAtRange.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        createdAtRange.$lte = end;
      }
      andConditions.push({ createdAt: createdAtRange });
    }
    const searchTerm = getSearchTerm(req.query);
    if (searchTerm) {
      const escaped = escapeRegex(searchTerm);
      const searchRegex = new RegExp(escaped, 'i');
      const matchingUsers = await User.find({
        $or: [
          { fullName: searchRegex },
          { phone: searchRegex },
          { email: searchRegex },
          { customerId: searchRegex },
        ],
      }).select('_id');
      const userIds = matchingUsers.map((u) => u._id);

      andConditions.push({
        $or: [
          { membershipId: searchRegex },
          { 'walkInDetails.bookedByName': searchRegex },
          { userId: { $in: userIds } },
        ],
      });
    }
    const filter = andConditions.length === 1 ? andConditions[0] : { $and: andConditions };

    const skip = (Number(page) - 1) * Number(limit);
    const total = await Membership.countDocuments(filter);

    const memberships = await Membership.find(filter)
      .populate('userId', 'fullName email phone avatar profilePicture')
      .populate('trainerId', 'name employeeId specialty profilePicture')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .lean();

    const refIds = memberships.map((m) => m._id);
    const memberUserIds = memberships
      .map((m) => m.userId?._id || m.userId)
      .filter(Boolean);
    const payIds = memberships
      .map((m) => m.payment?.transactionId)
      .filter((id) => id && String(id).startsWith('pay_'));

    const attendanceRecords = refIds.length
      ? await Attendance.find({
          gymId: gym._id,
          $or: [
            { membershipId: { $in: refIds } },
            ...(memberUserIds.length ? [{ userId: { $in: memberUserIds }, membershipId: null }] : []),
          ],
        })
          .sort({ checkInTime: -1 })
          .select('membershipId userId area method checkInTime')
          .lean()
      : [];

    const attendanceByMembershipId = new Map();
    const attendanceByUserId = new Map();
    for (const att of attendanceRecords) {
      if (att.membershipId) {
        const key = String(att.membershipId);
        if (!attendanceByMembershipId.has(key)) attendanceByMembershipId.set(key, []);
        attendanceByMembershipId.get(key).push(att);
      } else if (att.userId) {
        const key = String(att.userId);
        if (!attendanceByUserId.has(key)) attendanceByUserId.set(key, []);
        attendanceByUserId.get(key).push(att);
      }
    }

    const refundByRefId = new Map();
    const refundByPayId = new Map();
    const activeCancelByMembershipId = new Map();
    if (refIds.length > 0) {
      const activeCancels = await MembershipCancellation.find({
        membershipId: { $in: refIds },
        status: { $in: ['PENDING_GYM_APPROVAL', 'PENDING_MEMBER_APPROVAL'] },
      })
        .select('membershipId status requestId')
        .lean();
      for (const c of activeCancels) {
        activeCancelByMembershipId.set(String(c.membershipId), c);
      }
    }
    if (refIds.length > 0 || payIds.length > 0) {
      const orClauses = [];
      if (refIds.length > 0) orClauses.push({ referenceId: { $in: refIds } });
      if (payIds.length > 0) orClauses.push({ paymentId: { $in: payIds } });

      const refundedTxns = await PaymentTransaction.find({
        $or: orClauses,
        'refunds.0': { $exists: true },
      })
        .select('referenceId paymentId refunds')
        .lean();

      for (const ptx of refundedTxns) {
        const refundedPaise = (ptx.refunds || [])
          .filter((r) => r.status !== 'FAILED')
          .reduce((sum, r) => sum + (Number(r.amountPaise) || 0), 0);
        if (refundedPaise <= 0) continue;
        const amt = Number((refundedPaise / 100).toFixed(2));
        if (ptx.referenceId) refundByRefId.set(String(ptx.referenceId), amt);
        if (ptx.paymentId) refundByPayId.set(String(ptx.paymentId), amt);
      }
    }

    const enrichedMemberships = await Promise.all(
      memberships.map(async (m) => {
        const ptxAmt =
          refundByRefId.get(String(m._id)) ||
          (m.payment?.transactionId ? refundByPayId.get(String(m.payment.transactionId)) : 0) ||
          0;
        const switchAmt =
          m.switchMetadata?.leftoverActionTaken === 'REFUNDED' && Number(m.switchMetadata?.leftoverCreditPaise || 0) > 0
            ? Number((Number(m.switchMetadata.leftoverCreditPaise) / 100).toFixed(2))
            : 0;
        const cancelAmt =
          (m.payment?.status === 'Refunded' || ['APPROVED', 'REFUNDED'].includes(m.cancellation?.status)) &&
          Number(m.cancellation?.refundAmount || 0) > 0
            ? Number(m.cancellation.refundAmount)
            : 0;
        const refundedAmount = ptxAmt > 0 ? ptxAmt : Math.max(switchAmt, cancelAmt);

        let paymentObj = m.payment;
        if (
          (m.payment?.method === 'Razorpay' || m.payment?.method === 'Online') &&
          typeof m.payment?.transactionId === 'string' &&
          m.payment.transactionId.startsWith('pay_')
        ) {
          const resolved = await fetchRazorpayPaymentMethod(m.payment.transactionId);
          if (resolved && resolved !== 'Razorpay') {
            paymentObj = { ...m.payment, method: resolved };
            Membership.updateOne({ _id: m._id }, { $set: { 'payment.method': resolved } }).catch(() => {});
          }
        }

        const memAtt =
          attendanceByMembershipId.get(String(m._id)) ||
          (m.userId?._id || m.userId ? attendanceByUserId.get(String(m.userId?._id || m.userId)) : null) ||
          [];
        const uniqueDays = new Set(
          memAtt
            .filter((a) => a.checkInTime)
            .map((a) => new Date(a.checkInTime).toISOString().slice(0, 10))
        ).size;

        const pendingCancel = activeCancelByMembershipId.get(String(m._id)) || null;

        return {
          ...m,
          payment: paymentObj,
          refundedAmount: Number(refundedAmount.toFixed(2)),
          attendedSessionsCount: memAtt.length,
          pendingCancellation: pendingCancel
            ? { requestId: pendingCancel.requestId, status: pendingCancel.status }
            : null,
          cancellationNegotiationStatus: pendingCancel?.status || null,
          streak: uniqueDays > 0 ? `${uniqueDays} Day${uniqueDays === 1 ? '' : 's'}` : '0 Days',
          attendanceHistory: memAtt.slice(0, 5).map((a) => ({
            area: a.area || 'General Workout',
            method: a.method || 'Manual',
            attendedAt: a.checkInTime,
          })),
        };
      })
    );

    const now = new Date();
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const [totalMembers, activeMembers, expiringThisMonth, expiredMembers, cancelledMembers] = await Promise.all([
      Membership.countDocuments({ gymId: gym._id }),
      Membership.countDocuments({ gymId: gym._id, status: 'Active' }),
      Membership.countDocuments({
        gymId: gym._id,
        $or: [
          { status: 'Expiring Soon' },
          {
            status: 'Active',
            endDate: { $gte: now, $lte: in30Days },
          },
        ],
      }),
      Membership.countDocuments({ gymId: gym._id, status: 'Expired' }),
      Membership.countDocuments({ gymId: gym._id, status: 'Cancelled' }),
    ]);

    return res.status(200).json(ApiResponse.success({
      memberships: enrichedMemberships,
      total,
      summary: {
        total: totalMembers,
        active: activeMembers,
        expiringSoon: expiringThisMonth,
        expired: expiredMembers,
        cancelled: cancelledMembers,
      },
      page: Number(page),
      limit: Number(limit),
      totalPages: Math.ceil(total / Number(limit)) || 1,
    }, 'Gym memberships retrieved successfully.'));
  } catch (error) {
    next(error);
  }
};

/**
 * Create Walk-in Membership at the Gym Counter (Desk POS)
 * POST /api/v1/memberships/gym/:gymId/walk-in
 */
export const createWalkInMembership = async (req, res, next) => {
  try {
    const { gymId } = req.params;
    const {
      name,
      customerName,
      phone,
      email,
      tier = 'Monthly',
      trainerId = null,
      trainerSlot = null,
      startDate,
      endDate,
      price,
      amount,
      trainerFee = 0,
      paymentMethod = 'Cash',
      paymentStatus = 'Completed',
      notes = '',
    } = req.body;

    if (!phone) {
      throw ApiError.badRequest('Customer phone number is required for walk-in membership.');
    }

    const targetName = name || customerName || 'Walk-in Member';

    const isObjectId = mongoose.Types.ObjectId.isValid(gymId);
    const gym = await Gym.findOne(
      isObjectId ? { $or: [{ _id: gymId }, { partnerId: gymId }] } : { partnerId: gymId }
    );
    if (!gym) {
      throw ApiError.notFound('Gym not found.');
    }

    // Find or create User by phone
    const user = await findOrCreateWalkInCustomer({ fullName: targetName, phone, email });

    // Clean tier & duration
    let cleanTier = 'Monthly';
    let durationDays = 30;
    const tierLower = String(tier).toLowerCase();
    if (tierLower.includes('annual') || tierLower.includes('year')) {
      cleanTier = 'Annual';
      durationDays = 365;
    } else if (tierLower.includes('half')) {
      cleanTier = 'Half Yearly';
      durationDays = 180;
    } else if (tierLower.includes('quarter')) {
      cleanTier = 'Quarterly';
      durationDays = 90;
    }

    const start = startDate ? new Date(startDate) : new Date();
    const end = endDate ? new Date(endDate) : new Date(start.getTime() + durationDays * 24 * 60 * 60 * 1000);

    const basePrice = Math.max(0, Number(price || amount) || 0);
    const tFee = Math.max(0, Number(trainerFee) || 0);
    const totalAmount = basePrice + tFee;

    // Generate scoped membership ID: MEM00{counter}
    const membershipId = await generateGymMembershipId(gym);

    // Generate entry OTP
    const entryOtp = Math.floor(100000 + Math.random() * 900000).toString();

    const normalizePayment = (method) => {
      if (!method) return 'Cash';
      const s = String(method).toLowerCase();
      if (s.includes('card') || s === 'pos' || s === 'online') return 'Card';
      if (s.includes('upi') || s === 'gpay') return 'UPI';
      if (s.includes('cash') || s === 'cod') return 'Cash';
      if (s.includes('wallet')) return 'Wallet';
      if (s.includes('net') || s.includes('bank')) return 'Net Banking';
      return method;
    };

    const membership = await Membership.create({
      membershipId,
      gymId: gym._id,
      gymPartnerId: gym.partnerId,
      userId: user._id,
      trainerId: trainerId && mongoose.Types.ObjectId.isValid(trainerId) ? trainerId : null,
      hasTrainer: Boolean(trainerId),
      trainerSlot: trainerSlot || null,
      membershipTier: cleanTier,
      durationDays,
      startDate: start,
      endDate: end,
      pricing: {
        basePrice,
        trainerFee: tFee,
        totalAmount,
        currency: 'INR',
      },
      payment: {
        method: normalizePayment(paymentMethod),
        status: paymentStatus || 'Completed',
        transactionId: `WALK-MEM-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`,
        walletAmountApplied: 0,
        paidAt: new Date(),
      },
      status: 'Active',
      source: 'WALK_IN',
      walkInDetails: {
        bookedBy: req.user?._id || null,
        bookedByName: req.user?.fullName || req.user?.name || 'Front Desk Staff',
        notes: notes || '',
      },
      entryOtp,
    });

    const populated = await Membership.findById(membership._id)
      .populate('userId', 'fullName name email phone avatar customerId')
      .populate('trainerId', 'name specialty avatar')
      .lean();

    return res.status(201).json(
      ApiResponse.success(
        sanitizeDocument(populated),
        'Walk-in membership created and activated successfully.'
      )
    );
  } catch (error) {
    next(error);
  }
};

/**
 * Super Admin: Get All Gym Memberships Across Entire Platform
 * GET /api/v1/admin/memberships
 */
export const getAdminAllGymMemberships = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = '',
      gymId = 'All',
      status = 'All',
      tier = 'All',
      type = 'all',
    } = req.query;

    const now = new Date();
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const andConditions = [];

    // 1. Gym Filter
    if (gymId && gymId !== 'All' && gymId !== 'ALL') {
      if (mongoose.Types.ObjectId.isValid(gymId)) {
        andConditions.push({ gymId: new mongoose.Types.ObjectId(gymId) });
      } else {
        const foundGym = await Gym.findOne({ partnerId: gymId });
        if (foundGym) {
          andConditions.push({ gymId: foundGym._id });
        } else {
          andConditions.push({ gymId: null });
        }
      }
    }

    // 2. Status Filter
    if (status && status !== 'All' && status !== 'ALL') {
      if (status === 'Expiring Soon') {
        andConditions.push({
          $or: [
            { status: 'Expiring Soon' },
            { status: 'Active', endDate: { $gte: now, $lte: in30Days } },
          ],
        });
      } else if (status === 'Expired') {
        andConditions.push({
          $or: [
            { status: 'Expired' },
            { status: { $in: ['Active', 'Expiring Soon'] }, endDate: { $lt: now } },
          ],
        });
      } else if (status.includes(',')) {
        const statuses = status.split(',').map((s) => s.trim()).filter(Boolean);
        if (statuses.length > 0) {
          andConditions.push({ status: { $in: statuses } });
        }
      } else {
        andConditions.push({ status });
      }
    }

    // 3. Tier Filter
    if (tier && tier !== 'All' && tier !== 'ALL') {
      const normalizedTier = tier.replace(/-/g, ' ');
      andConditions.push({
        membershipTier: { $regex: new RegExp(`^${escapeRegex(normalizedTier)}`, 'i') },
      });
    }

    // 4. Booking Type / Source
    if (type && type !== 'all') {
      if (type === 'app') {
        andConditions.push({
          $or: [{ purchaseType: 'APP' }, { purchaseType: { $exists: false } }, { isWalkIn: false }],
        });
      } else if (type === 'walkin') {
        andConditions.push({
          $or: [{ purchaseType: 'WALK_IN' }, { isWalkIn: true }],
        });
      }
    }

    // 5. Date Range Filter
    if (req.query.startDate && req.query.endDate) {
      const s = new Date(req.query.startDate);
      const e = new Date(req.query.endDate);
      if (!isNaN(s.getTime()) && !isNaN(e.getTime())) {
        s.setHours(0, 0, 0, 0);
        e.setHours(23, 59, 59, 999);
        andConditions.push({ createdAt: { $gte: s, $lte: e } });
      }
    }

    const filter = andConditions.length > 0 ? { $and: andConditions } : {};

    const isFetchAll = req.query.export === 'true' || limit === 'all' || limit === '0' || Number(limit) === 0;
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = isFetchAll ? 0 : Math.max(1, Math.min(100, Number(limit) || 10));
    const skip = limitNum > 0 ? (pageNum - 1) * limitNum : 0;

    const searchQuery = String(search || '').trim();
    const searchTokens = tokenizeAndNormalize(searchQuery);
    const didYouMean = searchTokens.length > 0 ? getDidYouMeanSuggestion(searchQuery) : null;

    let total = 0;
    let memberships = [];

    if (searchTokens.length > 0) {
      const candidates = await Membership.find(filter)
        .populate('userId', 'fullName email phone avatar profilePicture customerId')
        .populate('gymId', 'name partnerId address location area city logo phone email')
        .populate('trainerId', 'name employeeId specialty profilePicture')
        .sort({ createdAt: -1 })
        .lean();

      const scored = candidates
        .map((m) => {
          const u = m.userId || {};
          const g = m.gymId || {};
          const idWords = Array.from(
            new Set([
              ...tokenizeAndNormalize(m.membershipId || ''),
              ...tokenizeAndNormalize(g.partnerId || ''),
              ...tokenizeAndNormalize(u.customerId || ''),
              String(m.membershipId || '').toLowerCase(),
              String(g.partnerId || '').toLowerCase(),
            ])
          ).filter(Boolean);

          const textWords = [
            ...tokenizeAndNormalize(u.fullName || ''),
            ...tokenizeAndNormalize(u.phone || ''),
            ...tokenizeAndNormalize(u.email || ''),
            ...tokenizeAndNormalize(g.name || ''),
            ...tokenizeAndNormalize(g.area || ''),
            ...tokenizeAndNormalize(g.city || ''),
            ...tokenizeAndNormalize(m.membershipTier || ''),
            ...tokenizeAndNormalize(m.status || ''),
          ];

          let score = 0;
          let matchedTokens = 0;

          for (const token of searchTokens) {
            let bestTokenScore = 0;
            for (const w of idWords) {
              if (w === token) bestTokenScore = Math.max(bestTokenScore, 100);
              else if (w.startsWith(token)) bestTokenScore = Math.max(bestTokenScore, 80);
              else if (w.includes(token)) bestTokenScore = Math.max(bestTokenScore, 60);
              else {
                const fuzzy = isFuzzyMatch(token, w);
                if (fuzzy.matched) bestTokenScore = Math.max(bestTokenScore, Math.round(fuzzy.ratio * 55));
              }
            }
            for (const w of textWords) {
              if (w === token) bestTokenScore = Math.max(bestTokenScore, 85);
              else if (w.startsWith(token)) bestTokenScore = Math.max(bestTokenScore, 65);
              else if (w.includes(token)) bestTokenScore = Math.max(bestTokenScore, 45);
              else {
                const fuzzy = isFuzzyMatch(token, w);
                if (fuzzy.matched) bestTokenScore = Math.max(bestTokenScore, Math.round(fuzzy.ratio * 40));
              }
            }
            if (bestTokenScore > 0) {
              matchedTokens += 1;
              score += bestTokenScore;
            }
          }

          if (matchedTokens === 0) return null;
          const coverageBonus = matchedTokens === searchTokens.length ? 30 : 0;
          return { item: m, relevanceScore: score + coverageBonus };
        })
        .filter(Boolean)
        .sort((a, b) => b.relevanceScore - a.relevanceScore)
        .map((entry) => entry.item);

      total = scored.length;
      memberships = isFetchAll ? scored : scored.slice(skip, skip + limitNum);
    } else {
      total = await Membership.countDocuments(filter);
      memberships = await Membership.find(filter)
        .populate('userId', 'fullName email phone avatar profilePicture customerId')
        .populate('gymId', 'name partnerId address location area city logo phone email')
        .populate('trainerId', 'name employeeId specialty profilePicture')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean();
    }

    const [totalCount, activeCount, expiringSoonCount, expiredCount, switchedCount, cancelledCount] = await Promise.all([
      Membership.countDocuments(),
      Membership.countDocuments({ status: 'Active' }),
      Membership.countDocuments({
        $or: [
          { status: 'Expiring Soon' },
          { status: 'Active', endDate: { $gte: now, $lte: in30Days } },
        ],
      }),
      Membership.countDocuments({ status: 'Expired' }),
      Membership.countDocuments({ status: 'Switched' }),
      Membership.countDocuments({ status: 'Cancelled' }),
    ]);

    return res.status(200).json(
      ApiResponse.success(
        {
          memberships,
          total,
          summary: {
            total: totalCount,
            active: activeCount,
            expiringSoon: expiringSoonCount,
            expired: expiredCount,
            switched: switchedCount,
            cancelled: cancelledCount,
          },
          page: pageNum,
          limit: limitNum || total,
          totalPages: limitNum > 0 ? Math.ceil(total / limitNum) || 1 : 1,
          didYouMean,
        },
        'All gym memberships retrieved successfully for Super Admin.'
      )
    );
  } catch (error) {
    next(error);
  }
};

/**
 * Super Admin: Get single membership pass details + attendance logs
 * GET /api/v1/admin/memberships/:id
 */
export const getAdminMembershipDetails = async (req, res, next) => {
  try {
    const { id } = req.params;
    const query = mongoose.Types.ObjectId.isValid(id)
      ? { $or: [{ _id: id }, { membershipId: id }] }
      : { membershipId: id };

    const membership = await Membership.findOne(query)
      .populate('userId', 'fullName email phone avatar profilePicture customerId gender dateOfBirth')
      .populate('gymId', 'name partnerId address location area city logo phone email')
      .populate('trainerId', 'name employeeId specialty profilePicture')
      .lean();

    if (!membership) {
      throw new ApiError(404, `Membership not found with ID ${id}`);
    }

    const attendance = await Attendance.find({ membershipId: membership._id })
      .sort({ checkInTime: -1 })
      .lean();

    const completedCheckIns = attendance.filter((a) => a.status === 'Completed').length;
    const activeCheckIns = attendance.filter((a) => a.status === 'Checked-In').length;

    return res.status(200).json(
      ApiResponse.success(
        {
          membership,
          attendance,
          attendanceStats: {
            totalCheckIns: attendance.length,
            completedCheckIns,
            activeCheckIns,
            lastCheckInAt: attendance[0]?.checkInTime || null,
          },
        },
        'Membership pass and attendance details retrieved successfully.'
      )
    );
  } catch (error) {
    next(error);
  }
};

/**
 * Cancel Membership
 * PATCH /api/v1/memberships/:id/cancel
 */
const isWalkInMembership = (membership) => {
  if (!membership) return false;
  if (membership.source === 'APP') return false;
  if (membership.source === 'WALK_IN') return true;
  return Boolean(
    membership.walkInDetails?.bookedBy ||
    (membership.walkInDetails?.bookedByName && String(membership.walkInDetails.bookedByName).trim() !== '')
  );
};

export const cancelMembership = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      reason = 'Cancelled by gym owner',
      refundAmount,
      deductionAmount,
      notes = '',
    } = req.body || {};

    const isObjectId = mongoose.Types.ObjectId.isValid(id);
    const query = isObjectId ? { $or: [{ _id: id }, { membershipId: id }] } : { membershipId: id };

    const membership = await Membership.findOne(query);
    if (!membership) {
      throw ApiError.notFound('Membership not found.');
    }

    if (membership.status === 'Cancelled') {
      throw ApiError.badRequest('Membership is already cancelled.');
    }

    const isSuperAdmin = req.user?.role === USER_ROLES.SUPER_ADMIN;
    const isGymOwner = req.user?.role === USER_ROLES.GYM_OWNER && !req.user?.isManager;
    let isManagerWithoutApproval = false;
    if (!isSuperAdmin && !isGymOwner) {
      const callerEmployee = await Employee.findOne({
        $or: [{ phone: req.user?.phone }, { email: req.user?.email }, { userId: req.user?._id }],
        gymId: membership.gymId,
      });
      if (callerEmployee?.managerPermissions?.requireCancellationApproval === false) {
        isManagerWithoutApproval = true;
      }
    }
    if (!isSuperAdmin && !isGymOwner && !isManagerWithoutApproval) {
      throw ApiError.forbidden('Manager cannot cancel a membership without Gym Owner approval.');
    }

    // SSOT: Direct cancellation for WALK_IN members or PRE-ACTIVATION UPCOMING members
    const isWalkIn = isWalkInMembership(membership);
    const now = new Date();
    const isUpcoming = membership.status === 'Upcoming' || (membership.startDate && new Date(membership.startDate) > now);

    if (isWalkIn || isUpcoming) {
      const totalPaid = Number(membership.pricing?.totalAmount || 0);
      let calculatedRefund = totalPaid;
      if (isWalkIn && !isUpcoming) {
        if (refundAmount !== undefined && refundAmount !== null && refundAmount !== '') {
          calculatedRefund = Math.max(0, Number(refundAmount) || 0);
        } else if (deductionAmount !== undefined && deductionAmount !== null && deductionAmount !== '') {
          calculatedRefund = Math.max(0, totalPaid - (Number(deductionAmount) || 0));
        }
      }

      if (isUpcoming && totalPaid > 0 && membership.source !== 'WALK_IN') {
        await refundPaymentForReference({
          referenceId: membership._id,
          fallbackPaymentId: membership.payment?.razorpayPaymentId || membership.payment?.transactionId,
          amountPaise: Math.round(Number(totalPaid) * 100),
          reason: reason || 'Pre-activation membership cancellation',
          initiatedBy: String(req.user?._id || 'SYSTEM'),
        });
      }

      membership.status = 'Cancelled';
      membership.cancellation = {
        cancelledAt: now,
        reason: String(reason || (isUpcoming ? 'Cancelled before pass activation' : 'Cancelled by gym owner')).trim(),
        refundAmount: calculatedRefund,
        notes: String(notes || (isUpcoming ? 'Pre-activation 100% full refund' : '')).trim(),
        cancelledBy: req.user?._id || req.user?.userId || null,
        cancelledByName: req.user?.fullName || req.user?.name || (isUpcoming ? 'Member' : 'Gym Admin'),
      };
      await membership.save();

      // If upcoming membership, record completed negotiation for reporting and wallet refund if applicable
      if (isUpcoming) {
        if (membership.userId && membership.gymId) {
          const walletAppliedPaise = Math.round(Number(membership.payment?.walletAmountApplied || 0) * 100);
          if (walletAppliedPaise > 0) {
            const userWallet = await Wallet.findOne({ userId: membership.userId, gymId: membership.gymId });
            if (userWallet) {
              userWallet.balancePaise += walletAppliedPaise;
              userWallet.history.push({
                amountPaise: walletAppliedPaise,
                type: 'CREDIT',
                description: `Wallet refund for pre-activation cancelled membership (${membership.membershipTier})`,
                transactionId: `REF_${Date.now()}`,
                createdAt: now,
              });
              await userWallet.save();
            }
          }
        }

        await MembershipCancellation.create({
          requestId: createCancellationRequestId(),
          membershipId: membership._id,
          gymId: membership.gymId,
          userId: membership.userId,
          reason: membership.cancellation.reason,
          originalAmount: totalPaid,
          maximumRefundAmount: totalPaid,
          currentOffer: {
            round: 1,
            deductionAmount: 0,
            refundAmount: totalPaid,
            message: 'Pre-activation cancellation: 100% full refund approved.',
            offeredAt: now,
            offeredBy: 'SYSTEM',
          },
          status: 'COMPLETED',
          approvedRefundAmount: totalPaid,
          completedAt: now,
        });
      }

      const populated = await Membership.findById(membership._id)
        .populate('userId', 'fullName name email phone avatar customerId')
        .populate('trainerId', 'name specialty avatar')
        .lean();

      return res.status(200).json(
        ApiResponse.success(
          sanitizeDocument(populated),
          isUpcoming
            ? 'Membership cancelled before pass activation with 100% full refund.'
            : 'Walk-in membership cancelled successfully and refund quote recorded.'
        )
      );
    }

    // App members go through standard cancellation negotiation
    return requestCancellationNegotiation(
      { ...req, params: { id }, body: { reason, refundAmount, deductionAmount, notes } },
      res,
      next
    );
  } catch (error) {
    next(error);
  }
};

export const requestCancellationNegotiation = async (req, res, next) => {
  try {
    const { id } = req.params;
    const reason = String(req.body?.reason || 'Cancelled by member').trim();
    const isObjId = mongoose.Types.ObjectId.isValid(id);
    const membershipQuery = isObjId
      ? { _id: id }
      : { membershipId: id, ...(req.user?._id ? { userId: req.user._id } : {}) };
    const membership = await Membership.findOne(membershipQuery);
    if (!membership) throw ApiError.notFound('Membership not found.');
    if (membership.status === 'Cancelled') {
      throw ApiError.badRequest('Membership is already cancelled.');
    }

    const isSuperAdmin = req.user?.role === USER_ROLES.SUPER_ADMIN;
    const isGymOwner = req.user?.role === USER_ROLES.GYM_OWNER && !req.user?.isManager;
    let isManagerWithoutApproval = false;
    if (!isSuperAdmin && !isGymOwner) {
      const callerEmployee = await Employee.findOne({
        $or: [{ phone: req.user?.phone }, { email: req.user?.email }, { userId: req.user?._id }],
        gymId: membership.gymId,
      });
      if (callerEmployee?.managerPermissions?.requireCancellationApproval === false) {
        isManagerWithoutApproval = true;
      }
    }
    if (!isSuperAdmin && !isGymOwner && !isManagerWithoutApproval) {
      throw ApiError.forbidden('Manager cannot cancel a membership without Gym Owner approval.');
    }

    // SSOT: If this is a walk-in member, cancel directly without creating a negotiation waiting for user approval
    const isWalkIn = isWalkInMembership(membership);
    if (isWalkIn) {
      const totalPaid = Number(membership.pricing?.totalAmount || 0);
      const refundAmount = req.body?.refundAmount !== undefined
        ? Math.max(0, Number(req.body.refundAmount) || 0)
        : (req.body?.deductionAmount !== undefined
            ? Math.max(0, totalPaid - (Number(req.body.deductionAmount) || 0))
            : totalPaid);

      membership.status = 'Cancelled';
      membership.cancellation = {
        cancelledAt: new Date(),
        reason,
        refundAmount,
        notes: String(req.body?.notes || '').trim(),
        cancelledBy: req.user?._id || req.user?.userId || null,
        cancelledByName: req.user?.fullName || req.user?.name || 'Gym Admin',
      };
      await membership.save();

      const populated = await Membership.findById(membership._id)
        .populate('userId', 'fullName name email phone avatar customerId')
        .populate('trainerId', 'name specialty avatar')
        .lean();

      return res.status(200).json(
        ApiResponse.success(
          sanitizeDocument(populated),
          'Walk-in membership cancelled directly without negotiation.'
        )
      );
    }

    // SSOT: If the pass has not activated yet (status is Upcoming or startDate is in the future), cancel directly with 100% full refund
    const now = new Date();
    const isUpcoming = membership.status === 'Upcoming' || (membership.startDate && new Date(membership.startDate) > now);

    if (isUpcoming) {
      const totalPaid = Number(membership.pricing?.totalAmount || 0);

      if (isUpcoming && totalPaid > 0 && membership.source !== 'WALK_IN') {
        await refundPaymentForReference({
          referenceId: membership._id,
          fallbackPaymentId: membership.payment?.razorpayPaymentId || membership.payment?.transactionId,
          amountPaise: Math.round(Number(totalPaid) * 100),
          reason: reason || 'Pre-activation membership cancellation',
          initiatedBy: String(req.user?._id || 'SYSTEM'),
        });
      }

      membership.status = 'Cancelled';
      membership.cancellation = {
        cancelledAt: now,
        reason,
        refundAmount: totalPaid,
        notes: String(req.body?.notes || 'Cancelled before pass activation (100% Full Refund)').trim(),
        cancelledBy: req.user?._id || req.user?.userId || null,
        cancelledByName: req.user?.fullName || req.user?.name || 'Member',
      };
      await membership.save();

      // If user paid partially or fully with wallet, refund wallet balance immediately
      if (membership.userId && membership.gymId) {
        const walletAppliedPaise = Math.round(Number(membership.payment?.walletAmountApplied || 0) * 100);
        if (walletAppliedPaise > 0) {
          const userWallet = await Wallet.findOne({ userId: membership.userId, gymId: membership.gymId });
          if (userWallet) {
            userWallet.balancePaise += walletAppliedPaise;
            userWallet.history.push({
              amountPaise: walletAppliedPaise,
              type: 'CREDIT',
              description: `Wallet refund for pre-activation cancelled membership (${membership.membershipTier})`,
              transactionId: `REF_${Date.now()}`,
              createdAt: now,
            });
            await userWallet.save();
          }
        }
      }

      // Record COMPLETED negotiation for audit, gym owner dashboard, and user tracking
      const negotiation = await MembershipCancellation.create({
        requestId: createCancellationRequestId(),
        membershipId: membership._id,
        gymId: membership.gymId,
        userId: membership.userId,
        reason,
        originalAmount: totalPaid,
        maximumRefundAmount: totalPaid,
        currentOffer: {
          round: 1,
          deductionAmount: 0,
          refundAmount: totalPaid,
          message: 'Pre-activation cancellation: 100% full refund approved.',
          offeredAt: now,
          offeredBy: 'SYSTEM',
        },
        status: 'COMPLETED',
        approvedRefundAmount: totalPaid,
        completedAt: now,
      });

      return res.status(200).json(
        ApiResponse.success(
          negotiation,
          'Membership cancelled before pass activation with 100% full refund.'
        )
      );
    }

    const activeNegotiation = await MembershipCancellation.findOne({
      membershipId: membership._id,
      status: { $in: ['PENDING_GYM_APPROVAL', 'PENDING_MEMBER_APPROVAL'] },
    });
    if (activeNegotiation) return res.status(200).json(ApiResponse.success(activeNegotiation, 'Cancellation negotiation already exists.'));

    const quote = calculateCancellationQuote(membership);
    const negotiation = await MembershipCancellation.create({
      requestId: createCancellationRequestId(),
      membershipId: membership._id,
      gymId: membership.gymId,
      userId: membership.userId,
      reason,
      originalAmount: quote.originalAmount,
      maximumRefundAmount: quote.maximumRefundAmount,
    });

    return res.status(201).json(ApiResponse.success(negotiation, 'Cancellation negotiation requested.'));
  } catch (error) {
    next(error);
  }
};

export const getMyCancellationNegotiations = async (req, res, next) => {
  try {
    const userId =
      req.user?.userId ||
      req.user?.id ||
      req.user?._id ||
      req.query.userId ||
      req.query.user;
    const rawMembershipId = req.query.membershipId;

    const userFilter =
      userId && mongoose.Types.ObjectId.isValid(userId)
        ? { userId: new mongoose.Types.ObjectId(userId) }
        : userId
        ? { userId }
        : null;

    let filter = userFilter;

    if (rawMembershipId) {
      let resolvedMemId = null;
      if (mongoose.Types.ObjectId.isValid(rawMembershipId)) {
        resolvedMemId = new mongoose.Types.ObjectId(rawMembershipId);
      } else {
        const memQuery = { membershipId: rawMembershipId };
        if (userFilter?.userId) memQuery.userId = userFilter.userId;
        const memDoc = await Membership.findOne(memQuery).select('_id').lean();
        if (memDoc) resolvedMemId = memDoc._id;
      }

      if (resolvedMemId) {
        filter = filter
          ? { ...filter, membershipId: resolvedMemId }
          : { membershipId: resolvedMemId };
      } else if (!filter) {
        return res.status(200).json(ApiResponse.success([], 'Cancellation negotiations retrieved.'));
      }
    }

    if (!filter) {
      return res.status(200).json(ApiResponse.success([], 'Cancellation negotiations retrieved.'));
    }

    const negotiations = await MembershipCancellation.find(filter)
      .populate('gymId', 'name partnerId logo address')
      .populate('membershipId', 'membershipId membershipTier startDate endDate pricing')
      .sort({ createdAt: -1 })
      .lean();
    return res.status(200).json(ApiResponse.success(negotiations, 'Cancellation negotiations retrieved successfully.'));
  } catch (error) {
    next(error);
  }
};

export const getGymCancellationNegotiations = async (req, res, next) => {
  try {
    const gym = await Gym.findOne(
      mongoose.Types.ObjectId.isValid(req.params.gymId)
        ? { $or: [{ _id: req.params.gymId }, { partnerId: req.params.gymId }] }
        : { partnerId: req.params.gymId }
    );
    if (!gym) throw ApiError.notFound('Gym not found.');
    const filter = { gymId: gym._id };
    if (req.query.status) filter.status = req.query.status;
    const negotiations = await MembershipCancellation.find(filter)
      .populate('userId', 'fullName email phone avatar profilePicture')
      .populate('membershipId', 'membershipId membershipTier startDate endDate pricing source walkInDetails')
      .sort({ createdAt: -1 })
      .lean();

    // Filter out walk-in members so cancellation negotiations only display user app members
    const appOnlyNegotiations = negotiations.filter((item) => {
      const mem = item.membershipId;
      if (!mem) return false;
      const isWalkIn = isWalkInMembership(mem);
      return !isWalkIn;
    });

    return res.status(200).json(ApiResponse.success({ negotiations: appOnlyNegotiations, total: appOnlyNegotiations.length }, 'Gym cancellation negotiations retrieved successfully.'));
  } catch (error) {
    next(error);
  }
};

const findNegotiation = async (requestId) => {
  const query = mongoose.Types.ObjectId.isValid(requestId)
    ? { $or: [{ _id: requestId }, { requestId }] }
    : { requestId };
  const negotiation = await MembershipCancellation.findOne(query);
  if (!negotiation) throw ApiError.notFound('Cancellation negotiation not found.');
  return negotiation;
};

export const gymOfferCancellationRefund = async (req, res, next) => {
  try {
    const negotiation = await findNegotiation(req.params.requestId);
    if (!['PENDING_GYM_APPROVAL', 'PENDING_MEMBER_APPROVAL'].includes(negotiation.status)) {
      throw ApiError.badRequest('This negotiation can no longer be updated.');
    }
    const isSuperAdmin = req.user?.role === USER_ROLES.SUPER_ADMIN;
    const isGymOwner = req.user?.role === USER_ROLES.GYM_OWNER && !req.user?.isManager;
    let isManagerWithoutApproval = false;
    if (!isSuperAdmin && !isGymOwner) {
      const callerEmployee = await Employee.findOne({
        $or: [{ phone: req.user?.phone }, { email: req.user?.email }, { userId: req.user?._id }],
        gymId: negotiation.gymId,
      });
      if (callerEmployee?.managerPermissions?.requireCancellationApproval === false) {
        isManagerWithoutApproval = true;
      }
    }
    if (!isSuperAdmin && !isGymOwner && !isManagerWithoutApproval) {
      throw ApiError.forbidden('Only Gym Owner can quote a refund for a cancellation request.');
    }
    const deductionAmount = Number(req.body.deductionAmount);
    if (!Number.isFinite(deductionAmount) || deductionAmount < 0 || deductionAmount > negotiation.maximumRefundAmount) {
      throw ApiError.badRequest(`Deduction must be between 0 and ${negotiation.maximumRefundAmount}.`);
    }
    const refundAmount = Math.round((negotiation.maximumRefundAmount - deductionAmount) * 100) / 100;
    const offer = {
      round: negotiation.offers.length + 1,
      deductionAmount: Math.round(deductionAmount * 100) / 100,
      refundAmount,
      message: String(req.body.message || '').trim(),
      offeredAt: new Date(),
    };
    negotiation.offers.push(offer);
    negotiation.currentOffer = offer;
    negotiation.status = 'PENDING_MEMBER_APPROVAL';
    await negotiation.save();

    if (negotiation.userId) {
      await notifyUser({
        userId: negotiation.userId,
        title: 'Cancellation Refund Quote Proposed',
        message: `Your gym proposed a refund of ₹${refundAmount.toLocaleString('en-IN')} (deduction: ₹${offer.deductionAmount.toLocaleString('en-IN')}). Tap to Accept or Reject.`,
        type: 'CANCELLATION_QUOTE_PROPOSED',
        metadata: {
          membershipId: negotiation.membershipId ? String(negotiation.membershipId) : undefined,
          requestId: negotiation.requestId || String(negotiation._id),
          refundAmount,
          deductionAmount: offer.deductionAmount,
          targetScreen: 'MembershipDetails',
        },
      });
    }

    return res.status(200).json(ApiResponse.success(negotiation, 'Refund offer sent to the member.'));
  } catch (error) {
    next(error);
  }
};

export const gymAcceptCancellation = async (req, res, next) => {
  try {
    const negotiation = await findNegotiation(req.params.requestId);
    if (!['PENDING_GYM_APPROVAL', 'PENDING_MEMBER_APPROVAL', 'PENDING_GYM_ADMIN_APPROVAL'].includes(negotiation.status)) {
      throw ApiError.badRequest('This negotiation can no longer be updated.');
    }

    const isGymOwner = req.user?.role === USER_ROLES.GYM_OWNER && !req.user?.isManager;
    let isManagerWithoutApproval = false;
    if (!isGymOwner) {
      const callerEmployee = await Employee.findOne({
        $or: [{ phone: req.user?.phone }, { email: req.user?.email }, { userId: req.user?._id }],
        gymId: negotiation.gymId,
      });
      if (callerEmployee?.managerPermissions?.requireCancellationApproval === false) {
        isManagerWithoutApproval = true;
      }
    }

    if (!isGymOwner && !isManagerWithoutApproval) {
      negotiation.status = 'PENDING_GYM_ADMIN_APPROVAL';
      await negotiation.save();
      return res.status(200).json(ApiResponse.success(negotiation, 'Cancellation decision forwarded to Gym Admin for approval.'));
    }

    const deductionAmount = Number(req.body.deductionAmount ?? negotiation.currentOffer?.deductionAmount ?? 0);
    if (!Number.isFinite(deductionAmount) || deductionAmount < 0 || deductionAmount > negotiation.maximumRefundAmount) {
      throw ApiError.badRequest(`Deduction must be between 0 and ${negotiation.maximumRefundAmount}.`);
    }
    const refundAmount = Math.round((negotiation.maximumRefundAmount - deductionAmount) * 100) / 100;
    if (refundAmount > 0) {
      const targetMembership = await Membership.findById(negotiation.membershipId).select('source payment gymId userId');
      if (targetMembership && targetMembership.source !== 'WALK_IN') {
        await refundPaymentForReference({
          referenceId: negotiation.membershipId,
          fallbackPaymentId: targetMembership.payment?.razorpayPaymentId || targetMembership.payment?.transactionId,
          amountPaise: Math.round(Number(refundAmount) * 100),
          reason: negotiation.reason || 'Membership cancellation approved',
          initiatedBy: String(req.user?._id || 'GYM_OWNER'),
        });
        const origInv = await Invoice.findOne({
          referenceId: negotiation.membershipId,
          issuerType: 'SUPPLIER',
          documentType: { $in: ['TAX_INVOICE', 'BILL_OF_SUPPLY'] },
        }).lean();
        const gymDoc = await Gym.findById(targetMembership.gymId).lean();
        await issueCreditNote({
          originalInvoice: origInv,
          gym: gymDoc,
          userId: targetMembership.userId,
          referenceId: negotiation.membershipId,
          referenceModel: 'Membership',
          refundGrossPaise: Math.round(Number(refundAmount) * 100),
          retentionFeePaise: Math.round(Number(deductionAmount || 0) * 100),
          reason: negotiation.reason || 'Membership cancellation refund',
        }).catch(() => {});
      }
    }
    negotiation.status = 'COMPLETED';
    negotiation.approvedRefundAmount = refundAmount;
    negotiation.completedAt = new Date();
    if (!negotiation.currentOffer) {
      negotiation.currentOffer = {
        round: 1,
        deductionAmount,
        refundAmount,
        message: String(req.body.message || 'Cancellation accepted by gym owner').trim(),
        offeredAt: new Date(),
      };
    }
    await negotiation.save();
    await Membership.updateOne(
      { _id: negotiation.membershipId },
      { $set: { status: 'Cancelled', cancellation: { cancelledAt: new Date(), reason: negotiation.reason } } }
    );

    if (negotiation.userId) {
      await notifyUser({
        userId: negotiation.userId,
        title: 'Cancellation Approved',
        message: `Your membership cancellation has been approved. Refund of ₹${Number(refundAmount || 0).toLocaleString('en-IN')} is being processed.`,
        type: 'CANCELLATION_APPROVED',
        metadata: {
          membershipId: negotiation.membershipId ? String(negotiation.membershipId) : undefined,
          requestId: negotiation.requestId || String(negotiation._id),
          refundAmount,
          targetScreen: 'MembershipDetails',
        },
      });
    }

    return res.status(200).json(ApiResponse.success(negotiation, 'Cancellation accepted and refund approved.'));
  } catch (error) {
    next(error);
  }
};

export const gymRejectCancellation = async (req, res, next) => {
  try {
    const negotiation = await findNegotiation(req.params.requestId);
    if (negotiation.status !== 'PENDING_GYM_APPROVAL') {
      throw ApiError.badRequest('Only a pending cancellation can be rejected.');
    }
    const isSuperAdmin = req.user?.role === USER_ROLES.SUPER_ADMIN;
    const isGymOwner = req.user?.role === USER_ROLES.GYM_OWNER && !req.user?.isManager;
    let isManagerWithoutApproval = false;
    if (!isSuperAdmin && !isGymOwner) {
      const callerEmployee = await Employee.findOne({
        $or: [{ phone: req.user?.phone }, { email: req.user?.email }, { userId: req.user?._id }],
        gymId: negotiation.gymId,
      });
      if (callerEmployee?.managerPermissions?.requireCancellationApproval === false) {
        isManagerWithoutApproval = true;
      }
    }
    if (!isSuperAdmin && !isGymOwner && !isManagerWithoutApproval) {
      throw ApiError.forbidden('Only Gym Owner can reject a cancellation request.');
    }
    negotiation.status = 'REJECTED_BY_GYM';
    negotiation.currentOffer = null;
    await negotiation.save();

    if (negotiation.userId) {
      await notifyUser({
        userId: negotiation.userId,
        title: 'Cancellation Request Declined',
        message: 'Your membership cancellation request was declined by the gym.',
        type: 'CANCELLATION_REJECTED',
        metadata: {
          membershipId: negotiation.membershipId ? String(negotiation.membershipId) : undefined,
          requestId: negotiation.requestId || String(negotiation._id),
          targetScreen: 'MembershipDetails',
        },
      });
    }

    return res.status(200).json(ApiResponse.success(negotiation, 'Cancellation request rejected.'));
  } catch (error) {
    next(error);
  }
};

export const memberRespondCancellationOffer = async (req, res, next) => {
  try {
    const negotiation = await findNegotiation(req.params.requestId);
    if (negotiation.status !== 'PENDING_MEMBER_APPROVAL' || !negotiation.currentOffer) {
      throw ApiError.badRequest('There is no offer waiting for member approval.');
    }
    const action = String(req.body.action || '').toUpperCase();
    if (!['ACCEPT', 'REJECT'].includes(action)) {
      throw ApiError.badRequest("Action must be 'ACCEPT' or 'REJECT'.");
    }
    const round = negotiation.currentOffer.round;
    negotiation.memberResponses.push({
      round,
      action: action === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED',
      respondedAt: new Date(),
      message: String(req.body.message || '').trim(),
    });
    if (action === 'ACCEPT') {
      if (negotiation.currentOffer.refundAmount > 0) {
        const targetMembership = await Membership.findById(negotiation.membershipId).select('source payment gymId userId');
        if (targetMembership && targetMembership.source !== 'WALK_IN') {
          await refundPaymentForReference({
            referenceId: negotiation.membershipId,
            fallbackPaymentId: targetMembership.payment?.razorpayPaymentId || targetMembership.payment?.transactionId,
            amountPaise: Math.round(Number(negotiation.currentOffer.refundAmount) * 100),
            reason: negotiation.reason || 'Member accepted cancellation refund offer',
            initiatedBy: String(req.user?._id || 'USER'),
          });
          const origInv = await Invoice.findOne({
            referenceId: negotiation.membershipId,
            issuerType: 'SUPPLIER',
            documentType: { $in: ['TAX_INVOICE', 'BILL_OF_SUPPLY'] },
          }).lean();
          const gymDoc = await Gym.findById(targetMembership.gymId).lean();
          await issueCreditNote({
            originalInvoice: origInv,
            gym: gymDoc,
            userId: targetMembership.userId,
            referenceId: negotiation.membershipId,
            referenceModel: 'Membership',
            refundGrossPaise: Math.round(Number(negotiation.currentOffer.refundAmount) * 100),
            retentionFeePaise: Math.round(Number(negotiation.currentOffer.deductionAmount || 0) * 100),
            reason: negotiation.reason || 'Membership cancellation refund',
          }).catch(() => {});
        }
      }
      negotiation.status = 'COMPLETED';
      negotiation.approvedRefundAmount = negotiation.currentOffer.refundAmount;
      negotiation.completedAt = new Date();
      await negotiation.save();
      await Membership.updateOne(
        { _id: negotiation.membershipId },
        { $set: { status: 'Cancelled', cancellation: { cancelledAt: new Date(), reason: negotiation.reason } } }
      );
    } else {
      negotiation.status = 'PENDING_GYM_APPROVAL';
    }
    await negotiation.save();
    return res.status(200).json(ApiResponse.success(negotiation, action === 'ACCEPT' ? 'Refund offer accepted.' : 'Offer rejected. Negotiation restarted with the gym owner.'));
  } catch (error) {
    next(error);
  }
};

/**
 * Helper to resolve target plan details from gym
 */
export const resolveTargetPlanDetails = (gym, targetTier, targetPlanId) => {
  const tierClean = String(targetTier || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  if (Array.isArray(gym?.customPricingPlans) && gym.customPricingPlans.length > 0) {
    const match = gym.customPricingPlans.find((p) => {
      const pId = String(p.id || '').toLowerCase();
      const pTierId = String(p.tierId || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const pName = String(p.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      return (
        (targetPlanId && pId === String(targetPlanId).toLowerCase()) ||
        pTierId === tierClean ||
        pName.includes(tierClean)
      );
    });
    if (match) {
      return {
        tierId: match.tierId || targetTier,
        name: match.name,
        price: match.price,
        durationDays: match.durationDays || (match.months ? match.months * 30 : 30),
      };
    }
  }

  const defaultPrice = getGymBasePrice(gym, targetTier);
  if (!defaultPrice || defaultPrice <= 0) {
    throw ApiError.badRequest(
      `Pricing for ${targetTier} plan is not configured for this gym. Please contact gym support.`
    );
  }
  const defaultDuration = TIER_DURATION_DAYS[targetTier] || 30;
  return {
    tierId: targetTier,
    name: `${targetTier} Plan`,
    price: defaultPrice,
    durationDays: defaultDuration,
  };
};

/**
 * Preview Plan Switch (Prorated Quote Dry-Run)
 * POST /api/v1/memberships/:id/preview-switch
 */
export const previewSwitchPlan = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      targetTier,
      targetPlanId,
      downgradeSettlementPreference = 'WALLET',
      useWalletBalance = true,
    } = req.body;

    if (!targetTier) {
      throw ApiError.badRequest('Target plan tier is required.');
    }

    const isObjectId = mongoose.Types.ObjectId.isValid(id);
    const query = isObjectId ? { $or: [{ _id: id }, { membershipId: id }] } : { membershipId: id };

    const membership = await Membership.findOne(query)
      .populate('gymId')
      .populate('userId');

    if (!membership) {
      throw ApiError.notFound('Membership not found.');
    }
    if (membership.status !== 'Active') {
      throw ApiError.badRequest(`Cannot switch plan. Current membership status is '${membership.status}'.`);
    }

    const gym = membership.gymId;
    if (!gym) {
      throw ApiError.notFound('Associated gym not found.');
    }

    const currentTierClean = String(membership.membershipTier).toLowerCase().replace(/[^a-z0-9]/g, '');
    const targetTierClean = String(targetTier).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (currentTierClean === targetTierClean) {
      throw ApiError.badRequest('Cannot switch to the same plan tier. Use renewal flow instead.');
    }

    const targetPlan = resolveTargetPlanDetails(gym, targetTier, targetPlanId);

    let walletBalancePaise = 0;
    if (useWalletBalance && membership.userId) {
      const userWallet = await Wallet.findOne({
        userId: membership.userId._id || membership.userId,
        gymId: gym._id,
      });
      walletBalancePaise = userWallet?.balancePaise || 0;
    }

    const gymSettings = {
      ...(gym.prorationSettings ? (typeof gym.prorationSettings.toObject === 'function' ? gym.prorationSettings.toObject() : gym.prorationSettings) : {}),
      pricingPlans: gym.pricingPlans,
    };

    const quote = ProrationEngine.calculateSwitchQuote({
      currentMembership: membership,
      newPlan: targetPlan,
      gymSettings,
      userWalletBalancePaise: walletBalancePaise,
      downgradeSettlementPreference,
      switchDate: new Date(),
    });

    return res.status(200).json(ApiResponse.success(quote, 'Proration quote calculated successfully.'));
  } catch (error) {
    next(error);
  }
};

/**
 * Submit Plan Switch Request (User Action -> PENDING_GYM_APPROVAL)
 * POST /api/v1/memberships/:id/request-switch
 */
export const requestSwitchPlan = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      targetTier,
      targetPlanId,
      downgradeSettlementPreference = 'WALLET',
      paymentMethod = 'UPI',
      transactionId = '',
      useWalletBalance = true,
    } = req.body;

    if (!targetTier) {
      throw ApiError.badRequest('Target plan tier is required.');
    }

    const isObjectId = mongoose.Types.ObjectId.isValid(id);
    const query = isObjectId ? { $or: [{ _id: id }, { membershipId: id }] } : { membershipId: id };

    const membership = await Membership.findOne(query)
      .populate('gymId')
      .populate('userId');

    if (!membership) {
      throw ApiError.notFound('Membership not found.');
    }
    if (membership.status !== 'Active') {
      throw ApiError.badRequest(`Cannot switch plan. Current membership status is '${membership.status}'.`);
    }

    const existingPending = await MembershipSwitchRequest.findOne({
      membershipId: membership._id,
      status: { $in: ['PENDING_GYM_APPROVAL', 'PENDING_SUPER_ADMIN_APPROVAL'] },
    });
    if (existingPending) {
      throw ApiError.badRequest(
        `A plan switch request (${existingPending.requestId}) is already in review for this membership.`
      );
    }

    const activeCancellation = await MembershipCancellation.findOne({
      membershipId: membership._id,
      status: { $in: ['PENDING_GYM_APPROVAL', 'PENDING_MEMBER_APPROVAL'] },
    });
    if (activeCancellation) {
      throw ApiError.badRequest(
        'Cannot switch plans while a cancellation request is in progress.'
      );
    }

    const gym = membership.gymId;
    const targetPlan = resolveTargetPlanDetails(gym, targetTier, targetPlanId);

    let walletBalancePaise = 0;
    if (useWalletBalance && membership.userId) {
      const userWallet = await Wallet.findOne({
        userId: membership.userId._id || membership.userId,
        gymId: gym._id,
      });
      walletBalancePaise = userWallet?.balancePaise || 0;
    }

    const gymSettings = {
      ...(gym.prorationSettings ? (typeof gym.prorationSettings.toObject === 'function' ? gym.prorationSettings.toObject() : gym.prorationSettings) : {}),
      pricingPlans: gym.pricingPlans,
    };

    const quote = ProrationEngine.calculateSwitchQuote({
      currentMembership: membership,
      newPlan: targetPlan,
      gymSettings,
      userWalletBalancePaise: walletBalancePaise,
      downgradeSettlementPreference,
      switchDate: new Date(),
    });

    const requestId = await ProrationEngine.generateRequestId(gym._id);

    const switchRequest = await MembershipSwitchRequest.create({
      requestId,
      membershipId: membership._id,
      gymId: gym._id,
      userId: membership.userId?._id || membership.userId,
      targetTier: ProrationEngine.normalizeTier(targetTier),
      targetPlanId: targetPlan.tierId || targetPlanId || targetTier,
      quoteSnapshot: {
        switchType: quote.switchType,
        currentPricePaise: quote.currentPlan.pricePaise,
        currentDurationDays: quote.currentPlan.durationDays,
        daysUsed: quote.currentPlan.daysUsed,
        daysRemaining: quote.currentPlan.daysRemaining,
        dailyRatePaise: quote.currentPlan.perDayCostPaise,
        proRatedCreditPaise: quote.financialBreakdown.proRatedCreditPaise,
        newPricePaise: quote.newPlan.pricePaise,
        newDurationDays: quote.newPlan.baseDurationDays,
        grossPayablePaise: quote.financialBreakdown.grossPayablePaise,
        walletDeductionPaise: quote.financialBreakdown.walletDeductionPaise,
        netAmountToPayPaise: quote.financialBreakdown.netAmountToPayPaise,
        leftoverCreditPaise: quote.financialBreakdown.leftoverCreditPaise,
        extraDaysAwarded: quote.newPlan.extraDaysAwarded,
        effectiveNewDurationDays: quote.newPlan.effectiveDurationDays,
        downgradePolicy: quote.financialBreakdown.policyApplied,
      },
      paymentDetails: {
        method: paymentMethod,
        transactionId: transactionId || `TXN_${Date.now()}`,
        isPrepaid: Boolean(transactionId),
      },
      status: 'PENDING_GYM_APPROVAL',
    });

    // Clear membership entryOtp immediately while in review
    await Membership.updateOne({ _id: membership._id }, { entryOtp: null });

    return res.status(201).json(ApiResponse.success(switchRequest, 'Plan switch request submitted successfully.'));
  } catch (error) {
    next(error);
  }
};

/**
 * Get Switch Requests for Logged-In User
 * GET /api/v1/memberships/my/switch-requests
 */
export const getMySwitchRequests = async (req, res, next) => {
  try {
    const rawUserId = req.user?.userId || req.user?.id || req.query.userId;
    if (!rawUserId) {
      return res.status(200).json(ApiResponse.success([], 'Switch requests retrieved.'));
    }

    const filter = mongoose.Types.ObjectId.isValid(rawUserId)
      ? { userId: new mongoose.Types.ObjectId(rawUserId) }
      : { userId: rawUserId };

    const requests = await MembershipSwitchRequest.find(filter)
      .populate('gymId', 'name partnerId logo address')
      .populate('membershipId', 'membershipId membershipTier startDate endDate')
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json(ApiResponse.success(requests, 'User switch requests retrieved successfully.'));
  } catch (error) {
    next(error);
  }
};

/**
 * Get Switch Requests for a Gym (Gym Owner Portal)
 * GET /api/v1/memberships/gym/:gymId/switch-requests
 */
export const getGymSwitchRequests = async (req, res, next) => {
  try {
    const { gymId } = req.params;
    const { status, page = 1, limit = 50 } = req.query;

    const isObjectId = mongoose.Types.ObjectId.isValid(gymId);
    const gym = await Gym.findOne(
      isObjectId ? { $or: [{ _id: gymId }, { partnerId: gymId }] } : { partnerId: gymId }
    );

    if (!gym) {
      throw ApiError.notFound('Gym not found.');
    }

    const filter = { gymId: gym._id };
    if (status && status !== 'All') {
      filter.status = status;
    }

    const skip = (Number(page) - 1) * Number(limit);
    const total = await MembershipSwitchRequest.countDocuments(filter);

    const requests = await MembershipSwitchRequest.find(filter)
      .populate('userId', 'fullName email phone avatar profilePicture')
      .populate('membershipId', 'membershipId membershipTier startDate endDate')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .lean();

    return res.status(200).json(ApiResponse.success({
      requests,
      total,
      page: Number(page),
      limit: Number(limit),
      totalPages: Math.ceil(total / Number(limit)) || 1,
    }, 'Gym switch requests retrieved successfully.'));
  } catch (error) {
    next(error);
  }
};

/**
 * Gym Owner Action on Switch Request (ACCEPT -> PENDING_SUPER_ADMIN_APPROVAL | REJECT -> REJECTED_BY_GYM)
 * PATCH /api/v1/membership-switch-requests/:requestId/gym-action
 */
export const gymActionReviewSwitchRequest = async (req, res, next) => {
  try {
    const { requestId } = req.params;
    const { action, remarks: rawRemarks, rejectionReason } = req.body;
    const remarks = rawRemarks || rejectionReason || '';

    if (!action || !['ACCEPT', 'REJECT'].includes(action)) {
      throw ApiError.badRequest("Valid action ('ACCEPT' or 'REJECT') is required.");
    }

    const isObjectId = mongoose.Types.ObjectId.isValid(requestId);
    const query = isObjectId ? { $or: [{ _id: requestId }, { requestId }] } : { requestId };

    const request = await MembershipSwitchRequest.findOne(query);
    if (!request) {
      throw ApiError.notFound('Switch request not found.');
    }

    if (!['PENDING_GYM_APPROVAL', 'PENDING_GYM_ADMIN_APPROVAL'].includes(request.status)) {
      throw ApiError.badRequest(
        `Cannot perform gym action. Request is in status '${request.status}', expected 'PENDING_GYM_APPROVAL' or 'PENDING_GYM_ADMIN_APPROVAL'.`
      );
    }

    const reviewerName = req.user?.fullName || 'Gym Owner';
    const reviewerId = req.user?.userId || req.user?.id || null;

    if (action === 'ACCEPT') {
      const isGymOwner = req.user?.role === USER_ROLES.GYM_OWNER && !req.user?.isManager;
      let isManagerWithoutApproval = false;
      if (!isGymOwner) {
        const callerEmployee = await Employee.findOne({
          $or: [{ phone: req.user?.phone }, { email: req.user?.email }, { userId: req.user?._id }],
          gymId: request.gymId,
        });
        if (callerEmployee?.managerPermissions?.requirePlanSwitchApproval === false) {
          isManagerWithoutApproval = true;
        }
      }

      if (isGymOwner || isManagerWithoutApproval) {
        // Direct ACID execution - no Super Admin required
        const result = await ProrationEngine.executeApprovedSwitchTransaction({
          switchRequestId: request._id,
          approvedByUser: { _id: reviewerId, fullName: reviewerName },
          remarks: remarks || 'Accepted and executed by Gym Admin',
        });

        if (request.userId) {
          await notifyUser({
            userId: request.userId,
            title: 'Gym Switch Approved',
            message: 'Your gym switch request has been approved and your new membership is active.',
            type: 'GYM_SWITCH_APPROVED',
            metadata: {
              switchRequestId: String(request._id),
              targetScreen: 'MyMemberships',
            },
          });
        }

        return res.status(200).json(ApiResponse.success(result, 'Switch request approved and executed successfully.'));
      } else {
        // Staged for Gym Admin approval
        request.status = 'PENDING_GYM_ADMIN_APPROVAL';
        request.gymApproval = {
          status: 'PENDING',
          reviewedBy: reviewerId,
          reviewerName,
          reviewedAt: new Date(),
          remarks: remarks || 'Submitted by Manager. Pending Gym Admin approval.',
        };
        await request.save();
        try {
          const gymDoc = await Gym.findById(request.gymId).select('ownerId name').lean();
          if (gymDoc?.ownerId) {
            await notifyUser({
              userId: gymDoc.ownerId,
              title: 'Plan Switch Pending Your Approval',
              message: `${reviewerName} forwarded a plan switch request to ${request.targetTier} Plan for your approval.`,
              type: 'GENERAL',
              metadata: { switchRequestId: String(request._id) },
            });
          }
        } catch (notifyErr) {
          console.warn('⚠️ Failed to notify owner of plan switch:', notifyErr?.message);
        }
        return res.status(200).json(ApiResponse.success(request, 'Switch request forwarded to Gym Admin for final approval.'));
      }
    } else {
      const isGymOwner = req.user?.role === USER_ROLES.GYM_OWNER && !req.user?.isManager;
      let isManagerWithoutApproval = false;
      if (!isGymOwner) {
        const callerEmployee = await Employee.findOne({
          $or: [{ phone: req.user?.phone }, { email: req.user?.email }, { userId: req.user?._id }],
          gymId: request.gymId,
        });
        if (callerEmployee?.managerPermissions?.requirePlanSwitchApproval === false) {
          isManagerWithoutApproval = true;
        }
      }

      if (!isGymOwner && !isManagerWithoutApproval) {
        request.status = 'PENDING_GYM_ADMIN_APPROVAL';
        request.gymApproval = {
          status: 'REJECTED',
          reviewedBy: reviewerId,
          reviewerName,
          reviewedAt: new Date(),
          remarks: remarks || 'Manager recommended rejection. Pending Gym Admin approval.',
        };
        await request.save();
        return res.status(200).json(ApiResponse.success(request, 'Rejection recommendation forwarded to Gym Admin for approval.'));
      }

      request.status = 'REJECTED_BY_GYM';
      request.gymApproval = {
        status: 'REJECTED',
        reviewedBy: reviewerId,
        reviewerName,
        reviewedAt: new Date(),
        remarks: remarks || 'Rejected by Gym Owner',
      };
      await request.save();

      if (request.userId) {
        await notifyUser({
          userId: request.userId,
          title: 'Gym Switch Request Rejected',
          message: `Your gym switch request was rejected.${remarks ? ` Reason: ${remarks}` : ''}`,
          type: 'GYM_SWITCH_REJECTED',
          metadata: {
            switchRequestId: String(request._id),
            targetScreen: 'MyMemberships',
          },
        });
      }

      return res.status(200).json(ApiResponse.success(request, 'Switch request rejected.'));
    }
  } catch (error) {
    next(error);
  }
};

/**
 * Get All Switch Requests for Super Admin
 * GET /api/v1/admin/membership-switch-requests
 */
export const getAdminSwitchRequests = async (req, res, next) => {
  try {
    const { status, page = 1, limit = 50 } = req.query;
    const filter = {};
    if (status && status !== 'All') {
      filter.status = status;
    }

    const skip = (Number(page) - 1) * Number(limit);
    const total = await MembershipSwitchRequest.countDocuments(filter);

    const requests = await MembershipSwitchRequest.find(filter)
      .populate('gymId', 'name partnerId logo address city')
      .populate('userId', 'fullName email phone avatar profilePicture')
      .populate('membershipId', 'membershipId membershipTier startDate endDate')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .lean();

    return res.status(200).json(ApiResponse.success({
      requests,
      total,
      page: Number(page),
      limit: Number(limit),
      totalPages: Math.ceil(total / Number(limit)) || 1,
    }, 'Admin switch requests retrieved successfully.'));
  } catch (error) {
    next(error);
  }
};

/**
 * Super Admin Action on Switch Request (APPROVE -> Execute ACID Transaction | REJECT -> REJECTED_BY_SUPER_ADMIN)
 * PATCH /api/v1/admin/membership-switch-requests/:requestId/admin-action
 */
export const superAdminActionReviewSwitchRequest = async (req, res, next) => {
  try {
    const { requestId } = req.params;
    const { action, remarks: rawRemarks, rejectionReason } = req.body;
    const remarks = rawRemarks || rejectionReason || '';

    if (!action || !['APPROVE', 'REJECT'].includes(action)) {
      throw ApiError.badRequest("Valid action ('APPROVE' or 'REJECT') is required.");
    }

    const isObjectId = mongoose.Types.ObjectId.isValid(requestId);
    const query = isObjectId ? { $or: [{ _id: requestId }, { requestId }] } : { requestId };

    const request = await MembershipSwitchRequest.findOne(query);
    if (!request) {
      throw ApiError.notFound('Switch request not found.');
    }

    if (request.status !== 'PENDING_SUPER_ADMIN_APPROVAL') {
      throw ApiError.badRequest(
        `Cannot perform admin action. Request is in status '${request.status}', expected 'PENDING_SUPER_ADMIN_APPROVAL'.`
      );
    }

    const reviewerName = req.user?.fullName || 'Super Admin';
    const reviewerId = req.user?.userId || req.user?.id || null;

    if (action === 'APPROVE') {
      const result = await ProrationEngine.executeApprovedSwitchTransaction({
        switchRequestId: request._id,
        superAdminUser: { _id: reviewerId, fullName: reviewerName },
        remarks,
      });

      if (request.userId) {
        await notifyUser({
          userId: request.userId,
          title: 'Gym Switch Approved',
          message: 'Super Admin approved your gym switch request. Your new membership is active.',
          type: 'GYM_SWITCH_APPROVED',
          metadata: {
            switchRequestId: String(request._id),
            targetScreen: 'MyMemberships',
          },
        });
      }

      return res.status(200).json(ApiResponse.success(result, 'Switch request approved and atomically executed.'));
    } else {
      request.status = 'REJECTED_BY_SUPER_ADMIN';
      request.superAdminApproval = {
        status: 'REJECTED',
        reviewedBy: reviewerId,
        reviewerName,
        reviewedAt: new Date(),
        remarks: remarks || 'Rejected by Super Admin',
      };
      await request.save();

      if (request.userId) {
        await notifyUser({
          userId: request.userId,
          title: 'Gym Switch Request Rejected',
          message: `Your gym switch request was rejected by Super Admin.${remarks ? ` Reason: ${remarks}` : ''}`,
          type: 'GYM_SWITCH_REJECTED',
          metadata: {
            switchRequestId: String(request._id),
            targetScreen: 'MyMemberships',
          },
        });
      }

      return res.status(200).json(ApiResponse.success(request, 'Switch request rejected by Super Admin.'));
    }
  } catch (error) {
    next(error);
  }
};

/**
 * Resolve membership by Mongo _id or membershipId
 */
const findMembershipByParam = async (id) => {
  const isObjectId = mongoose.Types.ObjectId.isValid(id);
  return Membership.findOne(
    isObjectId ? { $or: [{ _id: id }, { membershipId: id }] } : { membershipId: id }
  );
};

/**
 * PATCH /api/v1/memberships/:id/extend
 * Direct desk extension for memberships (converts APP memberships to WALK_IN when extended at desk,
 * and stacks from endDate if active/upcoming, or today if expired).
 */
export const extendWalkInMembership = async (req, res, next) => {
  try {
    const { id } = req.params;
    const membership = await findMembershipByParam(id);
    if (!membership) {
      throw ApiError.notFound('Membership not found.');
    }

    if (membership.status === 'Cancelled') {
      throw ApiError.badRequest('Cancelled memberships cannot be extended. Please enroll as a new membership.');
    }

    if (membership.source !== 'WALK_IN') {
      membership.source = 'WALK_IN';
      const existingWalkIn = membership.walkInDetails?.toObject
        ? membership.walkInDetails.toObject()
        : membership.walkInDetails || {};
      membership.walkInDetails = {
        ...existingWalkIn,
        bookedBy: existingWalkIn.bookedBy || req.user?._id || null,
        bookedByName: existingWalkIn.bookedByName || req.user?.fullName || req.user?.name || 'Gym Admin',
      };
    }
    membership.pendingRenewalOffer = null;

    const {
      planTier,
      tier,
      durationDays: customDays,
      amountPaid,
      amount,
      paymentMethod = 'Cash',
      trainerId,
      trainerSlot,
      trainerFee,
    } = req.body || {};

    const resolvedTier = planTier || tier || membership.membershipTier || 'Monthly';
    const addedDays = Math.max(1, Number(customDays) || TIER_DURATION_DAYS[resolvedTier] || 30);
    const now = new Date();
    const currentEnd = membership.endDate ? new Date(membership.endDate) : now;
    const baseDate = currentEnd > now ? currentEnd : now;
    const newEndDate = new Date(baseDate.getTime() + addedDays * 24 * 60 * 60 * 1000);
    const paidNum = Math.max(0, Number(amountPaid ?? amount ?? 0) || 0);
    const tFee = Math.max(0, Number(trainerFee ?? 0) || 0);

    if (trainerId === 'none' || trainerId === null) {
      membership.trainerId = null;
      membership.hasTrainer = false;
      membership.trainerSlot = null;
    } else if (trainerId && mongoose.Types.ObjectId.isValid(trainerId)) {
      membership.trainerId = trainerId;
      membership.hasTrainer = true;
      if (trainerSlot) membership.trainerSlot = trainerSlot;
    }

    membership.membershipTier = resolvedTier;
    membership.durationDays = Number(membership.durationDays || 0) + addedDays;
    membership.endDate = newEndDate;
    membership.status = 'Active';
    membership.pricing = {
      ...(membership.pricing?.toObject ? membership.pricing.toObject() : membership.pricing || {}),
      totalAmount: Number(membership.pricing?.totalAmount || 0) + paidNum,
      trainerFee: tFee > 0 ? tFee : Number(membership.pricing?.trainerFee || 0),
    };
    membership.payment = {
      ...(membership.payment?.toObject ? membership.payment.toObject() : membership.payment || {}),
      method: paymentMethod,
      paidAt: now,
    };

    if (!Array.isArray(membership.extensionHistory)) {
      membership.extensionHistory = [];
    }
    membership.extensionHistory.push({
      extendedAt: now,
      previousEndDate: currentEnd,
      newEndDate,
      addedDays,
      planTier: resolvedTier,
      amountPaid: paidNum,
      paymentMethod,
      trainerId: membership.trainerId || null,
      trainerFee: tFee,
      extendedByName: req.user?.fullName || req.user?.name || 'Gym Admin',
    });

    await membership.save();

    const populated = await Membership.findById(membership._id)
      .populate('userId', 'fullName name email phone avatar customerId')
      .populate('trainerId', 'name employeeId specialty profilePicture rating reviewsCount')
      .lean();

    return res.status(200).json(
      ApiResponse.success(sanitizeDocument(populated), 'Walk-in membership extended successfully.')
    );
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/memberships/:id/renewal-offer
 * Dispatches a renewal / extension payment offer to an online APP member's User App.
 */
export const sendAppRenewalOffer = async (req, res, next) => {
  try {
    const { id } = req.params;
    const membership = await findMembershipByParam(id);
    if (!membership) {
      throw ApiError.notFound('Membership not found.');
    }

    if (membership.status === 'Cancelled') {
      throw ApiError.badRequest('Cancelled memberships cannot be extended.');
    }

    const isWalkIn =
      membership.source === 'WALK_IN' ||
      (membership.source !== 'APP' && Boolean(membership.walkInDetails?.bookedBy || membership.walkInDetails?.bookedByName));

    if (isWalkIn) {
      throw ApiError.badRequest('Walk-in memberships should be extended directly using PATCH /:id/extend.');
    }

    const {
      planTier,
      tier,
      durationDays: customDays,
      amount,
      amountPaid,
      trainerId,
      trainerFee,
      notes = '',
    } = req.body || {};

    const resolvedTier = planTier || tier || membership.membershipTier || 'Monthly';
    const addedDays = Math.max(1, Number(customDays) || TIER_DURATION_DAYS[resolvedTier] || 30);
    const offerAmount = Math.max(0, Number(amount ?? amountPaid ?? 0) || 0);
    const tFee = Math.max(0, Number(trainerFee ?? 0) || 0);

    const now = new Date();
    const currentEnd = membership.endDate ? new Date(membership.endDate) : now;
    const baseDate = currentEnd > now ? currentEnd : now;
    const previewNewEndDate = new Date(baseDate.getTime() + addedDays * 24 * 60 * 60 * 1000);

    membership.pendingRenewalOffer = {
      offeredAt: now,
      offeredByName: req.user?.fullName || req.user?.name || 'Gym Admin',
      planTier: resolvedTier,
      addedDays,
      amount: offerAmount,
      trainerId: trainerId && trainerId !== 'none' && mongoose.Types.ObjectId.isValid(trainerId) ? trainerId : null,
      trainerFee: tFee,
      previewNewEndDate,
      notes: String(notes || '').trim(),
      status: 'PENDING',
    };
    await membership.save();

    if (membership.userId) {
      await notifyUser({
        userId: membership.userId,
        title: 'Membership Renewal Offer',
        message: `Your gym sent a ${resolvedTier} (${addedDays} days) renewal offer for ₹${offerAmount.toLocaleString('en-IN')}. Review & pay in your GYMEZY App.`,
        type: 'MEMBERSHIP_RENEWAL_OFFER',
        metadata: {
          membershipId: membership.membershipId,
          planTier: resolvedTier,
          addedDays,
          amount: offerAmount,
          targetScreen: 'MembershipDetails',
        },
      });
    }

    return res.status(200).json(
      ApiResponse.success(
        {
          membershipId: membership.membershipId,
          pendingRenewalOffer: membership.pendingRenewalOffer,
        },
        'Renewal offer sent to member via GYMEZY App.'
      )
    );
  } catch (error) {
    next(error);
  }
};
