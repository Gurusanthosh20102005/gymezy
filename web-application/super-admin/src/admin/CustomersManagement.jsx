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
  Form,
  Pagination,
  Space,
  message,
  Avatar,
  Spin,
  Badge,
} from 'antd';
import {
  SearchOutlined,
  DownloadOutlined,
  EyeOutlined,
  EditOutlined,
  ArrowLeftOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  MinusCircleOutlined,
  PhoneOutlined,
  MailOutlined,
  TeamOutlined,
  ClockCircleOutlined,
  RightOutlined,
  ShopOutlined,
  StarFilled,
  StopOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useTheme } from '../theme/ThemeContext';
import { customerService } from '../services/customerService';
import { ExportModal } from '../general/components/ExportModal';
import { downloadCSV, getDefaultExportFileName } from '../utils/exportHelper';

const { Option } = Select;

const hasValidProfilePic = (avatar) => {
  if (!avatar || typeof avatar !== 'string') return false;
  const trimmed = avatar.trim();
  if (!trimmed) return false;
  if (trimmed.includes('dicebear.com')) return false;
  return true;
};

export const CustomersManagement = () => {
  const { isDarkMode } = useTheme();
  const [searchParams, setSearchParams] = useSearchParams();
  const targetCustomerId = searchParams.get('customerId');

  // Navigation View State: 'list' | 'detail'
  const [currentView, setCurrentView] = useState('list');
  const [selectedCustomer, setSelectedCustomer] = useState(null);

  // Live Server Data & Pagination States
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState({
    totalCustomers: 0,
    activeCustomers: 0,
    inactiveCustomers: 0,
  });
  const [totalRecords, setTotalRecords] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [didYouMean, setDidYouMean] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('CUSTOMER');

  // Debounce search input before hitting backend fuzzy search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Reset to page 1 when search changes
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearchQuery]);

  // Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editForm] = Form.useForm();

  // Modal State for Booking & Gym Details
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [selectedGymInfo, setSelectedGymInfo] = useState(null);
  const [detailTab, setDetailTab] = useState('bookings'); // 'bookings' | 'memberships'

  // Load paginated customers from middleware API (SSOT)
  const fetchCustomers = useCallback(
    async (page = currentPage, query = debouncedSearchQuery, status = statusFilter, role = roleFilter) => {
      setLoading(true);
      try {
        const data = await customerService.getCustomers({
          page,
          limit: pageSize,
          search: query.trim() || undefined,
          status: status !== 'all' ? status : undefined,
          role: role !== 'all' ? role : undefined,
        });
        setCustomers(data.customers || []);
        setTotalRecords(data.pagination?.totalRecords || 0);
        setDidYouMean(data.didYouMean || null);
        if (data.stats) {
          setStats(data.stats);
        }
      } catch (err) {
        message.error(err.message || 'Failed to fetch customers from server');
      } finally {
        setLoading(false);
      }
    },
    [currentPage, pageSize, debouncedSearchQuery, statusFilter, roleFilter]
  );

  useEffect(() => {
    fetchCustomers(currentPage, debouncedSearchQuery, statusFilter, roleFilter);
  }, [currentPage, pageSize, debouncedSearchQuery, statusFilter, roleFilter]);

  // Open Customer Detail directly when ?customerId= is present in URL
  useEffect(() => {
    if (!targetCustomerId) return;
    let cancelled = false;
    const loadTargetCustomer = async () => {
      try {
        const detail = await customerService.getCustomerById(targetCustomerId);
        if (!cancelled && detail) {
          setSelectedCustomer(detail);
          setCurrentView('detail');
        }
      } catch (err) {
        console.error('Failed to load customer from URL param:', err);
      }
    };
    void loadTargetCustomer();
    return () => {
      cancelled = true;
    };
  }, [targetCustomerId]);

  const handleBackToCustomersList = useCallback(() => {
    setCurrentView('list');
    if (searchParams.get('customerId')) {
      const next = new URLSearchParams(searchParams);
      next.delete('customerId');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Sync sub-breadcrumb in AppBar when viewing a customer profile
  useEffect(() => {
    if (currentView === 'detail' && selectedCustomer) {
      window.dispatchEvent(
        new CustomEvent('gymezy-breadcrumb-sub', {
          detail: {
            label: selectedCustomer.name || 'Customer Profile',
            onBack: handleBackToCustomersList,
          },
        })
      );
    } else {
      window.dispatchEvent(new CustomEvent('gymezy-breadcrumb-sub', { detail: null }));
    }
    return () => {
      window.dispatchEvent(new CustomEvent('gymezy-breadcrumb-sub', { detail: null }));
    };
  }, [currentView, selectedCustomer, handleBackToCustomersList]);

  // Handle View Customer Detail
  const handleViewCustomer = async (record) => {
    setSelectedCustomer(record);
    setCurrentView('detail');
    try {
      const detail = await customerService.getCustomerById(record.id || record._id);
      if (detail) {
        setSelectedCustomer(detail);
      }
    } catch {
      // Keep basic customer data loaded from table
    }
  };

  // Handle Toggle Active/Inactive Status
  const handleToggleStatus = async (record) => {
    try {
      const res = await customerService.toggleCustomerStatus(record.id || record._id);
      message.success(res.message || 'Customer status updated successfully');
      await fetchCustomers(currentPage, searchQuery, statusFilter, roleFilter);
      if (selectedCustomer && (selectedCustomer.id === record.id || selectedCustomer._id === record._id)) {
        setSelectedCustomer((prev) => ({
          ...prev,
          status: prev.status === 'Active' ? 'Inactive' : 'Active',
          isActive: !prev.isActive,
        }));
      }
    } catch (err) {
      message.error(err.message || 'Failed to update customer status');
    }
  };

  // Handle Edit Customer Submit
  const handleEditCustomerSubmit = async (values) => {
    if (!selectedCustomer) return;
    setIsSubmitting(true);
    try {
      const targetId = selectedCustomer.id || selectedCustomer._id;
      await customerService.updateCustomer(targetId, {
        fullName: values.name,
        name: values.name,
        email: values.email,
        phone: values.phone,
        status: values.status,
      });
      message.success('Customer details updated successfully!');
      setIsEditModalOpen(false);
      await fetchCustomers(currentPage, searchQuery, statusFilter, roleFilter);
      const updated = await customerService.getCustomerById(targetId);
      if (updated) setSelectedCustomer(updated);
    } catch (err) {
      message.error(err.message || 'Failed to update customer');
    } finally {
      setIsSubmitting(false);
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
        if (searchQuery.trim()) params.search = searchQuery.trim();
        if (statusFilter !== 'all') params.status = statusFilter;
        if (roleFilter !== 'all') params.role = roleFilter;
      } else if (scope === 'custom' && dateRange) {
        params.startDate = dateRange[0].toISOString();
        params.endDate = dateRange[1].toISOString();
      }

      const res = await customerService.getCustomers(params);
      const list = res.customers || [];
      if (list.length === 0) {
        message.warning('No customer records found matching the requested scope.');
        return;
      }

      const headers = [
        'Customer ID',
        'Full Name',
        'Phone Number',
        'Email Address',
        'Role',
        'Status',
        'Joined Date',
        'Total Bookings',
        'Total Revenue (INR)',
      ];

      const rows = list.map((c) => [
        c.customerId || '',
        c.name || c.fullName || '',
        c.phone || '',
        c.email || '',
        c.role || 'CUSTOMER',
        c.status || (c.isActive ? 'Active' : 'Inactive'),
        c.joinDate || (c.createdAt ? new Date(c.createdAt).toLocaleDateString('en-GB') : '—'),
        c.totalBookings || c.metrics?.totalBookings || 0,
        c.totalRevenue || c.metrics?.totalRevenue || 0,
      ]);

      downloadCSV(fileName, headers, rows);
      message.success(`Successfully exported ${list.length} customer records to ${fileName}.csv`);
      setIsExportModalOpen(false);
    } catch (err) {
      console.error('Export failed:', err);
      message.error(err.message || 'Failed to export customer records');
    } finally {
      setIsExporting(false);
    }
  };

  // Table Columns for Customer List
  const customerColumns = [
    {
      title: 'Customer Name',
      dataIndex: 'name',
      key: 'name',
      width: 220,
      render: (_, record) => (
        <div
          onClick={() => handleViewCustomer(record)}
          style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }}
        >
          <Avatar
            src={hasValidProfilePic(record.avatar) ? record.avatar : undefined}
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
          <div>
            <div
              style={{
                fontWeight: 600,
                color: isDarkMode ? '#f8fafc' : '#0f172a',
              }}
            >
              {record.name}
            </div>
            {record.role && record.role !== 'CUSTOMER' && (
              <span
                style={{
                  display: 'inline-block',
                  fontSize: 10.5,
                  fontWeight: 500,
                  padding: '1px 6px',
                  borderRadius: 4,
                  backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9',
                  color: isDarkMode ? '#94a3b8' : '#64748b',
                  marginTop: 2,
                }}
              >
                {record.role}
              </span>
            )}
          </div>
        </div>
      ),
    },
    {
      title: 'Customer ID',
      dataIndex: 'customerId',
      key: 'customerId',
      width: 120,
      render: (text, record) => (
        <span
          onClick={() => handleViewCustomer(record)}
          style={{
            fontWeight: 500,
            fontVariantNumeric: 'tabular-nums',
            color: isDarkMode ? '#cbd5e1' : '#475569',
            cursor: 'pointer',
          }}
        >
          {text}
        </span>
      ),
    },
    {
      title: 'Phone Number',
      dataIndex: 'phone',
      key: 'phone',
      width: 140,
      ellipsis: true,
      render: (text) => (
        <span style={{ color: isDarkMode ? '#cbd5e1' : '#334155', fontVariantNumeric: 'tabular-nums' }}>
          {text}
        </span>
      ),
    },
    {
      title: 'Email ID',
      dataIndex: 'email',
      key: 'email',
      width: 210,
      ellipsis: true,
      render: (text) => (
        <span style={{ color: isDarkMode ? '#cbd5e1' : '#334155' }}>
          {text}
        </span>
      ),
    },
    {
      title: 'Bookings',
      dataIndex: 'totalBookings',
      key: 'totalBookings',
      width: 95,
      align: 'center',
      render: (val) => (
        <span style={{ fontWeight: 500, fontVariantNumeric: 'tabular-nums', color: isDarkMode ? '#ffffff' : '#0f172a' }}>
          {val || 0}
        </span>
      ),
    },
    {
      title: 'Total Revenue',
      dataIndex: 'totalRevenue',
      key: 'totalRevenue',
      width: 130,
      render: (val) => (
        <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: isDarkMode ? '#ffffff' : '#0f172a' }}>
          ₹{Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </span>
      ),
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status) => {
        const isActive = status === 'Active';
        return <Badge status={isActive ? 'success' : 'error'} text={status} />;
      },
    },
    {
      title: 'Action',
      key: 'action',
      width: 110,
      align: 'right',
      render: (_, record) => (
        <Button
          type="link"
          size="small"
          danger={record.status === 'Active'}
          onClick={() => handleToggleStatus(record)}
          style={{
            padding: 0,
            fontSize: 12.5,
            fontWeight: 500,
            color: record.status === 'Active' ? undefined : '#16a34a',
          }}
        >
          {record.status === 'Active' ? 'Deactivate' : 'Activate'}
        </Button>
      ),
    },
  ];

  // Recent Bookings Columns for Customer Detail View
  const recentBookingsColumns = [
    {
      title: 'Booking ID',
      dataIndex: 'bookingId',
      key: 'bookingId',
      width: 130,
      render: (text, record) => (
        <span
          onClick={() => setSelectedBooking(record)}
          style={{
            fontWeight: 700,
            color: '#4f46e5',
            cursor: 'pointer',
            fontFamily: 'monospace',
          }}
        >
          {text}
        </span>
      ),
    },
    {
      title: 'Type',
      dataIndex: 'bookingType',
      key: 'bookingType',
      width: 130,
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
            {isGroup ? 'Group Class' : 'Gym Session'}
          </span>
        );
      },
    },
    {
      title: 'Gym Partner',
      dataIndex: 'gymName',
      key: 'gymName',
      width: 170,
      render: (text, record) => (
        <span
          onClick={() => setSelectedGymInfo({ name: text, location: record.gymCity || 'Chennai' })}
          style={{
            fontWeight: 600,
            color: isDarkMode ? '#60a5fa' : '#2563eb',
            cursor: 'pointer',
            textDecoration: 'underline',
            textUnderlineOffset: 3,
          }}
        >
          {text}
        </span>
      ),
    },
    {
      title: 'Section / Session',
      dataIndex: 'sectionName',
      key: 'sectionName',
      width: 160,
      render: (text) => (
        <span style={{ color: isDarkMode ? '#cbd5e1' : '#334155', fontWeight: 500 }}>
          {text}
        </span>
      ),
    },
    {
      title: 'Date & Time Slot',
      key: 'dateTime',
      width: 190,
      render: (_, record) => {
        const slot = record.timeSlot && record.timeSlot !== 'undefined - undefined'
          ? record.timeSlot
          : 'General Session';
        return (
          <span style={{ color: isDarkMode ? '#94a3b8' : '#64748b', fontSize: 12.5 }}>
            {record.date} • {slot}
          </span>
        );
      },
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 120,
      render: (status) => {
        let badgeStatus = 'success';
        if (status === 'Cancelled') badgeStatus = 'error';
        else if (status === 'Upcoming' || status === 'Active') badgeStatus = 'processing';
        return <Badge status={badgeStatus} text={status} />;
      },
    },
    {
      title: 'Amount',
      dataIndex: 'amount',
      key: 'amount',
      width: 110,
      render: (val) => (
        <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: isDarkMode ? '#ffffff' : '#0f172a' }}>
          ₹{val}
        </span>
      ),
    },
  ];

  // Memberships Columns for Customer Detail View
  const recentMembershipsColumns = [
    {
      title: 'Membership ID',
      dataIndex: 'membershipId',
      key: 'membershipId',
      width: 130,
      render: (text) => (
        <span style={{ fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
          {text}
        </span>
      ),
    },
    {
      title: 'Plan Tier',
      dataIndex: 'membershipTier',
      key: 'membershipTier',
      width: 130,
      render: (tier) => (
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
      ),
    },
    {
      title: 'Gym Partner',
      dataIndex: 'gymName',
      key: 'gymName',
      width: 170,
      render: (text, record) => (
        <div>
          <div style={{ fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a', fontSize: 13 }}>
            {text}
          </div>
          <div style={{ fontSize: 11.5, color: isDarkMode ? '#64748b' : '#94a3b8' }}>
            {record.gymCity}
          </div>
        </div>
      ),
    },
    {
      title: 'Validity Period',
      key: 'validity',
      width: 190,
      render: (_, record) => (
        <span style={{ color: isDarkMode ? '#94a3b8' : '#64748b', fontSize: 12.5 }}>
          {record.startDate} — {record.endDate}
        </span>
      ),
    },
    {
      title: 'Trainer',
      key: 'trainer',
      width: 140,
      render: (_, record) =>
        record.hasTrainer ? (
          <span style={{ color: isDarkMode ? '#cbd5e1' : '#334155', fontWeight: 500, fontSize: 12.5 }}>
            {record.trainerName}
          </span>
        ) : (
          <span style={{ color: isDarkMode ? '#64748b' : '#94a3b8', fontSize: 12.5 }}>
            —
          </span>
        ),
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 125,
      render: (status) => {
        let badgeStatus = 'success';
        if (status === 'Cancelled' || status === 'Expired') badgeStatus = 'error';
        else if (status === 'Upcoming' || status === 'Active') badgeStatus = 'processing';
        else if (status === 'Expiring Soon') badgeStatus = 'warning';
        return <Badge status={badgeStatus} text={status} />;
      },
    },
    {
      title: 'Amount',
      dataIndex: 'amount',
      key: 'amount',
      width: 110,
      render: (val) => (
        <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: isDarkMode ? '#ffffff' : '#0f172a' }}>
          ₹{val}
        </span>
      ),
    },
  ];

  // -------------------------------------------------------------
  // RENDER SCREEN 2: CUSTOMER DETAIL VIEW
  // -------------------------------------------------------------
  if (currentView === 'detail' && selectedCustomer) {
    return (
      <div style={{ maxWidth: 1280, margin: '0 auto' }}>
        {/* 1. TOP CUSTOMER PROFILE CARD */}
        <Card
          style={{
            backgroundColor: 'var(--bg-surface-elevated)',
            borderColor: 'var(--border-color)',
            borderRadius: 'var(--radius-base)',
            marginBottom: 16,
          }}
          styles={{ body: { padding: '20px 24px' } }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
            {/* Left: Avatar + Details */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
              <Avatar
                size={64}
                src={hasValidProfilePic(selectedCustomer.avatar) ? selectedCustomer.avatar : undefined}
                icon={<UserOutlined style={{ fontSize: 28 }} />}
                style={{
                  backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9',
                  color: isDarkMode ? '#94a3b8' : '#64748b',
                  flexShrink: 0,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              />

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 20, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                    {selectedCustomer.name}
                  </span>
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: 6,
                      fontSize: 12,
                      fontWeight: 600,
                      fontVariantNumeric: 'tabular-nums',
                      backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9',
                      color: isDarkMode ? '#cbd5e1' : '#475569',
                    }}
                  >
                    {selectedCustomer.customerId}
                  </span>
                  {selectedCustomer.role && selectedCustomer.role !== 'CUSTOMER' && (
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 6,
                        fontSize: 11,
                        fontWeight: 600,
                        backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9',
                        color: isDarkMode ? '#94a3b8' : '#64748b',
                      }}
                    >
                      {selectedCustomer.role}
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: isDarkMode ? '#94a3b8' : '#64748b', fontSize: 13 }}>
                    <PhoneOutlined style={{ fontSize: 12 }} />
                    <span>{selectedCustomer.phone}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: isDarkMode ? '#94a3b8' : '#64748b', fontSize: 13 }}>
                    <MailOutlined style={{ fontSize: 12 }} />
                    <span>{selectedCustomer.email}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Status & Action Buttons */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Badge
                status={selectedCustomer.status === 'Active' ? 'success' : 'error'}
                text={
                  <span style={{ fontSize: 13, fontWeight: 600, color: isDarkMode ? '#e2e8f0' : '#334155' }}>
                    {selectedCustomer.status}
                  </span>
                }
              />

              <Button
                size="middle"
                icon={selectedCustomer.status === 'Active' ? <StopOutlined /> : <CheckCircleOutlined />}
                danger={selectedCustomer.status === 'Active'}
                onClick={() => handleToggleStatus(selectedCustomer)}
                style={{ borderRadius: 'var(--radius-base)', fontWeight: 500 }}
              >
                {selectedCustomer.status === 'Active' ? 'Deactivate' : 'Activate'}
              </Button>

              <Button
                size="middle"
                icon={<EditOutlined />}
                onClick={() => {
                  editForm.setFieldsValue({
                    name: selectedCustomer.name,
                    phone: selectedCustomer.phone,
                    email: selectedCustomer.email,
                    status: selectedCustomer.status,
                  });
                  setIsEditModalOpen(true);
                }}
                style={{ borderRadius: 'var(--radius-base)', fontWeight: 500 }}
              >
                Edit
              </Button>
            </div>
          </div>
        </Card>

        {/* 2. MINIMAL 5-CARD KPI ROW */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
            gap: 14,
            marginBottom: 16,
          }}
        >
          <Card
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-base)',
            }}
            styles={{ body: { padding: '14px 18px' } }}
          >
            <div style={{ fontSize: 12, fontWeight: 500, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
              Total Bookings
            </div>
            <div style={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: isDarkMode ? '#ffffff' : '#0f172a', marginTop: 4 }}>
              {selectedCustomer.metrics?.totalBookings ?? selectedCustomer.totalBookings ?? 0}
            </div>
          </Card>

          <Card
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-base)',
            }}
            styles={{ body: { padding: '14px 18px' } }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
                Completed
              </span>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: '#10b981' }}>
                {selectedCustomer.metrics?.completedPct || '0%'}
              </span>
            </div>
            <div style={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: isDarkMode ? '#ffffff' : '#0f172a', marginTop: 4 }}>
              {selectedCustomer.metrics?.completed ?? 0}
            </div>
          </Card>

          <Card
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-base)',
            }}
            styles={{ body: { padding: '14px 18px' } }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
                Cancelled
              </span>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: '#ef4444' }}>
                {selectedCustomer.metrics?.cancelledPct || '0%'}
              </span>
            </div>
            <div style={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: isDarkMode ? '#ffffff' : '#0f172a', marginTop: 4 }}>
              {selectedCustomer.metrics?.cancelled ?? 0}
            </div>
          </Card>

          <Card
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-base)',
            }}
            styles={{ body: { padding: '14px 18px' } }}
          >
            <div style={{ fontSize: 12, fontWeight: 500, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
              Member Since
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a', marginTop: 6 }}>
              {selectedCustomer.joinDate || 'Recent'}
            </div>
          </Card>

          <Card
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-base)',
            }}
            styles={{ body: { padding: '14px 18px' } }}
          >
            <div style={{ fontSize: 12, fontWeight: 500, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
              Total Spend
            </div>
            <div style={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: isDarkMode ? '#ffffff' : '#0f172a', marginTop: 4 }}>
              ₹{selectedCustomer.metrics?.totalRevenue ?? selectedCustomer.totalRevenue ?? '0.00'}
            </div>
          </Card>
        </div>

        {/* 3. ACTIVITY: GROUP CLASSES, BOOKINGS & MEMBERSHIPS TABS */}
        <Card
          style={{
            backgroundColor: 'var(--bg-surface-elevated)',
            borderColor: 'var(--border-color)',
            borderRadius: 'var(--radius-base)',
            marginBottom: 24,
          }}
          styles={{ body: { padding: '16px 20px' } }}
        >
          {/* Minimal Underline Tabs */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 24,
              marginBottom: 16,
              borderBottom: `1px solid ${isDarkMode ? '#1e293b' : '#e2e8f0'}`,
            }}
          >
            <button
              type="button"
              onClick={() => setDetailTab('bookings')}
              style={{
                background: 'none',
                border: 'none',
                borderBottom: detailTab === 'bookings'
                  ? `2px solid ${isDarkMode ? '#ffffff' : '#0f172a'}`
                  : '2px solid transparent',
                padding: '8px 2px 10px',
                cursor: 'pointer',
                fontSize: 13.5,
                fontWeight: detailTab === 'bookings' ? 600 : 500,
                color: detailTab === 'bookings'
                  ? (isDarkMode ? '#ffffff' : '#0f172a')
                  : (isDarkMode ? '#94a3b8' : '#64748b'),
              }}
            >
              Group Classes & Bookings ({(selectedCustomer.recentBookings || []).length})
            </button>
            <button
              type="button"
              onClick={() => setDetailTab('memberships')}
              style={{
                background: 'none',
                border: 'none',
                borderBottom: detailTab === 'memberships'
                  ? `2px solid ${isDarkMode ? '#ffffff' : '#0f172a'}`
                  : '2px solid transparent',
                padding: '8px 2px 10px',
                cursor: 'pointer',
                fontSize: 13.5,
                fontWeight: detailTab === 'memberships' ? 600 : 500,
                color: detailTab === 'memberships'
                  ? (isDarkMode ? '#ffffff' : '#0f172a')
                  : (isDarkMode ? '#94a3b8' : '#64748b'),
              }}
            >
              Memberships ({(selectedCustomer.recentMemberships || []).length})
            </button>
          </div>

          {detailTab === 'bookings' ? (
            <Table
              columns={recentBookingsColumns}
              dataSource={selectedCustomer.recentBookings || []}
              pagination={{ pageSize: 10, hideOnSinglePage: true }}
              rowKey="key"
              scroll={{ x: 950 }}
              locale={{ emptyText: 'No booking or pass records found for this customer.' }}
            />
          ) : (
            <Table
              columns={recentMembershipsColumns}
              dataSource={selectedCustomer.recentMemberships || []}
              pagination={{ pageSize: 10, hideOnSinglePage: true }}
              rowKey="key"
              scroll={{ x: 950 }}
              locale={{ emptyText: 'No gym membership records found for this customer.' }}
            />
          )}
        </Card>

        {/* EDIT CUSTOMER MODAL */}
        <Modal
          title={<span style={{ fontWeight: 800 }}>Edit Customer Details</span>}
          open={isEditModalOpen}
          onCancel={() => setIsEditModalOpen(false)}
          footer={null}
          centered
        >
          <Form form={editForm} layout="vertical" onFinish={handleEditCustomerSubmit} style={{ marginTop: 16 }}>
            <Form.Item label="Customer Full Name" name="name" rules={[{ required: true, message: 'Enter name' }]}>
              <Input />
            </Form.Item>
            <Form.Item label="Phone Number" name="phone" rules={[{ required: true, message: 'Enter phone' }]}>
              <Input />
            </Form.Item>
            <Form.Item label="Email ID" name="email" rules={[{ required: true, type: 'email', message: 'Enter valid email' }]}>
              <Input />
            </Form.Item>
            <Form.Item label="Status" name="status" rules={[{ required: true }]}>
              <Select>
                <Option value="Active">Active</Option>
                <Option value="Inactive">Inactive</Option>
              </Select>
            </Form.Item>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 24 }}>
              <Button onClick={() => setIsEditModalOpen(false)}>Cancel</Button>
              <Button type="primary" htmlType="submit" loading={isSubmitting} style={{ backgroundColor: '#4f46e5' }}>
                Save Changes
              </Button>
            </div>
          </Form>
        </Modal>
      </div>
    );
  }

  // -------------------------------------------------------------
  // RENDER SCREEN 1: CUSTOMERS LIST VIEW
  // -------------------------------------------------------------
  return (
    <div style={{ maxWidth: 1280, margin: '0 auto' }}>
      {/* 1. TOP 4 METRIC CARDS */}
      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        {/* Total Customers */}
        <Col xs={24} sm={12} lg={6}>
          <Card
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-base)',
              height: '100%',
            }}
            styles={{ body: { padding: '16px 20px' } }}
          >
            <div style={{ fontSize: 13, fontWeight: 500, color: isDarkMode ? '#94a3b8' : '#64748b', marginBottom: 8 }}>
              Total Customers
            </div>
            <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em', color: isDarkMode ? '#ffffff' : '#0f172a', lineHeight: 1.25 }}>
              {stats.totalCustomers.toLocaleString('en-IN')}
            </div>
            <div style={{ fontSize: 12, color: isDarkMode ? '#64748b' : '#94a3b8', marginTop: 6 }}>
              Registered on platform
            </div>
          </Card>
        </Col>

        {/* Active Customers */}
        <Col xs={24} sm={12} lg={6}>
          <Card
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-base)',
              height: '100%',
            }}
            styles={{ body: { padding: '16px 20px' } }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 500, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
                Active Customers
              </span>
              <span style={{ fontSize: 11, fontWeight: 500, color: '#16a34a' }}>
                {stats.totalCustomers > 0 ? ((stats.activeCustomers / stats.totalCustomers) * 100).toFixed(1) : 0}%
              </span>
            </div>
            <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em', color: isDarkMode ? '#ffffff' : '#0f172a', lineHeight: 1.25 }}>
              {stats.activeCustomers.toLocaleString('en-IN')}
            </div>
            <div style={{ fontSize: 12, color: isDarkMode ? '#64748b' : '#94a3b8', marginTop: 6 }}>
              Verified active accounts
            </div>
          </Card>
        </Col>

        {/* Inactive Customers */}
        <Col xs={24} sm={12} lg={6}>
          <Card
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-base)',
              height: '100%',
            }}
            styles={{ body: { padding: '16px 20px' } }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 500, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
                Inactive Customers
              </span>
              <span style={{ fontSize: 11, fontWeight: 500, color: '#dc2626' }}>
                {stats.totalCustomers > 0 ? ((stats.inactiveCustomers / stats.totalCustomers) * 100).toFixed(1) : 0}%
              </span>
            </div>
            <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em', color: isDarkMode ? '#ffffff' : '#0f172a', lineHeight: 1.25 }}>
              {stats.inactiveCustomers.toLocaleString('en-IN')}
            </div>
            <div style={{ fontSize: 12, color: isDarkMode ? '#64748b' : '#94a3b8', marginTop: 6 }}>
              Deactivated accounts
            </div>
          </Card>
        </Col>

        {/* Total Filtered Records */}
        <Col xs={24} sm={12} lg={6}>
          <Card
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-base)',
              height: '100%',
            }}
            styles={{ body: { padding: '16px 20px' } }}
          >
            <div style={{ fontSize: 13, fontWeight: 500, color: isDarkMode ? '#94a3b8' : '#64748b', marginBottom: 8 }}>
              Matching Results
            </div>
            <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em', color: isDarkMode ? '#ffffff' : '#0f172a', lineHeight: 1.25 }}>
              {totalRecords.toLocaleString('en-IN')}
            </div>
            <div style={{ fontSize: 12, color: isDarkMode ? '#64748b' : '#94a3b8', marginTop: 6 }}>
              Page {currentPage} of {Math.max(1, Math.ceil(totalRecords / pageSize))}
            </div>
          </Card>
        </Col>
      </Row>

      {/* 2. ACTIONS & FILTERS BAR */}
      <Card
        style={{
          backgroundColor: 'var(--bg-surface-elevated)',
          borderColor: 'var(--border-color)',
          borderRadius: 'var(--radius-base)',
          marginBottom: 20,
        }}
        styles={{ body: { padding: '14px 18px' } }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          {/* Left: Search + Status Dropdown + Role Dropdown */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 280, flexWrap: 'wrap' }}>
            <Input
              placeholder="Search by name, phone, email or customer ID..."
              prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              allowClear
              style={{ width: 300, borderRadius: 'var(--radius-base)' }}
            />

            <Select
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setCurrentPage(1);
              }}
              style={{ width: 130 }}
            >
              <Option value="all">All Status</Option>
              <Option value="active">Active</Option>
              <Option value="inactive">Inactive</Option>
            </Select>

            <Select
              value={roleFilter}
              onChange={(val) => {
                setRoleFilter(val);
                setCurrentPage(1);
              }}
              style={{ width: 160 }}
            >
              <Option value="CUSTOMER">Customers Only</Option>
              <Option value="GYM_OWNER">Gym Owners</Option>
              <Option value="all">All Platform Users</Option>
            </Select>
          </div>

          {/* Right: Export CSV Button */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Button
              icon={<DownloadOutlined />}
              onClick={handleOpenExportModal}
              style={{
                borderRadius: 'var(--radius-base)',
                fontWeight: 500,
                borderColor: isDarkMode ? '#334155' : '#e2e8f0',
              }}
            >
              Export CSV
            </Button>
          </div>
        </div>
        {didYouMean && didYouMean.toLowerCase() !== debouncedSearchQuery.toLowerCase() && (
          <div style={{ marginTop: 10, fontSize: 12.5, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
            Did you mean{' '}
            <button
              type="button"
              onClick={() => setSearchQuery(didYouMean)}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                color: 'var(--color-primary)',
                fontWeight: 600,
                cursor: 'pointer',
                textDecoration: 'underline',
              }}
            >
              {didYouMean}
            </button>
            ?
          </div>
        )}
      </Card>

      {/* 3. CUSTOMER DATA TABLE */}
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
          columns={customerColumns}
          dataSource={customers}
          rowKey={(record) => record.id || record._id}
          loading={loading}
          pagination={false}
          scroll={{ x: 980 }}
          locale={{ emptyText: loading ? 'Loading customers...' : 'No customer records found matching your filters.' }}
        />
      </Card>

      {/* 4. SERVER-SIDE PAGINATION */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div style={{ fontSize: 13, color: isDarkMode ? '#888888' : '#64748b' }}>
          Showing {totalRecords > 0 ? (currentPage - 1) * pageSize + 1 : 0} to {Math.min(currentPage * pageSize, totalRecords)} of {totalRecords} customers
        </div>
        <Pagination
          current={currentPage}
          total={totalRecords}
          pageSize={pageSize}
          showSizeChanger
          pageSizeOptions={['10', '20', '50']}
          onChange={(page, newPageSize) => {
            setCurrentPage(page);
            if (newPageSize !== pageSize) {
              setPageSize(newPageSize);
            }
          }}
        />
      </div>

      {/* QUICK BOOKING DETAILS MODAL */}
      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CalendarOutlined style={{ color: '#4338ca' }} />
            <span>Booking Details — {selectedBooking?.bookingId}</span>
          </div>
        }
        open={Boolean(selectedBooking)}
        onCancel={() => setSelectedBooking(null)}
        footer={[
          <Button key="close" onClick={() => setSelectedBooking(null)}>
            Close
          </Button>,
        ]}
        centered
      >
        {selectedBooking && (
          <div style={{ padding: '12px 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ padding: '12px', background: isDarkMode ? '#1e293b' : '#f8fafc', borderRadius: 8 }}>
              <div style={{ fontSize: 12, color: '#888' }}>Gym Partner</div>
              <div style={{ fontWeight: 800, fontSize: 16 }}>{selectedBooking.gymName}</div>
              <div style={{ fontSize: 12, color: '#64748b' }}>Schedule: {selectedBooking.date} • {selectedBooking.timeSlot}</div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 13 }}>
              <div><span style={{ color: '#888' }}>Section / Type:</span> <strong>{selectedBooking.sectionName}</strong></div>
              <div><span style={{ color: '#888' }}>Amount:</span> <strong>₹ {selectedBooking.amount}</strong></div>
              <div><span style={{ color: '#888' }}>Status:</span> <Tag color={selectedBooking.status === 'Completed' ? 'success' : 'orange'}>{selectedBooking.status}</Tag></div>
              <div><span style={{ color: '#888' }}>Access Pass:</span> <Tag color="blue">Dynamic QR Active</Tag></div>
            </div>
          </div>
        )}
      </Modal>

      {/* QUICK GYM INFO MODAL */}
      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShopOutlined style={{ color: '#4338ca' }} />
            <span>Gym Partner — {selectedGymInfo?.name}</span>
          </div>
        }
        open={Boolean(selectedGymInfo)}
        onCancel={() => setSelectedGymInfo(null)}
        footer={[
          <Button key="close" onClick={() => setSelectedGymInfo(null)}>
            Close
          </Button>,
        ]}
        centered
      >
        {selectedGymInfo && (
          <div style={{ padding: '12px 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ padding: '12px', background: isDarkMode ? '#1e293b' : '#f8fafc', borderRadius: 8 }}>
              <div style={{ fontWeight: 800, fontSize: 16 }}>{selectedGymInfo.name}</div>
              <div style={{ fontSize: 12, color: '#64748b' }}>
                {selectedGymInfo.location || 'Chennai'}
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 13 }}>
              <div><span style={{ color: '#888' }}>Status:</span> <Tag color="success">Approved & Live</Tag></div>
              <div><span style={{ color: '#888' }}>Drop-in Rate:</span> <strong>₹ 199 / session</strong></div>
              <div><span style={{ color: '#888' }}>Facilities:</span> <span>AC, Lockers, Showers, Parking</span></div>
              <div><span style={{ color: '#888' }}>Rating:</span> <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><StarFilled style={{ color: '#fbbf24', fontSize: 12 }} /> 4.8 (Verified)</span></div>
            </div>
          </div>
        )}
      </Modal>

      {/* Universal Server-Side Export Dialog */}
      <ExportModal
        open={isExportModalOpen}
        onCancel={() => setIsExportModalOpen(false)}
        title="Export Customer Fleet"
        defaultFileName={getDefaultExportFileName('Customers')}
        totalAvailable={totalRecords}
        onExport={executeExport}
        loading={isExporting}
      />
    </div>
  );
};

export default CustomersManagement;
