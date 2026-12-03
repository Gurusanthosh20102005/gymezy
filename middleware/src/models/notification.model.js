import mongoose from 'mongoose';

export const NOTIFICATION_TYPES = [
  'MEMBERSHIP_ACTIVATED',
  'MEMBERSHIP_EXPIRY_REMINDER',
  'MEMBERSHIP_RENEWAL_OFFER',
  'CANCELLATION_QUOTE_PROPOSED',
  'CANCELLATION_APPROVED',
  'CANCELLATION_REJECTED',
  'GYM_SWITCH_APPROVED',
  'GYM_SWITCH_REJECTED',
  'BOOKING_CONFIRMED',
  'BOOKING_REMINDER',
  'BOOKING_CANCELLED',
  'CHECKIN_RECORDED',
  'PAYMENT_SUCCESS',
  'REFUND_PROCESSED',
  'ADMIN_ANNOUNCEMENT',
  'GENERAL',
];

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      default: 'GENERAL',
      index: true,
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: {
      type: Date,
      default: null,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });

const Notification =
  mongoose.models.Notification || mongoose.model('Notification', notificationSchema);

export default Notification;
