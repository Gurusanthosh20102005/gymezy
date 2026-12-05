import mongoose from 'mongoose';
import { Gym } from '../models/gym.model.js';
import { Employee } from '../models/employee.model.js';
import { Membership } from '../models/membership.model.js';
import { Booking } from '../models/booking.model.js';
import { Section } from '../models/section.model.js';
import { User } from '../models/user.model.js';
import { PaymentTransaction } from '../models/paymentTransaction.model.js';
import { Invoice } from '../models/invoice.model.js';
import { getPlatformConfig } from '../models/platformConfig.model.js';
import { Banner } from '../models/banner.model.js';
import { computeBannerDiscount } from '../services/bannerOffer.service.js';
import { validateAndComputeCoupon } from '../services/coupon.service.js';
import { ProrationEngine } from '../services/proration.service.js';
import {
  calculateCheckoutTaxSplit,
  issueTwoInvoicesForTransaction,
} from '../services/gstInvoice.service.js';
import {
  getRazorpayClient,
  createRazorpayOrder,
  verifyCheckoutSignature,
  verifyWebhookSignature,
  normalizeRazorpayMethodLabel,
} from '../services/razorpay.service.js';
import { ApiError } from '../utils/apiError.js';
import { ApiResponse } from '../utils/apiResponse.js';
import {
  createMembership,
  extendWalkInMembership,
  requestSwitchPlan,
  resolveTargetPlanDetails,
  resolvePlanForPurchase,
  getTrainerFeeForPlan,
} from './membership.controller.js';
import { createBooking } from './booking.controller.js';

const TIER_PRICE_KEYS = {
  Monthly: 'monthly',
  Quarterly: 'quarterly',
  'Half Yearly': 'halfYearly',
  Annual: 'annual',
};

async function resolveGymDoc(gymId) {
  const normalizedId = typeof gymId === 'object' && gymId !== null
    ? (gymId._id || gymId.id || gymId.partnerId)
    : gymId;
  if (!normalizedId) throw ApiError.badRequest('Gym ID is required.');
  const isObj = mongoose.Types.ObjectId.isValid(normalizedId);
  const gym = await Gym.findOne(
    isObj ? { $or: [{ _id: normalizedId }, { partnerId: normalizedId }] } : { partnerId: normalizedId }
  );
  if (!gym) throw ApiError.notFound('Gym not found.');
  return gym;
}

async function resolveAuthenticatedUserId(req, body = {}) {
  const rawUserId = req.user?.userId || req.user?.id || req.user?._id || body.userId;
  if (rawUserId && mongoose.Types.ObjectId.isValid(rawUserId)) {
    return new mongoose.Types.ObjectId(rawUserId);
  }
  if (req.user?.email || body.email || req.user?.phone || body.phone) {
    const found = await User.findOne({
      $or: [
        { email: req.user?.email || body.email || '' },
        { phone: req.user?.phone || body.phone || '' },
      ],
    }).select('_id');
    if (found) return found._id;
  }
  throw ApiError.unauthorized('User authentication is required for payment.');
}

