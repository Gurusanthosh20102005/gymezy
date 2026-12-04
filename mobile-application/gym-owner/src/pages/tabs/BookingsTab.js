import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useDebounce } from '../../hooks/useDebounce';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  RefreshControl,
  ActivityIndicator,
  Image,
  Linking,
  Alert,
  Modal,
} from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeContext';
import { AppColors } from '../../theme/appTheme';
import { useToast } from '../../widgets/CustomScaffoldMessage';
import { useAuth } from '../../context/AuthContext';
import { apiService } from '../../services/apiService';
import { AddWalkInBookingModal } from '../../widgets/AddWalkInBookingModal';
import { SkeletonBookingRow } from '../../widgets/Skeleton';
import { DatePickerField, toIsoDate } from '../../widgets/DatePickerField';

export const SOURCE_FILTERS = [
  { key: 'ALL', label: 'All Sources' },
  { key: 'APP', label: 'GYMEZY App' },
  { key: 'WALK_IN', label: 'Front-Desk Walk-in' },
];

export const STATUS_FILTERS = ['All', 'Upcoming', 'Checked-in', 'Cancellation Requests', 'Completed', 'Cancelled'];

export const TYPE_FILTERS = ['All', 'Gym Session', 'Group Class', 'Walk-in Pass'];

