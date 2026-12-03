import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Notification, { NOTIFICATION_TYPES } from '../src/models/notification.model.js';
import {
  getUserNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from '../src/controllers/notification.controller.js';

describe('Notification Model & Inbox Controller', () => {
  it('supports all required user-app notification types including negotiation & switch', () => {
    const required = [
      'CANCELLATION_QUOTE_PROPOSED',
      'CANCELLATION_APPROVED',
      'CANCELLATION_REJECTED',
      'GYM_SWITCH_APPROVED',
      'GYM_SWITCH_REJECTED',
      'MEMBERSHIP_RENEWAL_OFFER',
      'MEMBERSHIP_EXPIRY_REMINDER',
      'BOOKING_CONFIRMED',
      'BOOKING_REMINDER',
      'BOOKING_CANCELLED',
      'CHECKIN_RECORDED',
      'PAYMENT_SUCCESS',
      'REFUND_PROCESSED',
      'ADMIN_ANNOUNCEMENT',
    ];
    for (const type of required) {
      assert.ok(NOTIFICATION_TYPES.includes(type), `Missing type: ${type}`);
    }
    assert.ok(Notification.schema.path('userId'));
    assert.ok(Notification.schema.path('isRead'));
  });

  it('getUserNotifications returns paginated notifications and unreadCount', async () => {
    const userId = new mongoose.Types.ObjectId().toString();
    const fakeDocs = [
      { _id: 'n1', userId, title: 'Quote Proposed', message: '₹500 refund', isRead: false },
    ];

    const findMock = mock.method(Notification, 'find', () => ({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: async () => fakeDocs,
          }),
        }),
      }),
    }));
    const countMock = mock.method(Notification, 'countDocuments', async (filter) =>
      filter?.isRead === false ? 1 : 1
    );

    const req = { user: { userId }, query: { page: '1', limit: '20' } };
    let statusCode;
    let payload;
    await new Promise((resolve, reject) => {
      const res = {
        status(code) {
          statusCode = code;
          return this;
        },
        json(body) {
          payload = body;
          resolve();
          return this;
        },
      };
      getUserNotifications(req, res, reject);
    });
    assert.equal(statusCode, 200);
    assert.equal(payload.data.unreadCount, 1);
    assert.equal(payload.data.notifications.length, 1);

    findMock.mock.restore();
    countMock.mock.restore();
  });

  it('markNotificationAsRead & markAllNotificationsAsRead update read state', async () => {
    const userId = new mongoose.Types.ObjectId().toString();
    const notifId = new mongoose.Types.ObjectId().toString();

    const findOneAndUpdateMock = mock.method(Notification, 'findOneAndUpdate', async () => ({
      _id: notifId,
      userId,
      isRead: true,
    }));
    const updateManyMock = mock.method(Notification, 'updateMany', async () => ({
      modifiedCount: 3,
    }));

    let resBody;
    await new Promise((resolve, reject) => {
      const res = {
        status() {
          return this;
        },
        json(body) {
          resBody = body;
          resolve();
          return this;
        },
      };
      markNotificationAsRead({ user: { userId }, params: { id: notifId } }, res, reject);
    });
    assert.equal(resBody.data.isRead, true);

    await new Promise((resolve, reject) => {
      const res = {
        status() {
          return this;
        },
        json(body) {
          resBody = body;
          resolve();
          return this;
        },
      };
      markAllNotificationsAsRead({ user: { userId } }, res, reject);
    });
    assert.equal(resBody.data.modifiedCount, 3);

    findOneAndUpdateMock.mock.restore();
    updateManyMock.mock.restore();
  });
});