async function computeAuthoritativeAmountPaise({ flowType, payload, userId }) {
  if (flowType === 'WALLET_TOPUP' || String(payload?.paymentMethod || '').toLowerCase() === 'wallet') {
    throw ApiError.badRequest('Wallet payments and wallet top-ups are disabled.');
  }

  if (flowType === 'MEMBERSHIP_PURCHASE') {
    const gym = await resolveGymDoc(payload.gymId);
    const tier = payload.membershipTier;
    if (!tier) throw ApiError.badRequest('Invalid membership tier.');
    const resolvedPlan = resolvePlanForPurchase(gym, tier, payload.planId);
    if (resolvedPlan.basePrice <= 0) {
      throw ApiError.badRequest('Selected membership plan pricing is not configured for this gym.');
    }

    let trainerFee = 0;
    if (payload.trainerId && payload.trainerId !== 'No Personal Trainer') {
      const isTrObj = mongoose.Types.ObjectId.isValid(payload.trainerId);
      const trainer = await Employee.findOne(
        isTrObj ? { $or: [{ _id: payload.trainerId }, { employeeId: payload.trainerId }] } : { employeeId: payload.trainerId }
      );
      if (!trainer || trainer.status !== 'Active') {
        throw ApiError.badRequest('Selected personal trainer is unavailable.');
      }
      trainerFee = getTrainerFeeForPlan(trainer, resolvedPlan.membershipTier, resolvedPlan.paidMonths);
      if (trainerFee <= 0) {
        throw ApiError.badRequest('Selected trainer does not support this membership tier.');
      }
    }

    let effectiveBasePrice = resolvedPlan.basePrice;
    let bannerDiscountAmount = 0;
    if (payload.bannerId && mongoose.Types.ObjectId.isValid(payload.bannerId)) {
      const banner = await Banner.findById(payload.bannerId).lean();
      const offerRes = computeBannerDiscount({
        basePrice: resolvedPlan.basePrice,
        targetType: resolvedPlan.membershipTier,
        planId: resolvedPlan.planId,
        gymId: gym._id,
        banner,
      });
      effectiveBasePrice = offerRes.finalBasePrice;
      bannerDiscountAmount = offerRes.discountAmount;
    }

    if (payload.couponCode) {
      const couponRes = await validateAndComputeCoupon({
        code: payload.couponCode,
        gymId: gym._id,
        userId,
        targetType: 'MEMBERSHIP',
        baseAmount: resolvedPlan.basePrice,
        bannerDiscountAmount,
      });
      effectiveBasePrice = couponRes.finalBasePrice;
    }

    const totalPaise = Math.round((effectiveBasePrice + trainerFee) * 100);
    return {
      gym,
      totalPaise,
      payablePaise: totalPaise,
      description: `${resolvedPlan.planName || resolvedPlan.membershipTier} Membership`,
    };
  }

  if (flowType === 'BOOKING_PASS') {
    const gym = await resolveGymDoc(payload.gymId);
    let baseOnlySubtotal = 0;
    let trainerSubtotal = 0;
    let description = 'Gym Session Pass';
    if (payload.sectionId) {
      const section = await Section.findById(payload.sectionId).select('cost title').lean();
      if (!section) throw ApiError.notFound('Selected section/batch not found.');
      baseOnlySubtotal = Number(section.cost || 0);
      description = section.title || 'Group Class Booking';
    } else {
      const daysCount = Array.isArray(payload.customDates) && payload.customDates.length > 0
        ? payload.customDates.length
        : Number(payload.durationDays || 1);
      const dayPrice = Number(gym.singleSessionPrice || gym.pricingPlans?.singleSession || 199);
      let trainerFee = 0;
      if (payload.trainerId) {
        const trainer = await Employee.findById(payload.trainerId).select('trainerPricing').lean();
        trainerFee = Number(trainer?.trainerPricing?.singleSession || 0);
      }
      baseOnlySubtotal = daysCount * dayPrice;
      trainerSubtotal = daysCount * trainerFee;
      description = daysCount > 1 ? `Gym Access (${daysCount} Days)` : 'Gym Access (Single Session)';
    }
    let effectiveBaseSubtotal = baseOnlySubtotal;
    let bannerDiscountAmount = 0;
    if (payload.bannerId && mongoose.Types.ObjectId.isValid(payload.bannerId)) {
      const banner = await Banner.findById(payload.bannerId).lean();
      const offerRes = computeBannerDiscount({
        basePrice: baseOnlySubtotal,
        targetType: payload.sectionId ? 'GROUP_CLASS' : 'SINGLE_SESSION',
        gymId: gym._id,
        banner,
      });
      effectiveBaseSubtotal = offerRes.finalBasePrice;
      bannerDiscountAmount = offerRes.discountAmount;
    }
    let baseSubtotal = effectiveBaseSubtotal + trainerSubtotal;
    if (payload.couponCode) {
      const totalOrderSubtotal = baseOnlySubtotal + trainerSubtotal;
      const couponRes = await validateAndComputeCoupon({
        code: payload.couponCode,
        gymId: gym._id,
        userId,
        targetType: payload.sectionId ? 'GROUP_CLASS' : 'GYM_SESSION',
        baseAmount: totalOrderSubtotal,
        bannerDiscountAmount,
      });
      if (couponRes.applied) {
        baseSubtotal = couponRes.finalBasePrice;
      }
    }
    const totalPaise = Math.round(Math.max(0, baseSubtotal) * 100);
    return {
      gym,
      totalPaise,
      payablePaise: totalPaise,
      description,
    };
  }

  if (flowType === 'PLAN_SWITCH_UPGRADE') {
    const membership = await Membership.findById(payload.membershipId);
    if (!membership) throw ApiError.notFound('Membership not found.');
    const gym = await resolveGymDoc(membership.gymId);
    const targetPlan = resolveTargetPlanDetails(gym, payload.targetTier, payload.targetPlanId);
    const gymSettings = {
      ...(gym.prorationSettings ? (typeof gym.prorationSettings.toObject === 'function' ? gym.prorationSettings.toObject() : gym.prorationSettings) : {}),
      pricingPlans: gym.pricingPlans,
    };
    const quote = ProrationEngine.calculateSwitchQuote({
      currentMembership: membership,
      newPlan: targetPlan,
      gymSettings,
      userWalletBalancePaise: 0,
      downgradeSettlementPreference: 'REFUND',
      switchDate: new Date(),
    });
    const totalPaise = Math.round(Number(quote?.financialBreakdown?.netAmountToPayPaise || 0));
    if (totalPaise <= 0) {
      throw ApiError.badRequest('This plan switch does not require an online upgrade payment.');
    }
    return {
      gym,
      totalPaise,
      payablePaise: totalPaise,
      description: `Plan Switch Upgrade to ${targetPlan.tierName || payload.targetTier}`,
    };
  }

  if (flowType === 'MEMBERSHIP_EXTEND') {
    const membership = await Membership.findById(payload.membershipId);
    if (!membership) throw ApiError.notFound('Membership not found.');
    const gym = await resolveGymDoc(membership.gymId);
    const tierName = payload.extendTier || payload.planTier || membership.membershipTier || 'Monthly';
    const priceKey = TIER_PRICE_KEYS[tierName];
    let basePrice = priceKey ? Number(gym.pricingPlans?.[priceKey] || 0) : 0;
    if (basePrice <= 0 && Array.isArray(gym.customPricingPlans)) {
      const matched = gym.customPricingPlans.find(
        (p) =>
          (payload.planId && (String(p._id) === String(payload.planId) || p.tierId === payload.planId)) ||
          p.name?.toLowerCase() === String(tierName).toLowerCase()
      );
      if (matched) basePrice = Number(matched.price || 0);
    }
    if (basePrice <= 0 && membership.pendingRenewalOffer?.amount > 0) {
      basePrice = Number(membership.pendingRenewalOffer.amount);
    }
    if (basePrice <= 0) {
      throw ApiError.badRequest('Extension plan pricing is not configured.');
    }
    const totalPaise = Math.round(basePrice * 100);
    return {
      gym,
      totalPaise,
      payablePaise: totalPaise,
      description: `Membership Extension (${tierName})`,
    };
  }

  throw ApiError.badRequest(`Unsupported payment flowType: ${flowType}`);
}