export const BookingsTab = ({ topInset, navigation }) => {
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const { gym, user } = useAuth();

  const targetGymId = gym?._id || gym?.id || user?.gymId;

  // Data States
  const [bookings, setBookings] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Search & Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSource, setSelectedSource] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [selectedType, setSelectedType] = useState('All');
  const [selectedDateRange, setSelectedDateRange] = useState('All Dates');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [showFilterModal, setShowFilterModal] = useState(false);

  // Modal State
  const [showAddWalkInModal, setShowAddWalkInModal] = useState(false);
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const [reviewLoadingId, setReviewLoadingId] = useState(null);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [actionLoadingId, setActionLoadingId] = useState(null);

  // Pagination State (Infinite Scroll)
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const debouncedSearch = useDebounce(searchQuery, 300);

  // Reset to page 1 on filter or search change
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, selectedSource, selectedStatus, selectedType, selectedDateRange, customStartDate, customEndDate]);

  // Fetch Bookings from API (Server-side middleware search & pagination)
  const fetchBookings = useCallback(async () => {
    if (!targetGymId) return;
    try {
      const params = {
        page,
        limit: 10,
      };
      if (selectedSource !== 'ALL') {
        params.source = selectedSource;
      }
      if (selectedStatus !== 'All') {
        params.status = selectedStatus;
      }
      if (selectedType !== 'All') {
        params.bookingType = selectedType;
      }
      if (selectedDateRange !== 'All Dates') {
        const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const now = new Date();
        if (selectedDateRange === 'Today') {
          params.startDate = fmt(now);
          params.endDate = fmt(now);
        } else if (selectedDateRange === 'Yesterday') {
          const y = new Date(now);
          y.setDate(now.getDate() - 1);
          params.startDate = fmt(y);
          params.endDate = fmt(y);
        } else if (selectedDateRange === 'This Week') {
          const s = new Date(now);
          s.setDate(now.getDate() - now.getDay());
          params.startDate = fmt(s);
          params.endDate = fmt(now);
        } else if (selectedDateRange === 'This Month') {
          const s = new Date(now.getFullYear(), now.getMonth(), 1);
          const e = new Date(now.getFullYear(), now.getMonth() + 1, 0);
          params.startDate = fmt(s);
          params.endDate = fmt(e);
        } else if (selectedDateRange === 'Custom Range') {
          if (customStartDate) params.startDate = customStartDate;
          if (customEndDate) params.endDate = customEndDate;
        }
      }
      if (debouncedSearch && debouncedSearch.trim()) {
        params.search = debouncedSearch.trim();
      }
      const res = await apiService.getGymBookings(targetGymId, params);
      const rawList = res?.data || res?.bookings || (Array.isArray(res) ? res : []);

      const mapped = rawList.map((b) => {
        const startDateStr = b.startDate
          ? new Date(b.startDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
          : (b.date || 'Today');
        const isWalkIn = b.source === 'WALK_IN' || b.bookingType === 'WALK_IN';
        return {
          key: String(b._id || b.bookingId || Math.random()),
          _id: b._id,
          bookingId: b.bookingId || (b._id ? `BK${String(b._id).slice(-4).toUpperCase()}` : '-'),
          customerId: b.userId?.customerId || b.customerId || (b.userId?._id ? `CUST${String(b.userId._id).slice(-4).toUpperCase()}` : '-'),
          customerName: b.userId?.fullName || b.userId?.name || b.customerName || 'Guest Visitor',
          phone: b.userId?.phone || b.phone || '',
          avatar: b.userId?.avatar || b.userId?.profileImage || b.userId?.profilePicture || b.customerAvatar || b.profileImage || b.avatar || null,
          type: b.bookingType === 'GROUP_CLASS'
            ? 'Group Class'
            : b.bookingType === 'GYM_SESSION'
            ? 'Gym Session'
            : isWalkIn
            ? 'Walk-in Pass'
            : 'App Booking',
          source: b.source || (isWalkIn ? 'WALK_IN' : 'APP'),
          date: startDateStr,
          time: b.timeSlot || b.time || '07:00 AM',
          amount: `₹${Number(b.pricing?.totalAmount ?? b.amountPaid ?? b.amount ?? 0).toLocaleString('en-IN')}`,
          status: b.status === 'Attended' ? 'Checked-in' : (b.status || 'Active'),
          payment: b.payment?.method || b.paymentMethod || 'Cash',
          isCustomDates: b.isCustomDates,
          customDates: b.customDates || [],
          trainerName: b.trainerId?.name || b.trainerName || (typeof b.trainerId === 'string' && !/^[0-9a-fA-F]{24}$/.test(b.trainerId.trim()) ? b.trainerId.trim() : null),
          cancellation: b.cancellation || null,
        };
      });

      if (page > 1) {
        setBookings((prev) => {
          const seen = new Set(prev.map((item) => item.key));
          return [...prev, ...mapped.filter((item) => !seen.has(item.key))];
        });
      } else {
        setBookings(mapped);
      }
      setTotalPages(res?.pagination?.totalPages || res?.totalPages || Math.ceil((res?.total || rawList.length) / 10) || 1);
      setTotalCount(res?.pagination?.total ?? res?.total ?? rawList.length);
    } catch (err) {
      console.warn('Error fetching bookings:', err.message);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
      setIsLoadingMore(false);
    }
  }, [targetGymId, selectedSource, selectedStatus, selectedType, selectedDateRange, customStartDate, customEndDate, debouncedSearch, page]);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  const onRefresh = async () => {
    setIsRefreshing(true);
    if (page !== 1) {
      setPage(1);
    } else {
      await fetchBookings();
    }
  };

  const handleLoadMore = useCallback(() => {
    if (isLoading || isLoadingMore || isRefreshing || page >= totalPages) return;
    setIsLoadingMore(true);
    setPage((prev) => prev + 1);
  }, [isLoading, isLoadingMore, isRefreshing, page, totalPages]);

  // 1-Tap Check-in Action
  const handleCheckInBooking = async (bookingOrKey) => {
    const bookingId =
      typeof bookingOrKey === 'string'
        ? bookingOrKey
        : bookingOrKey?.key || bookingOrKey?._id || bookingOrKey?.id;
    if (!bookingId) return;

    try {
      setActionLoadingId(bookingId);
      await apiService.checkInBooking(bookingId);
      showToast({ message: 'Booking checked-in successfully!', isSuccess: true });
      setSelectedBooking((prev) =>
        prev && (prev.key === bookingId || prev._id === bookingId)
          ? { ...prev, status: 'Checked-in' }
          : prev
      );
      await fetchBookings();
    } catch (err) {
      showToast({ message: err.message || 'Failed to check-in booking.', isSuccess: false });
    } finally {
      setActionLoadingId(null);
    }
  };

  // Cancel Booking Action
  const handleCancelBooking = (booking) => {
    const bookingId = booking?.key || booking?._id || booking?.id;
    if (!bookingId) return;

    Alert.alert(
      'Cancel Booking',
      `Are you sure you want to cancel ${booking.customerName || 'this'}'s booking (#${booking.bookingId || ''})?`,
      [
        { text: 'Keep Booking', style: 'cancel' },
        {
          text: 'Cancel Booking',
          style: 'destructive',
          onPress: async () => {
            try {
              setActionLoadingId(bookingId);
              await apiService.cancelBooking(bookingId, { reason: 'Cancelled by gym owner' });
              showToast({ message: 'Booking cancelled successfully.', isSuccess: true });
              setSelectedBooking(null);
              await fetchBookings();
            } catch (err) {
              showToast({ message: err.message || 'Failed to cancel booking.', isSuccess: false });
            } finally {
              setActionLoadingId(null);
            }
          },
        },
      ]
    );
  };

  // 1-Tap Call & WhatsApp
  const handleCall = (phone) => {
    if (!phone) return;
    Linking.openURL(`tel:${phone.replace(/\s+/g, '')}`).catch(() => {
      Alert.alert('Dialer', `Calling ${phone}`);
    });
  };

  const handleReviewCancellation = async (bookingId, action, reason = '') => {
    setReviewLoadingId(bookingId);
    try {
      await apiService.reviewBookingCancellation(bookingId, { action, reason });
      showToast({
        message: action === 'ACCEPT' ? 'Cancellation approved & refund initiated.' : 'Cancellation request rejected.',
        isError: false,
      });
      await fetchBookings();
    } catch (err) {
      showToast({
        message: err?.message || 'Failed to review cancellation request.',
        isError: true,
      });
    } finally {
      setReviewLoadingId(null);
    }
  };

  const handleWhatsApp = (phone, name) => {
    if (!phone) return;
    const clean = phone.replace(/[^0-9]/g, '');
    const gymName = gym?.name || 'our gym';
    const text = `Hi ${name}, greeting from ${gymName}! How can we help you with your booking?`;
    Linking.openURL(`whatsapp://send?phone=${clean}&text=${encodeURIComponent(text)}`).catch(() => {
      Alert.alert('WhatsApp', `Opening WhatsApp for ${name} (${phone})`);
    });
  };

  // Filtered Bookings
  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      // Source filter
      const matchesSource =
        selectedSource === 'ALL'
          ? true
          : selectedSource === 'WALK_IN'
          ? b.source === 'WALK_IN'
          : b.source === 'APP';

      // Status filter
      const matchesStatus =
        selectedStatus === 'All'
          ? true
          : selectedStatus === 'Upcoming'
          ? b.status === 'Upcoming' || b.status === 'Active' || b.status === 'Confirmed'
          : selectedStatus === 'Checked-in'
          ? b.status === 'Checked-in' || b.status === 'Attended'
          : selectedStatus === 'Cancellation Requests'
          ? b.status === 'Cancellation_Requested' || b.cancellation?.cancellationStatus === 'PENDING_GYM_APPROVAL'
          : b.status === selectedStatus;

      // Type filter
      const matchesType =
        selectedType === 'All'
          ? true
          : b.type.toLowerCase().includes(selectedType.toLowerCase());

      // Search query
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        q === '' ||
        (b.customerName && b.customerName.toLowerCase().includes(q)) ||
        (b.bookingId && b.bookingId.toLowerCase().includes(q)) ||
        (b.customerId && b.customerId.toLowerCase().includes(q)) ||
        (b.phone && b.phone.includes(q));

      return matchesSource && matchesStatus && matchesType && matchesSearch;
    });
  }, [bookings, selectedSource, selectedStatus, selectedType, searchQuery]);

  // Dynamic Key Metrics (matching Web Console)
  const totalBookingsCount = bookings.length;
  const walkInCount = bookings.filter((b) => b.source === 'WALK_IN').length;
  const appBookingsCount = bookings.filter((b) => b.source === 'APP').length;
  const checkedInCount = bookings.filter((b) => b.status === 'Checked-in' || b.status === 'Attended').length;

  return (
    <View style={[styles.container, { backgroundColor: isDark ? AppColors.darkBackground : AppColors.lightBackground }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: topInset + 12,
            paddingBottom: 120 + Math.max(insets.bottom, 24),
          },
        ]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={({ nativeEvent }) => {
          const { layoutMeasurement, contentOffset, contentSize } = nativeEvent;
          if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 250) {
            handleLoadMore();
          }
        }}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onRefresh}
            colors={[AppColors.primaryColor]}
            tintColor={AppColors.primaryColor}
          />
        }
      >
        {/* 1. Header Bar */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1, marginRight: 10 }}>
            <Text style={[styles.pageTitle, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
              Bookings & Passes
            </Text>
            <Text style={[styles.pageSubtitle, { color: isDark ? 'rgba(255,255,255,0.6)' : '#64748B' }]}>
              {totalBookingsCount} passes and session bookings • Desk & App
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => setShowHeaderMenu(true)}
            activeOpacity={0.75}
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
              backgroundColor: isDark ? AppColors.darkCard : '#FFFFFF',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MaterialIcons name="more-vert" size={20} color={isDark ? '#FFFFFF' : '#0F172A'} />
          </TouchableOpacity>
          {/* cmd walk-in button
          <TouchableOpacity
            style={styles.headerActionBtn}
            onPress={() => setShowAddWalkInModal(true)}
            activeOpacity={0.85}
          >
            <MaterialIcons name="person-add" size={17} color="#FFFFFF" />
            <Text style={styles.headerActionBtnText}>+ Add Walk-in</Text>
          </TouchableOpacity>
          cmd walk-in button */}
        </View>

        {/* 2. Minimal Key Metrics Strip */}
        <View style={styles.statCardsGrid}>
          {[
            { label: 'Total', value: totalBookingsCount, icon: 'confirmation-number', color: '#10B981' },
            { label: 'Walk-in', value: walkInCount, icon: 'person-add', color: '#7C3AED' },
            { label: 'App', value: appBookingsCount, icon: 'smartphone', color: '#2563EB' },
            { label: 'Checked-in', value: checkedInCount, icon: 'how-to-reg', color: '#059669' },
          ].map((m) => (
            <View
              key={m.label}
              style={[
                styles.statCard,
                {
                  backgroundColor: isDark ? AppColors.darkCard : '#FFFFFF',
                  borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
                },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <MaterialIcons name={m.icon} size={14} color={m.color} />
                <Text style={[styles.statCardValue, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
                  {m.value}
                </Text>
              </View>
              <Text style={[styles.statCardTitle, { color: isDark ? '#94A3B8' : '#64748B' }]} numberOfLines={1}>
                {m.label}
              </Text>
            </View>
          ))}
        </View>

        {/* 3. Search Bar */}
        <View style={styles.searchRow}>
          <View
            style={[
              styles.searchContainer,
              {
                backgroundColor: isDark ? AppColors.darkCard : '#FFFFFF',
                borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
              },
            ]}
          >
            <MaterialIcons
              name="search"
              size={20}
              color={isDark ? 'rgba(255,255,255,0.6)' : '#64748B'}
              style={{ marginRight: 8 }}
            />
            <TextInput
              style={[styles.searchInput, { color: isDark ? '#FFFFFF' : '#0F172A' }]}
              placeholder="Search customer name, booking ID, phone..."
              placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <MaterialIcons name="close" size={18} color={isDark ? '#94A3B8' : '#64748B'} />
              </TouchableOpacity>
            )}
          </View>

          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => setShowFilterModal(true)}
            style={[
              styles.filterIconBtn,
              {
                backgroundColor:
                  selectedType !== 'All' || selectedSource !== 'ALL' || selectedStatus !== 'All' || selectedDateRange !== 'All Dates'
                    ? AppColors.primaryColor
                    : isDark
                    ? AppColors.darkCard
                    : '#FFFFFF',
                borderColor:
                  selectedType !== 'All' || selectedSource !== 'ALL' || selectedStatus !== 'All' || selectedDateRange !== 'All Dates'
                    ? AppColors.primaryColor
                    : isDark
                    ? AppColors.darkBorder
                    : '#E2E8F0',
              },
            ]}
          >
            <MaterialIcons
              name="tune"
              size={20}
              color={
                selectedType !== 'All' || selectedSource !== 'ALL' || selectedStatus !== 'All' || selectedDateRange !== 'All Dates'
                  ? '#FFFFFF'
                  : isDark
                  ? '#FFFFFF'
                  : '#0F172A'
              }
            />
            {(selectedType !== 'All' || selectedSource !== 'ALL' || selectedStatus !== 'All' || selectedDateRange !== 'All Dates') && (
              <View style={styles.filterActiveDot} />
            )}
          </TouchableOpacity>
        </View>

        {/* 6. Bookings List Content */}
        {isLoading ? (
          <View style={{ paddingTop: 8 }}>
            <SkeletonBookingRow />
            <SkeletonBookingRow />
            <SkeletonBookingRow />
          </View>
        ) : filteredBookings.length === 0 ? (
          <View
            style={[
              styles.emptyState,
              { backgroundColor: isDark ? AppColors.darkCard : '#FFFFFF', borderColor: isDark ? AppColors.darkBorder : '#E2E8F0' },
            ]}
          >
            <MaterialIcons
              name="confirmation-number"
              size={48}
              color={isDark ? 'rgba(255,255,255,0.2)' : '#CBD5E1'}
            />
            <Text style={[styles.emptyTitle, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
              No Bookings Found
            </Text>
            <Text style={[styles.emptySub, { color: isDark ? '#94A3B8' : '#64748B' }]}>
              {searchQuery
                ? 'No bookings match your search query.'
                : 'No day pass or session bookings recorded under this filter.'}
            </Text>
            <TouchableOpacity
            onPress={() => setShowHeaderMenu(true)}
            activeOpacity={0.75}
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
              backgroundColor: isDark ? AppColors.darkCard : '#FFFFFF',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MaterialIcons name="more-vert" size={20} color={isDark ? '#FFFFFF' : '#0F172A'} />
          </TouchableOpacity>
          {/* cmd walk-in button
            <TouchableOpacity
              style={styles.emptyActionBtn}
              onPress={() => setShowAddWalkInModal(true)}
              activeOpacity={0.85}
            >
              <MaterialIcons name="person-add" size={17} color="#FFFFFF" />
              <Text style={styles.emptyActionBtnText}>Add Walk-in Pass</Text>
            </TouchableOpacity>
            cmd walk-in button */}
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {filteredBookings.map((b) => {
              const isCheckedIn = b.status === 'Checked-in' || b.status === 'Attended';
              const isUpcoming = b.status === 'Upcoming' || b.status === 'Active' || b.status === 'Confirmed';
              const isWalkIn = b.source === 'WALK_IN';

              const statusColor = isCheckedIn
                ? AppColors.secondaryColor
                : isUpcoming
                ? '#3B82F6'
                : '#64748B';

              return (
                <TouchableOpacity
                  key={b.key}
                  activeOpacity={0.85}
                  onPress={() => setSelectedBooking(b)}
                  style={[
                    styles.bookingCard,
                    {
                      backgroundColor: isDark ? AppColors.darkCard : '#FFFFFF',
                      borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
                    },
                  ]}
                >
                  {/* Top Customer Info Row */}
                  <View style={[styles.bookingTopRow, { alignItems: 'flex-start' }]}>
                    <View
                      style={[
                        styles.bookingAvatar,
                        {
                          backgroundColor: isWalkIn ? '#334155' : AppColors.primaryColor,
                          alignItems: 'center',
                          justifyContent: 'center',
                          overflow: 'hidden',
                        },
                      ]}
                    >
                      {b.avatar ? (
                        <Image
                          source={{ uri: b.avatar }}
                          style={{ width: '100%', height: '100%' }}
                          resizeMode="cover"
                        />
                      ) : (
                        <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>
                          {(b.customerName || 'U').substring(0, 2).toUpperCase()}
                        </Text>
                      )}
                    </View>

                    <View style={{ flex: 1, marginLeft: 10, marginRight: 8 }}>
                      <Text
                        style={[styles.bookingCustomerName, { color: isDark ? '#FFFFFF' : '#0F172A' }]}
                        numberOfLines={1}
                      >
                        {b.customerName}
                      </Text>
                      <Text
                        style={[styles.bookingMetaSub, { color: isDark ? '#94A3B8' : '#64748B', marginTop: 2 }]}
                        numberOfLines={1}
                      >
                        {isWalkIn ? 'Walk-in' : 'App'} · {b.type} · #{b.bookingId}
                      </Text>
                      <Text
                        style={[styles.bookingMetaSub, { color: isDark ? '#94A3B8' : '#64748B', marginTop: 2 }]}
                      >
                        {b.date} · {b.time}
                      </Text>

                      {!!b.trainerName && (
                        <Text style={[styles.bookingMetaSub, { color: isDark ? '#94A3B8' : '#64748B', marginTop: 2 }]}>
                          Coach: {b.trainerName}
                        </Text>
                      )}

                      {b.isCustomDates && Array.isArray(b.customDates) && b.customDates.length > 0 && (
                        <Text style={[styles.bookingMetaSub, { color: isDark ? '#94A3B8' : '#64748B', marginTop: 2 }]}>
                          {b.customDates.length} Custom Dates:{' '}
                          {b.customDates
                            .map((d) => {
                              const raw = typeof d === 'string' ? d : d?.date || d?.label || '';
                              if (!raw) return '';
                              const dt = new Date(raw);
                              if (!Number.isNaN(dt.getTime())) {
                                return dt.toLocaleDateString('en-GB', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                });
                              }
                              return raw;
                            })
                            .filter(Boolean)
                            .join(', ')}
                        </Text>
                      )}
                    </View>

                    {/* Single Status Badge */}
                    <View
                      style={[
                        styles.statusBadge,
                        {
                          backgroundColor:
                            b.status === 'Active' || b.status === 'Checked-in'
                              ? (isDark ? 'rgba(16, 185, 129, 0.14)' : '#ECFDF5')
                              : (isDark ? 'rgba(148, 163, 184, 0.14)' : '#F1F5F9'),
                        },
                      ]}
                    >
                      <Text style={[styles.statusBadgeText, { color: statusColor }]}>
                        {b.status}
                      </Text>
                    </View>
                  </View>

                  {/* Divider */}
                  <View
                    style={[
                      styles.cardDivider,
                      { backgroundColor: isDark ? AppColors.darkBorder : '#F1F5F9' },
                    ]}
                  />

                  {/* Bottom Row: Amount/Payment & Actions */}
                  <View style={styles.bookingBottomRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Text style={[styles.metaValue, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
                        {b.amount}{' '}
                        <Text style={{ fontSize: 12, fontWeight: '500', color: isDark ? '#94A3B8' : '#64748B' }}>
                          · {b.payment}
                        </Text>
                      </Text>

                      {!!b.phone && (
                        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                          <TouchableOpacity
                            onPress={() => handleCall(b.phone)}
                            style={[
                              styles.smallActionIconBtn,
                              { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9' },
                            ]}
                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          >
                            <MaterialIcons name="call" size={14} color={isDark ? '#94A3B8' : '#475569'} />
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => handleWhatsApp(b.phone, b.customerName)}
                            style={[
                              styles.smallActionIconBtn,
                              { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9' },
                            ]}
                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          >
                            <Ionicons name="logo-whatsapp" size={14} color="#16A34A" />
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>

                    {b.status === 'Cancellation_Requested' || b.cancellation?.cancellationStatus === 'PENDING_GYM_APPROVAL' ? (
                      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                        <TouchableOpacity
                          style={[styles.verifyCheckinBtn, { backgroundColor: '#16A34A', paddingHorizontal: 12, paddingVertical: 7 }]}
                          disabled={reviewLoadingId === (b.key || b._id)}
                          onPress={() =>
                            Alert.alert(
                              'Accept Cancellation',
                              `Approve prorated refund of ₹${b.cancellation?.refundAmount || 0} for ${b.customerName}? (Deducted: ₹${b.cancellation?.deductedAmount || 0} for ${b.cancellation?.consumedDays || 1} day(s))`,
                              [
                                { text: 'Cancel', style: 'cancel' },
                                { text: 'Confirm & Refund', onPress: () => handleReviewCancellation(b.key, 'ACCEPT') },
                              ]
                            )
                          }
                          activeOpacity={0.8}
                        >
                          <MaterialIcons name="check" size={15} color="#FFFFFF" />
                          <Text style={styles.verifyCheckinBtnText}>Accept (₹{b.cancellation?.refundAmount || 0})</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.verifyCheckinBtn, { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#EF4444', paddingHorizontal: 10, paddingVertical: 7 }]}
                          disabled={reviewLoadingId === (b.key || b._id)}
                          onPress={() =>
                            Alert.alert(
                              'Reject Cancellation',
                              `Reject cancellation request and restore remaining sessions for ${b.customerName}?`,
                              [
                                { text: 'Cancel', style: 'cancel' },
                                { text: 'Reject Request', style: 'destructive', onPress: () => handleReviewCancellation(b.key, 'REJECT', 'Rejected by gym owner') },
                              ]
                            )
                          }
                          activeOpacity={0.8}
                        >
                          <Text style={[styles.verifyCheckinBtnText, { color: '#EF4444' }]}>Reject</Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        {(isCheckedIn || b.status === 'Checked-in') && (
                          <View style={styles.verifiedPassBadge}>
                            <MaterialIcons
                              name="check-circle"
                              size={14}
                              color={AppColors.secondaryColor}
                            />
                            <Text style={styles.verifiedPassText}>Access Granted</Text>
                          </View>
                        )}
                        {!isCheckedIn &&
                          !['Completed', 'Cancelled', 'Cancellation_Requested'].includes(b.status) && (
                            <TouchableOpacity
                              onPress={() => handleCheckInBooking(b)}
                              disabled={actionLoadingId === (b.key || b._id)}
                              style={styles.verifyCheckinBtn}
                            >
                              {actionLoadingId === (b.key || b._id) ? (
                                <ActivityIndicator size="small" color="#FFFFFF" />
                              ) : (
                                <>
                                  <MaterialIcons name="check" size={14} color="#FFFFFF" />
                                  <Text style={styles.verifyCheckinBtnText}>Check-in</Text>
                                </>
                              )}
                            </TouchableOpacity>
                          )}
                        {!['Completed', 'Cancelled', 'Cancellation_Requested'].includes(b.status) && (
                          <TouchableOpacity
                            onPress={() => handleCancelBooking(b)}
                            disabled={actionLoadingId === (b.key || b._id)}
                            style={{
                              paddingHorizontal: 10,
                              paddingVertical: 6,
                              borderRadius: 8,
                              borderWidth: 1,
                              borderColor: '#EF4444',
                            }}
                          >
                            <Text style={{ color: '#EF4444', fontSize: 12, fontWeight: '700' }}>
                              Cancel
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    )}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* Infinite Scroll Loading Indicator */}
        {isLoadingMore && (
          <View style={{ paddingVertical: 16, alignItems: 'center' }}>
            <ActivityIndicator size="small" color={AppColors.primaryColor} />
          </View>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Front-Desk Walk-In Booking Modal */}
      <AddWalkInBookingModal
        visible={showAddWalkInModal}
        onClose={() => setShowAddWalkInModal(false)}
        onSuccess={() => {
          fetchBookings();
        }}
      />

      {/* Booking Details Modal */}
      <Modal
        visible={!!selectedBooking}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedBooking(null)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            justifyContent: 'flex-end',
          }}
        >
          <View
            style={{
              backgroundColor: isDark ? AppColors.darkCard : '#FFFFFF',
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              padding: 20,
              paddingBottom: Math.max(insets.bottom, 20),
              maxHeight: '85%',
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 16,
              }}
            >
              <Text
                style={{
                  fontSize: 18,
                  fontWeight: '700',
                  color: isDark ? '#FFFFFF' : '#0F172A',
                }}
              >
                Booking Details
              </Text>
              <TouchableOpacity onPress={() => setSelectedBooking(null)}>
                <MaterialIcons name="close" size={22} color={isDark ? '#94A3B8' : '#64748B'} />
              </TouchableOpacity>
            </View>

            {selectedBooking && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={{ gap: 12 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontSize: 16,
                          fontWeight: '700',
                          color: isDark ? '#FFFFFF' : '#0F172A',
                        }}
                      >
                        {selectedBooking.customerName}
                      </Text>
                      <Text
                        style={{
                          fontSize: 13,
                          color: isDark ? '#94A3B8' : '#64748B',
                          marginTop: 2,
                        }}
                      >
                        #{selectedBooking.bookingId} ·{' '}
                        {selectedBooking.source === 'WALK_IN' ? 'Walk-in' : 'App'}
                      </Text>
                    </View>
                    <View
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 12,
                        backgroundColor:
                          selectedBooking.status === 'Checked-in' ||
                          selectedBooking.status === 'Active'
                            ? 'rgba(16, 185, 129, 0.14)'
                            : 'rgba(148, 163, 184, 0.16)',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color:
                            selectedBooking.status === 'Checked-in' ||
                            selectedBooking.status === 'Active'
                              ? AppColors.secondaryColor
                              : isDark
                              ? '#E2E8F0'
                              : '#334155',
                        }}
                      >
                        {selectedBooking.status}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={{
                      padding: 12,
                      borderRadius: 12,
                      backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#F8FAFC',
                      gap: 8,
                    }}
                  >
                    <Text style={{ fontSize: 13, color: isDark ? '#CBD5E1' : '#334155' }}>
                      <Text style={{ fontWeight: '700' }}>Type: </Text>
                      {selectedBooking.type}
                    </Text>
                    <Text style={{ fontSize: 13, color: isDark ? '#CBD5E1' : '#334155' }}>
                      <Text style={{ fontWeight: '700' }}>Date & Time: </Text>
                      {selectedBooking.date} · {selectedBooking.time}
                    </Text>
                    {!!selectedBooking.phone && (
                      <Text style={{ fontSize: 13, color: isDark ? '#CBD5E1' : '#334155' }}>
                        <Text style={{ fontWeight: '700' }}>Phone: </Text>
                        {selectedBooking.phone}
                      </Text>
                    )}
                    {!!selectedBooking.trainerName && (
                      <Text style={{ fontSize: 13, color: isDark ? '#CBD5E1' : '#334155' }}>
                        <Text style={{ fontWeight: '700' }}>Coach: </Text>
                        {selectedBooking.trainerName}
                      </Text>
                    )}
                    <Text style={{ fontSize: 13, color: isDark ? '#CBD5E1' : '#334155' }}>
                      <Text style={{ fontWeight: '700' }}>Amount: </Text>
                      ₹{selectedBooking.amount || 0} ({selectedBooking.paymentMethod || 'N/A'})
                    </Text>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                    {!['Checked-in', 'Attended', 'Completed', 'Cancelled', 'Cancellation_Requested'].includes(
                      selectedBooking.status
                    ) && (
                      <TouchableOpacity
                        onPress={() => handleCheckInBooking(selectedBooking)}
                        disabled={actionLoadingId === (selectedBooking.key || selectedBooking._id)}
                        style={{
                          flex: 1,
                          backgroundColor: '#003882',
                          paddingVertical: 12,
                          borderRadius: 10,
                          alignItems: 'center',
                        }}
                      >
                        <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 14 }}>
                          Mark Checked-in
                        </Text>
                      </TouchableOpacity>
                    )}

                    {!['Completed', 'Cancelled', 'Cancellation_Requested'].includes(
                      selectedBooking.status
                    ) && (
                      <TouchableOpacity
                        onPress={() => handleCancelBooking(selectedBooking)}
                        disabled={actionLoadingId === (selectedBooking.key || selectedBooking._id)}
                        style={{
                          flex: 1,
                          borderWidth: 1,
                          borderColor: '#EF4444',
                          paddingVertical: 12,
                          borderRadius: 10,
                          alignItems: 'center',
                        }}
                      >
                        <Text style={{ color: '#EF4444', fontWeight: '700', fontSize: 14 }}>
                          Cancel Booking
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Header Three-Dot Menu Modal */}
      <Modal
        visible={showHeaderMenu}
        transparent
        animationType="fade"
        onRequestClose={() => setShowHeaderMenu(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setShowHeaderMenu(false)}
          style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.35)', justifyContent: 'flex-start', alignItems: 'flex-end', paddingTop: topInset + 56, paddingRight: 16 }}
        >
          <View
            style={{
              backgroundColor: isDark ? AppColors.darkCard : '#FFFFFF',
              borderRadius: 14,
              borderWidth: 1,
              borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
              minWidth: 220,
              paddingVertical: 6,
              elevation: 6,
            }}
          >
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => {
                setShowHeaderMenu(false);
                navigation?.navigate('Transactions');
              }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 }}
            >
              <MaterialIcons name="receipt-long" size={20} color={AppColors.primaryColor} />
              <Text style={{ fontSize: 13.5, fontWeight: '700', color: isDark ? '#FFFFFF' : '#0F172A' }}>
                Transactions & Payments
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Bookings Filter Modal (Booking Type, Source, Status, Date Range like Web) */}
      <Modal
        visible={showFilterModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowFilterModal(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: isDark ? AppColors.darkCard : '#FFFFFF',
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 20,
              maxHeight: '85%',
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <MaterialIcons name="tune" size={20} color={AppColors.primaryColor} />
                <Text style={{ fontSize: 17, fontWeight: '800', color: isDark ? '#FFFFFF' : '#0F172A' }}>
                  Filter Bookings
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShowFilterModal(false)}>
                <MaterialIcons name="close" size={22} color={isDark ? '#94A3B8' : '#64748B'} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {/* Booking Type */}
              <Text style={{ fontSize: 12, fontWeight: '700', color: isDark ? '#94A3B8' : '#64748B', marginBottom: 8, textTransform: 'uppercase' }}>
                Booking Type
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                {[
                  { id: 'All', label: 'All Types' },
                  { id: 'Gym Session', label: 'Gym Session' },
                  { id: 'Group Class', label: 'Group Class' },
                  { id: 'App Booking', label: 'App Booking' },
                  { id: 'Walk-in', label: 'Walk-in' },
                ].map((opt) => {
                  const active = selectedType === opt.id;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      onPress={() => setSelectedType(opt.id)}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        borderRadius: 10,
                        borderWidth: 1,
                        backgroundColor: active ? AppColors.primaryColor : isDark ? 'rgba(255,255,255,0.05)' : '#F8FAFC',
                        borderColor: active ? AppColors.primaryColor : isDark ? AppColors.darkBorder : '#E2E8F0',
                      }}
                    >
                      <Text style={{ fontSize: 12.5, fontWeight: active ? '700' : '500', color: active ? '#FFFFFF' : isDark ? '#E2E8F0' : '#334155' }}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Source */}
              <Text style={{ fontSize: 12, fontWeight: '700', color: isDark ? '#94A3B8' : '#64748B', marginBottom: 8, textTransform: 'uppercase' }}>
                Source
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                {[
                  { id: 'ALL', label: 'All Sources' },
                  { id: 'APP', label: 'GYMEZY App' },
                  { id: 'WALK_IN', label: 'Front-Desk Walk-in' },
                ].map((opt) => {
                  const active = selectedSource === opt.id;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      onPress={() => setSelectedSource(opt.id)}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        borderRadius: 10,
                        borderWidth: 1,
                        backgroundColor: active ? AppColors.primaryColor : isDark ? 'rgba(255,255,255,0.05)' : '#F8FAFC',
                        borderColor: active ? AppColors.primaryColor : isDark ? AppColors.darkBorder : '#E2E8F0',
                      }}
                    >
                      <Text style={{ fontSize: 12.5, fontWeight: active ? '700' : '500', color: active ? '#FFFFFF' : isDark ? '#E2E8F0' : '#334155' }}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Booking Status */}
              <Text style={{ fontSize: 12, fontWeight: '700', color: isDark ? '#94A3B8' : '#64748B', marginBottom: 8, textTransform: 'uppercase' }}>
                Booking Status
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                {STATUS_FILTERS.map((st) => {
                  const active = selectedStatus === st;
                  return (
                    <TouchableOpacity
                      key={st}
                      onPress={() => setSelectedStatus(st)}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        borderRadius: 10,
                        borderWidth: 1,
                        backgroundColor: active ? AppColors.primaryColor : isDark ? 'rgba(255,255,255,0.05)' : '#F8FAFC',
                        borderColor: active ? AppColors.primaryColor : isDark ? AppColors.darkBorder : '#E2E8F0',
                      }}
                    >
                      <Text style={{ fontSize: 12.5, fontWeight: active ? '700' : '500', color: active ? '#FFFFFF' : isDark ? '#E2E8F0' : '#334155' }}>
                        {st === 'All' ? 'All Status' : st}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Date Range */}
              <Text style={{ fontSize: 12, fontWeight: '700', color: isDark ? '#94A3B8' : '#64748B', marginBottom: 8, textTransform: 'uppercase' }}>
                Date Range
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: selectedDateRange === 'Custom Range' ? 12 : 20 }}>
                {['All Dates', 'Today', 'Yesterday', 'This Week', 'This Month', 'Custom Range'].map((dr) => {
                  const active = selectedDateRange === dr;
                  return (
                    <TouchableOpacity
                      key={dr}
                      onPress={() => setSelectedDateRange(dr)}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        borderRadius: 10,
                        borderWidth: 1,
                        backgroundColor: active ? AppColors.primaryColor : isDark ? 'rgba(255,255,255,0.05)' : '#F8FAFC',
                        borderColor: active ? AppColors.primaryColor : isDark ? AppColors.darkBorder : '#E2E8F0',
                      }}
                    >
                      <Text style={{ fontSize: 12.5, fontWeight: active ? '700' : '500', color: active ? '#FFFFFF' : isDark ? '#E2E8F0' : '#334155' }}>
                        {dr}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {selectedDateRange === 'Custom Range' && (
                <View style={{ flexDirection: 'row', gap: 10, marginBottom: 20 }}>
                  <View style={{ flex: 1 }}>
                    <DatePickerField
                      label="From Date"
                      compact
                      value={customStartDate}
                      maxDate={customEndDate || toIsoDate(new Date())}
                      onChange={(val) => {
                        setCustomStartDate(val);
                        if (customEndDate && val > customEndDate) {
                          setCustomEndDate(val);
                        }
                      }}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <DatePickerField
                      label="To Date"
                      compact
                      value={customEndDate}
                      minDate={customStartDate || undefined}
                      maxDate={toIsoDate(new Date())}
                      onChange={(val) => setCustomEndDate(val)}
                    />
                  </View>
                </View>
              )}
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
              <TouchableOpacity
                onPress={() => {
                  setSelectedType('All');
                  setSelectedSource('ALL');
                  setSelectedStatus('All');
                  setSelectedDateRange('All Dates');
                  setCustomStartDate('');
                  setCustomEndDate('');
                  setShowFilterModal(false);
                }}
                style={{
                  flex: 1,
                  height: 44,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontSize: 13.5, fontWeight: '700', color: isDark ? '#E2E8F0' : '#475569' }}>
                  Reset All
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setShowFilterModal(false)}
                style={{
                  flex: 1.5,
                  height: 44,
                  borderRadius: 12,
                  backgroundColor: AppColors.primaryColor,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontSize: 13.5, fontWeight: '700', color: '#FFFFFF' }}>
                  Apply Filters
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  pageTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  pageSubtitle: {
    fontSize: 12.5,
    marginTop: 2,
  },
  headerActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#7C3AED',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 10,
    shadowColor: '#7C3AED',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  headerActionBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  statCardsGrid: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  statCard: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  statCardTitle: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 2,
    textAlign: 'center',
  },
  statCardValue: {
    fontSize: 15,
    fontWeight: '800',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  filterIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  filterActiveDot: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#FFFFFF',
  },
  searchContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
    paddingVertical: 0,
  },
  sourceSegmentContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 3,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
    gap: 3,
  },
  sourceSegmentTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    paddingHorizontal: 4,
    borderRadius: 9,
  },
  sourceSegmentTabActive: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  sourceSegmentText: {
    fontSize: 11.5,
    textAlign: 'center',
  },
  filterChipsRow: {
    gap: 8,
    paddingBottom: 14,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 12,
  },
  loadingContainer: {
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
  },
  emptyState: {
    padding: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 6,
  },
  emptySub: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  emptyActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#7C3AED',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 10,
    marginTop: 8,
  },
  emptyActionBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  bookingCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  bookingTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  bookingAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  bookingCustomerName: {
    fontSize: 14,
    fontWeight: '700',
  },
  bookingSourceBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  bookingSourceBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  bookingTypeTag: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  bookingMetaSub: {
    fontSize: 11.5,
  },
  smallActionIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.04)',
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cardDivider: {
    height: 1,
    marginVertical: 10,
  },
  bookingBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metaLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  metaValue: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 1,
  },
  verifyCheckinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#003882',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  verifyCheckinBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  verifiedPassBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: 'rgba(0, 191, 98, 0.1)',
  },
  verifiedPassText: {
    color: '#00BF62',
    fontSize: 11.5,
    fontWeight: '700',
  },
});
