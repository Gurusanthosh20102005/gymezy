import React, { useState, useEffect, useCallback } from 'react';
import {
  Card,
  Input,
  Select,
  Button,
  Table,
  Tag,
  Modal,
  Form,
  InputNumber,
  Row,
  Col,
  Pagination,
  Typography,
  message,
  Avatar,
  Divider,
  Tooltip,
  Badge,
} from 'antd';
import {
  SearchOutlined,
  DownloadOutlined,
  EyeOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  WalletOutlined,
  CalendarOutlined,
  EnvironmentOutlined,
  PhoneOutlined,
  CreditCardOutlined,
  DollarOutlined,
  InfoCircleOutlined,
  UserOutlined,
  ShopOutlined,
  SettingOutlined,
  AuditOutlined,
} from '@ant-design/icons';
import { useTheme } from '../theme/ThemeContext';
import { useDebounce } from '../hooks/useDebounce';
import { transactionService } from '../services/transactionService';
import { ExportModal } from '../general/components/ExportModal';
import { downloadCSV, getDefaultExportFileName } from '../utils/exportHelper';

const { Option } = Select;
const { Text } = Typography;

const hasValidProfilePic = (avatar) => {
  if (!avatar || typeof avatar !== 'string') return false;
  const trimmed = avatar.trim();
  if (!trimmed) return false;
  if (trimmed.includes('dicebear.com')) return false;
  return true;
};