/**
 * Invoke an existing Express controller internally and capture its JSON response.
 */
function runControllerInternal(controllerFn, { user, params = {}, body = {} }) {
  return new Promise((resolve, reject) => {
    const fakeReq = { user, params, body, headers: {} };
    const fakeRes = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        resolve({ statusCode: this.statusCode, payload });
        return this;
      },
    };
    Promise.resolve(
      controllerFn(fakeReq, fakeRes, (err) => {
        if (err) reject(err);
      })
    ).catch(reject);
  });
}

async function fulfillTransaction(txn, userContext, resolvedMethod = 'Razorpay') {
  const payload = txn.draftPayload || {};
  const methodLabel = resolvedMethod || 'Razorpay';
  const enrichedBody = {
    ...payload,
    userId: txn.userId,
    applyWallet: false,
    useWallet: false,
    useWalletBalance: false,
    paymentMethod: methodLabel,
    paymentMode: methodLabel,
    transactionId: txn.paymentId,
    payment: {
      ...(payload.payment || {}),
      method: methodLabel,
      transactionId: txn.paymentId,
      razorpayOrderId: txn.orderId,
      razorpayPaymentId: txn.paymentId,
      status: 'Completed',
    },
  };

  if (txn.flowType === 'MEMBERSHIP_PURCHASE') {
    const result = await runControllerInternal(createMembership, {
      user: userContext,
      body: enrichedBody,
    });
    const doc = result.payload?.data;
    return {
      referenceId: doc?._id || null,
      referenceModel: 'Membership',
      data: doc,
    };
  }

  if (txn.flowType === 'BOOKING_PASS') {
    const result = await runControllerInternal(createBooking, {
      user: userContext,
      body: enrichedBody,
    });
    const doc = result.payload?.data;
    return {
      referenceId: doc?._id || null,
      referenceModel: 'Booking',
      data: doc,
    };
  }

  if (txn.flowType === 'PLAN_SWITCH_UPGRADE') {
    const result = await runControllerInternal(requestSwitchPlan, {
      user: userContext,
      params: { id: payload.membershipId },
      body: enrichedBody,
    });
    const doc = result.payload?.data;
    return {
      referenceId: doc?._id || null,
      referenceModel: 'MembershipSwitchRequest',
      data: doc,
    };
  }

  if (txn.flowType === 'MEMBERSHIP_EXTEND') {
    const supplierGrossPaise =
      txn.taxBreakdown?.supplier?.grossAmountPaise ?? txn.amountPaise;
    const result = await runControllerInternal(extendWalkInMembership, {
      user: userContext,
      params: { id: payload.membershipId },
      body: {
        ...enrichedBody,
        planTier: payload.extendTier || payload.planTier,
        amountPaid: Number((supplierGrossPaise / 100).toFixed(2)),
        paymentMethod: methodLabel,
      },
    });
    const doc = result.payload?.data;
    return {
      referenceId: doc?._id || payload.membershipId || null,
      referenceModel: 'Membership',
      data: doc,
    };
  }

  throw ApiError.badRequest(`Unsupported fulfillment flowType: ${txn.flowType}`);
}

