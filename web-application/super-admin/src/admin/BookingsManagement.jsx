import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Card,
  Row,
  Col,
  Input,
  Select,
  Button,
  Table,
  Tag,
  Modal,
  Pagination,
  Typography,
  message,
  Avatar,
  Divider,
  Spin,
  Tooltip,
  Badge,
  DatePicker,
} from 'antd';
import {
  SearchOutlined,
  DownloadOutlined,
  EyeOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ClockCircleOutlined,
  ShopOutlined,
  PhoneOutlined,
  MailOutlined,
  CreditCardOutlined,
  UserOutlined,
  DollarOutlined,
  CopyOutlined,
  KeyOutlined,
} from '@ant-design/icons';
import { useTheme } from '../theme/ThemeContext';
import { useDebounce } from '../hooks/useDebounce';
import { bookingService } from '../services/bookingService';
import { gymService } from '../services/gymService';
import { apiClient } from '../services/apiClient';
import { downloadCSV } from '../utils/exportHelper';

const { Option } = Select;
const { Text } = Typography;
const { RangePicker } = DatePicker;

const hasValidProfilePic = (avatar) => {
  if (!avatar || typeof avatar !== 'string') return false;
  const trimmed = avatar.trim();
  if (!trimmed) return false;
  if (trimmed.includes('dicebear.com')) return false;
  return true;
};