export const TransactionsManagement = () => {
  const { isDarkMode } = useTheme();

  // Data & Loading States
  const [transactions, setTransactions] = useState([]);
  const [stats, setStats] = useState({
    totalTransactions: 0,
    successfulTransactions: 0,
    successfulPct: '0%',
    pendingTransactions: 0,
    pendingPct: '0%',
    failedTransactions: 0,
    failedPct: '0%',
    totalAmount: '0.00',
  });
  const [totalRecords, setTotalRecords] = useState(0);
  const [loading, setLoading] = useState(false);

  // Filters & Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 350);
  const [didYouMean, setDidYouMean] = useState(null);
  const [paymentModeFilter, setPaymentModeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Modal State
  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [isRefundModalOpen, setIsRefundModalOpen] = useState(false);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [refundReason, setRefundReason] = useState('Customer Request');

  // Platform GST & ECO Settlements Modals
  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [configForm] = Form.useForm();
  const [isSettlementsModalOpen, setIsSettlementsModalOpen] = useState(false);
  const [settlementsList, setSettlementsList] = useState([]);
  const [settlementsLoading, setSettlementsLoading] = useState(false);
  const [gymsForSettlement, setGymsForSettlement] = useState([]);
  const [selectedSettlementGymId, setSelectedSettlementGymId] = useState('');
  const [selectedSettlementMonth, setSelectedSettlementMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [isGeneratingSettlement, setIsGeneratingSettlement] = useState(false);

  const handleOpenPlatformConfig = async () => {
    setIsConfigModalOpen(true);
    try {
      const res = await apiClient.get('/admin/platform-config');
      const cfg = res.data?.data || {};
      configForm.setFieldsValue({
        platformLegalName: cfg.platformLegalName || 'GYMEZY Technologies Pvt. Ltd.',
        platformGstin: cfg.platformGstin || '',
        platformPan: cfg.platformPan || '',
        platformState: cfg.platformState || 'Tamil Nadu',
        platformSacCode: cfg.platformSacCode || '998599',
        convenienceFeePercent: cfg.convenienceFeePercent ?? 2,
        convenienceFeeMinInr: cfg.convenienceFeeMinInr ?? 0,
        convenienceFeeFlatInr: cfg.convenienceFeeFlatInr ?? 0,
        defaultCommissionPercent: cfg.defaultCommissionPercent ?? 10,
        platformAddress: cfg.platformAddress || '',
      });
    } catch {
      message.error('Failed to load platform GST configuration');
    }
  };

  const handleSavePlatformConfig = async (vals) => {
    setIsSavingConfig(true);
    try {
      await apiClient.put('/admin/platform-config', vals);
      message.success('Platform GST & Convenience Fee configuration saved!');
      setIsConfigModalOpen(false);
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to save configuration');
    } finally {
      setIsSavingConfig(false);
    }
  };

  const fetchSettlementsData = async () => {
    setSettlementsLoading(true);
    try {
      const [settRes, gymRes] = await Promise.all([
        apiClient.get('/admin/payout-settlements'),
        apiClient.get('/admin/gym-options').catch(() => ({ data: { data: [] } })),
      ]);
      setSettlementsList(settRes.data?.data?.items || []);
      const gyms = gymRes.data?.data?.gyms || gymRes.data?.data || [];
      setGymsForSettlement(Array.isArray(gyms) ? gyms : []);
    } catch {
      message.error('Failed to load ECO partner settlements');
    } finally {
      setSettlementsLoading(false);
    }
  };

  const handleOpenSettlementsModal = () => {
    setIsSettlementsModalOpen(true);
    fetchSettlementsData();
  };

  const handleGenerateSettlement = async (markSettled = false) => {
    if (!selectedSettlementGymId || !selectedSettlementMonth) {
      message.warning('Select a gym and period month (YYYY-MM)');
      return;
    }
    setIsGeneratingSettlement(true);
    try {
      await apiClient.post('/admin/payout-settlements/generate', {
        gymId: selectedSettlementGymId,
        periodMonth: selectedSettlementMonth,
        markSettled,
      });
      message.success(markSettled ? 'Settlement finalized!' : 'Settlement calculated & B2B invoice generated!');
      await fetchSettlementsData();
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to generate settlement');
    } finally {
      setIsGeneratingSettlement(false);
    }
  };

  // Fetch Transactions from Backend API
  const fetchTransactions = useCallback(
    async (page = 1, search = debouncedSearch, mode = paymentModeFilter, status = statusFilter) => {
      setLoading(true);
      try {
        const params = {
          page,
          limit: pageSize,
          search: search?.trim() || undefined,
          paymentMode: mode === 'all' ? undefined : mode,
          status: status === 'all' ? undefined : status,
        };
        const res = await transactionService.getTransactions(params);
        setTransactions(res.transactions || []);
        setDidYouMean(res.didYouMean || null);
        if (res.stats) setStats(res.stats);
        if (res.pagination) {
          setTotalRecords(res.pagination.totalRecords || 0);
          setCurrentPage(res.pagination.page || 1);
        }
      } catch (err) {
        console.error('Failed to load transactions:', err);
        message.error('Failed to fetch transactions from server');
      } finally {
        setLoading(false);
      }
    },
    [pageSize, debouncedSearch, paymentModeFilter, statusFilter]
  );

  useEffect(() => {
    fetchTransactions(currentPage, debouncedSearch, paymentModeFilter, statusFilter);
  }, [fetchTransactions, currentPage, debouncedSearch, paymentModeFilter, statusFilter]);

  // Global App Refresh listener (from breadcrumb bar)
  useEffect(() => {
    const handleRefresh = () => {
      fetchTransactions(currentPage, debouncedSearch, paymentModeFilter, statusFilter);
    };
    window.addEventListener('app:refresh', handleRefresh);
    return () => window.removeEventListener('app:refresh', handleRefresh);
  }, [fetchTransactions, currentPage, debouncedSearch, paymentModeFilter, statusFilter]);

  // Open Details Modal
  const handleView = (record) => {
    setSelectedTransaction(record);
    setIsDetailsModalOpen(true);
  };

  // Handle Initiate Refund
  const handleInitiateRefund = () => {
    message.success(
      `Refund of ₹${selectedTransaction?.amount} initiated for ${selectedTransaction?.transactionId} successfully!`
    );
    setIsRefundModalOpen(false);
  };

  // Handle Cancel Booking
  const handleCancelBooking = () => {
    message.warning(`Booking ${selectedTransaction?.bookingId} has been cancelled.`);
    setIsCancelModalOpen(false);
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
        if (paymentModeFilter !== 'all') params.paymentMode = paymentModeFilter;
        if (statusFilter !== 'all') params.status = statusFilter;
        if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      } else if (scope === 'custom' && dateRange) {
        params.startDate = dateRange[0].toISOString();
        params.endDate = dateRange[1].toISOString();
      }

      const res = await transactionService.getTransactions(params);
      const list = res.transactions || [];
      if (list.length === 0) {
        message.warning('No transaction records found matching the requested scope.');
        return;
      }

      const headers = [
        'Transaction ID',
        'Gateway Txn ID',
        'Customer Name',
        'Customer Phone',
        'Customer Email',
        'Reference ID',
        'Reference Type',
        'Gym Name',
        'Date & Time',
        'Amount (INR)',
        'Payment Mode',
        'Status',
      ];

      const rows = list.map((t) => [
        t.transactionId || '',
        t.gatewayTxnId || '',
        t.customerName || '',
        t.customerPhone || '',
        t.customerEmail || '',
        t.referenceId || '',
        t.referenceType || '',
        t.gymName || '',
        t.dateTime || '',
        t.amount || '0',
        t.paymentMode || '',
        t.status || '',
      ]);

      downloadCSV(fileName, headers, rows);
      message.success(`Successfully exported ${list.length} transaction records to ${fileName}.csv`);
      setIsExportModalOpen(false);
    } catch (err) {
      console.error('Export transactions failed:', err);
      message.error(err.message || 'Failed to export transaction records');
    } finally {
      setIsExporting(false);
    }
  };

  // Table Columns
  const columns = [
    {
      title: 'Transaction ID',
      dataIndex: 'transactionId',
      key: 'transactionId',
      width: 170,
      render: (text, record) => (
        <Tooltip title="View transaction details">
          <span
            onClick={() => handleView(record)}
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
      width: 200,
      render: (_, record) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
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
          <div style={{ minWidth: 0 }}>
            <div
              onClick={() => handleView(record)}
              style={{
                fontWeight: 600,
                fontSize: 13,
                color: isDarkMode ? '#ffffff' : '#0f172a',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {record.customerName}
            </div>
            <div style={{ fontSize: 11.5, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
              {record.customerPhone !== '—' ? record.customerPhone : record.customerId}
            </div>
          </div>
        </div>
      ),
    },
    {
      title: 'Reference / Item',
      key: 'reference',
      width: 170,
      render: (_, record) => {
        const isMem = record.referenceType === 'MEMBERSHIP';
        return (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
              <span
                style={{
                  display: 'inline-block',
                  padding: '1px 6px',
                  borderRadius: 4,
                  fontSize: 10.5,
                  fontWeight: 500,
                  backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9',
                  color: isDarkMode ? '#cbd5e1' : '#475569',
                }}
              >
                {isMem ? 'Membership' : 'Booking'}
              </span>
              <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', fontSize: 12, color: isDarkMode ? '#e2e8f0' : '#334155' }}>
                {record.referenceId}
              </span>
            </div>
            <div
              style={{
                fontSize: 11.5,
                color: isDarkMode ? '#94a3b8' : '#64748b',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                maxWidth: 160,
              }}
            >
              {record.title}
            </div>
          </div>
        );
      },
    },
    {
      title: 'Gym Partner',
      key: 'gym',
      width: 170,
      render: (_, record) => (
        <div>
          <div style={{ fontWeight: 600, fontSize: 13, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
            {record.gymName}
          </div>
          <div style={{ fontSize: 11.5, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
            {record.gymLocation}
          </div>
        </div>
      ),
    },
    {
      title: 'Date & Time',
      dataIndex: 'dateTime',
      key: 'dateTime',
      width: 170,
      render: (text) => (
        <span style={{ fontSize: 12.5, color: isDarkMode ? '#cbd5e1' : '#334155' }}>
          {text}
        </span>
      ),
    },
    {
      title: 'Amount',
      dataIndex: 'amount',
      key: 'amount',
      width: 140,
      render: (val, record) => (
        <div>
          <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: isDarkMode ? '#ffffff' : '#0f172a' }}>
            ₹{Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </span>
          {Number(record?.refundedAmount || 0) > 0 && (
            <div style={{ marginTop: 2 }}>
              <Tag color="purple" style={{ fontSize: 10, margin: 0, padding: '0 4px', borderRadius: 4, fontWeight: 600 }}>
                Refunded: ₹{Number(record.refundedAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </Tag>
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Payment Mode',
      dataIndex: 'paymentMode',
      key: 'paymentMode',
      width: 130,
      render: (mode) => (
        <span
          style={{
            display: 'inline-block',
            padding: '2px 8px',
            borderRadius: 6,
            fontWeight: 500,
            fontSize: 12,
            backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9',
            color: isDarkMode ? '#cbd5e1' : '#475569',
          }}
        >
          {mode || 'UPI'}
        </span>
      ),
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 120,
      render: (status) => {
        const label = status || 'Paid';
        let badgeStatus = 'success';
        if (label === 'Cancelled' || label === 'Failed') badgeStatus = 'error';
        else if (label === 'Pending') badgeStatus = 'warning';
        else if (label === 'Refunded' || label === 'Partially Refunded') badgeStatus = 'processing';
        return <Badge status={badgeStatus} text={label} />;
      },
    },
  ];

  return (
    <div style={{ maxWidth: 1400, margin: '0 auto' }}>
      {/* 1. TOP 5 MINIMAL METRIC CARDS */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 14,
          marginBottom: 16,
        }}
      >
        {[
          {
            label: 'Total Transactions',
            value: (stats.totalTransactions || 0).toLocaleString('en-IN'),
            sub: 'All platform txns',
          },
          {
            label: 'Successful',
            value: (stats.successfulTransactions || 0).toLocaleString('en-IN'),
            badge: stats.successfulPct || '0%',
            badgeColor: '#10b981',
            sub: 'Settled',
          },
          {
            label: 'Pending',
            value: (stats.pendingTransactions || 0).toLocaleString('en-IN'),
            badge: stats.pendingPct || '0%',
            badgeColor: '#f59e0b',
            sub: 'Awaiting capture',
          },
          {
            label: 'Failed / Cancelled',
            value: (stats.failedTransactions || 0).toLocaleString('en-IN'),
            badge: stats.failedPct || '0%',
            badgeColor: '#ef4444',
            sub: 'Unsuccessful',
          },
          {
            label: 'Total Revenue',
            value: `₹${Number(stats.totalAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
            sub: 'Gross settlement',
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
        ))}
      </div>

      {/* 2. FILTER CONTROLS & EXPORT BAR */}
      <Card
        style={{
          backgroundColor: 'var(--bg-surface-elevated)',
          borderColor: 'var(--border-color)',
          borderRadius: 'var(--radius-base)',
          marginBottom: 16,
        }}
        styles={{ body: { padding: '14px 18px' } }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', flex: 1 }}>
            <Input
              placeholder="Search by customer name, phone, transaction ID, booking ID..."
              prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onPressEnter={() => {
                setCurrentPage(1);
                fetchTransactions(1, searchQuery, paymentModeFilter, statusFilter);
              }}
              style={{ minWidth: 260, maxWidth: 380, borderRadius: 'var(--radius-base)' }}
              allowClear
            />

            <Button
              type="primary"
              icon={<SearchOutlined />}
              onClick={() => {
                setCurrentPage(1);
                fetchTransactions(1, searchQuery, paymentModeFilter, statusFilter);
              }}
              style={{ backgroundColor: '#4f46e5', borderRadius: 'var(--radius-base)' }}
            >
              Search
            </Button>

            <Select
              value={paymentModeFilter}
              onChange={(val) => {
                setPaymentModeFilter(val);
                setCurrentPage(1);
              }}
              style={{ width: 170 }}
            >
              <Option value="all">All Payment Modes</Option>
              <Option value="UPI">UPI</Option>
              <Option value="Card">Card</Option>
              <Option value="Net Banking">Net Banking</Option>
              <Option value="Cash">Cash / Desk</Option>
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
              <Option value="Completed">Completed</Option>
              <Option value="Pending">Pending</Option>
              <Option value="Cancelled">Cancelled</Option>
              <Option value="Refunded">Refunded</Option>
            </Select>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button
              icon={<SettingOutlined />}
              onClick={handleOpenPlatformConfig}
              style={{
                borderRadius: 'var(--radius-base)',
                fontWeight: 600,
                borderColor: isDarkMode ? '#334155' : '#e2e8f0',
              }}
            >
              GST & Fee Config
            </Button>
            <Button
              icon={<AuditOutlined />}
              onClick={handleOpenSettlementsModal}
              style={{
                borderRadius: 'var(--radius-base)',
                fontWeight: 600,
                borderColor: isDarkMode ? '#334155' : '#e2e8f0',
              }}
            >
              ECO Settlements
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

      {/* 3. TRANSACTIONS TABLE */}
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
          dataSource={transactions}
          loading={loading}
          pagination={false}
          rowKey={(r) => r.key || r.transactionId}
          scroll={{ x: 1200 }}
          locale={{ emptyText: 'No transactions found for the selected filter.' }}
        />

        {/* Server-Side Pagination Bar */}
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
            Showing {transactions.length > 0 ? (currentPage - 1) * pageSize + 1 : 0} to{' '}
            {Math.min(currentPage * pageSize, totalRecords)} of {totalRecords} transactions
          </div>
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

      {/* 4. TRANSACTION DETAILS POPUP MODAL */}
      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 17, fontWeight: 800 }}>
            <WalletOutlined style={{ color: '#4f46e5' }} />
            <span>Transaction Details</span>
          </div>
        }
        open={isDetailsModalOpen}
        onCancel={() => setIsDetailsModalOpen(false)}
        footer={[
          <Button
            key="close"
            type="primary"
            onClick={() => setIsDetailsModalOpen(false)}
            style={{ backgroundColor: '#4f46e5', minWidth: 90 }}
          >
            Close
          </Button>,
        ]}
        width={680}
        centered
      >
        {selectedTransaction && (
          <div style={{ paddingTop: 10 }}>
            {/* Status & ID Badge Row */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span
                  style={{
                    padding: '3px 12px',
                    borderRadius: 6,
                    fontSize: 12,
                    fontWeight: 700,
                    backgroundColor:
                      selectedTransaction.status === 'Completed'
                        ? isDarkMode ? 'rgba(34, 197, 94, 0.15)' : '#eaf8ef'
                        : isDarkMode ? 'rgba(239, 68, 68, 0.15)' : '#fdeeed',
                    color: selectedTransaction.status === 'Completed' ? '#00bf62' : '#e11d48',
                  }}
                >
                  ● {selectedTransaction.status}
                </span>
                <Tag color={selectedTransaction.referenceType === 'MEMBERSHIP' ? 'purple' : 'blue'}>
                  {selectedTransaction.referenceType === 'MEMBERSHIP' ? 'Membership Purchase' : 'Session Booking'}
                </Tag>
              </div>

              <span style={{ fontSize: 13, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
                Ref ID:{' '}
                <strong style={{ color: '#4f46e5', fontFamily: 'monospace' }}>
                  {selectedTransaction.referenceId}
                </strong>
              </span>
            </div>

            {/* Customer & Gym Info Card */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '16px',
                backgroundColor: isDarkMode ? '#141414' : '#f8fafc',
                borderRadius: 12,
                marginBottom: 16,
                gap: 12,
              }}
            >
              {/* Customer */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Avatar
                  src={hasValidProfilePic(selectedTransaction.avatar) ? selectedTransaction.avatar : undefined}
                  icon={<UserOutlined style={{ fontSize: 22 }} />}
                  size={44}
                  style={{
                    backgroundColor: isDarkMode ? 'rgba(99, 102, 241, 0.2)' : '#ede9fe',
                    color: '#6366f1',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                />
                <div>
                  <div style={{ fontWeight: 800, fontSize: 14, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                    {selectedTransaction.customerName}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '2px 0' }}>
                    <span style={{ fontSize: 11, color: isDarkMode ? '#888888' : '#64748b' }}>Customer ID:</span>
                    <span
                      style={{
                        padding: '1px 6px',
                        borderRadius: 4,
                        fontSize: 10,
                        fontWeight: 700,
                        backgroundColor: isDarkMode ? 'rgba(99, 102, 241, 0.2)' : '#ede9fe',
                        color: '#4f46e5',
                      }}
                    >
                      {selectedTransaction.customerId}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: isDarkMode ? '#cbd5e1' : '#334155', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <PhoneOutlined style={{ color: '#6366f1', fontSize: 10 }} />
                    <span>{selectedTransaction.customerPhone}</span>
                  </div>
                </div>
              </div>

              {/* Gym */}
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 11, color: isDarkMode ? '#888888' : '#64748b' }}>
                  Gym Partner
                </div>
                <div style={{ fontWeight: 700, fontSize: 13, color: isDarkMode ? '#ffffff' : '#0f172a', marginTop: 3 }}>
                  {selectedTransaction.gymName}
                </div>
                <div style={{ fontSize: 11, color: isDarkMode ? '#888888' : '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 3, marginTop: 2 }}>
                  <EnvironmentOutlined style={{ color: '#6366f1', fontSize: 10 }} />
                  <span>{selectedTransaction.gymLocation}</span>
                </div>
              </div>
            </div>

            {/* Payment Ledger Breakdown */}
            <div
              style={{
                padding: '14px 16px',
                backgroundColor: isDarkMode ? '#141414' : '#f8fafc',
                borderRadius: 10,
                marginBottom: 18,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, color: isDarkMode ? '#888888' : '#64748b' }}>Total Amount Paid</span>
                <span style={{ fontSize: 18, fontWeight: 900, color: '#00bf62' }}>
                  ₹ {Number(selectedTransaction.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, color: isDarkMode ? '#888888' : '#64748b' }}>Payment Mode</span>
                <span style={{ fontSize: 12, fontWeight: 600, color: isDarkMode ? '#e2e8f0' : '#1e293b' }}>
                  {selectedTransaction.paymentMode}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, color: isDarkMode ? '#888888' : '#64748b' }}>Transaction ID (Gateway)</span>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#4f46e5', fontFamily: 'monospace' }}>
                  {selectedTransaction.gatewayTxnId}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, color: isDarkMode ? '#888888' : '#64748b' }}>Transaction Date</span>
                <span style={{ fontSize: 12, fontWeight: 600, color: isDarkMode ? '#cbd5e1' : '#334155' }}>
                  {selectedTransaction.transactionDate}
                </span>
              </div>
            </div>

            {/* Need Help? Action Buttons */}
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a', marginBottom: 4 }}>
                Actions & Adjustments
              </div>
              <div style={{ fontSize: 11, color: isDarkMode ? '#888888' : '#64748b', marginBottom: 12 }}>
                Initiate a refund or cancel the associated booking if required.
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <Button
                  danger
                  icon={<CloseCircleOutlined />}
                  onClick={() => setIsCancelModalOpen(true)}
                  style={{ borderRadius: 'var(--radius-base)', fontWeight: 700, fontSize: 12 }}
                >
                  Cancel Booking
                </Button>

                <Button
                  type="primary"
                  icon={<DollarOutlined />}
                  onClick={() => setIsRefundModalOpen(true)}
                  style={{
                    borderRadius: 'var(--radius-base)',
                    fontWeight: 700,
                    fontSize: 12,
                    backgroundColor: '#4f46e5',
                    borderColor: '#4f46e5',
                  }}
                >
                  Initiate Refund
                </Button>
              </div>
            </div>

            {/* Information Alert Box */}
            <div
              style={{
                padding: '10px 14px',
                borderRadius: 8,
                backgroundColor: isDarkMode ? 'rgba(59, 130, 246, 0.1)' : '#eff6ff',
                border: `1px solid ${isDarkMode ? 'rgba(59, 130, 246, 0.2)' : '#bfdbfe'}`,
                display: 'flex',
                gap: 10,
                alignItems: 'flex-start',
              }}
            >
              <InfoCircleOutlined style={{ color: '#3b82f6', fontSize: 14, marginTop: 2, flexShrink: 0 }} />
              <div style={{ fontSize: 11, color: isDarkMode ? '#93c5fd' : '#1e40af', lineHeight: 1.4 }}>
                Refunds are processed back to the original source payment method (UPI / Card / Net Banking) within 3–5 working days.
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* INITIATE REFUND MODAL */}
      <Modal
        title={<span style={{ fontWeight: 800 }}>Initiate Refund</span>}
        open={isRefundModalOpen}
        onCancel={() => setIsRefundModalOpen(false)}
        onOk={handleInitiateRefund}
        okText="Confirm & Process Refund"
        okButtonProps={{ style: { backgroundColor: '#4f46e5' } }}
        centered
      >
        <div style={{ paddingTop: 12 }}>
          <p style={{ color: isDarkMode ? '#cbd5e1' : '#334155' }}>
            Are you sure you want to refund <strong>₹ {selectedTransaction?.amount}</strong> for transaction{' '}
            <strong>{selectedTransaction?.transactionId}</strong>?
          </p>
          <div style={{ marginTop: 14 }}>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 6 }}>
              Reason for Refund
            </label>
            <Select value={refundReason} onChange={setRefundReason} style={{ width: '100%' }}>
              <Option value="Customer Request">Customer Request</Option>
              <Option value="Gym Closed / Slot Cancelled">Gym Closed / Slot Cancelled</Option>
              <Option value="Duplicate Payment">Duplicate Payment</Option>
              <Option value="Other">Other</Option>
            </Select>
          </div>
        </div>
      </Modal>

      {/* CANCEL BOOKING MODAL */}
      <Modal
        title={<span style={{ fontWeight: 800, color: '#ef4444' }}>Cancel Booking</span>}
        open={isCancelModalOpen}
        onCancel={() => setIsCancelModalOpen(false)}
        onOk={handleCancelBooking}
        okText="Yes, Cancel Booking"
        okButtonProps={{ danger: true }}
        centered
      >
        <p style={{ paddingTop: 12, color: isDarkMode ? '#cbd5e1' : '#334155' }}>
          Are you sure you want to cancel booking <strong>{selectedTransaction?.bookingId}</strong> for customer{' '}
          <strong>{selectedTransaction?.customerName}</strong>?
        </p>
      </Modal>

      {/* Universal Server-Side Export Dialog */}
      <ExportModal
        open={isExportModalOpen}
        onCancel={() => setIsExportModalOpen(false)}
        title="Export Transactions Fleet"
        defaultFileName={getDefaultExportFileName('Transactions')}
        totalAvailable={totalRecords}
        onExport={executeExport}
        loading={isExporting}
      />

      {/* PLATFORM GST & CONVENIENCE FEE CONFIG MODAL */}
      <Modal
        title={<span style={{ fontWeight: 700 }}>Platform GST & Convenience Fee Configuration</span>}
        open={isConfigModalOpen}
        onCancel={() => setIsConfigModalOpen(false)}
        footer={null}
        width={640}
        centered
      >
        <Form form={configForm} layout="vertical" onFinish={handleSavePlatformConfig} style={{ marginTop: 12 }}>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="platformLegalName" label="Platform Legal Name" rules={[{ required: true }]}>
                <Input placeholder="GYMEZY Technologies Pvt. Ltd." />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="platformGstin" label="Platform GSTIN (15-char)">
                <Input maxLength={15} placeholder="e.g. 33AABCG1234F1Z5" style={{ textTransform: 'uppercase' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="platformPan" label="Platform PAN">
                <Input maxLength={10} placeholder="AABCG1234F" style={{ textTransform: 'uppercase' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="platformState" label="Platform State (PoS)">
                <Input placeholder="Tamil Nadu" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="platformSacCode" label="Platform SAC Code">
                <Input placeholder="998599" />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="convenienceFeePercent" label="Convenience Fee (%)">
                <InputNumber min={0} max={25} step={0.5} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="convenienceFeeMinInr" label="Min Fee (₹)">
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="convenienceFeeFlatInr" label="Flat Fee (₹)">
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="defaultCommissionPercent" label="Commission (%)">
                <InputNumber min={0} max={50} step={0.5} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="platformAddress" label="Registered Office Address">
                <Input placeholder="Registered billing address for Platform Tax Invoices" />
              </Form.Item>
            </Col>
          </Row>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <Button onClick={() => setIsConfigModalOpen(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={isSavingConfig}>
              Save Configuration
            </Button>
          </div>
        </Form>
      </Modal>

      {/* ECO PARTNER PAYOUT SETTLEMENTS MODAL */}
      <Modal
        title={<span style={{ fontWeight: 700 }}>ECO Partner Payout Settlements (GST TCS 0.5% & TDS)</span>}
        open={isSettlementsModalOpen}
        onCancel={() => setIsSettlementsModalOpen(false)}
        footer={null}
        width={960}
        centered
      >
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16, marginTop: 8 }}>
          <Select
            showSearch
            placeholder="Select Partner Gym"
            value={selectedSettlementGymId || undefined}
            onChange={setSelectedSettlementGymId}
            style={{ width: 260 }}
            optionFilterProp="children"
          >
            {gymsForSettlement.map((g) => (
              <Option key={g._id || g.id} value={g._id || g.id}>
                {g.name} ({g.partnerId})
              </Option>
            ))}
          </Select>
          <Input
            type="month"
            value={selectedSettlementMonth}
            onChange={(e) => setSelectedSettlementMonth(e.target.value)}
            style={{ width: 170 }}
          />
          <Button type="primary" loading={isGeneratingSettlement} onClick={() => handleGenerateSettlement(false)}>
            Calculate Settlement
          </Button>
          <Button loading={isGeneratingSettlement} onClick={() => handleGenerateSettlement(true)}>
            Mark Settled
          </Button>
        </div>
        <Table
          loading={settlementsLoading}
          dataSource={settlementsList}
          rowKey="_id"
          size="small"
          scroll={{ x: 820 }}
          pagination={{ pageSize: 6 }}
          columns={[
            { title: 'Period', dataIndex: 'periodMonth', width: 90 },
            { title: 'Partner Gym', dataIndex: 'gymName', width: 160 },
            {
              title: 'Net Taxable',
              dataIndex: 'netMonthlyTaxableValuePaise',
              width: 110,
              render: (v) => `₹${((v || 0) / 100).toFixed(2)}`,
            },
            {
              title: 'Comm + 18% GST',
              width: 130,
              render: (_, r) => `₹${(((r.platformCommissionPaise || 0) + (r.commissionGstPaise || 0)) / 100).toFixed(2)}`,
            },
            {
              title: 'GST TCS (0.5%)',
              width: 115,
              render: (_, r) => `${r.gstTcsRatePercent}% (₹${((r.gstTcsPaise || 0) / 100).toFixed(2)})`,
            },
            {
              title: 'IT TDS (194-O)',
              width: 125,
              render: (_, r) =>
                r.tdsExemptionApplied
                  ? '0% (≤₹5L Ind/HUF)'
                  : `${r.tdsRatePercent}% (₹${((r.tdsPaise || 0) / 100).toFixed(2)})`,
            },
            {
              title: 'Net Payable',
              dataIndex: 'netPayableToPartnerPaise',
              width: 120,
              render: (v) => <strong>₹{((v || 0) / 100).toFixed(2)}</strong>,
            },
            {
              title: 'Status',
              dataIndex: 'status',
              width: 90,
              render: (s) => <Tag color={s === 'SETTLED' ? 'green' : 'blue'}>{s}</Tag>,
            },
          ]}
        />
      </Modal>
    </div>
  );
};

export default TransactionsManagement;