/**
 * POST /api/v1/payments/create-order
 */
export const createPaymentOrder = async (req, res, next) => {
  try {
    const { flowType, payload = {}, idempotencyKey = '' } = req.body || {};
    if (!flowType) throw ApiError.badRequest('flowType is required.');

    const userId = await resolveAuthenticatedUserId(req, payload);
    const userDoc = await User.findById(userId).select('fullName email phone').lean();

    if (idempotencyKey) {
      const existingOrder = await PaymentTransaction.findOne({
        idempotencyKey: String(idempotencyKey).trim(),
        userId,
        status: { $in: ['CREATED', 'PROCESSING', 'PAID'] },
      }).lean();
      if (existingOrder) {
        const platformConfig = await getPlatformConfig();
        return res.status(200).json(
          new ApiResponse(200, {
            idempotentReplay: true,
            transactionId: existingOrder._id,
            orderId: existingOrder.orderId,
            amountPaise: existingOrder.amountPaise,
            taxBreakdown: existingOrder.taxBreakdown,
            currency: existingOrder.currency || 'INR',
            keyId: process.env.RAZORPAY_KEY_ID || '',
            prefill: {
              name: userDoc?.fullName || '',
              email: userDoc?.email || '',
              contact: userDoc?.phone || '',
            },
            platformState: platformConfig.platformState,
          }, 'Existing payment order returned.')
        );
      }
    }

    const { gym, totalPaise, description } =
      await computeAuthoritativeAmountPaise({ flowType, payload, userId });

    const platformConfig = await getPlatformConfig();
    const taxSplit = calculateCheckoutTaxSplit({
      gymGrossPaise: totalPaise,
      gym,
      platformConfig,
      includeConvenienceFee: true,
    });
    const totalPayablePaise = taxSplit.totalCustomerPayablePaise;

    if (!Number.isFinite(totalPayablePaise) || !Number.isSafeInteger(totalPayablePaise) || totalPayablePaise <= 0) {
      throw ApiError.badRequest('Invalid payable amount for this payment.');
    }
    if (totalPayablePaise > 50000000) {
      throw ApiError.badRequest(
        'Payable amount exceeds the maximum supported online payment limit (₹5,00,000). Please check the section or plan price.'
      );
    }

    let order;
    try {
      order = await createRazorpayOrder({
        amountPaise: totalPayablePaise,
        currency: 'INR',
        receipt: `${flowType.slice(0, 10)}_${Date.now()}`,
        notes: {
          flowType,
          gymId: String(gym._id),
          userId: String(userId),
          supplierGrossPaise: String(taxSplit.supplier.grossAmountPaise),
          platformFeeGrossPaise: String(taxSplit.platform.grossAmountPaise),
        },
      });
    } catch (rzpErr) {
      const rzpMsg =
        rzpErr?.error?.description ||
        rzpErr?.description ||
        rzpErr?.message ||
        'Unable to initialize payment order with Razorpay.';
      throw ApiError.badRequest(rzpMsg);
    }

    const txn = await PaymentTransaction.create({
      orderId: order.id,
      userId,
      gymId: gym._id,
      gymPartnerId: gym.partnerId || '',
      flowType,
      idempotencyKey: String(idempotencyKey || '').trim(),
      amountPaise: totalPayablePaise,
      walletAppliedPaise: 0,
      taxBreakdown: taxSplit,
      currency: order.currency || 'INR',
      status: 'CREATED',
      draftPayload: { ...payload, _invoiceDescription: description },
    });

    return res.status(201).json(
      new ApiResponse(201, {
        walletSettled: false,
        transactionId: txn._id,
        orderId: order.id,
        amountPaise: totalPayablePaise,
        totalPaise: totalPayablePaise,
        supplierGrossPaise: taxSplit.supplier.grossAmountPaise,
        platformFeeGrossPaise: taxSplit.platform.grossAmountPaise,
        taxBreakdown: taxSplit,
        currency: order.currency || 'INR',
        keyId: process.env.RAZORPAY_KEY_ID || '',
        prefill: {
          name: userDoc?.fullName || '',
          email: userDoc?.email || '',
          contact: userDoc?.phone || '',
        },
      }, 'Razorpay order created successfully.')
    );
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/v1/payments/verify
 */
export const verifyPaymentAndFulfill = async (req, res, next) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      throw ApiError.badRequest('razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.');
    }

    const isValidSig = verifyCheckoutSignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    });
    if (!isValidSig) {
      throw ApiError.badRequest('Invalid Razorpay payment signature.');
    }

    const existing = await PaymentTransaction.findOne({ orderId: razorpay_order_id });
    if (!existing) {
      throw ApiError.notFound('Payment order not found.');
    }

    // Strict ownership verification when caller is authenticated
    const callerId = req.user?.userId || req.user?.id || req.user?._id;
    if (callerId && String(existing.userId) !== String(callerId)) {
      throw ApiError.forbidden('You are not authorized to verify this payment order.');
    }

    if (existing.status === 'PAID') {
      return res.status(200).json(
        new ApiResponse(200, {
          alreadyProcessed: true,
          transactionId: existing._id,
          paymentId: existing.paymentId,
          referenceId: existing.referenceId,
          referenceModel: existing.referenceModel,
          supplierInvoiceId: existing.supplierInvoiceId,
          platformInvoiceId: existing.platformInvoiceId,
        }, 'Payment already verified.')
      );
    }

    // Verify captured/authorized status & exact amount directly with Razorpay
    const client = getRazorpayClient();
    const rzpPayment = await client.payments.fetch(razorpay_payment_id);
    if (!rzpPayment || !['captured', 'authorized'].includes(rzpPayment.status)) {
      throw ApiError.badRequest(`Razorpay payment is in '${rzpPayment?.status || 'unknown'}' status and cannot be fulfilled.`);
    }
    if (rzpPayment.order_id && rzpPayment.order_id !== razorpay_order_id) {
      throw ApiError.badRequest('Razorpay payment order_id mismatch.');
    }
    if (Number(rzpPayment.amount) !== Number(existing.amountPaise)) {
      throw ApiError.badRequest('Razorpay payment amount mismatch.');
    }

    const resolvedMethod = normalizeRazorpayMethodLabel(rzpPayment.method);

    const lockedTxn = await PaymentTransaction.findOneAndUpdate(
      { orderId: razorpay_order_id, status: { $in: ['CREATED', 'FAILED'] } },
      {
        $set: {
          status: 'PROCESSING',
          paymentId: razorpay_payment_id,
          signature: razorpay_signature,
        },
      },
      { new: true }
    );

    if (!lockedTxn) {
      const settled = await PaymentTransaction.findOne({ orderId: razorpay_order_id });
      return res.status(200).json(
        new ApiResponse(200, {
          alreadyProcessed: true,
          transactionId: settled?._id,
          paymentId: settled?.paymentId,
          referenceId: settled?.referenceId,
        }, 'Payment is being processed.')
      );
    }

    try {
      const fulfilled = await fulfillTransaction(
        lockedTxn,
        req.user || { userId: lockedTxn.userId },
        resolvedMethod
      );
      lockedTxn.status = 'PAID';
      lockedTxn.referenceId = fulfilled.referenceId;
      lockedTxn.referenceModel = fulfilled.referenceModel;

      // Issue strictly separate Supplier (5% or 0%) + Platform (18%) GST invoices
      const gym = await Gym.findById(lockedTxn.gymId).lean();
      if (gym && !lockedTxn.supplierInvoiceId) {
        const { supplierInvoice, platformInvoice } = await issueTwoInvoicesForTransaction({
          txn: lockedTxn,
          gym,
          userId: lockedTxn.userId,
          referenceId: fulfilled.referenceId,
          referenceModel: fulfilled.referenceModel,
          description: lockedTxn.draftPayload?._invoiceDescription || lockedTxn.flowType,
          taxSplit: lockedTxn.taxBreakdown,
        });
        lockedTxn.supplierInvoiceId = supplierInvoice?._id || null;
        lockedTxn.platformInvoiceId = platformInvoice?._id || null;
      }

      await lockedTxn.save();

      return res.status(200).json(
        new ApiResponse(200, {
          transactionId: lockedTxn._id,
          orderId: lockedTxn.orderId,
          paymentId: lockedTxn.paymentId,
          paymentMethod: resolvedMethod,
          referenceId: fulfilled.referenceId,
          referenceModel: fulfilled.referenceModel,
          supplierInvoiceId: lockedTxn.supplierInvoiceId,
          platformInvoiceId: lockedTxn.platformInvoiceId,
          taxBreakdown: lockedTxn.taxBreakdown,
          data: fulfilled.data,
        }, 'Payment verified and fulfilled successfully.')
      );
    } catch (fulfillErr) {
      lockedTxn.status = 'CREATED';
      lockedTxn.failureReason = fulfillErr.message;
      await lockedTxn.save();
      throw fulfillErr;
    }
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/v1/payments/webhook
 */
