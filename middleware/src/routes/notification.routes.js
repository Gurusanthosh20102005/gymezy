import { Router } from 'express';
import {
  registerDeviceToken,
  removeDeviceToken,
  sendTestNotification,
  getUserNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from '../controllers/notification.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';

const router = Router();

// All notification routes require authentication
router.get('/', authenticate, getUserNotifications);
router.patch('/read-all', authenticate, markAllNotificationsAsRead);
router.patch('/:id/read', authenticate, markNotificationAsRead);
router.post('/device-token', authenticate, registerDeviceToken);
router.delete('/device-token', authenticate, removeDeviceToken);
router.post('/test', authenticate, sendTestNotification);

export default router;
