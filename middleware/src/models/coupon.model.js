import mongoose from 'mongoose';

export const COUPON_DISCOUNT_TYPES = ['PERCENT', 'FLAT'];
export const COUPON_SCOPES = ['ALL', 'MEMBERSHIP', 'GYM_SESSION', 'GROUP_CLASS'];
export const COUPON_VISIBILITY = ['PUBLIC', 'PRIVATE'];
export const COUPON_CODE_REGEX = /^[A-Z0-9_-]{3,24}$/;
export const COUPON_MAX_PERCENT = 95;

const couponSchema = new mongoose.Schema(
  {
    gymId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Gym',
      required: [true, 'Gym ID is required'],
      index: true,
    },
    code: {
      type: String,
      required: [true, 'Coupon code is required'],
      uppercase: true,
      trim: true,
      minlength: 3,
      maxlength: 24,
      match: [COUPON_CODE_REGEX, 'Coupon code must be 3-24 uppercase letters, numbers, hyphens, or underscores'],
    },
    title: {
      type: String,
      trim: true,
      maxlength: 80,
      default: '',
    },
    discountType: {
      type: String,
      enum: COUPON_DISCOUNT_TYPES,
      required: true,
      default: 'PERCENT',
    },
    discountValue: {
      type: Number,
      required: [true, 'Discount value is required'],
      min: [1, 'Discount value must be at least 1'],
    },
    maxDiscountAmount: {
      type: Number,
      default: null,
      min: [1, 'Maximum discount must be at least 1'],
    },
    minOrderAmount: {
      type: Number,
      default: 0,
      min: [0, 'Minimum order amount cannot be negative'],
    },
    applicableTo: {
      type: String,
      enum: COUPON_SCOPES,
      default: 'ALL',
    },
    visibility: {
      type: String,
      enum: COUPON_VISIBILITY,
      default: 'PUBLIC',
    },
    validFrom: {
      type: Date,
      required: [true, 'Valid from date is required'],
    },
    validUntil: {
      type: Date,
      required: [true, 'Valid until date is required'],
    },
    usageLimit: {
      type: Number,
      default: null,
      min: [1, 'Usage limit must be at least 1'],
    },
    perUserLimit: {
      type: Number,
      default: 1,
      min: [1, 'Per-user limit must be at least 1'],
    },
    usedCount: {
      type: Number,
      default: 0,
      min: [0, 'Used count cannot be negative'],
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

// Strictly enforce unique coupon code per gym (Gym A and Gym B are isolated)
couponSchema.index({ gymId: 1, code: 1 }, { unique: true });
couponSchema.index({ gymId: 1, isActive: 1, visibility: 1, validUntil: 1 });

export const Coupon = mongoose.model('Coupon', couponSchema);

const couponRedemptionSchema = new mongoose.Schema(
  {
    couponId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Coupon',
      required: true,
      index: true,
    },
    gymId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Gym',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    orderType: {
      type: String,
      enum: ['BOOKING', 'MEMBERSHIP'],
      required: true,
    },
    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    code: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    discountAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    redeemedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

couponRedemptionSchema.index({ couponId: 1, userId: 1 });

export const CouponRedemption = mongoose.model('CouponRedemption', couponRedemptionSchema);

export default Coupon;