export const handleRazorpayWebhook = async (req, res, next) => {
  try {
    const signature = req.headers['x-razorpay-signature'];
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));

    if (!verifyWebhookSignature({ rawBody, signature })) {
      return res.status(400).json({ success: false, message: 'Invalid webhook signature.' });
    }

    const event = JSON.parse(rawBody.toString('utf8'));
    const eventType = event?.event;

    if (eventType === 'payment.captured') {
      const paymentEntity = event?.payload?.payment?.entity;
      const orderId = paymentEntity?.order_id;
      const paymentId = paymentEntity?.id;
      if (orderId && paymentId) {
        const locked = await PaymentTransaction.findOneAndUpdate(
          { orderId, status: 'CREATED' },
          { $set: { status: 'PROCESSING', paymentId } },
          { new: true }
        );
        if (locked) {
          try {
            const resolvedMethod = normalizeRazorpayMethodLabel(paymentEntity?.method);
            const fulfilled = await fulfillTransaction(locked, { userId: locked.userId }, resolvedMethod);
            locked.status = 'PAID';
            locked.referenceId = fulfilled.referenceId;
            locked.referenceModel = fulfilled.referenceModel;

            const gym = await Gym.findById(locked.gymId).lean();
            if (gym && !locked.supplierInvoiceId) {
              const { supplierInvoice, platformInvoice } = await issueTwoInvoicesForTransaction({
                txn: locked,
                gym,
                userId: locked.userId,
                referenceId: fulfilled.referenceId,
                referenceModel: fulfilled.referenceModel,
                description: locked.draftPayload?._invoiceDescription || locked.flowType,
                taxSplit: locked.taxBreakdown,
              });
              locked.supplierInvoiceId = supplierInvoice?._id || null;
              locked.platformInvoiceId = platformInvoice?._id || null;
            }
            await locked.save();
          } catch (err) {
            locked.status = 'CREATED';
            locked.failureReason = err.message;
            await locked.save();
          }
        }
      }
    } else if (eventType === 'payment.failed') {
      const paymentEntity = event?.payload?.payment?.entity;
      if (paymentEntity?.order_id) {
        await PaymentTransaction.findOneAndUpdate(
          { orderId: paymentEntity.order_id, status: 'CREATED' },
          {
            $set: {
              status: 'FAILED',
              paymentId: paymentEntity.id || undefined,
              failureReason: paymentEntity.error_description || 'Payment failed',
            },
          }
        );
      }
    } else if (eventType === 'refund.processed' || eventType === 'refund.failed') {
      const refundEntity = event?.payload?.refund?.entity;
      const nextRefundStatus = eventType === 'refund.processed' ? 'PROCESSED' : 'FAILED';
      if (refundEntity?.payment_id && refundEntity?.id) {
        const updatedTxn = await PaymentTransaction.findOneAndUpdate(
          { paymentId: refundEntity.payment_id, 'refunds.refundId': refundEntity.id },
          { $set: { 'refunds.$.status': nextRefundStatus } },
          { new: true }
        );
        if (updatedTxn && eventType === 'refund.failed') {
          const validRefunded = (updatedTxn.refunds || [])
            .filter((r) => r.status !== 'FAILED')
            .reduce((s, r) => s + (r.amountPaise || 0), 0);
          updatedTxn.status =
            validRefunded <= 0
              ? 'PAID'
              : validRefunded >= updatedTxn.amountPaise
              ? 'REFUNDED'
              : 'PARTIALLY_REFUNDED';
          await updatedTxn.save();
        }
        if (updatedTxn?.referenceId && updatedTxn.referenceModel === 'Booking') {
          await Booking.updateOne(
            { _id: updatedTxn.referenceId },
            { $set: { 'cancellation.refundStatus': nextRefundStatus } }
          ).catch(() => {});
        } else if (updatedTxn?.referenceId && updatedTxn.referenceModel === 'Membership') {
          await Membership.updateOne(
            { _id: updatedTxn.referenceId },
            { $set: { 'cancellation.refundStatus': nextRefundStatus } }
          ).catch(() => {});
        }
      }
    }

    return res.status(200).json({ received: true });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/v1/payments/invoices/:referenceId
 */
