import Notification from '../models/notification.model.js';
import User from '../models/user.model.js';
import { sendPushNotification } from './firebase.service.js';

/**
 * Persist an in-app notification for a user and optionally dispatch an FCM push notification.
 * Non-blocking on push/DB errors so core transactions never fail due to notification delivery.
 *
 * @param {object} params
 * @param {string|import('mongoose').Types.ObjectId} params.userId
 * @param {string} params.title
 * @param {string} params.message
 * @param {string} [params.type='GENERAL']
 * @param {object} [params.metadata={}]
 * @param {boolean} [params.push=true]
 */
export const notifyUser = async ({
  userId,
  title,
  message,
  type = 'GENERAL',
  metadata = {},
  push = true,
}) => {
  if (!userId || !title || !message) return null;

  try {
    const notification = await Notification.create({
      userId,
      title: String(title).trim(),
      message: String(message).trim(),
      type,
      metadata: metadata && typeof metadata === 'object' ? metadata : {},
    });

    if (push) {
      try {
        const user = await User.findById(userId).select('fcmTokens preferences').lean();
        const pushEnabled = user?.preferences?.pushNotifications !== false;
        const tokens = Array.isArray(user?.fcmTokens) ? user.fcmTokens : [];

        if (pushEnabled && tokens.length > 0) {
          const result = await sendPushNotification(tokens, {
            title: notification.title,
            body: notification.message,
            data: {
              notificationId: String(notification._id),
              type,
              ...(metadata || {}),
            },
          });

          if (Array.isArray(result?.invalidTokens) && result.invalidTokens.length > 0) {
            await User.findByIdAndUpdate(userId, {
              $pull: { fcmTokens: { $in: result.invalidTokens } },
            }).catch(() => {});
          }
        }
      } catch (pushErr) {
        console.warn('⚠️ Push notification dispatch failed:', pushErr?.message || pushErr);
      }
    }

    return notification;
  } catch (err) {
    console.warn('⚠️ Failed to persist notification:', err?.message || err);
    return null;
  }
};

export default { notifyUser };
