import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Card,
  Input,
  Select,
  Button,
  Table,
  Tag,
  Pagination,
  Space,
  message,
  Badge,
} from 'antd';
import {
  SearchOutlined,
  TeamOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  WalletOutlined,
  CalendarOutlined,
  DollarOutlined,
  ReloadOutlined,
  InfoCircleOutlined,
  DownloadOutlined,
} from '@ant-design/icons';
import { useTheme } from '../theme/ThemeContext';
import { apiClient } from '../services/apiClient';
import { ExportModal } from '../general/components/ExportModal';
import { downloadCSV, getDefaultExportFileName } from '../utils/exportHelper';

const { Option } = Select;

export const SubscriptionsManagement = () => {
  const { isDarkMode } = useTheme();
  const navigate = useNavigate();

  // Live Partner Gym Subscriptions State from Middleware API
  const [partners, setPartners] = useState([]);
  const [kpis, setKpis] = useState({
    totalPartners: 0,
    activeSubscriptions: 0,
    activeRate: '0.0',
    expiringSoon: 0,
    cancelled: 0,
    hybridCount: 0,
    appOnlyCount: 0,
    gmsCount: 0,
    listingCount: 0,
    mrr: 0,
  });
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    pages: 1,
    didYouMean: null,
  });
  const [isLoadingPartners, setIsLoadingPartners] = useState(false);

  // Filters State
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [periodFilter, setPeriodFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Navigation helper to Gym Profile page
  const navigateToGymProfile = (record) => {
    const targetId = record?.id || record?._id || record?.gymId;
    if (!targetId) return;
    navigate(`/admin/gyms?gymId=${encodeURIComponent(targetId)}`);
  };

  // Debounce search input (280ms) to prevent unnecessary network roundtrips
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 280);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Reset pagination to page 1 on filter or search changes
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, typeFilter, periodFilter, statusFilter]);

  // Fetch partner subscriptions from middleware API
  const fetchPartnerSubscriptions = useCallback(async () => {
    setIsLoadingPartners(true);
    try {
      const res = await apiClient.get('/admin/subscriptions', {
        params: {
          search: debouncedSearch.trim() || undefined,
          typeFilter: typeFilter !== 'all' ? typeFilter : undefined,
          statusFilter: statusFilter !== 'all' ? statusFilter : undefined,
          periodFilter: periodFilter !== 'all' ? periodFilter : undefined,
          page: currentPage,
          limit: pageSize,
        },
      });
      const data = res.data?.data;
      if (data) {
        setPartners(data.partners || []);
        if (data.kpis) setKpis(data.kpis);
        if (data.pagination) setPagination(data.pagination);
      }
    } catch (err) {
      console.warn('Failed to fetch partner subscriptions:', err);
      message.error(err.response?.data?.message || err.message || 'Failed to load subscriptions');
    } finally {
      setIsLoadingPartners(false);
    }
  }, [debouncedSearch, typeFilter, periodFilter, statusFilter, currentPage, pageSize]);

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
        if (typeFilter !== 'all') params.typeFilter = typeFilter;
        if (statusFilter !== 'all') params.statusFilter = statusFilter;
        if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      } else if (scope === 'custom' && dateRange) {
        params.startDate = dateRange[0].toISOString();
        params.endDate = dateRange[1].toISOString();
      }

      const res = await apiClient.get('/admin/subscriptions', { params });
      const list = res.data?.data?.partners || [];
      if (list.length === 0) {
        message.warning('No subscription records found matching the requested scope.');
        return;
      }

      const headers = [
        'Partner ID',
        'Gym Name',
        'Location',
        'Subscription Plan',
        'Billing Period',
        'Status',
        'Fee / Rate (INR)',
        'Auto Renewal',
        'Next Billing Date',
      ];

      const rows = list.map((p) => {
        const autoRenewEnabled =
          p.autoRenewal === true ||
          String(p.autoRenewal || '').toLowerCase() === 'enabled' ||
          String(p.autoRenewal || '').toLowerCase() === 'yes';

        return [
          p.gymId || p.partnerId || '',
          p.gymName || p.name || '',
          p.gymLocation || p.location || '',
          p.subscriptionType || p.plan || '',
          p.subscriptionPeriod || p.billingPeriod || '',
          p.status || '',
          p.billingAmount || p.price || '',
          autoRenewEnabled ? 'Yes' : 'No',
          p.nextBillingDate || p.nextBilling || '—',
        ];
      });

      downloadCSV(fileName, headers, rows);
      message.success(`Successfully exported ${list.length} subscription records to ${fileName}.csv`);
      setIsExportModalOpen(false);
    } catch (err) {
      console.error('Export subscriptions failed:', err);
      message.error(err.message || 'Failed to export subscription records');
    } finally {
      setIsExporting(false);
    }
  };

  useEffect(() => {
    void fetchPartnerSubscriptions();
  }, [fetchPartnerSubscriptions]);

  // Helper for Subscription Type Tag
  const renderTypeTag = (type) => (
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
      {type}
    </span>
  );

  // Helper for Status Tag
  const renderStatusTag = (status) => {
    let badgeStatus = 'success';
    if (status === 'Expiring Soon' || status === 'Pending' || status === 'Pending Approval') {
      badgeStatus = 'warning';
    } else if (status === 'Cancelled' || status === 'Rejected' || status === 'Inactive') {
      badgeStatus = 'error';
    } else if (status === 'On Hold') {
      badgeStatus = 'processing';
    }
    return <Badge status={badgeStatus} text={status} />;
  };

  // Table Columns
  const columns = [
    {
      title: 'Partner / Gym Name',
      key: 'gymName',
      width: 240,
      render: (_, record) => (
        <div
          onClick={() => navigateToGymProfile(record)}
          style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}
        >
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 6,
              backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9',
              color: isDarkMode ? '#cbd5e1' : '#475569',
              fontWeight: 600,
              fontSize: 12,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {record.logoText}
          </div>
          <div>
            <div style={{ fontWeight: 600, color: isDarkMode ? '#ffffff' : '#0f172a', fontSize: 13 }}>
              {record.gymName}
            </div>
            <div style={{ fontSize: 11.5, color: isDarkMode ? '#888888' : '#64748b' }}>
              {record.gymLocation}
            </div>
          </div>
        </div>
      ),
    },
    {
      title: 'Gym ID',
      dataIndex: 'gymId',
      key: 'gymId',
      width: 110,
      render: (text, record) => {
        const rawId = text || record.gymId || record.partnerId;
        const isGenerated = Boolean(
          rawId &&
          typeof rawId === 'string' &&
          !/^[0-9a-fA-F]{24}$/.test(rawId) &&
          rawId.trim() !== '-'
        );
        if (!isGenerated) {
          return (
            <span style={{ color: isDarkMode ? '#888888' : '#94a3b8', fontWeight: 500, paddingLeft: 4 }}>
              -
            </span>
          );
        }
        return (
          <span
            onClick={() => navigateToGymProfile(record)}
            style={{
              fontWeight: 600,
              fontVariantNumeric: 'tabular-nums',
              color: isDarkMode ? '#60a5fa' : '#2563eb',
              textDecoration: 'underline',
              textUnderlineOffset: 3,
              cursor: 'pointer',
            }}
          >
            {rawId}
          </span>
        );
      },
    },
    {
      title: 'Subscription Type',
      dataIndex: 'subscriptionType',
      key: 'subscriptionType',
      width: 155,
      render: (type) => renderTypeTag(type),
    },
    {
      title: 'Subscription Period',
      dataIndex: 'subscriptionPeriod',
      key: 'subscriptionPeriod',
      width: 150,
      render: (text) => (
        <span style={{ color: isDarkMode ? '#cbd5e1' : '#334155', fontSize: 13 }}>
          {text}
        </span>
      ),
    },
    {
      title: 'Start Date',
      dataIndex: 'startDate',
      key: 'startDate',
      width: 130,
      render: (text) => (
        <span style={{ fontSize: 13, color: isDarkMode ? '#cbd5e1' : '#334155' }}>
          {text}
        </span>
      ),
    },
    {
      title: 'Next Billing Date',
      dataIndex: 'nextBillingDate',
      key: 'nextBillingDate',
      width: 140,
      render: (text) => (
        <span style={{ fontSize: 13, color: isDarkMode ? '#cbd5e1' : '#334155' }}>
          {text}
        </span>
      ),
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 130,
      render: (status) => renderStatusTag(status),
    },
  ];

  return (
    <div style={{ maxWidth: 1400, margin: '0 auto' }}>
      {/* 1. TOP HEADER */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 20,
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div>
          <h2
            style={{
              margin: 0,
              fontSize: 22,
              fontWeight: 600,
              color: isDarkMode ? '#ffffff' : '#0f172a',
              letterSpacing: '-0.02em',
            }}
          >
            Subscriptions & Plan Governance
          </h2>
          <p
            style={{
              margin: '4px 0 0 0',
              fontSize: 13,
              color: isDarkMode ? '#888888' : '#64748b',
            }}
          >
            Manage B2B gym partner SaaS tiers, billing lifecycles, and plan upgrades/downgrades.
          </p>
        </div>
      </div>

      {/* 2. TOP 5 METRIC CARDS (IN ONE LINE) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
          gap: 16,
          marginBottom: 20,
        }}
      >
        {/* Total Partners */}
        <Card
          style={{
            backgroundColor: 'var(--bg-surface-elevated)',
            borderColor: 'var(--border-color)',
            borderRadius: 'var(--radius-base)',
            height: '100%',
          }}
          styles={{ body: { padding: '16px 18px' } }}
        >
          <div style={{ fontSize: 12.5, fontWeight: 500, color: isDarkMode ? '#94a3b8' : '#64748b', marginBottom: 6 }}>
            Total Partners
          </div>
          <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em', color: isDarkMode ? '#ffffff' : '#0f172a', lineHeight: 1.25 }}>
            {kpis.totalPartners || 0}
          </div>
          <div style={{ fontSize: 11.5, color: isDarkMode ? '#64748b' : '#94a3b8', marginTop: 4 }}>
            All time
          </div>
        </Card>

        {/* Active Subscriptions */}
        <Card
          style={{
            backgroundColor: 'var(--bg-surface-elevated)',
            borderColor: 'var(--border-color)',
            borderRadius: 'var(--radius-base)',
            height: '100%',
          }}
          styles={{ body: { padding: '16px 18px' } }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 12.5, fontWeight: 500, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
              Active
            </span>
            <span style={{ fontSize: 11, fontWeight: 500, color: '#16a34a' }}>
              {kpis.activeRate}%
            </span>
          </div>
          <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em', color: isDarkMode ? '#ffffff' : '#0f172a', lineHeight: 1.25 }}>
            {kpis.activeSubscriptions || 0}
          </div>
          <div style={{ fontSize: 11.5, color: isDarkMode ? '#64748b' : '#94a3b8', marginTop: 4 }}>
            Active subscriptions
          </div>
        </Card>

        {/* Expiring Soon */}
        <Card
          style={{
            backgroundColor: 'var(--bg-surface-elevated)',
            borderColor: 'var(--border-color)',
            borderRadius: 'var(--radius-base)',
            height: '100%',
          }}
          styles={{ body: { padding: '16px 18px' } }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 12.5, fontWeight: 500, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
              Expiring Soon
            </span>
            <span style={{ fontSize: 11, fontWeight: 500, color: '#d97706' }}>
              7 days
            </span>
          </div>
          <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em', color: isDarkMode ? '#ffffff' : '#0f172a', lineHeight: 1.25 }}>
            {kpis.expiringSoon || 0}
          </div>
          <div style={{ fontSize: 11.5, color: isDarkMode ? '#64748b' : '#94a3b8', marginTop: 4 }}>
            {kpis.totalPartners > 0 ? ((kpis.expiringSoon / kpis.totalPartners) * 100).toFixed(1) : '0.0'}% of partners
          </div>
        </Card>

        {/* Cancelled */}
        <Card
          style={{
            backgroundColor: 'var(--bg-surface-elevated)',
            borderColor: 'var(--border-color)',
            borderRadius: 'var(--radius-base)',
            height: '100%',
          }}
          styles={{ body: { padding: '16px 18px' } }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 12.5, fontWeight: 500, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
              Cancelled
            </span>
            <span style={{ fontSize: 11, fontWeight: 500, color: '#dc2626' }}>
              {kpis.totalPartners > 0 ? ((kpis.cancelled / kpis.totalPartners) * 100).toFixed(1) : '0.0'}%
            </span>
          </div>
          <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em', color: isDarkMode ? '#ffffff' : '#0f172a', lineHeight: 1.25 }}>
            {kpis.cancelled || 0}
          </div>
          <div style={{ fontSize: 11.5, color: isDarkMode ? '#64748b' : '#94a3b8', marginTop: 4 }}>
            Inactive / cancelled
          </div>
        </Card>

        {/* Total Subscription Revenue */}
        <Card
          style={{
            backgroundColor: 'var(--bg-surface-elevated)',
            borderColor: 'var(--border-color)',
            borderRadius: 'var(--radius-base)',
            height: '100%',
          }}
          styles={{ body: { padding: '16px 18px' } }}
        >
          <div style={{ fontSize: 12.5, fontWeight: 500, color: isDarkMode ? '#94a3b8' : '#64748b', marginBottom: 6 }}>
            Total Revenue
          </div>
          <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em', color: isDarkMode ? '#ffffff' : '#0f172a', lineHeight: 1.25, whiteSpace: 'nowrap' }}>
            ₹{Number(kpis.mrr || 0).toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: 11.5, color: isDarkMode ? '#64748b' : '#94a3b8', marginTop: 4 }}>
            All time
          </div>
        </Card>
      </div>

      {/* 3. FULL-WIDTH PARTNERS TABLE & FILTERS */}
      <Card
        style={{
          backgroundColor: 'var(--bg-surface-elevated)',
          borderColor: 'var(--border-color)',
          borderRadius: 'var(--radius-base)',
          marginBottom: 16,
        }}
        styles={{ body: { padding: '14px 18px' } }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <Input
            placeholder="Search by partner name, gym ID, area... (fuzzy typo-tolerant)"
            prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ flex: 1, minWidth: 220, borderRadius: 'var(--radius-base)' }}
            allowClear
          />

          <Select
            value={typeFilter}
            onChange={setTypeFilter}
            style={{ width: 180 }}
          >
            <Option value="all">All Subscription Types</Option>
            <Option value="Hybrid">Hybrid (₹4,999/mo)</Option>
            <Option value="App Only">App Only (₹2,999/mo)</Option>
            <Option value="GMS">GMS (₹1,999/mo)</Option>
            <Option value="Listing Only">Listing Only (₹999/mo)</Option>
          </Select>

          <Select
            value={periodFilter}
            onChange={setPeriodFilter}
            style={{ width: 140 }}
          >
            <Option value="all">All Periods</Option>
            <Option value="Monthly">Monthly</Option>
            <Option value="Quarterly">Quarterly</Option>
            <Option value="Half Year">Half Year</Option>
            <Option value="Annual">Annual</Option>
          </Select>

          <Select
            value={statusFilter}
            onChange={setStatusFilter}
            style={{ width: 140 }}
          >
            <Option value="all">All Status</Option>
            <Option value="Active">Active</Option>
            <Option value="Expiring Soon">Expiring Soon</Option>
            <Option value="Inactive">Inactive</Option>
            <Option value="Cancelled">Cancelled</Option>
          </Select>

          <Button
            icon={<ReloadOutlined spin={isLoadingPartners} />}
            onClick={() => void fetchPartnerSubscriptions()}
            style={{ borderRadius: 'var(--radius-base)' }}
          >
            Refresh
          </Button>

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
      {pagination.didYouMean && (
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
            Did you mean <strong style={{ color: '#4f46e5' }}>"{pagination.didYouMean}"</strong>? Showing closest matching partner gym subscriptions.
          </span>
          <Button
            type="link"
            size="small"
            onClick={() => setSearchQuery(pagination.didYouMean)}
            style={{ padding: 0, fontWeight: 700, color: '#4f46e5' }}
          >
            Search "{pagination.didYouMean}" instead
          </Button>
        </div>
      )}

      {/* Table */}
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
          dataSource={partners}
          loading={isLoadingPartners}
          pagination={false}
          rowKey={(record) => record.id || record.gymId || record.key}
          scroll={{ x: 1200 }}
        />
      </Card>

      {/* Pagination */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div style={{ fontSize: 13, color: isDarkMode ? '#888888' : '#64748b' }}>
          Showing {pagination.total > 0 ? (currentPage - 1) * pageSize + 1 : 0} to {Math.min(currentPage * pageSize, pagination.total || 0)} of {pagination.total || 0} partner subscriptions
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Pagination
            current={currentPage}
            total={pagination.total || 0}
            pageSize={pageSize}
            onChange={(newPage, newPageSize) => {
              setCurrentPage(newPage);
              if (newPageSize && newPageSize !== pageSize) {
                setPageSize(newPageSize);
                setCurrentPage(1);
              }
            }}
            showSizeChanger={false}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: isDarkMode ? '#888888' : '#64748b' }}>
            <span>Rows per page:</span>
            <Select
              value={pageSize}
              onChange={(val) => {
                setPageSize(val);
                setCurrentPage(1);
              }}
              style={{ width: 75 }}
              size="small"
            >
              <Option value={10}>10</Option>
              <Option value={25}>25</Option>
              <Option value={50}>50</Option>
            </Select>
          </div>
        </div>
      </div>

      {/* Universal Server-Side Export Dialog */}
      <ExportModal
        open={isExportModalOpen}
        onCancel={() => setIsExportModalOpen(false)}
        title="Export SaaS Subscriptions"
        defaultFileName={getDefaultExportFileName('Subscriptions')}
        totalAvailable={pagination?.total || partners.length}
        onExport={executeExport}
        loading={isExporting}
      />
    </div>
  );
};

export default SubscriptionsManagement;
