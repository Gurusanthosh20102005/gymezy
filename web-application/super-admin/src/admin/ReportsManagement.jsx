import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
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
  Space,
  message,
  DatePicker,
  Tooltip,
  Avatar,
  Badge,
} from 'antd';
import {
  SearchOutlined,
  DownloadOutlined,
  EyeOutlined,
  ReloadOutlined,
  TeamOutlined,
  UserOutlined,
  CalendarOutlined,
  DollarOutlined,
  FileExcelOutlined,
} from '@ant-design/icons';
import { useTheme } from '../theme/ThemeContext';
import { useDebounce } from '../hooks/useDebounce';
import { reportService } from '../services/reportService';
import { ExportModal } from '../general/components/ExportModal';
import { downloadCSV, getDefaultExportFileName } from '../utils/exportHelper';

const { Option } = Select;
const { RangePicker } = DatePicker;

const hasValidProfilePic = (avatar) => {
  if (!avatar || typeof avatar !== 'string') return false;
  const trimmed = avatar.trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return false;
  if (trimmed.includes('dicebear.com')) return false;
  return true;
};

export const ReportsManagement = () => {
  const { isDarkMode } = useTheme();
  const navigate = useNavigate();

  // Filters State
  const [reportType, setReportType] = useState('Customer Report');
  const [customerType, setCustomerType] = useState('All');
  const [bookingType, setBookingType] = useState('All');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 350);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [dateRange, setDateRange] = useState(null);

  // Live Database Data & KPI Metrics State
  const [customers, setCustomers] = useState([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [loading, setLoading] = useState(false);
  const [didYouMean, setDidYouMean] = useState(null);
  const [stats, setStats] = useState({
    totalCustomers: '0',
    activeCustomers: '0',
    activePct: '0%',
    inactiveCustomers: '0',
    inactivePct: '0%',
    totalBookings: '0',
    revenueGenerated: '0',
  });

  // Detail Modal State
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Fetch Actual Report Data from Backend API
  const fetchReports = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        page: currentPage,
        limit: pageSize,
        reportType,
        search: debouncedSearch?.trim() || undefined,
        status: statusFilter === 'all' ? undefined : statusFilter,
        customerType: customerType === 'All' ? undefined : customerType,
        bookingType: bookingType === 'All' ? undefined : bookingType,
        startDate: dateRange && dateRange[0] ? dateRange[0].toISOString() : undefined,
        endDate: dateRange && dateRange[1] ? dateRange[1].toISOString() : undefined,
      };
      const res = await reportService.getCustomerReports(params);
      if (res?.customers) {
        setCustomers(res.customers);
        setTotalRecords(res.pagination?.totalRecords ?? res.customers.length);
        if (res.stats) setStats(res.stats);
        setDidYouMean(res.didYouMean || null);
      }
    } catch (err) {
      console.error('Failed to load actual customer reports:', err);
      message.error('Failed to load actual report data');
    } finally {
      setLoading(false);
    }
  }, [currentPage, pageSize, reportType, debouncedSearch, statusFilter, customerType, bookingType, dateRange]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  // Global App Refresh listener (from breadcrumbs)
  useEffect(() => {
    const handleRefresh = () => {
      fetchReports();
    };
    window.addEventListener('app:refresh', handleRefresh);
    return () => window.removeEventListener('app:refresh', handleRefresh);
  }, [fetchReports]);

  // Handle Reset
  const handleReset = () => {
    setReportType('Customer Report');
    setCustomerType('All');
    setBookingType('All');
    setStatusFilter('all');
    setSearchQuery('');
    setDateRange(null);
    setCurrentPage(1);
    message.info('Filters have been reset.');
  };

  // Server-Side Export Modal & Execution
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const handleOpenExportModal = () => {
    setIsExportModalOpen(true);
  };

  const executeExport = async ({ fileName, scope, dateRange: customRange }) => {
    setIsExporting(true);
    try {
      const params = {
        export: true,
        limit: 0,
        page: 1,
        reportType,
      };

      if (scope === 'filtered') {
        if (debouncedSearch?.trim()) params.search = debouncedSearch.trim();
        if (statusFilter !== 'all') params.status = statusFilter;
        if (customerType !== 'All') params.customerType = customerType;
        if (bookingType !== 'All') params.bookingType = bookingType;
        if (dateRange && dateRange[0]) params.startDate = dateRange[0].toISOString();
        if (dateRange && dateRange[1]) params.endDate = dateRange[1].toISOString();
      } else if (scope === 'custom' && customRange) {
        params.startDate = customRange[0].toISOString();
        params.endDate = customRange[1].toISOString();
      }

      const res = await reportService.getCustomerReports(params);
      const list = res?.customers || [];
      if (list.length === 0) {
        message.warning('No customer records found matching the requested scope.');
        return;
      }

      const headers = [
        'Customer Name',
        'Customer ID',
        'Phone Number',
        'Email Address',
        'Status',
        'Last Activity Date',
        'Total Bookings',
        'Completed Bookings',
        'Cancelled Bookings',
        'No Show',
        'Revenue Generated (INR)',
      ];

      const rows = list.map((c) => [
        c.name || '',
        c.customerId || '',
        c.phone || '',
        c.email || '',
        c.status || '',
        c.lastBookingDate || '',
        c.totalBookings || 0,
        c.completed || 0,
        c.cancelled || 0,
        c.noShow || 0,
        c.revenueGenerated || 0,
      ]);

      downloadCSV(fileName, headers, rows);
      message.success(`Successfully exported ${list.length} customer report records to ${fileName}.csv`);
      setIsExportModalOpen(false);
    } catch (err) {
      console.error('Export report failed:', err);
      message.error(err.message || 'Failed to export customer report');
    } finally {
      setIsExporting(false);
    }
  };

  // Table Columns
  const isGymReport = reportType === 'Gym Performance Report';
  const isItemReport = reportType === 'Revenue Report' || reportType === 'Booking Summary Report';
  const columns = [
    {
      title: isGymReport ? 'Gym Name' : 'Customer Name',
      key: 'name',
      width: 210,
      render: (_, record) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Avatar
            src={hasValidProfilePic(record.avatar) ? record.avatar : undefined}
            icon={!hasValidProfilePic(record.avatar) ? <UserOutlined style={{ fontSize: 15 }} /> : undefined}
            size={32}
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
            <div style={{ fontWeight: 600, color: isDarkMode ? '#ffffff' : '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {record.name}
            </div>
            {record.subtitle && (
              <div style={{ fontSize: 11.5, color: isDarkMode ? '#94a3b8' : '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 165 }}>
                {record.subtitle}
              </div>
            )}
          </div>
        </div>
      ),
    },
    {
      title: isGymReport ? 'Gym ID' : isItemReport ? 'Booking ID' : 'Customer ID',
      dataIndex: 'customerId',
      key: 'customerId',
      width: 120,
      render: (id, record) => {
        const handleIdClick = () => {
          if (isGymReport) {
            const targetId = record.id || record._id || id;
            if (targetId) navigate(`/admin/gyms?gymId=${encodeURIComponent(targetId)}`);
          } else if (isItemReport) {
            setSelectedCustomer(record);
            setIsModalOpen(true);
          } else {
            const targetId = record.id || record._id;
            if (targetId) navigate(`/admin/customers?customerId=${encodeURIComponent(targetId)}`);
          }
        };
        return (
          <Tooltip title={isGymReport ? 'View gym profile' : isItemReport ? 'View booking details' : 'View customer profile'}>
            <span
              onClick={handleIdClick}
              style={{
                fontWeight: 600,
                fontVariantNumeric: 'tabular-nums',
                color: isDarkMode ? '#60a5fa' : '#2563eb',
                textDecoration: 'underline',
                textUnderlineOffset: 3,
                cursor: 'pointer',
              }}
            >
              {id}
            </span>
          </Tooltip>
        );
      },
    },
    {
      title: 'Last Booking Date',
      dataIndex: 'lastBookingDate',
      key: 'lastBookingDate',
      width: 170,
      render: (text) => (
        <span style={{ fontSize: 12.5, color: isDarkMode ? '#cbd5e1' : '#334155' }}>
          {text}
        </span>
      ),
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 120,
      render: (status) => {
        const isActive = status === 'Active';
        return <Badge status={isActive ? 'success' : 'error'} text={status} />;
      },
    },
    {
      title: 'Total Bookings',
      dataIndex: 'totalBookings',
      key: 'totalBookings',
      width: 130,
      align: 'center',
      render: (val) => (
        <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: isDarkMode ? '#ffffff' : '#0f172a' }}>
          {val}
        </span>
      ),
    },
    {
      title: 'Completed',
      dataIndex: 'completed',
      key: 'completed',
      width: 110,
      align: 'center',
      render: (val) => (
        <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: '#10b981' }}>
          {val}
        </span>
      ),
    },
    {
      title: 'Cancelled',
      dataIndex: 'cancelled',
      key: 'cancelled',
      width: 110,
      align: 'center',
      render: (val) => (
        <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: '#ef4444' }}>
          {val}
        </span>
      ),
    },
    {
      title: 'No Show',
      dataIndex: 'noShow',
      key: 'noShow',
      width: 110,
      align: 'center',
      render: (val) => (
        <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: '#f59e0b' }}>
          {val}
        </span>
      ),
    },
    {
      title: 'Revenue Generated',
      dataIndex: 'revenueGenerated',
      key: 'revenueGenerated',
      width: 150,
      render: (val) => (
        <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: isDarkMode ? '#ffffff' : '#0f172a' }}>
          ₹{val}
        </span>
      ),
    },
    {
      title: 'Action',
      key: 'action',
      width: 90,
      fixed: 'right',
      align: 'center',
      render: (_, record) => (
        <Button
          icon={<EyeOutlined />}
          size="small"
          onClick={() => {
            setSelectedCustomer(record);
            setIsModalOpen(true);
          }}
          style={{
            borderRadius: 'var(--radius-base)',
            fontWeight: 500,
            fontSize: 12,
          }}
        >
          View
        </Button>
      ),
    },
  ];

  return (
    <div style={{ maxWidth: 1400, margin: '0 auto', paddingBottom: 30 }}>
      {/* 1. TOP FILTERS BAR */}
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', flex: 1 }}>
            {/* Search Input */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: isDarkMode ? '#888888' : '#64748b', marginBottom: 4 }}>
                Search Customer
              </div>
              <Input
                placeholder="Search name, phone, ID..."
                prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                style={{ width: 200, borderRadius: 'var(--radius-base)' }}
                allowClear
              />
            </div>

            {/* Report Type */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: isDarkMode ? '#888888' : '#64748b', marginBottom: 4 }}>
                Report Type
              </div>
              <Select
                value={reportType}
                onChange={(val) => {
                  setReportType(val);
                  setCurrentPage(1);
                }}
                style={{ width: 190 }}
              >
                <Option value="Customer Report">Customer Report</Option>
                <Option value="Gym Performance Report">Gym Performance Report</Option>
                <Option value="Revenue Report">Revenue Report</Option>
                <Option value="Booking Summary Report">Booking Summary Report</Option>
              </Select>
            </div>

            {/* Date Range */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: isDarkMode ? '#888888' : '#64748b', marginBottom: 4 }}>
                Date Range
              </div>
              <RangePicker
                value={dateRange}
                disabledDate={(current) => current && current.isAfter(new Date(), 'day')}
                onChange={(dates) => {
                  setDateRange(dates);
                  setCurrentPage(1);
                }}
                format="DD MMM YYYY"
                placeholder={['Start Date', 'End Date']}
                style={{ borderRadius: 'var(--radius-base)', width: 230 }}
              />
            </div>

            {/* Customer Type */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: isDarkMode ? '#888888' : '#64748b', marginBottom: 4 }}>
                Customer Type
              </div>
              <Select
                value={customerType}
                onChange={(val) => {
                  setCustomerType(val);
                  setCurrentPage(1);
                }}
                style={{ width: 130 }}
              >
                <Option value="All">All</Option>
                <Option value="New">New</Option>
                <Option value="Returning">Returning</Option>
                <Option value="VIP">VIP</Option>
              </Select>
            </div>

            {/* Booking Type */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: isDarkMode ? '#888888' : '#64748b', marginBottom: 4 }}>
                Booking Type
              </div>
              <Select
                value={bookingType}
                onChange={(val) => {
                  setBookingType(val);
                  setCurrentPage(1);
                }}
                style={{ width: 130 }}
              >
                <Option value="All">All</Option>
                <Option value="App Booking">App Booking</Option>
                <Option value="Walk-in">Walk-in</Option>
              </Select>
            </div>

            {/* Status */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: isDarkMode ? '#888888' : '#64748b', marginBottom: 4 }}>
                Status
              </div>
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
            </div>

            {/* Reset Button */}
            <div style={{ marginTop: 20 }}>
              <Button
                icon={<ReloadOutlined />}
                onClick={handleReset}
                style={{
                  borderRadius: 'var(--radius-base)',
                  fontWeight: 600,
                  borderColor: isDarkMode ? '#334155' : '#e2e8f0',
                }}
              >
                Reset
              </Button>
            </div>
          </div>

          {/* Export to Excel on Right */}
          <div style={{ marginTop: 20 }}>
            <Button
              type="primary"
              icon={<FileExcelOutlined />}
              onClick={handleOpenExportModal}
              style={{
                borderRadius: 'var(--radius-base)',
                fontWeight: 700,
                backgroundColor: '#4f46e5',
                borderColor: '#4f46e5',
              }}
            >
              Export to Excel
            </Button>
          </div>
        </div>
      </Card>

      {/* 2. TOP 5 MINIMAL KPI METRIC CARDS */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
          gap: 14,
          marginBottom: 16,
        }}
      >
        {[
          {
            label: 'Total Customers',
            value: stats.totalCustomers || '0',
          },
          {
            label: 'Active Customers',
            value: stats.activeCustomers || '0',
            badge: stats.activePct || '0%',
            badgeColor: '#10b981',
          },
          {
            label: 'Inactive Customers',
            value: stats.inactiveCustomers || '0',
            badge: stats.inactivePct || '0%',
            badgeColor: '#ef4444',
          },
          {
            label: 'Total Bookings',
            value: stats.totalBookings || '0',
          },
          {
            label: 'Revenue Generated',
            value: `₹${stats.revenueGenerated || '0'}`,
          },
        ].map((kpi) => (
          <Card
            key={kpi.label}
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-base)',
            }}
            styles={{ body: { padding: '14px 16px' } }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: isDarkMode ? '#94a3b8' : '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {kpi.label}
              </span>
              {kpi.badge && (
                <span style={{ fontSize: 11.5, fontWeight: 600, color: kpi.badgeColor, flexShrink: 0 }}>
                  {kpi.badge}
                </span>
              )}
            </div>
            <div
              style={{
                fontSize: 21,
                fontWeight: 700,
                fontVariantNumeric: 'tabular-nums',
                color: isDarkMode ? '#ffffff' : '#0f172a',
                lineHeight: 1.2,
                marginTop: 6,
                whiteSpace: 'nowrap',
              }}
            >
              {kpi.value}
            </div>
          </Card>
        ))}
      </div>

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

      {/* 3. REPORT DATA TABLE */}
      <Card
        style={{
          backgroundColor: 'var(--bg-surface-elevated)',
          borderColor: 'var(--border-color)',
          borderRadius: 'var(--radius-base)',
          marginBottom: 16,
        }}
        styles={{ body: { padding: 0 } }}
      >
        <Table
          columns={columns}
          dataSource={customers}
          loading={loading}
          pagination={false}
          rowKey={(record) => record._id || record.customerId || record.key}
          scroll={{ x: 1350 }}
        />

        {/* Bottom Pagination Bar */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '16px 20px',
            borderTop: `1px solid ${isDarkMode ? '#1e293b' : '#e2e8f0'}`,
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ fontSize: 13, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
            Showing {totalRecords > 0 ? (currentPage - 1) * pageSize + 1 : 0} to{' '}
            {Math.min(currentPage * pageSize, totalRecords)} of {totalRecords} entries
          </div>
          <Pagination
            current={currentPage}
            total={totalRecords}
            pageSize={pageSize}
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

      {/* CUSTOMER REPORT DETAILS MODAL */}
      <Modal
        title={<span style={{ fontWeight: 800 }}>Customer Performance Ledger</span>}
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        footer={[
          <Button key="close" type="primary" onClick={() => setIsModalOpen(false)} style={{ backgroundColor: '#4f46e5' }}>
            Close
          </Button>,
        ]}
        centered
      >
        {selectedCustomer && (
          <div style={{ paddingTop: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <Avatar
                src={hasValidProfilePic(selectedCustomer.avatar) ? selectedCustomer.avatar : undefined}
                icon={!hasValidProfilePic(selectedCustomer.avatar) ? <UserOutlined style={{ fontSize: 24 }} /> : undefined}
                size={48}
                style={{
                  backgroundColor: isDarkMode ? '#1e1b4b' : '#ede9fe',
                  color: '#6366f1',
                  flexShrink: 0,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              />
              <div>
                <div style={{ fontSize: 16, fontWeight: 800, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                  {selectedCustomer.name}
                </div>
                <div style={{ fontSize: 12, color: '#4f46e5', fontWeight: 700 }}>
                  {selectedCustomer.customerId}
                </div>
              </div>
            </div>

            <div style={{ padding: '14px', backgroundColor: isDarkMode ? '#141414' : '#f8fafc', borderRadius: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: isDarkMode ? '#888888' : '#64748b' }}>Total Bookings:</span>
                <strong>{selectedCustomer.totalBookings}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: isDarkMode ? '#888888' : '#64748b' }}>Completed Bookings:</span>
                <strong style={{ color: '#00bf62' }}>{selectedCustomer.completed}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: isDarkMode ? '#888888' : '#64748b' }}>Cancelled Bookings:</span>
                <strong style={{ color: '#ef4444' }}>{selectedCustomer.cancelled}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: isDarkMode ? '#888888' : '#64748b' }}>No Show Bookings:</span>
                <strong style={{ color: '#f59e0b' }}>{selectedCustomer.noShow}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: `1px solid ${isDarkMode ? '#222222' : '#e2e8f0'}`, paddingTop: 8 }}>
                <span style={{ color: isDarkMode ? '#888888' : '#64748b' }}>Total Revenue Generated:</span>
                <strong style={{ color: isDarkMode ? '#ffffff' : '#0f172a', fontSize: 15 }}>₹ {selectedCustomer.revenueGenerated}</strong>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Universal Server-Side Export Dialog */}
      <ExportModal
        open={isExportModalOpen}
        onCancel={() => setIsExportModalOpen(false)}
        title={`Export ${reportType}`}
        defaultFileName={getDefaultExportFileName(reportType.replace(/\s+/g, '_'))}
        totalAvailable={totalRecords}
        onExport={executeExport}
        loading={isExporting}
      />
    </div>
  );
};

export default ReportsManagement;
