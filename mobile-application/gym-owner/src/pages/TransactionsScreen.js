import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  RefreshControl,
  ActivityIndicator,
  Platform,
  Share,
  Linking,
} from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../widgets/CustomScaffoldMessage';
import { AppColors } from '../theme/appTheme';
import { apiService } from '../services/apiService';
import { useDebounce } from '../hooks/useDebounce';
import { DatePickerField, toIsoDate } from '../widgets/DatePickerField';

const PAYMENT_MODES = [
  { label: 'All Modes', value: 'all' },
  { label: 'UPI', value: 'UPI' },
  { label: 'Card', value: 'Card' },
  { label: 'Net Banking', value: 'Net Banking' },
  { label: 'Cash', value: 'Cash' },
];

const STATUS_OPTIONS = [
  { label: 'All Status', value: 'all' },
  { label: 'Success', value: 'Success' },
  { label: 'Pending', value: 'Pending' },
  { label: 'Failed', value: 'Failed' },
];

const getStatusStyle = (status) => {
  const s = String(status || '').toLowerCase();
  if (s === 'success' || s === 'completed' || s === 'paid' || s === 'captured') {
    return { bg: 'rgba(16, 185, 129, 0.12)', text: '#10B981', label: 'Success' };
  }
  if (s === 'refunded' || s === 'partially refunded') {
    return {
      bg: 'rgba(147, 51, 234, 0.12)',
      text: '#9333EA',
      label: s === 'partially refunded' ? 'Partially Refunded' : 'Refunded',
    };
  }
  if (s === 'failed' || s === 'cancelled') {
    return { bg: 'rgba(239, 68, 68, 0.12)', text: '#EF4444', label: status || 'Failed' };
  }
  return { bg: 'rgba(245, 158, 11, 0.12)', text: '#F59E0B', label: status || 'Pending' };
};