export const getInvoicesByReference = async (req, res, next) => {
  try {
    const { referenceId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(referenceId)) {
      throw ApiError.badRequest('Invalid reference ID.');
    }
    const invoices = await Invoice.find({
      $or: [{ referenceId }, { paymentTransactionId: referenceId }],
    })
      .sort({ issuedAt: 1 })
      .lean();
    return res.status(200).json(ApiResponse.success({ invoices }, 'Invoices retrieved successfully.'));
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/v1/payments/invoices
 */
export const listInvoices = async (req, res, next) => {
  try {
    const { gymId, userId, documentType, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (gymId && mongoose.Types.ObjectId.isValid(gymId)) filter.gymId = gymId;
    if (userId && mongoose.Types.ObjectId.isValid(userId)) filter.userId = userId;
    if (documentType) filter.documentType = documentType;
    const skip = (Math.max(1, Number(page)) - 1) * Math.min(100, Math.max(1, Number(limit)));
    const [invoices, total] = await Promise.all([
      Invoice.find(filter).sort({ issuedAt: -1 }).skip(skip).limit(Math.min(100, Number(limit))).lean(),
      Invoice.countDocuments(filter),
    ]);
    return res.status(200).json(ApiResponse.success({ invoices, total }, 'Invoices retrieved.'));
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/v1/payments/checkout-fee-config
 * Returns public platform convenience fee & GST settings for checkout price breakdown.
 */
export const getCheckoutFeeConfig = async (req, res, next) => {
  try {
    const platformConfig = await getPlatformConfig();
    return res.status(200).json(
      ApiResponse.success(
        {
          convenienceFeePercent: Number(platformConfig?.convenienceFeePercent ?? 2),
          convenienceFeeMinInr: Number(platformConfig?.convenienceFeeMinInr ?? 0),
          convenienceFeeFlatInr: Number(platformConfig?.convenienceFeeFlatInr ?? 0),
          gstRatePercent: 18,
        },
        'Checkout fee configuration retrieved.'
      )
    );
  } catch (err) {
    next(err);
  }
};