export const BookingsManagement = () => {
  const { isDarkMode } = useTheme();
  const [searchParams, setSearchParams] = useSearchParams();

  // Query parameter: 'all', 'session', 'group_class'
  const urlType = searchParams.get('type') || 'all';

  // Data & Loading States
  const [bookings, setBookings] = useState([]);
  const [summary, setSummary] = useState({
    totalCount: 0,
    sessionCount: 0,
    groupClassCount: 0,
    upcomingCount: 0,
    completedCount: 0,
    cancelledCount: 0,
    totalRevenue: 0,
  });
  const [totalRecords, setTotalRecords] = useState(0);
  const [loading, setLoading] = useState(false);

  // Dynamic Gyms List
  const [gymsList, setGymsList] = useState([]);
  const [gymsLoading, setGymsLoading] = useState(false);

  // Filters & Pagination
  const [activeTab, setActiveTab] = useState(urlType);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 350);
  const [didYouMean, setDidYouMean] = useState(null);
  const [gymFilter, setGymFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateRange, setDateRange] = useState(null);

  // Modal State
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);

  // Sync tab with URL
  useEffect(() => {
    if (urlType && ['all', 'session', 'group_class'].includes(urlType)) {
      setActiveTab(urlType);
      setCurrentPage(1);
    }
  }, [urlType]);

  // Load gyms list once using dedicated SSOT gymService
  useEffect(() => {
    const fetchGyms = async () => {
      setGymsLoading(true);
      try {
        const payload = await gymService.getGymOptions({ limit: 0 });
        const list = payload?.gyms || [];
        setGymsList(list);
      } catch (err) {
        console.warn('Failed to load gym options:', err);
      } finally {
        setGymsLoading(false);
      }
    };
    fetchGyms();
  }, []);

  // Fetch Bookings from API
  const fetchBookings = useCallback(
    async (page = 1, type = activeTab, status = statusFilter, gym = gymFilter, search = debouncedSearch, dates = dateRange) => {
      setLoading(true);
      try {
        const params = {
          page,
          limit: pageSize,
          type: type === 'all' ? undefined : type,
          status: status === 'all' ? undefined : status,
          gymId: gym === 'all' ? undefined : gym,
          search: search?.trim() || undefined,
          startDate: dates?.[0] ? dates[0].startOf('day').toISOString() : undefined,
          endDate: dates?.[1] ? dates[1].endOf('day').toISOString() : undefined,
        };
        const res = await bookingService.getBookings(params);
        setBookings(res.bookings || []);
        setDidYouMean(res.didYouMean || null);
        if (res.summary) setSummary(res.summary);
        if (res.pagination) {
          setTotalRecords(res.pagination.totalRecords || 0);
          setCurrentPage(res.pagination.page || 1);
        }
      } catch (err) {
        console.error('Failed to fetch bookings:', err);
        message.error('Failed to fetch bookings from server');
      } finally {
        setLoading(false);
      }
    },
    [activeTab, statusFilter, gymFilter, debouncedSearch, dateRange, pageSize]
  );

  useEffect(() => {
    fetchBookings(currentPage, activeTab, statusFilter, gymFilter, debouncedSearch, dateRange);
  }, [fetchBookings, currentPage, activeTab, statusFilter, gymFilter, debouncedSearch, dateRange]);

  // Global App Refresh listener (from breadcrumb bar)
  useEffect(() => {
    const handleRefresh = () => {
      fetchBookings(currentPage, activeTab, statusFilter, gymFilter, debouncedSearch, dateRange);
    };
    window.addEventListener('app:refresh', handleRefresh);
    return () => window.removeEventListener('app:refresh', handleRefresh);
  }, [fetchBookings, currentPage, activeTab, statusFilter, gymFilter, debouncedSearch, dateRange]);


  const handleOpenDetails = (record) => {
    setSelectedBooking(record);
    setIsDetailsModalOpen(true);
  };

  // Direct Server-Side Export Execution
  const [isExporting, setIsExporting] = useState(false);

  const buildExportFileName = () => {
    const sanitizePart = (val) =>
      String(val || '')
        .trim()
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_|_$/g, '');

    const typeLabel =
      activeTab === 'session'
        ? 'Session_Bookings'
        : activeTab === 'group_class'
        ? 'Group_Classes'
        : 'Bookings';

    const parts = ['Gymezy', typeLabel];

    if (gymFilter !== 'all') {
      const matchedGym = gymsList.find((g) => (g._id || g.partnerId) === gymFilter);
      const gymPart = sanitizePart(matchedGym?.name || gymFilter);
      if (gymPart) parts.push(gymPart);
    }

    if (statusFilter !== 'all') {
      const statusPart = sanitizePart(statusFilter);
      if (statusPart) parts.push(statusPart);
    }

    if (debouncedSearch.trim()) {
      const searchPart = sanitizePart(debouncedSearch).slice(0, 24);
      if (searchPart) parts.push(`Search_${searchPart}`);
    }

    if (dateRange?.[0] && dateRange?.[1]) {
      parts.push(`${dateRange[0].format('YYYY-MM-DD')}_to_${dateRange[1].format('YYYY-MM-DD')}`);
    } else {
      parts.push(new Date().toISOString().slice(0, 10));
    }

    return parts.join('_');
  };

  const executeExport = async () => {
    setIsExporting(true);
    try {
      const params = {
        export: true,
        limit: 0,
        page: 1,
      };

      if (activeTab !== 'all') params.type = activeTab;
      if (statusFilter !== 'all') params.status = statusFilter;
      if (gymFilter !== 'all') params.gymId = gymFilter;
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (dateRange?.[0] && dateRange?.[1]) {
        params.startDate = dateRange[0].startOf('day').toISOString();
        params.endDate = dateRange[1].endOf('day').toISOString();
      }

      const res = await bookingService.getBookings(params);
      const list = res.bookings || [];
      if (list.length === 0) {
        message.warning('No booking records found matching the selected filters.');
        return;
      }

      const headers = [
        'Booking ID',
        'Booking Type',
        'Session / Class Title',
        'Customer Name',
        'Customer Phone',
        'Customer Email',
        'Gym Partner',
        'Gym City',
        'Date',
        'Time Slot',
        'Status',
        'Amount (INR)',
        'Payment Method',
        'Created At',
      ];

      const rows = list.map((b) => [
        b.bookingId || '',
        b.bookingType === 'GROUP_CLASS' ? 'Group Class' : 'Session Booking',
        b.title || '',
        b.user?.name || b.userId?.fullName || '',
        b.user?.phone || b.userId?.phone || '',
        b.user?.email || b.userId?.email || '',
        b.gym?.name || b.gymId?.name || '',
        b.gym?.city || b.gymId?.city || '',
        b.startDate ? new Date(b.startDate).toLocaleDateString('en-GB') : '',
        b.timeSlot || 'General Session',
        b.status || '',
        b.pricing?.totalAmount || 0,
        b.payment?.method || 'UPI',
        b.createdAt ? new Date(b.createdAt).toLocaleDateString('en-GB') : '—',
      ]);

      const fileName = buildExportFileName();
      downloadCSV(fileName, headers, rows);
      message.success(`Successfully exported ${list.length} booking records to ${fileName}.csv`);
    } catch (err) {
      console.error('Export bookings failed:', err);
      message.error(err.message || 'Failed to export booking records');
    } finally {
      setIsExporting(false);
    }
  };

  // Table Columns
  const columns = [
    {
      title: 'Booking ID',
      dataIndex: 'bookingId',
      key: 'bookingId',
      width: 130,
      render: (text, record) => (
        <Tooltip title="View full booking details">
          <span
            onClick={() => handleOpenDetails(record)}
            style={{
              fontWeight: 600,
              color: isDarkMode ? '#60a5fa' : '#2563eb',
              textDecoration: 'underline',
              textUnderlineOffset: 3,
              cursor: 'pointer',
              fontVariantNumeric: 'tabular-nums',
              fontSize: 13,
            }}
          >
            {text}
          </span>
        </Tooltip>
      ),
    },
    {
      title: 'Customer',
      key: 'customer',
      width: 220,
      render: (_, record) => {
        const u = record.user || {};
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Avatar
              src={hasValidProfilePic(u.avatar) ? u.avatar : undefined}
              icon={<UserOutlined style={{ fontSize: 15 }} />}
              size={34}
              style={{
                backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9',
                color: isDarkMode ? '#94a3b8' : '#64748b',
                flexShrink: 0,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            />
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontWeight: 600,
                  fontSize: 13,
                  color: isDarkMode ? '#ffffff' : '#0f172a',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {u.name || 'Member'}
              </div>
              <div style={{ fontSize: 12, color: isDarkMode ? '#94a3b8' : '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {u.phone || u.email || '—'}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      title: 'Gym Partner',
      key: 'gym',
      width: 190,
      render: (_, record) => {
        const g = record.gym || {};
        return (
          <div>
            <div style={{ fontWeight: 600, fontSize: 13, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
              {g.name || 'Partner Gym'}
            </div>
            <div style={{ fontSize: 12, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
              {g.area ? `${g.area}, ` : ''}{g.city || ''}
            </div>
          </div>
        );
      },
    },
    {
      title: 'Booking Type',
      dataIndex: 'bookingType',
      key: 'bookingType',
      width: 140,
      render: (type) => {
        const isGroup = type === 'GROUP_CLASS';
        return (
          <span
            style={{
              display: 'inline-block',
              padding: '2px 8px',
              borderRadius: 6,
              fontSize: 12,
              fontWeight: 500,
              backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9',
              color: isDarkMode ? '#cbd5e1' : '#475569',
            }}
          >
            {isGroup ? 'Group Class' : 'Session Booking'}
          </span>
        );
      },
    },
    {
      title: 'Session / Class Title',
      dataIndex: 'title',
      key: 'title',
      width: 200,
      render: (title, record) => (
        <div>
          <div
            style={{
              fontWeight: 500,
              fontSize: 13,
              color: isDarkMode ? '#e2e8f0' : '#334155',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              maxWidth: 190,
            }}
          >
            {title || 'Session Pass'}
          </div>
          <div style={{ fontSize: 11.5, color: isDarkMode ? '#64748b' : '#94a3b8' }}>
            {record.category || 'General'}
          </div>
        </div>
      ),
    },
    {
      title: 'Date & Time Slot',
      key: 'dateTime',
      width: 180,
      render: (_, record) => {
        const dateStr = record.startDate
          ? new Date(record.startDate).toLocaleDateString('en-GB')
          : record.createdAt
          ? new Date(record.createdAt).toLocaleDateString('en-GB')
          : 'Recent';
        return (
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 500, color: isDarkMode ? '#e2e8f0' : '#1e293b' }}>
              {dateStr}
            </div>
            <div style={{ fontSize: 11.5, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
              {record.timeSlot || 'General Session'}
            </div>
          </div>
        );
      },
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 120,
      render: (st) => {
        const label = st || 'Active';
        let badgeStatus = 'success';
        if (label === 'Cancelled') badgeStatus = 'error';
        else if (label === 'Upcoming' || label === 'Active') badgeStatus = 'processing';
        return <Badge status={badgeStatus} text={label} />;
      },
    },
    {
      title: 'Amount',
      key: 'amount',
      width: 120,
      render: (_, record) => {
        const amt = record.pricing?.totalAmount || 0;
        return (
          <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: isDarkMode ? '#ffffff' : '#0f172a' }}>
            ₹{amt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </span>
        );
      },
    },
  ];

  return (
    <div style={{ maxWidth: 1280, margin: '0 auto' }}>
      {/* 1. TOP MINIMAL SUMMARY METRIC CARDS */}
      <Row gutter={[14, 14]} style={{ marginBottom: 16 }}>
        {[
          {
            label: 'Total Bookings',
            value: (summary.totalCount || 0).toLocaleString('en-IN'),
            sub: 'All sessions & classes',
          },
          {
            label: 'Session Bookings',
            value: (summary.sessionCount || 0).toLocaleString('en-IN'),
            sub: 'Gym & section',
          },
          {
            label: 'Group Classes',
            value: (summary.groupClassCount || 0).toLocaleString('en-IN'),
            sub: 'Batches & classes',
          },
          {
            label: 'Upcoming',
            value: (summary.upcomingCount || 0).toLocaleString('en-IN'),
            sub: 'Scheduled',
          },
          {
            label: 'Completed',
            value: (summary.completedCount || 0).toLocaleString('en-IN'),
            sub: 'Attended',
          },
          {
            label: 'Total Revenue',
            value: `₹${(summary.totalRevenue || 0).toLocaleString('en-IN')}`,
            sub: 'Gross bookings',
          },
        ].map((kpi) => (
          <Col xs={24} sm={12} lg={4} key={kpi.label}>
            <Card
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                borderColor: 'var(--border-color)',
                borderRadius: 'var(--radius-base)',
              }}
              styles={{ body: { padding: '14px 16px' } }}
            >
              <div style={{ fontSize: 12, fontWeight: 500, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
                {kpi.label}
              </div>
              <div
                style={{
                  fontSize: 21,
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                  color: isDarkMode ? '#ffffff' : '#0f172a',
                  lineHeight: 1.2,
                  margin: '4px 0 2px',
                }}
              >
                {kpi.value}
              </div>
              <div style={{ fontSize: 11.5, color: isDarkMode ? '#64748b' : '#94a3b8' }}>
                {kpi.sub}
              </div>
            </Card>
          </Col>
        ))}
      </Row>

      {/* 2. SUB-NAV TABS & FILTERS BAR */}
      <Card
        style={{
          backgroundColor: 'var(--bg-surface-elevated)',
          borderColor: 'var(--border-color)',
          borderRadius: 'var(--radius-base)',
          marginBottom: 20,
        }}
        styles={{ body: { padding: '16px 20px' } }}
      >
        {/* Filter controls row */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', flex: 1 }}>
            <Input
              placeholder="Search by customer, booking ID, phone..."
              prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onPressEnter={() => {
                setCurrentPage(1);
                fetchBookings(1, activeTab, statusFilter, gymFilter, searchQuery);
              }}
              style={{ width: 260, borderRadius: 'var(--radius-base)' }}
              allowClear
            />

            <Select
              value={gymFilter}
              onChange={(val) => {
                setGymFilter(val);
                setCurrentPage(1);
              }}
              style={{ width: 180 }}
              placeholder="All Gyms"
            >
              <Option value="all">All Gym Partners</Option>
              {gymsList.map((g) => (
                <Option key={g._id || g.partnerId} value={g._id || g.partnerId}>
                  {g.name} {g.area ? `(${g.area})` : ''}
                </Option>
              ))}
            </Select>

            <Select
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setCurrentPage(1);
              }}
              style={{ width: 140 }}
            >
              <Option value="all">All Status</Option>
              <Option value="Upcoming">Upcoming</Option>
              <Option value="Active">Active</Option>
              <Option value="Completed">Completed</Option>
              <Option value="Cancelled">Cancelled</Option>
            </Select>

            <RangePicker
              value={dateRange}
              disabledDate={(current) => current && current.isAfter(new Date(), 'day')}
              onChange={(vals) => {
                setDateRange(vals);
                setCurrentPage(1);
              }}
              placeholder={['From Date', 'To Date']}
              format="DD MMM YYYY"
              allowClear
              style={{ width: 250, borderRadius: 'var(--radius-base)' }}
            />
          </div>

          <Button
            icon={<DownloadOutlined />}
            loading={isExporting}
            onClick={executeExport}
            style={{
              borderRadius: 'var(--radius-base)',
              fontWeight: 600,
              borderColor: isDarkMode ? '#334155' : '#e2e8f0',
            }}
          >
            Export CSV
          </Button>
        </div>
      </Card>

      {/* "Did You Mean" Interactive Spelling Suggestion Banner */}
      {didYouMean && (
        <div
          style={{
            backgroundColor: isDarkMode ? 'rgba(99, 102, 241, 0.15)' : '#eef2ff',
            border: `1px solid ${isDarkMode ? 'rgba(99, 102, 241, 0.3)' : '#c7d2fe'}`,
            borderRadius: 8,
            padding: '10px 16px',
            marginBottom: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <span style={{ fontSize: 16 }}>💡</span>
            <span style={{ color: isDarkMode ? '#cbd5e1' : '#334155' }}>
              Did you mean{' '}
              <strong
                onClick={() => {
                  setSearchQuery(didYouMean);
                  setCurrentPage(1);
                }}
                style={{
                  color: '#6366f1',
                  cursor: 'pointer',
                  textDecoration: 'underline',
                }}
              >
                "{didYouMean}"
              </strong>
              ?
            </span>
          </div>
          <Button
            size="small"
            type="link"
            onClick={() => {
              setSearchQuery(didYouMean);
              setCurrentPage(1);
            }}
            style={{ color: '#6366f1', fontWeight: 600, padding: 0 }}
          >
            Apply Correction
          </Button>
        </div>
      )}

      {/* 3. BOOKINGS DATA TABLE */}
      <Card
        style={{
          backgroundColor: 'var(--bg-surface-elevated)',
          borderColor: 'var(--border-color)',
          borderRadius: 'var(--radius-base)',
          marginBottom: 20,
        }}
        styles={{ body: { padding: 0 } }}
      >
        <Table
          columns={columns}
          dataSource={bookings}
          loading={loading}
          pagination={false}
          rowKey={(r) => r._id || r.bookingId}
          scroll={{ x: 1300 }}
          locale={{ emptyText: 'No booking records found for the selected filter.' }}
        />

        {/* Server-Side Pagination Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 20px', borderTop: `1px solid ${isDarkMode ? '#1e293b' : '#e2e8f0'}`, flexWrap: 'wrap', gap: 12 }}>
          <span style={{ fontSize: 13, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
            Showing {bookings.length > 0 ? (currentPage - 1) * pageSize + 1 : 0} to{' '}
            {Math.min(currentPage * pageSize, totalRecords)} of {totalRecords} records
          </span>
          <Pagination
            current={currentPage}
            pageSize={pageSize}
            total={totalRecords}
            onChange={(page, pSize) => {
              setCurrentPage(page);
              setPageSize(pSize);
            }}
            showSizeChanger
            showQuickJumper
            pageSizeOptions={['10', '20', '50', '100']}
          />
        </div>
      </Card>

      {/* 4. BOOKING FULL DETAILS MODAL */}
      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontWeight: 800, fontSize: 17 }}>Booking Details</span>
            {selectedBooking?.bookingType === 'GROUP_CLASS' ? (
              <Tag color="purple">Group Class</Tag>
            ) : (
              <Tag color="blue">Session Booking</Tag>
            )}
          </div>
        }
        open={isDetailsModalOpen}
        onCancel={() => setIsDetailsModalOpen(false)}
        footer={null}
        width={680}
        centered
      >
        {selectedBooking && (
          <div style={{ marginTop: 16 }}>
            {/* Top Info Bar */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 16px',
                borderRadius: 8,
                backgroundColor: isDarkMode ? '#1e293b' : '#f8fafc',
                marginBottom: 20,
              }}
            >
              <div>
                <span style={{ fontSize: 12, color: '#64748b', display: 'block' }}>Booking ID</span>
                <span style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: 16, color: '#4f46e5' }}>
                  {selectedBooking.bookingId}
                </span>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span style={{ fontSize: 12, color: '#64748b', display: 'block' }}>Status</span>
                <span style={{ fontWeight: 800, color: selectedBooking.status === 'Cancelled' ? '#ef4444' : '#00bf62' }}>
                  {selectedBooking.status}
                </span>
              </div>
            </div>

            {/* Customer Details */}
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#6366f1', textTransform: 'uppercase', marginBottom: 10 }}>
                Customer Information
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <Avatar
                  src={hasValidProfilePic(selectedBooking.user?.avatar) ? selectedBooking.user?.avatar : undefined}
                  icon={<UserOutlined style={{ fontSize: 24 }} />}
                  size={48}
                  style={{
                    backgroundColor: isDarkMode ? 'rgba(99, 102, 241, 0.2)' : '#ede9fe',
                    color: '#4f46e5',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                />
                <div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                    {selectedBooking.user?.name || 'Customer'}
                  </div>
                  <div style={{ display: 'flex', gap: 16, fontSize: 12.5, color: isDarkMode ? '#94a3b8' : '#64748b', marginTop: 4 }}>
                    <span><PhoneOutlined /> {selectedBooking.user?.phone || '—'}</span>
                    <span><MailOutlined /> {selectedBooking.user?.email || '—'}</span>
                  </div>
                </div>
              </div>
            </div>

            <Divider style={{ margin: '16px 0' }} />

            {/* Gym & Session Information */}
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#6366f1', textTransform: 'uppercase', marginBottom: 10 }}>
                Session & Gym Details
              </div>
              <Row gutter={[16, 12]}>
                <Col span={12}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Gym Partner</Text>
                  <div style={{ fontWeight: 700, fontSize: 14, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                    {selectedBooking.gym?.name || 'Partner Gym'}
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>
                    {selectedBooking.gym?.area ? `${selectedBooking.gym?.area}, ` : ''}{selectedBooking.gym?.city}
                  </div>
                </Col>
                <Col span={12}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Session / Class Title</Text>
                  <div style={{ fontWeight: 700, fontSize: 14, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                    {selectedBooking.title}
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>
                    Category: {selectedBooking.category || 'General'}
                  </div>
                </Col>
                <Col span={12}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Scheduled Date</Text>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>
                    {selectedBooking.startDate
                      ? new Date(selectedBooking.startDate).toLocaleDateString('en-GB')
                      : 'Recent'}
                  </div>
                </Col>
                <Col span={12}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Time Slot</Text>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>
                    {selectedBooking.timeSlot || 'General Session'}
                  </div>
                </Col>
              </Row>
            </div>

            <Divider style={{ margin: '16px 0' }} />

            {/* Payment & Pricing */}
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#6366f1', textTransform: 'uppercase', marginBottom: 10 }}>
                Payment & Pricing
              </div>
              <Row gutter={[16, 12]}>
                <Col span={8}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Total Amount</Text>
                  <div style={{ fontWeight: 900, fontSize: 18, color: '#00bf62' }}>
                    ₹ {(selectedBooking.pricing?.totalAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                </Col>
                <Col span={8}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Payment Method</Text>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>
                    {selectedBooking.payment?.method || 'UPI'}
                  </div>
                </Col>
                <Col span={8}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Transaction ID</Text>
                  <div style={{ fontFamily: 'monospace', fontSize: 12, color: '#64748b' }}>
                    {selectedBooking.payment?.transactionId || '—'}
                  </div>
                </Col>
              </Row>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default BookingsManagement;
