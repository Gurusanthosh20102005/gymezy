import { Platform, PermissionsAndroid } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiService from './apiService';

const FCM_TOKEN_STORAGE_KEY = 'gymezy_fcm_token';

/**
 * Mobile Push Notification Service
 * Manages device registration with GYMEZY backend
 */
class NotificationService {
  /**
   * Request notification permission from the user (Android 13+ runtime permission)
   * @returns {Promise<boolean>}
   */
  async requestNotificationPermission() {
    if (Platform.OS === 'android' && Platform.Version >= 33) {
      try {
        const permission =
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS || 'android.permission.POST_NOTIFICATIONS';
        const alreadyGranted = await PermissionsAndroid.check(permission);
        if (alreadyGranted) return true;
        const granted = await PermissionsAndroid.request(permission);
        return granted === PermissionsAndroid.RESULTS.GRANTED;
      } catch (err) {
        console.warn('⚠️ Error requesting POST_NOTIFICATIONS permission:', err.message);
        return false;
      }
    }
    return true;
  }

  /**
   * Safely resolve @react-native-firebase/messaging if native module is linked
   */
  getMessaging() {
    try {
      const mod = require('@react-native-firebase/messaging');
      const fn = mod?.default || mod;
      if (typeof fn === 'function') return fn;
      if (typeof mod?.getMessaging === 'function') return () => mod.getMessaging();
      return null;
    } catch {
      return null;
    }
  }

  /**
   * Fetch FCM device token and register it with GYMEZY backend, plus attach token refresh listener
   */
  async syncDeviceToken() {
    const messaging = this.getMessaging();
    if (typeof messaging !== 'function') return null;

    try {
      const msgInstance = messaging();
      if (!msgInstance || typeof msgInstance.getToken !== 'function') return null;
      if (Platform.OS === 'ios' && typeof msgInstance.registerDeviceForRemoteMessages === 'function') {
        await msgInstance.registerDeviceForRemoteMessages();
        await msgInstance.requestPermission();
      }
      const token = await msgInstance.getToken();
      if (token) {
        await this.registerDeviceToken(token, { force: true });
      }
      if (!this._listenersAttached) {
        this._listenersAttached = true;
        msgInstance.onTokenRefresh((newToken) => {
          this.registerDeviceToken(newToken, { force: true });
        });
        msgInstance.onMessage((remoteMessage) => {
          this.handleNotificationMessage(remoteMessage);
        });
      }
      return token || null;
    } catch (err) {
      console.warn('⚠️ Failed to sync FCM device token:', err?.message || err);
      return null;
    }
  }

  /**
   * Register device token with GYMEZY backend
   * @param {string} token - FCM device token
   */
  async registerDeviceToken(token, { force = false } = {}) {
    if (!token) return;

    try {
      if (!force) {
        const storedToken = await AsyncStorage.getItem(FCM_TOKEN_STORAGE_KEY);
        if (storedToken === token) {
          return; // Already registered
        }
      }

      await apiService.post('/notifications/device-token', { token });
      await AsyncStorage.setItem(FCM_TOKEN_STORAGE_KEY, token);
      console.log('✅ FCM token registered with backend successfully.');
    } catch (err) {
      console.warn('⚠️ Failed to register FCM token with backend:', err.message);
    }
  }

  /**
   * Unregister device token from GYMEZY backend on logout
   */
  async unregisterDeviceToken() {
    try {
      const token = await AsyncStorage.getItem(FCM_TOKEN_STORAGE_KEY);
      if (token) {
        await apiService.delete(`/notifications/device-token?token=${encodeURIComponent(token)}`);
        await AsyncStorage.removeItem(FCM_TOKEN_STORAGE_KEY);
        console.log('✅ FCM token unregistered from backend.');
      }
    } catch (err) {
      console.warn('⚠️ Failed to unregister FCM token:', err.message);
    }
  }

  /**
   * Fetch paginated in-app notifications + unreadCount
   */
  async getNotifications({ page = 1, limit = 20 } = {}) {
    const res = await apiService.get(`/notifications?page=${page}&limit=${limit}`);
    return res?.data?.data || res?.data || { notifications: [], unreadCount: 0, pagination: {} };
  }

  /**
   * Mark a single notification as read
   */
  async markAsRead(notificationId) {
    if (!notificationId) return null;
    const res = await apiService.patch(`/notifications/${notificationId}/read`);
    this.notifyListeners({ type: 'READ', notificationId });
    return res?.data?.data || res?.data;
  }

  /**
   * Mark all notifications as read
   */
  async markAllAsRead() {
    const res = await apiService.patch('/notifications/read-all');
    this.notifyListeners({ type: 'READ_ALL' });
    return res?.data?.data || res?.data;
  }

  subscribe(listener) {
    if (!this._listeners) this._listeners = new Set();
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  notifyListeners(event) {
    if (!this._listeners) return;
    this._listeners.forEach((cb) => {
      try {
        cb(event);
      } catch {
        // ignore listener errors
      }
    });
  }

  /**
   * Handle incoming push notification payload
   * @param {{ notification: { title: string, body: string }, data?: Record<string, string> }} remoteMessage
   */
  handleNotificationMessage(remoteMessage) {
    if (!remoteMessage) return;

    const { notification, data } = remoteMessage;
    console.log('🔔 Received Push Notification:', notification?.title, notification?.body, data);
    this.notifyListeners({ type: 'PUSH_RECEIVED', notification, data });
  }
}

export const notificationService = new NotificationService();
export default notificationService;
