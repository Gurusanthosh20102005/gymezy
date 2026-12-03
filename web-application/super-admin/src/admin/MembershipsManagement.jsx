import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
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
} from 'antd';
import {
  SearchOutlined,
  DownloadOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ClockCircleOutlined,
  PhoneOutlined,
  IdcardOutlined,
  UserOutlined,
  SyncOutlined,
  StopOutlined,
  CopyOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { useTheme } from '../theme/ThemeContext';
import { apiClient } from '../services/apiClient';
import { gymService } from '../services/gymService';
import { ExportModal } from '../general/components/ExportModal';
import { downloadCSV, getDefaultExportFileName } from '../utils/exportHelper';

const { Option } = Select;

const hasValidProfilePic = (avatar) => {
  if (!avatar || typeof avatar !== 'string') return false;
  const trimmed = avatar.trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return false;
  if (trimmed.includes('dicebear.com')) return false;
  return true;
};

export const MembershipsManagement = () => {
  const { isDarkMode } = useTheme();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const urlTab = searchParams.get('tab');

  // Data & Loading States
  const [memberships, setMemberships] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    active: 0,
    expiringSoon: 0,
    expired: 0,
    switched: 0,
    cancelled: 0,
  });
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [didYouMean, setDidYouMean] = useState(null);

  // Dynamic Gyms Dropdown with Infinite Scroll & Search
  const [gymsList, setGymsList] = useState([]);
  const [gymPage, setGymPage] = useState(1);
  const [gymsHasMore, setGymsHasMore] = useState(true);
  const [gymsLoading, setGymsLoading] = useState(false);
  const [gymSearchText, setGymSearchText] = useState('');

  // Filter & Pagination States
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [gymFilter, setGymFilter] = useState('All');
  const [tierFilter, setTierFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState(() => {
    if (urlTab === 'active') return 'Active';
    if (urlTab === 'expired') return 'Expired';
    if (urlTab === 'expiring') return 'Expiring Soon';
    if (urlTab === 'switched_cancelled') return 'Switched,Cancelled';
    return 'All';
  });

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 280);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, gymFilter, tierFilter, statusFilter]);

  useEffect(() => {
    if (urlTab === 'active') setStatusFilter('Active');
    else if (urlTab === 'expired') setStatusFilter('Expired');
    else if (urlTab === 'expiring') setStatusFilter('Expiring Soon');
    else if (urlTab === 'switched_cancelled') setStatusFilter('Switched,Cancelled');
  }, [urlTab]);

  // Modal State for Pass & Attendance Details
  const [selectedMembership, setSelectedMembership] = useState(null);
  const [attendanceLogs, setAttendanceLogs] = useState([]);
  const [attendanceStats, setAttendanceStats] = useState(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Fetch Gyms Options from separate dedicated API
  const fetchGymOptions = useCallback(async (pageToFetch = 1, search = '', append = false) => {
    setGymsLoading(true);
    try {
      const payload = await gymService.getGymOptions({
        page: pageToFetch,
        limit: 15,
        search: search.trim() || undefined,
      });
      const newGyms = payload.gyms || [];
      setGymsList((prev) => (append ? [...prev, ...newGyms] : newGyms));
      setGymPage(payload.page || pageToFetch);
      setGymsHasMore(Boolean(payload.hasMore));
    } catch (err) {
      console.warn('Failed to load gym options:', err);
    } finally {
      setGymsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchGymOptions(1, '', false);
  }, [fetchGymOptions]);

  const handleGymSearch = (value) => {
    setGymSearchText(value);
    void fetchGymOptions(1, value, false);
  };

  const handleGymPopupScroll = (e) => {
    const { target } = e;
    if (target.scrollTop + target.offsetHeight >= target.scrollHeight - 15) {
      if (gymsHasMore && !gymsLoading) {
        void fetchGymOptions(gymPage + 1, gymSearchText, true);
      }
    }
  };

  // Fetch Memberships from Backend API
  const fetchMemberships = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = {
        page: currentPage,
        limit: pageSize,
      };

      if (debouncedSearch) {
        params.search = debouncedSearch;
      }
      if (gymFilter !== 'All') {
        params.gymId = gymFilter;
      }
      if (tierFilter !== 'All') {
        params.tier = tierFilter;
      }
      if (statusFilter !== 'All') {
        params.status = statusFilter;
      }

      const res = await apiClient.get('/admin/memberships', { params });
      const payload = res.data?.data || {};

      setMemberships(payload.memberships || []);
      setTotalCount(payload.total || 0);
      setDidYouMean(payload.didYouMean || null);
      if (payload.summary) {
        setSummary(payload.summary);
      }
    } catch (err) {
      console.error('Failed to load super admin memberships:', err);
      message.error(err.response?.data?.message || 'Failed to load memberships.');
    } finally {
      setIsLoading(false);
    }
  }, [currentPage, pageSize, debouncedSearch, gymFilter, tierFilter, statusFilter]);

  useEffect(() => {
    void fetchMemberships();
  }, [fetchMemberships]);

  const getGymLocationText = (gym) => {
    if (!gym) return 'Chennai';
    if (typeof gym.address === 'string' && gym.address.trim()) return gym.address;
    if (gym.address?.city) return gym.address.city;
    if (gym.address?.street) return gym.address.street;
    if (typeof gym.city === 'string' && gym.city.trim()) return gym.city;
    if (typeof gym.location === 'string' && gym.location.trim()) return gym.location;
    return 'Chennai';
  };

  const handleOpenDetails = async (record) => {
    setSelectedMembership(record);
    setAttendanceLogs([]);
    setAttendanceStats(null);
    setIsModalOpen(true);

    const targetId = record?._id || record?.membershipId;
    if (!targetId) return;

    setIsLoadingDetails(true);
    try {
      const res = await apiClient.get(`/admin/memberships/${encodeURIComponent(targetId)}`);
      const detail = res.data?.data;
      if (detail?.membership) {
        setSelectedMembership(detail.membership);
      }
      setAttendanceLogs(detail?.attendance || []);
      setAttendanceStats(detail?.attendanceStats || null);
    } catch (err) {
      console.error('Failed to fetch membership pass & attendance details:', err);
    } finally {
      setIsLoadingDetails(false);
    }
  };

  const navigateToCustomerProfile = (record) => {
    const userId = record?.userId?._id || record?.userId?.id;
    if (!userId) return;
    navigate(`/admin/customers?customerId=${encodeURIComponent(userId)}`);
  };

  const navigateToGymProfile = (record) => {
    const g = record?.gymId || {};
    const targetGymId = g._id || g.id || g.partnerId;
    if (!targetGymId) return;
    navigate(`/admin/gyms?gymId=${encodeURIComponent(targetGymId)}`);
  };

  const handleCopyId = (id) => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(id);
      message.success(`Copied Membership ID: ${id}`);
    }
  };

  // Server-Side Export Modal & Execution
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const handleOpenExportModal = () => {
    setIsExportModalOpen(true);
  };

  const executeExport = async ({ fileName, scope, dateRange }) => {
    setIsExporting(true);
    try {
      const params = {
        export: true,
        limit: 0,
        page: 1,
      };

      if (scope === 'filtered') {
        if (gymFilter !== 'All') params.gymId = gymFilter;
        if (statusFilter !== 'All') params.status = statusFilter;
        if (tierFilter !== 'All') params.tier = tierFilter;
        if (debouncedSearch) params.search = debouncedSearch;
      } else if (scope === 'custom' && dateRange) {
        params.startDate = dateRange[0].toISOString();
        params.endDate = dateRange[1].toISOString();
      }

      const res = await apiClient.get('/admin/memberships', { params });
      const list = res.data?.data?.memberships || [];
      if (list.length === 0) {
        message.warning('No membership records found matching the requested scope.');
        return;
      }

      const headers = [
        'Membership ID',
        'Customer Name',
        'Phone Number',
        'Email Address',
        'Gym ID',
        'Gym Name',
        'City',
        'Plan Tier',
        'Start Date',
        'Expiry Date',
        'Status',
        'Amount (INR)',
      ];

      const rows = list.map((m) => [
        m.membershipId || '',
        m.userId?.fullName || 'Member',
        m.userId?.phone || '',
        m.userId?.email || '',
        m.gymId?.partnerId || '',
        m.gymId?.name || '',
        getGymLocationText(m.gymId),
        m.membershipTier || '',
        m.startDate ? new Date(m.startDate).toLocaleDateString('en-GB') : '',
        m.endDate ? new Date(m.endDate).toLocaleDateString('en-GB') : '',
        m.status || '',
        m.pricing?.totalAmount || 0,
      ]);

      downloadCSV(fileName, headers, rows);
      message.success(`Successfully exported ${list.length} membership records to ${fileName}.csv`);
      setIsExportModalOpen(false);
    } catch (err) {
      console.error('Export memberships failed:', err);
      message.error(err.message || 'Failed to export membership records');
    } finally {
      setIsExporting(false);
    }
  };

  const columns = [
    {
      title: 'Membership ID',
      dataIndex: 'membershipId',
      key: 'membershipId',
      width: 130,
      ellipsis: true,
      render: (text, record) => (
        <Tooltip title="View pass & attendance details">
          <span
            onClick={() => handleOpenDetails(record)}
            style={{
              fontWeight: 600,
              color: isDarkMode ? '#60a5fa' : '#2563eb',
              textDecoration: 'underline',
              textUnderlineOffset: 3,
              cursor: 'pointer',
              fontSize: 13,
              fontVariantNumeric: 'tabular-nums',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: 'inline-block',
              maxWidth: '100%',
            }}
          >
            {text || 'N/A'}
          </span>
        </Tooltip>
      ),
    },
    {
      title: 'Customer Name',
      key: 'customerName',
      width: 180,
      ellipsis: true,
      render: (_, record) => {
        const u = record.userId || {};
        const avatarUrl = u.avatar || u.profilePicture;
        const name = u.fullName || 'Member';
        const hasPic = hasValidProfilePic(avatarUrl);

        return (
          <div
            onClick={() => navigateToCustomerProfile(record)}
            style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, cursor: 'pointer' }}
          >
            <Avatar
              src={hasPic ? avatarUrl : undefined}
              icon={!hasPic ? <UserOutlined style={{ fontSize: 14 }} /> : undefined}
              style={{
                backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9',
                color: isDarkMode ? '#94a3b8' : '#64748b',
                flexShrink: 0,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              size={30}
            />
            <Tooltip title="View customer profile & plans">
              <span
                style={{
                  fontWeight: 600,
                  fontSize: 13,
                  color: isDarkMode ? '#60a5fa' : '#2563eb',
                  textDecoration: 'underline',
                  textUnderlineOffset: 3,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  display: 'block',
                  flex: 1,
                  minWidth: 0,
                }}
              >
                {name}
              </span>
            </Tooltip>
          </div>
        );
      },
    },
    {
      title: 'Phone Number',
      key: 'customerPhone',
      width: 150,
      ellipsis: true,
      render: (_, record) => {
        const phone = record.userId?.phone || record.userId?.email || 'N/A';
        return (
          <Tooltip title={phone}>
            <span
              style={{
                fontSize: 13,
                color: isDarkMode ? '#cbd5e1' : '#334155',
                fontWeight: 500,
                fontVariantNumeric: 'tabular-nums',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                display: 'block',
              }}
            >
              {phone}
            </span>
          </Tooltip>
        );
      },
    },
    {
      title: 'Gym ID',
      key: 'gymId',
      width: 110,
      ellipsis: true,
      render: (_, record) => {
        const g = record.gymId || {};
        const gymIdDisplay = g.partnerId || g.id || (g._id ? `GYM-${String(g._id).slice(-4).toUpperCase()}` : 'N/A');
        return (
          <Tooltip title="View gym profile">
            <span
              onClick={() => navigateToGymProfile(record)}
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: isDarkMode ? '#60a5fa' : '#2563eb',
                textDecoration: 'underline',
                textUnderlineOffset: 3,
                cursor: 'pointer',
                fontVariantNumeric: 'tabular-nums',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                display: 'inline-block',
                maxWidth: '100%',
              }}
            >
              {gymIdDisplay}
            </span>
          </Tooltip>
        );
      },
    },
    {
      title: 'Gym Name',
      key: 'gymName',
      width: 180,
      ellipsis: true,
      render: (_, record) => {
        const g = record.gymId || {};
        const gymName = g.name || 'Gym Center';
        return (
          <Tooltip title={gymName}>
            <span
              style={{
                fontWeight: 600,
                fontSize: 13,
                color: isDarkMode ? '#ffffff' : '#0f172a',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                display: 'block',
              }}
            >
              {gymName}
            </span>
          </Tooltip>
        );
      },
    },
    {
      title: 'Membership Plan',
      key: 'plan',
      width: 145,
      ellipsis: true,
      render: (_, record) => {
        const tier = (record.membershipTier || 'Standard').replace(/\s*\(\d+\s*Days\)/gi, '').trim();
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
            {tier}
          </span>
        );
      },
    },
    {
      title: 'Start Date',
      key: 'startDate',
      width: 120,
      ellipsis: true,
      render: (_, record) => {
        const dateStr = record.startDate
          ? new Date(record.startDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
          : 'N/A';
        return (
          <Tooltip title={dateStr}>
            <span
              style={{
                fontSize: 12.5,
                color: isDarkMode ? '#cbd5e1' : '#334155',
                fontWeight: 500,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                display: 'block',
              }}
            >
              {dateStr}
            </span>
          </Tooltip>
        );
      },
    },
    {
      title: 'Expiry Date',
      key: 'expiryDate',
      width: 120,
      ellipsis: true,
      render: (_, record) => {
        const dateStr = record.endDate
          ? new Date(record.endDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
          : 'N/A';
        return (
          <Tooltip title={dateStr}>
            <span
              style={{
                fontSize: 12.5,
                color: isDarkMode ? '#cbd5e1' : '#334155',
                fontWeight: 500,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                display: 'block',
              }}
            >
              {dateStr}
            </span>
          </Tooltip>
        );
      },
    },
    {
      title: 'Days Left',
      key: 'daysLeft',
      width: 120,
      ellipsis: true,
      render: (_, record) => {
        if (!record.endDate) return <span style={{ color: '#94a3b8' }}>N/A</span>;
        const end = new Date(record.endDate);
        const daysLeft = Math.ceil((end - new Date()) / (1000 * 60 * 60 * 24));
        const isExpired = daysLeft <= 0 || record.status === 'Expired';
        const label = isExpired ? '0 days left' : `${daysLeft} days left`;
        return (
          <Tooltip title={label}>
            <span
              style={{
                fontSize: 12.5,
                fontWeight: 700,
                color: isExpired ? '#ef4444' : daysLeft <= 15 ? '#f59e0b' : '#10b981',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                display: 'block',
              }}
            >
              {label}
            </span>
          </Tooltip>
        );
      },
    },
    {
      title: 'Amount',
      key: 'amount',
      width: 110,
      ellipsis: true,
      render: (_, record) => {
        const totalAmount = record.pricing?.totalAmount || 0;
        const amtStr = `₹${totalAmount.toLocaleString('en-IN')}`;
        return (
          <Tooltip title={amtStr}>
            <span
              style={{
                fontWeight: 750,
                color: isDarkMode ? '#ffffff' : '#0f172a',
                fontSize: 13,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                display: 'block',
              }}
            >
              {amtStr}
            </span>
          </Tooltip>
        );
      },
    },
    {
      title: 'Payment Method',
      key: 'paymentMethod',
      width: 130,
      ellipsis: true,
      render: (_, record) => {
        const method = record.payment?.method || 'Online (UPI)';
        return (
          <Tooltip title={method}>
            <span
              style={{
                fontWeight: 500,
                fontSize: 12.5,
                color: isDarkMode ? '#cbd5e1' : '#475569',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                display: 'block',
              }}
            >
              {method}
            </span>
          </Tooltip>
        );
      },
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 130,
      ellipsis: true,
      render: (st) => {
        const label = st || 'Active';
        let badgeStatus = 'success';
        if (label === 'Expiring Soon') badgeStatus = 'warning';
        else if (label === 'Switched') badgeStatus = 'processing';
        else if (label === 'Expired') badgeStatus = 'error';
        else if (label === 'Cancelled') badgeStatus = 'default';

        return <Badge status={badgeStatus} text={label} />;
      },
    },
  ];

  return (
    <div style={{ maxWidth: 1340, margin: '0 auto' }}>
      {/* 1. TOP 6 MINIMAL METRIC CARDS */}
      <Row gutter={[14, 14]} style={{ marginBottom: 16 }}>
        {[
          {
            label: 'Total Memberships',
            value: summary.total.toLocaleString('en-IN'),
            sub: 'All gyms',
          },
          {
            label: 'Active Members',
            value: summary.active.toLocaleString('en-IN'),
            badge: summary.total > 0 ? `${Math.round((summary.active / summary.total) * 100)}%` : '0%',
            badgeColor: '#10b981',
            sub: 'Active passes',
          },
          {
            label: 'Expiring Soon',
            value: summary.expiringSoon.toLocaleString('en-IN'),
            badge: '30d',
            badgeColor: '#f59e0b',
            sub: 'Next 30 days',
          },
          {
            label: 'Expired',
            value: summary.expired.toLocaleString('en-IN'),
            sub: 'Needs renewal',
          },
          {
            label: 'Plan Switched',
            value: summary.switched.toLocaleString('en-IN'),
            sub: 'Prorated',
          },
          {
            label: 'Cancelled',
            value: summary.cancelled.toLocaleString('en-IN'),
            sub: 'Terminated',
          },
        ].map((kpi) => (
          <Col xs={24} sm={12} md={8} lg={4} key={kpi.label}>
            <Card
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                borderColor: 'var(--border-color)',
                borderRadius: 'var(--radius-base)',
              }}
              styles={{ body: { padding: '14px 16px' } }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 500, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
                  {kpi.label}
                </span>
                {kpi.badge && (
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: kpi.badgeColor }}>
                    {kpi.badge}
                  </span>
                )}
              </div>
              <div
                style={{
                  fontSize: 22,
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

      {/* 2. FILTER CONTROLS */}
      <Card
        style={{
          backgroundColor: 'var(--bg-surface-elevated)',
          borderColor: 'var(--border-color)',
          borderRadius: 'var(--radius-base)',
          marginBottom: 20,
        }}
        styles={{ body: { padding: '16px 20px' } }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          {/* Filters on Left */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', flex: 1 }}>
            <Input
              placeholder="Search by customer, membership ID, phone, gym... (fuzzy typo-tolerant)"
              prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ width: 290, borderRadius: 'var(--radius-base)' }}
              allowClear
            />

            {/* Dynamic Gyms Selector with Infinite Scroll & Search */}
            <Select
              showSearch
              filterOption={false}
              value={gymFilter}
              onChange={(val) => {
                setGymFilter(val);
                setCurrentPage(1);
              }}
              onSearch={handleGymSearch}
              onPopupScroll={handleGymPopupScroll}
              placeholder="All Gyms"
              notFoundContent={
                gymsLoading ? (
                  <div style={{ padding: 8, textAlign: 'center' }}>
                    <Spin size="small" />
                  </div>
                ) : null
              }
              dropdownRender={(menu) => (
                <>
                  {menu}
                  {gymsLoading && (
                    <div style={{ textAlign: 'center', padding: '6px 0', borderTop: '1px solid rgba(0,0,0,0.06)' }}>
                      <Spin size="small" />
                    </div>
                  )}
                </>
              )}
              style={{ width: 220 }}
            >
              <Option value="All">All Gyms</Option>
              {gymsList.map((g) => (
                <Option key={g._id || g.partnerId} value={g._id || g.partnerId}>
                  {g.name} {g.area ? `(${g.area})` : ''}
                </Option>
              ))}
            </Select>

            {/* Plan Tier Filter */}
            <Select
              value={tierFilter}
              onChange={(val) => {
                setTierFilter(val);
                setCurrentPage(1);
              }}
              style={{ width: 140 }}
            >
              <Option value="All">All Plans</Option>
              <Option value="Monthly">Monthly</Option>
              <Option value="Quarterly">Quarterly</Option>
              <Option value="Half-Yearly">Half-Yearly</Option>
              <Option value="Annual">Annual</Option>
            </Select>

            {/* Active / Expiring Soon Filter inside Active Members */}
            {urlTab === 'active' && (
              <Select
                value={statusFilter}
                onChange={(val) => {
                  setStatusFilter(val);
                  setCurrentPage(1);
                }}
                style={{ width: 160 }}
              >
                <Option value="Active">All Active</Option>
                <Option value="Expiring Soon">Expiring Soon</Option>
              </Select>
            )}

            {/* Switched / Cancelled / Both Filter inside Switched / Cancelled */}
            {urlTab === 'switched_cancelled' && (
              <Select
                value={statusFilter}
                onChange={(val) => {
                  setStatusFilter(val);
                  setCurrentPage(1);
                }}
                style={{ width: 180 }}
              >
                <Option value="Switched,Cancelled">Both (Switched & Cancelled)</Option>
                <Option value="Switched">Switched</Option>
                <Option value="Cancelled">Cancelled</Option>
              </Select>
            )}

            <Button
              icon={<ReloadOutlined />}
              onClick={() => {
                setSearchQuery('');
                setDebouncedSearch('');
                setGymFilter('All');
                setTierFilter('All');
                if (urlTab === 'active') setStatusFilter('Active');
                else if (urlTab === 'expired') setStatusFilter('Expired');
                else if (urlTab === 'expiring') setStatusFilter('Expiring Soon');
                else if (urlTab === 'switched_cancelled') setStatusFilter('Switched,Cancelled');
                else setStatusFilter('All');
                setCurrentPage(1);
                setGymSearchText('');
                void fetchGymOptions(1, '', false);
              }}
              style={{ borderRadius: 'var(--radius-base)' }}
            >
              Reset
            </Button>
          </div>

          {/* Export on Right */}
          <Button
            icon={<DownloadOutlined />}
            onClick={handleOpenExportModal}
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

      {/* "Did You Mean" Suggestion Banner */}
      {didYouMean && (
        <div
          style={{
            padding: '10px 16px',
            marginBottom: 14,
            borderRadius: 'var(--radius-base)',
            backgroundColor: isDarkMode ? 'rgba(99, 102, 241, 0.12)' : '#eef2ff',
            border: `1px solid ${isDarkMode ? 'rgba(99, 102, 241, 0.3)' : '#c7d2fe'}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: 13,
            color: isDarkMode ? '#cbd5e1' : '#334155',
          }}
        >
          <span>
            Did you mean <strong style={{ color: '#4f46e5' }}>"{didYouMean}"</strong>? Showing closest matching memberships.
          </span>
          <Button
            type="link"
            size="small"
            onClick={() => setSearchQuery(didYouMean)}
            style={{ padding: 0, fontWeight: 700, color: '#4f46e5' }}
          >
            Search "{didYouMean}" instead
          </Button>
        </div>
      )}

      {/* 4. MEMBERSHIPS TABLE */}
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
          dataSource={memberships}
          loading={isLoading}
          pagination={false}
          rowKey={(r) => r._id || r.membershipId}
          scroll={{ x: 1600 }}
        />
      </Card>

      {/* 5. SERVER-SIDE PAGINATION */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div style={{ fontSize: 13, color: isDarkMode ? '#888888' : '#64748b' }}>
          Showing {totalCount > 0 ? (currentPage - 1) * pageSize + 1 : 0} to{' '}
          {Math.min(currentPage * pageSize, totalCount)} of {totalCount} memberships
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Pagination
            current={currentPage}
            total={totalCount}
            pageSize={pageSize}
            onChange={(page) => setCurrentPage(page)}
            showSizeChanger={false}
          />
          <Select
            value={pageSize}
            onChange={(val) => {
              setPageSize(val);
              setCurrentPage(1);
            }}
            style={{ width: 110 }}
          >
            <Option value={10}>10 / page</Option>
            <Option value={25}>25 / page</Option>
            <Option value={50}>50 / page</Option>
          </Select>
        </div>
      </div>

      {/* -------------------------------------------------------------
          MEMBERSHIP PASS & ATTENDANCE DETAILS MODAL
         ------------------------------------------------------------- */}
      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 16, fontWeight: 700 }}>
            <IdcardOutlined style={{ color: '#2563eb' }} />
            <span>Membership Pass & Attendance</span>
          </div>
        }
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        footer={[
          <Button key="copy" icon={<CopyOutlined />} onClick={() => handleCopyId(selectedMembership?.membershipId)}>
            Copy ID
          </Button>,
          <Button key="close" type="primary" onClick={() => setIsModalOpen(false)}>
            Close
          </Button>,
        ]}
        width={760}
        centered
      >
        {selectedMembership && (
          <Spin spinning={isLoadingDetails}>
            <div style={{ padding: '6px 0' }}>
              {/* Header Member Profile */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 16, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <Avatar
                    src={hasValidProfilePic(selectedMembership.userId?.avatar || selectedMembership.userId?.profilePicture) ? (selectedMembership.userId?.avatar || selectedMembership.userId?.profilePicture) : undefined}
                    icon={!hasValidProfilePic(selectedMembership.userId?.avatar || selectedMembership.userId?.profilePicture) ? <UserOutlined style={{ fontSize: 22 }} /> : undefined}
                    size={50}
                    style={{
                      backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9',
                      color: isDarkMode ? '#94a3b8' : '#64748b',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  />
                  <div>
                    <div
                      onClick={() => {
                        setIsModalOpen(false);
                        navigateToCustomerProfile(selectedMembership);
                      }}
                      style={{
                        fontSize: 16,
                        fontWeight: 700,
                        color: isDarkMode ? '#60a5fa' : '#2563eb',
                        textDecoration: 'underline',
                        textUnderlineOffset: 3,
                        cursor: 'pointer',
                      }}
                    >
                      {selectedMembership.userId?.fullName || 'Gym Member'}
                    </div>
                    <div style={{ fontSize: 12.5, color: isDarkMode ? '#94a3b8' : '#64748b', display: 'flex', gap: 12, marginTop: 2, flexWrap: 'wrap' }}>
                      <span><PhoneOutlined /> {selectedMembership.userId?.phone || 'N/A'}</span>
                      {selectedMembership.userId?.email && <span>{selectedMembership.userId.email}</span>}
                    </div>
                  </div>
                </div>
                <Badge
                  status={
                    selectedMembership.status === 'Active'
                      ? 'success'
                      : selectedMembership.status === 'Expiring Soon'
                        ? 'warning'
                        : selectedMembership.status === 'Expired'
                          ? 'error'
                          : 'default'
                  }
                  text={<span style={{ fontWeight: 600 }}>{selectedMembership.status}</span>}
                />
              </div>

              <Divider style={{ margin: '12px 0' }} />

              {/* Pass Details Grid */}
              <Row gutter={[16, 14]}>
                <Col span={8}>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>Membership ID</div>
                  <div style={{ fontSize: 13.5, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                    {selectedMembership.membershipId}
                  </div>
                </Col>
                <Col span={8}>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>Plan Tier</div>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                    {selectedMembership.membershipTier}
                  </div>
                </Col>
                <Col span={8}>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>Amount Paid</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#10b981' }}>
                    ₹{(selectedMembership.pricing?.totalAmount || 0).toLocaleString('en-IN')}
                  </div>
                </Col>
                <Col span={12}>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>Gym Center</div>
                  <div style={{ fontSize: 13.5, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span>{selectedMembership.gymId?.name || 'N/A'}</span>
                    {selectedMembership.gymId?.partnerId && (
                      <span
                        onClick={() => {
                          setIsModalOpen(false);
                          navigateToGymProfile(selectedMembership);
                        }}
                        style={{
                          color: isDarkMode ? '#60a5fa' : '#2563eb',
                          textDecoration: 'underline',
                          textUnderlineOffset: 3,
                          cursor: 'pointer',
                          fontWeight: 600,
                          fontSize: 12.5,
                        }}
                      >
                        {selectedMembership.gymId.partnerId}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>
                    {getGymLocationText(selectedMembership.gymId)}
                  </div>
                </Col>
                <Col span={6}>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>Start Date</div>
                  <div style={{ fontSize: 13, fontWeight: 500 }}>
                    {selectedMembership.startDate ? new Date(selectedMembership.startDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'N/A'}
                  </div>
                </Col>
                <Col span={6}>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>Expiry Date</div>
                  <div style={{ fontSize: 13, fontWeight: 500 }}>
                    {selectedMembership.endDate ? new Date(selectedMembership.endDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'N/A'}
                  </div>
                </Col>
                <Col span={12}>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>Payment Method & Source</div>
                  <div style={{ fontSize: 13, fontWeight: 500 }}>
                    {selectedMembership.payment?.method || 'Online (UPI)'}
                    {selectedMembership.source ? ` • ${selectedMembership.source}` : ''}
                  </div>
                </Col>
                {selectedMembership.trainerId && (
                  <Col span={12}>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>Assigned Trainer</div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>
                      {typeof selectedMembership.trainerId === 'string'
                        ? selectedMembership.trainerId
                        : `${selectedMembership.trainerId.name || 'Trainer'} (${selectedMembership.trainerId.specialty || 'General'})`}
                    </div>
                  </Col>
                )}
              </Row>

              <Divider style={{ margin: '16px 0 12px' }} />

              {/* Attendance Summary & History */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                  Attendance History ({attendanceStats?.totalCheckIns ?? attendanceLogs.length})
                </div>
                <div style={{ display: 'flex', gap: 14, fontSize: 12, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
                  <span>Completed: <strong style={{ color: isDarkMode ? '#ffffff' : '#0f172a' }}>{attendanceStats?.completedCheckIns ?? 0}</strong></span>
                  <span>Active: <strong style={{ color: '#10b981' }}>{attendanceStats?.activeCheckIns ?? 0}</strong></span>
                  {attendanceStats?.lastCheckInAt && (
                    <span>
                      Last Check-In:{' '}
                      <strong style={{ color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                        {new Date(attendanceStats.lastCheckInAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </strong>
                    </span>
                  )}
                </div>
              </div>

              <Table
                size="small"
                dataSource={attendanceLogs}
                rowKey={(r) => r._id || `${r.checkInTime}-${r.method}`}
                pagination={{ pageSize: 5, hideOnSinglePage: true }}
                locale={{ emptyText: 'No attendance check-ins recorded for this pass yet.' }}
                columns={[
                  {
                    title: 'Check-In',
                    dataIndex: 'checkInTime',
                    key: 'checkInTime',
                    render: (val) =>
                      val
                        ? new Date(val).toLocaleString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '—',
                  },
                  {
                    title: 'Check-Out',
                    dataIndex: 'checkOutTime',
                    key: 'checkOutTime',
                    render: (val) =>
                      val
                        ? new Date(val).toLocaleString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '—',
                  },
                  {
                    title: 'Method',
                    dataIndex: 'method',
                    key: 'method',
                    render: (val) => val || 'QR',
                  },
                  {
                    title: 'Area',
                    dataIndex: 'area',
                    key: 'area',
                    render: (val) => val || 'General Workout',
                  },
                  {
                    title: 'Status',
                    dataIndex: 'status',
                    key: 'status',
                    render: (val) => (
                      <Badge
                        status={val === 'Completed' ? 'success' : 'processing'}
                        text={val || 'Checked-In'}
                      />
                    ),
                  },
                ]}
              />
            </div>
          </Spin>
        )}
      </Modal>

      {/* Universal Server-Side Export Dialog */}
      <ExportModal
        open={isExportModalOpen}
        onCancel={() => setIsExportModalOpen(false)}
        title="Export Memberships Fleet"
        defaultFileName={getDefaultExportFileName('Memberships')}
        totalAvailable={totalCount}
        onExport={executeExport}
        loading={isExporting}
      />
    </div>
  );
};

export default MembershipsManagement;