export const TransactionsScreen = ({ navigation }) => {
  const { isDark } = useTheme();
  const { user, gym } = useAuth();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();

  const gymId = gym?._id || gym?.id || user?.gymId?._id || user?.gymId || user?.partnerId || 'me';

  const [transactions, setTransactions] = useState([]);
  const [stats, setStats] = useState({
    totalTransactions: 0,
    successfulTransactions: 0,
    successfulPct: '0%',
    pendingTransactions: 0,
    failedTransactions: 0,
    totalAmount: '0.00',
  });
  const [page, setPage] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 350);
  const [paymentModeFilter, setPaymentModeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateRangeFilter, setDateRangeFilter] = useState('all');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [selectedTxn, setSelectedTxn] = useState(null);

  const fetchTransactions = useCallback(
    async (targetPage = 1, append = false, isPullRefresh = false) => {
      if (append) {
        setIsLoadingMore(true);
      } else if (!isPullRefresh) {
        setIsLoading(true);
      }
      try {
        let startDate;
        let endDate;
        if (dateRangeFilter !== 'all') {
          const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          const now = new Date();
          if (dateRangeFilter === 'today') {
            startDate = fmt(now);
            endDate = fmt(now);
          } else if (dateRangeFilter === 'yesterday') {
            const y = new Date(now);
            y.setDate(now.getDate() - 1);
            startDate = fmt(y);
            endDate = fmt(y);
          } else if (dateRangeFilter === 'last7') {
            const s = new Date(now);
            s.setDate(now.getDate() - 6);
            startDate = fmt(s);
            endDate = fmt(now);
          } else if (dateRangeFilter === 'thisMonth') {
            const s = new Date(now.getFullYear(), now.getMonth(), 1);
            startDate = fmt(s);
            endDate = fmt(now);
          } else if (dateRangeFilter === 'custom') {
            startDate = customStartDate || undefined;
            endDate = customEndDate || undefined;
          }
        }
        const params = {
          page: targetPage,
          limit: 15,
          search: debouncedSearch?.trim() || undefined,
          paymentMode: paymentModeFilter === 'all' ? undefined : paymentModeFilter,
          status: statusFilter === 'all' ? undefined : statusFilter,
          startDate,
          endDate,
        };
        const res = await apiService.getGymTransactions(gymId, params);
        const list = res?.transactions || [];
        setTransactions((prev) => (append ? [...prev, ...list] : list));
        if (res?.stats) setStats(res.stats);
        if (res?.pagination) {
          setTotalRecords(res.pagination.totalRecords || list.length);
          setPage(res.pagination.page || targetPage);
        } else {
          setTotalRecords(list.length);
          setPage(targetPage);
        }
      } catch (err) {
        showToast({ message: err?.message || 'Failed to load transactions.', isError: true });
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
        setIsRefreshing(false);
      }
    },
    [gymId, debouncedSearch, paymentModeFilter, statusFilter, dateRangeFilter, customStartDate, customEndDate, showToast]
  );

  useEffect(() => {
    fetchTransactions(1, false);
  }, [fetchTransactions]);

  const onRefresh = () => {
    setIsRefreshing(true);
    fetchTransactions(1, false, true);
  };

  const handleExportCSV = async () => {
    if (transactions.length === 0 && totalRecords === 0) {
      showToast({ message: 'No transactions available to export.', isError: true });
      return;
    }
    try {
      let startDate;
      let endDate;
      if (dateRangeFilter !== 'all') {
        const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const now = new Date();
        if (dateRangeFilter === 'today') {
          startDate = fmt(now);
          endDate = fmt(now);
        } else if (dateRangeFilter === 'yesterday') {
          const y = new Date(now);
          y.setDate(now.getDate() - 1);
          startDate = fmt(y);
          endDate = fmt(y);
        } else if (dateRangeFilter === 'last7') {
          const s = new Date(now);
          s.setDate(now.getDate() - 6);
          startDate = fmt(s);
          endDate = fmt(now);
        } else if (dateRangeFilter === 'thisMonth') {
          const s = new Date(now.getFullYear(), now.getMonth(), 1);
          startDate = fmt(s);
          endDate = fmt(now);
        } else if (dateRangeFilter === 'custom') {
          startDate = customStartDate || undefined;
          endDate = customEndDate || undefined;
        }
      }

      const queryParams = new URLSearchParams();
      queryParams.set('limit', '0');
      queryParams.set('export', 'true');
      queryParams.set('format', 'csv');
      if (debouncedSearch?.trim()) queryParams.set('search', debouncedSearch.trim());
      if (paymentModeFilter !== 'all') queryParams.set('paymentMode', paymentModeFilter);
      if (statusFilter !== 'all') queryParams.set('status', statusFilter);
      if (startDate) queryParams.set('startDate', startDate);
      if (endDate) queryParams.set('endDate', endDate);

      if (gymId && gymId !== 'me') {
        const downloadUrl = `${apiService.getBaseUrl()}/gyms/${gymId}/transactions?${queryParams.toString()}`;
        await Linking.openURL(downloadUrl);
        showToast({ message: 'Downloading full transactions CSV...', isSuccess: true });
        return;
      }

      const fullRes = await apiService.getGymTransactions(gymId, {
        page: 1,
        limit: 0,
        export: true,
        search: debouncedSearch?.trim() || undefined,
        paymentMode: paymentModeFilter === 'all' ? undefined : paymentModeFilter,
        status: statusFilter === 'all' ? undefined : statusFilter,
        startDate,
        endDate,
      });
      const exportList = Array.isArray(fullRes?.transactions) ? fullRes.transactions : transactions;
      const headers = [
        'Transaction ID',
        'Gateway Reference',
        'Reference ID',
        'Service / Plan',
        'Customer Name',
        'Customer Phone',
        'Customer Email',
        'Date & Time',
        'Amount (INR)',
        'Payment Mode',
        'Status',
      ];
      const rows = exportList.map((t) => [
        `"${t.transactionId || ''}"`,
        `"${t.gatewayTxnId || ''}"`,
        `"${t.referenceId || ''}"`,
        `"${t.title || ''}"`,
        `"${t.customerName || ''}"`,
        `"${t.customerPhone || ''}"`,
        `"${t.customerEmail || ''}"`,
        `"${t.dateTime || t.transactionDate || ''}"`,
        `"${t.amount || '0.00'}"`,
        `"${t.paymentMode || ''}"`,
        `"${t.status || ''}"`,
      ]);
      const csvContent = [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
      await Share.share({
        title: `GYMEZY_Transactions_${new Date().toISOString().split('T')[0]}.csv`,
        message: csvContent,
      });
    } catch (err) {
      showToast({ message: err?.message || 'Failed to export transactions.', isError: true });
    }
  };

  const hasActiveFilter = paymentModeFilter !== 'all' || statusFilter !== 'all' || dateRangeFilter !== 'all';

  const cardBg = isDark ? AppColors.darkCard : '#FFFFFF';
  const borderCol = isDark ? AppColors.darkBorder : '#E2E8F0';
  const textPrimary = isDark ? '#FFFFFF' : '#0F172A';
  const textSecondary = isDark ? 'rgba(255,255,255,0.6)' : '#64748B';

  return (
    <View style={[styles.container, { backgroundColor: isDark ? AppColors.darkBackground : AppColors.lightBackground }]}>
      {/* Header */}
      <View
        style={[
          styles.header,
          {
            paddingTop: Math.max(insets.top, 12) + 6,
            backgroundColor: cardBg,
            borderBottomColor: borderCol,
          },
        ]}
      >
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={[styles.iconBtn, { borderColor: borderCol }]}
          activeOpacity={0.75}
        >
          <MaterialIcons name="arrow-back" size={20} color={textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={[styles.headerTitle, { color: textPrimary }]}>Transactions & Payments</Text>
          <Text style={[styles.headerSub, { color: textSecondary }]}>
            Collections, settlements & payment logs
          </Text>
        </View>
        <TouchableOpacity
          onPress={handleExportCSV}
          style={[
            styles.exportBtn,
            { backgroundColor: AppColors.primaryColor },
          ]}
          activeOpacity={0.8}
        >
          <MaterialIcons name="file-download" size={17} color="#FFFFFF" />
          <Text style={styles.exportBtnText}>Export</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 20) + 20 }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onRefresh}
            colors={[AppColors.primaryColor]}
            tintColor={AppColors.primaryColor}
          />
        }
        onScroll={({ nativeEvent }) => {
          const { layoutMeasurement, contentOffset, contentSize } = nativeEvent;
          if (
            !isLoading &&
            !isLoadingMore &&
            transactions.length < totalRecords &&
            layoutMeasurement.height + contentOffset.y >= contentSize.height - 200
          ) {
            fetchTransactions(page + 1, true);
          }
        }}
        scrollEventThrottle={16}
      >
        {/* Minimal KPI Strip */}
        <View style={styles.kpiGrid}>
          <View style={[styles.kpiCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
            <Text style={[styles.kpiLabel, { color: textSecondary }]}>Total Collected</Text>
            <Text style={[styles.kpiValue, { color: '#10B981' }]}>
              ₹{Number(stats.totalAmount || 0).toLocaleString('en-IN')}
            </Text>
          </View>
          <View style={[styles.kpiCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
            <Text style={[styles.kpiLabel, { color: textSecondary }]}>Transactions</Text>
            <Text style={[styles.kpiValue, { color: textPrimary }]}>{stats.totalTransactions || 0}</Text>
          </View>
          <View style={[styles.kpiCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
            <Text style={[styles.kpiLabel, { color: textSecondary }]}>Success</Text>
            <Text style={[styles.kpiValue, { color: '#3B82F6' }]}>
              {stats.successfulTransactions || 0} ({stats.successfulPct || '0%'})
            </Text>
          </View>
          <View style={[styles.kpiCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
            <Text style={[styles.kpiLabel, { color: textSecondary }]}>Pending / Failed</Text>
            <Text style={[styles.kpiValue, { color: '#F59E0B' }]}>
              {stats.pendingTransactions || 0} / {stats.failedTransactions || 0}
            </Text>
          </View>
        </View>

        {/* Search + Filter Row */}
        <View style={styles.searchFilterRow}>
          <View style={[styles.searchBox, { backgroundColor: cardBg, borderColor: borderCol }]}>
            <MaterialIcons name="search" size={20} color={textSecondary} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search member, Txn ID, or plan..."
              placeholderTextColor={isDark ? 'rgba(255,255,255,0.35)' : '#94A3B8'}
              style={[styles.searchInput, { color: textPrimary }]}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <MaterialIcons name="close" size={18} color={textSecondary} />
              </TouchableOpacity>
            )}
          </View>

          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => setShowFilterModal(true)}
            style={[
              styles.filterBtn,
              {
                backgroundColor: hasActiveFilter ? AppColors.primaryColor : cardBg,
                borderColor: hasActiveFilter ? AppColors.primaryColor : borderCol,
              },
            ]}
          >
            <MaterialIcons name="tune" size={20} color={hasActiveFilter ? '#FFFFFF' : textPrimary} />
            {hasActiveFilter && <View style={styles.filterDot} />}
          </TouchableOpacity>
        </View>

        {/* Transactions List */}
        {isLoading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={AppColors.primaryColor} />
          </View>
        ) : transactions.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
            <MaterialIcons name="receipt-long" size={44} color={textSecondary} />
            <Text style={[styles.emptyTitle, { color: textPrimary }]}>No Transactions Found</Text>
            <Text style={[styles.emptySub, { color: textSecondary }]}>
              {searchQuery || hasActiveFilter
                ? 'Try clearing your search or filter criteria.'
                : 'Payments and collections for your gym will appear here.'}
            </Text>
          </View>
        ) : (
          transactions.map((txn, idx) => {
            const st = getStatusStyle(txn.status);
            return (
              <TouchableOpacity
                key={txn._id || txn.transactionId || idx}
                activeOpacity={0.8}
                onPress={() => setSelectedTxn(txn)}
                style={[styles.txnCard, { backgroundColor: cardBg, borderColor: borderCol }]}
              >
                <View style={styles.txnTopRow}>
                  <View style={{ flex: 1, marginRight: 10 }}>
                    <Text style={[styles.txnName, { color: textPrimary }]} numberOfLines={1}>
                      {txn.customerName || 'Member'}
                    </Text>
                    <Text style={[styles.txnSub, { color: textSecondary }]} numberOfLines={1}>
                      {txn.title || 'Gym Session'} • {txn.referenceType === 'MEMBERSHIP' ? 'Membership' : 'Booking'}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.txnAmount, { color: textPrimary }]}>
                      ₹{Number(txn.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </Text>
                    {Number(txn.refundedAmount || 0) > 0 && (
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#9333EA', marginTop: 2 }}>
                        Refunded: ₹{Number(txn.refundedAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </Text>
                    )}
                    <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                      <Text style={[styles.statusBadgeText, { color: st.text }]}>{st.label}</Text>
                    </View>
                  </View>
                </View>

                <View style={[styles.txnDivider, { backgroundColor: borderCol }]} />

                <View style={styles.txnBottomRow}>
                  <Text style={[styles.txnMeta, { color: textSecondary }]} numberOfLines={1}>
                    {txn.paymentMode || 'UPI'} • {txn.transactionId || txn.referenceId || '—'}
                  </Text>
                  <Text style={[styles.txnMeta, { color: textSecondary }]}>
                    {txn.transactionDate || txn.dateTime || '—'}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })
        )}

        {isLoadingMore && (
          <View style={{ paddingVertical: 16 }}>
            <ActivityIndicator size="small" color={AppColors.primaryColor} />
          </View>
        )}
      </ScrollView>

      {/* Filter Bottom Sheet */}
      <Modal
        visible={showFilterModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowFilterModal(false)}
      >
        <View style={styles.sheetOverlay}>
          <View style={[styles.sheetCard, { backgroundColor: cardBg, paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: textPrimary }]}>Filter Transactions</Text>
              <TouchableOpacity onPress={() => setShowFilterModal(false)}>
                <MaterialIcons name="close" size={22} color={textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.sheetLabel, { color: textSecondary }]}>Payment Mode</Text>
            <View style={styles.chipRow}>
              {PAYMENT_MODES.map((opt) => {
                const active = paymentModeFilter === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    onPress={() => setPaymentModeFilter(opt.value)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? AppColors.primaryColor : 'transparent',
                        borderColor: active ? AppColors.primaryColor : borderCol,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 12.5, fontWeight: '600', color: active ? '#FFFFFF' : textPrimary }}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.sheetLabel, { color: textSecondary, marginTop: 14 }]}>Status</Text>
            <View style={styles.chipRow}>
              {STATUS_OPTIONS.map((opt) => {
                const active = statusFilter === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    onPress={() => setStatusFilter(opt.value)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? AppColors.primaryColor : 'transparent',
                        borderColor: active ? AppColors.primaryColor : borderCol,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 12.5, fontWeight: '600', color: active ? '#FFFFFF' : textPrimary }}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.sheetLabel, { color: textSecondary, marginTop: 14 }]}>Date Range</Text>
            <View style={styles.chipRow}>
              {[
                { label: 'All Dates', value: 'all' },
                { label: 'Today', value: 'today' },
                { label: 'Yesterday', value: 'yesterday' },
                { label: 'Last 7 Days', value: 'last7' },
                { label: 'This Month', value: 'thisMonth' },
                { label: 'Custom Range', value: 'custom' },
              ].map((opt) => {
                const active = dateRangeFilter === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    onPress={() => setDateRangeFilter(opt.value)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? AppColors.primaryColor : 'transparent',
                        borderColor: active ? AppColors.primaryColor : borderCol,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 12.5, fontWeight: '600', color: active ? '#FFFFFF' : textPrimary }}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {dateRangeFilter === 'custom' && (
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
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

            <View style={styles.sheetActions}>
              <TouchableOpacity
                onPress={() => {
                  setPaymentModeFilter('all');
                  setStatusFilter('all');
                  setDateRangeFilter('all');
                  setCustomStartDate('');
                  setCustomEndDate('');
                  setShowFilterModal(false);
                }}
                style={[styles.resetBtn, { borderColor: borderCol }]}
              >
                <Text style={{ fontSize: 13.5, fontWeight: '700', color: textPrimary }}>Clear Filters</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setShowFilterModal(false)}
                style={[styles.applyBtn, { backgroundColor: AppColors.primaryColor }]}
              >
                <Text style={{ fontSize: 13.5, fontWeight: '700', color: '#FFFFFF' }}>Apply</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Transaction Detail Modal */}
      <Modal
        visible={!!selectedTxn}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedTxn(null)}
      >
        <View style={styles.detailOverlay}>
          <View style={[styles.detailCard, { backgroundColor: cardBg }]}>
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: textPrimary }]}>Transaction Details</Text>
              <TouchableOpacity onPress={() => setSelectedTxn(null)}>
                <MaterialIcons name="close" size={22} color={textSecondary} />
              </TouchableOpacity>
            </View>

            {selectedTxn && (
              <View style={{ gap: 10 }}>
                {[
                  ['Member', `${selectedTxn.customerName || 'Member'} (${selectedTxn.customerId || 'CUST'})`],
                  ['Phone', selectedTxn.customerPhone || '—'],
                  ['Service / Plan', selectedTxn.title || 'Gym Session'],
                  ['Reference', `${selectedTxn.referenceType === 'MEMBERSHIP' ? 'Membership' : 'Booking'} • ${selectedTxn.referenceId || selectedTxn.bookingId || '—'}`],
                  ['Transaction ID', selectedTxn.transactionId || '—'],
                  ['Payment Mode', selectedTxn.paymentMode || 'UPI'],
                  ['Date & Time', selectedTxn.transactionDate || selectedTxn.dateTime || '—'],
                  ['Duration / Pass', selectedTxn.daysBooked || 'Access Pass'],
                  ['Amount', `₹${Number(selectedTxn.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`],
                  ...(Number(selectedTxn.refundedAmount || 0) > 0
                    ? [
                        [
                          'Refunded Amount',
                          `-₹${Number(selectedTxn.refundedAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
                        ],
                        ...(selectedTxn.refundId ? [['Refund ID', selectedTxn.refundId]] : []),
                      ]
                    : []),
                  ['Status', getStatusStyle(selectedTxn.status).label],
                ].map(([label, val]) => (
                  <View key={label} style={styles.detailRow}>
                    <Text style={[styles.detailLabel, { color: textSecondary }]}>{label}</Text>
                    <Text style={[styles.detailVal, { color: textPrimary }]} numberOfLines={2}>
                      {val}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 10,
  },
  exportBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    fontFamily: Platform.OS === 'ios' ? 'Outfit' : 'Outfit-Bold',
  },
  headerSub: {
    fontSize: 12,
    marginTop: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  kpiCard: {
    width: '48.4%',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  kpiLabel: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  kpiValue: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 4,
  },
  searchFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 0,
  },
  filterBtn: {
    width: 46,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterDot: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#F59E0B',
  },
  centerBox: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  emptyCard: {
    padding: 32,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    marginTop: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 10,
  },
  emptySub: {
    fontSize: 12.5,
    textAlign: 'center',
    marginTop: 4,
  },
  txnCard: {
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 10,
  },
  txnTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  txnName: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  txnSub: {
    fontSize: 12,
    marginTop: 2,
  },
  txnAmount: {
    fontSize: 15,
    fontWeight: '800',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 4,
  },
  statusBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  txnDivider: {
    height: 1,
    marginVertical: 10,
  },
  txnBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  txnMeta: {
    fontSize: 11.5,
    flexShrink: 1,
  },
  sheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 18,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  sheetLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    marginBottom: 8,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  sheetActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 22,
  },
  resetBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  detailCard: {
    borderRadius: 20,
    padding: 20,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  detailLabel: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  detailVal: {
    fontSize: 12.5,
    fontWeight: '700',
    flex: 1,
    textAlign: 'right',
  },
});
