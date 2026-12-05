import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { AppColors } from '../theme/appTheme';
import { notificationService } from '../services/notificationService';
import { apiService } from '../services/apiService';

const TYPE_META = {
  CANCELLATION_QUOTE_PROPOSED: { icon: 'gavel', color: '#EA580C', bg: 'rgba(234,88,12,0.12)' },
  CANCELLATION_APPROVED: { icon: 'check-circle', color: '#16A34A', bg: 'rgba(22,163,74,0.12)' },
  CANCELLATION_REJECTED: { icon: 'cancel', color: '#DC2626', bg: 'rgba(220,38,38,0.12)' },
  MEMBERSHIP_RENEWAL_OFFER: { icon: 'autorenew', color: '#7C3AED', bg: 'rgba(124,58,237,0.12)' },
  MEMBERSHIP_EXPIRY_REMINDER: { icon: 'warning', color: '#D97706', bg: 'rgba(217,119,6,0.12)' },
  MEMBERSHIP_ACTIVATED: { icon: 'card-membership', color: '#2563EB', bg: 'rgba(37,99,235,0.12)' },
  GYM_SWITCH_APPROVED: { icon: 'swap-horiz', color: '#16A34A', bg: 'rgba(22,163,74,0.12)' },
  GYM_SWITCH_REJECTED: { icon: 'swap-horiz', color: '#DC2626', bg: 'rgba(220,38,38,0.12)' },
  BOOKING_CONFIRMED: { icon: 'event-available', color: '#2563EB', bg: 'rgba(37,99,235,0.12)' },
  BOOKING_REMINDER: { icon: 'schedule', color: '#7C3AED', bg: 'rgba(124,58,237,0.12)' },
  BOOKING_CANCELLED: { icon: 'event-busy', color: '#DC2626', bg: 'rgba(220,38,38,0.12)' },
  CHECKIN_RECORDED: { icon: 'qr-code-scanner', color: '#059669', bg: 'rgba(5,150,105,0.12)' },
  PAYMENT_SUCCESS: { icon: 'payments', color: '#16A34A', bg: 'rgba(22,163,74,0.12)' },
  REFUND_PROCESSED: { icon: 'account-balance-wallet', color: '#059669', bg: 'rgba(5,150,105,0.12)' },
  ADMIN_ANNOUNCEMENT: { icon: 'campaign', color: '#7C3AED', bg: 'rgba(124,58,237,0.12)' },
  GENERAL: { icon: 'notifications', color: '#2563EB', bg: 'rgba(37,99,235,0.12)' },
};

const formatRelativeTime = (isoDate) => {
  if (!isoDate) return '';
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

export const NotificationsScreen = ({ navigation }) => {
  const { isDark, colors } = useTheme();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadNotifications = useCallback(async () => {
    try {
      const data = await notificationService.getNotifications({ page: 1, limit: 40 });
      setNotifications(Array.isArray(data?.notifications) ? data.notifications : []);
      setUnreadCount(Number(data?.unreadCount || 0));
    } catch (err) {
      console.warn('Failed to load notifications:', err?.message || err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadNotifications();
    }, [loadNotifications])
  );

  const handleRefresh = () => {
    setRefreshing(true);
    loadNotifications();
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      console.warn('Failed to mark all read:', err?.message || err);
    }
  };

  const handlePressNotification = async (item) => {
    if (!item.isRead) {
      notificationService.markAsRead(item._id).catch(() => {});
      setNotifications((prev) =>
        prev.map((n) => (n._id === item._id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    }

    const meta = item.metadata || {};
    const targetScreen = meta.targetScreen;

    try {
      if (targetScreen === 'MembershipDetails' && meta.membershipId) {
        const res = await apiService.get(`/memberships/${meta.membershipId}`);
        const mbr = res?.data?.data || res?.data;
        if (mbr && mbr._id) {
          navigation.navigate('MembershipDetails', { membership: mbr });
          return;
        }
      }
      if (targetScreen === 'BookingDetails' && meta.bookingId) {
        const res = await apiService.get(`/bookings/${meta.bookingId}`);
        const bkg = res?.data?.data || res?.data;
        if (bkg && bkg._id) {
          navigation.navigate('BookingDetails', { booking: bkg });
          return;
        }
      }
      if (targetScreen === 'AttendanceHistory') {
        navigation.navigate('AttendanceHistory');
        return;
      }
    } catch {
      // Fallback to HomeTabs if record fetch fails
    }

    if (targetScreen === 'MyMemberships' || targetScreen === 'MembershipDetails') {
      navigation.navigate('HomeTabs', { initialTab: 'memberships' });
    } else if (targetScreen === 'MyBookings' || targetScreen === 'BookingDetails') {
      navigation.navigate('HomeTabs', { initialTab: 'bookings' });
    }
  };

  const renderItem = ({ item }) => {
    const meta = TYPE_META[item.type] || TYPE_META.GENERAL;
    return (
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => handlePressNotification(item)}
        style={[
          styles.card,
          {
            backgroundColor: item.isRead
              ? isDark ? '#18181B' : '#FFFFFF'
              : isDark ? '#1E293B' : '#F5F3FF',
            borderColor: item.isRead
              ? colors.border
              : isDark ? 'rgba(139,92,246,0.4)' : '#DDD6FE',
          },
        ]}
      >
        <View style={[styles.iconWrap, { backgroundColor: meta.bg }]}>
          <MaterialIcons name={meta.icon} size={22} color={meta.color} />
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
              {item.title}
            </Text>
            <Text style={[styles.timeText, { color: isDark ? '#94A3B8' : '#64748B' }]}>
              {formatRelativeTime(item.createdAt)}
            </Text>
          </View>
          <Text style={[styles.message, { color: isDark ? '#CBD5E1' : '#475569' }]}>
            {item.message}
          </Text>
        </View>
        {!item.isRead && <View style={styles.unreadDot} />}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <MaterialIcons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text
          pointerEvents="none"
          style={[styles.headerTitle, { color: colors.text }]}
        >
          Notifications
        </Text>
        {unreadCount > 0 ? (
          <TouchableOpacity onPress={handleMarkAllRead} style={styles.markAllBtn}>
            <Text style={styles.markAllText}>Mark all read</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.headerSpacer} />
        )}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={AppColors.primaryColor} />
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => String(item._id)}
          renderItem={renderItem}
          contentContainerStyle={notifications.length === 0 ? styles.center : styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={AppColors.primaryColor}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <MaterialIcons
                name="notifications-none"
                size={52}
                color={isDark ? '#475569' : '#CBD5E1'}
              />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>No notifications yet</Text>
              <Text style={[styles.emptySub, { color: isDark ? '#94A3B8' : '#64748B' }]}>
                Updates about your memberships, cancellations, bookings, and check-ins will appear here.
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    position: 'relative',
  },
  backBtn: { padding: 4, zIndex: 1 },
  headerTitle: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '700',
  },
  markAllBtn: { zIndex: 1 },
  headerSpacer: { width: 32 },
  markAllText: { fontSize: 13, fontWeight: '700', color: AppColors.primaryColor },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  listContent: { padding: 16, gap: 12 },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 4,
  },
  title: { fontSize: 14.5, fontWeight: '700', flex: 1 },
  timeText: { fontSize: 11.5, fontWeight: '500' },
  message: { fontSize: 13, lineHeight: 18 },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: AppColors.primaryColor,
    marginTop: 6,
  },
  emptyWrap: { alignItems: 'center', maxWidth: 280 },
  emptyTitle: { fontSize: 16, fontWeight: '700', marginTop: 12, marginBottom: 6 },
  emptySub: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
});

export default NotificationsScreen;
