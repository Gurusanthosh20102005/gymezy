import mongoose from 'mongoose';
import crypto from 'node:crypto';

export const BOOKING_TYPES = ['SECTION', 'GROUP_CLASS', 'GYM_SESSION'];
export const BOOKING_STATUS = ['Upcoming', 'Active', 'Checked-in', 'Attended', 'Completed', 'Cancelled', 'Cancellation_Requested'];
export const BOOKING_CANCELLATION_STATUS = ['PENDING_GYM_APPROVAL', 'APPROVED', 'REJECTED', 'DIRECT_CANCELLED'];
export const BOOKING_SOURCES = ['APP', 'WALK_IN'];
export const PAYMENT_METHODS = ['Razorpay', 'UPI', 'Card', 'Net Banking', 'Cash', 'Wallet', 'Online', 'GPay', 'POS', 'COD'];
export const PAYMENT_STATUS = ['Completed', 'Pending', 'Failed', 'Refunded'];

const bookingSchema = new mongoose.Schema(
  {
    bookingId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true,
    },
    gymId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Gym',
      required: [true, 'Gym ID is required'],
      index: true,
    },
    sectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Section',
      default: null,
      index: true,
    },
    trainerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
      index: true,
    },
    bookingType: {
      type: String,
      enum: BOOKING_TYPES,
      default: 'SECTION',
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Booking title is required'],
      trim: true,
      maxlength: 150,
    },
    category: {
      type: String,
      trim: true,
      default: 'general',
    },
    startDate: {
      type: Date,
      default: null,
    },
    endDate: {
      type: Date,
      default: null,
    },
    timeSlot: {
      type: String,
      trim: true,
      default: '',
    },
    durationDays: {
      type: Number,
      default: 1,
      min: 1,
    },
    sessionsCount: {
      type: Number,
      default: 1,
      min: 1,
    },
    pricing: {
      subtotal: { type: Number, required: true, min: 0 },
      discount: { type: Number, default: 0, min: 0 },
      couponCode: { type: String, default: null, trim: true, uppercase: true },
      totalAmount: { type: Number, required: true, min: 0 },
      currency: { type: String, default: 'INR', trim: true },
    },
    payment: {
      method: {
        type: String,
        enum: PAYMENT_METHODS,
        default: 'UPI',
      },
      status: {
        type: String,
        enum: PAYMENT_STATUS,
        default: 'Completed',
      },
      transactionId: {
        type: String,
        required: true,
        trim: true,
      },
      walletAmountApplied: {
        type: Number,
        default: 0,
        min: 0,
      },
      paidAt: {
        type: Date,
        default: Date.now,
      },
    },
    entryOtp: {
      type: String,
      trim: true,
      index: true,
    },
    qrCodeData: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      enum: BOOKING_STATUS,
      default: 'Upcoming',
      index: true,
    },
    source: {
      type: String,
      enum: BOOKING_SOURCES,
      default: 'APP',
      index: true,
    },
    walkInDetails: {
      bookedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null },
      bookedByName: { type: String, trim: true, default: '' },
      notes: { type: String, trim: true, default: '' },
    },
    cancellation: {
      cancelledAt: { type: Date, default: null },
      reason: { type: String, trim: true, default: '' },
      refundAmount: { type: Number, default: 0, min: 0 },
      deductedAmount: { type: Number, default: 0, min: 0 },
      consumedDays: { type: Number, default: 0, min: 0 },
      totalDays: { type: Number, default: 0, min: 0 },
      refundStatus: {
        type: String,
        enum: ['NONE', 'INITIATED', 'COMPLETED', 'FAILED'],
        default: 'NONE',
      },
      cancellationStatus: {
        type: String,
        enum: ['PENDING_GYM_APPROVAL', 'APPROVED', 'REJECTED', 'DIRECT_CANCELLED'],
        default: null,
      },
      requestedAt: { type: Date, default: null },
      reviewedAt: { type: Date, default: null },
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      rejectionReason: { type: String, trim: true, default: '' },
    },
    isCustomDates: {
      type: Boolean,
      default: false,
      index: true,
    },
    attendedSessionsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    attendanceHistory: [
      {
        attendedAt: { type: Date, default: Date.now },
        method: { type: String, default: 'QR' },
        area: { type: String, default: '' },
      },
    ],
    customDates: [
      {
        date: { type: Date, required: true },
        status: {
          type: String,
          enum: [
            'Scheduled',
            'Upcoming',
            'Attended',
            'Missed',
            'Reschedule_Requested',
            'Reschedule_Proposed',
            'Rescheduled',
          ],
          default: 'Scheduled',
        },
        attendedAt: { type: Date, default: null },
        dailyOtp: { type: String, default: null },
        requestedDate: { type: Date, default: null },
        proposedDate: { type: Date, default: null },
        rescheduledTo: { type: Date, default: null },
        reason: { type: String, default: '', trim: true },
      },
    ],
  },
  {
    timestamps: true,
  }
);

// Pre-save hook: auto-assign 6-digit entry OTP & qrCodeData if not provided
bookingSchema.pre('save', function () {
  if (this.isCustomDates && Array.isArray(this.customDates) && this.customDates.length > 0) {
    const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const todaySession = this.customDates.find((item) => {
      if (!item.date) return false;
      const dStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(item.date));
      return dStr === todayStr && item.status === 'Scheduled';
    });
    if (todaySession) {
      if (!todaySession.dailyOtp) {
        todaySession.dailyOtp = crypto.randomInt(100000, 1000000).toString();
      }
      this.entryOtp = todaySession.dailyOtp;
    } else {
      this.entryOtp = null;
    }
  } else if (!this.entryOtp && this.status !== 'Cancelled') {
    this.entryOtp = crypto.randomInt(100000, 1000000).toString();
  }

  this.qrCodeData = JSON.stringify({
    bookingId: this.bookingId,
    entryOtp: this.entryOtp,
    gymId: this.gymId,
    sectionId: this.sectionId,
    userId: this.userId,
  });
});

// Compound index guaranteeing uniqueness of bookingId per gym
bookingSchema.index({ gymId: 1, bookingId: 1 }, { unique: true });

// Compound partial index to prevent duplicate active bookings for the same section
bookingSchema.index(
  { sectionId: 1, userId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      sectionId: { $type: 'objectId' },
      status: { $in: ['Upcoming', 'Active'] },
    },
    name: 'unique_active_section_booking',
  }
);

export const Booking = mongoose.model('Booking', bookingSchema);

// Drop legacy global unique index on bookingId_1 if it exists so gyms can share BK101, BK102, etc.
const dropLegacyBookingIdIndex = async () => {
  try {
    const indexes = await Booking.collection.indexes();
    const legacy = indexes.find((idx) => idx.name === 'bookingId_1' && idx.unique);
    if (legacy) {
      await Booking.collection.dropIndex('bookingId_1');
      console.log('[BOOKING MODEL] Dropped legacy global unique index bookingId_1');
    }
  } catch {
    // Collection may not exist yet or index already dropped
  }
};

if (mongoose.connection.readyState === 1) {
  dropLegacyBookingIdIndex();
} else {
  mongoose.connection.once('open', dropLegacyBookingIdIndex);
}

export default Booking;
