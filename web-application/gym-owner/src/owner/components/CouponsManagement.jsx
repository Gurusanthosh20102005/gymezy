import React, { useState, useEffect, useCallback } from 'react';
import {
  Card,
  Table,
  Button,
  Tag,
  Switch,
  Space,
  Typography,
  Popconfirm,
  Empty,
  message,
  Row,
  Col,
  Statistic,
} from 'antd';
import {
  PlusOutlined,
  TagOutlined,
  CopyOutlined,
  DeleteOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { useSelector } from 'react-redux';
import { useTheme } from '../../theme/ThemeContext';
import { couponService } from '../../services/couponService';
import { CouponGeneratorModal } from './CouponGeneratorModal';

const { Title, Text } = Typography;

const SCOPE_LABELS = {
  ALL: 'All',
  MEMBERSHIP: 'Memberships',
  GYM_SESSION: 'Sessions',
  GROUP_CLASS: 'Group Classes',
};

const STATUS_TAG_COLORS = {
  Active: 'success',
  Scheduled: 'processing',
  Expired: 'default',
  Exhausted: 'warning',
  Disabled: 'error',
};

export const CouponsManagement = () => {
  const { isDarkMode } = useTheme();
  const { user } = useSelector((state) => state.auth || {});
  const { gymProfile } = useSelector((state) => state.gym || {});

  const activeGym = user?.gym || gymProfile || {};
  const gymId = activeGym._id || activeGym.id || user?.gymId?._id || user?.gymId || user?.partnerId;
  const gymName = activeGym.name || 'GYM';

  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const fetchCoupons = useCallback(async () => {
    if (!gymId) return;
    setLoading(true);
    try {
      const list = await couponService.getGymCoupons(gymId);
      setCoupons(list);
    } catch (err) {
      message.error(err?.response?.data?.message || 'Failed to load gym coupons');
    } finally {
      setLoading(false);
    }
  }, [gymId]);

  useEffect(() => {
    void fetchCoupons();
  }, [fetchCoupons]);

  const handleToggle = async (record) => {
    try {
      const updated = await couponService.toggleCouponStatus(record._id || record.id);
      setCoupons((prev) =>
        prev.map((c) => ((c._id || c.id) === (record._id || record.id) ? updated : c))
      );
      message.success(`Coupon "${record.code}" ${updated.isActive ? 'activated' : 'deactivated'}.`);
    } catch (err) {
      message.error(err?.response?.data?.message || 'Failed to update coupon status');
    }
  };

  const handleDelete = async (record) => {
    try {
      await couponService.deleteCoupon(record._id || record.id);
      setCoupons((prev) => prev.filter((c) => (c._id || c.id) !== (record._id || record.id)));
      message.success(`Coupon "${record.code}" deleted.`);
    } catch (err) {
      message.error(err?.response?.data?.message || 'Failed to delete coupon');
    }
  };

  const handleCopy = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      message.success(`Copied "${code}"`);
    } catch {
      message.info(`Code: ${code}`);
    }
  };

  const activeCount = coupons.filter((c) => c.lifecycleStatus === 'Active').length;
  const totalRedemptions = coupons.reduce((sum, c) => sum + Number(c.usedCount || 0), 0);

  const columns = [
    {
      title: 'Coupon Code',
      dataIndex: 'code',
      key: 'code',
      render: (code, record) => (
        <div>
          <Space size={6}>
            <Tag color="blue" style={{ fontWeight: 700, letterSpacing: '0.5px', margin: 0 }}>
              {code}
            </Tag>
            <Button
              type="text"
              size="small"
              icon={<CopyOutlined />}
              onClick={() => void handleCopy(code)}
              aria-label={`Copy ${code}`}
            />
          </Space>
          {record.title ? (
            <div style={{ fontSize: 12, color: isDarkMode ? '#94a3b8' : '#64748b', marginTop: 2 }}>
              {record.title}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      title: 'Discount',
      key: 'discount',
      render: (_, record) => (
        <div>
          <Text strong>
            {record.discountType === 'PERCENT'
              ? `${record.discountValue}% OFF`
              : `₹${record.discountValue} OFF`}
          </Text>
          {record.maxDiscountAmount ? (
            <div style={{ fontSize: 11.5, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
              Up to ₹{record.maxDiscountAmount}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      title: 'Scope & Visibility',
      key: 'scope',
      render: (_, record) => (
        <Space size={4} wrap>
          <Tag>{SCOPE_LABELS[record.applicableTo] || record.applicableTo}</Tag>
          <Tag color={record.visibility === 'PRIVATE' ? 'purple' : 'cyan'}>
            {record.visibility === 'PRIVATE' ? 'Private' : 'Public'}
          </Tag>
        </Space>
      ),
    },
    {
      title: 'Min Order',
      dataIndex: 'minOrderAmount',
      key: 'minOrderAmount',
      render: (val) => `₹${Number(val || 0).toLocaleString('en-IN')}`,
    },
    {
      title: 'Usage',
      key: 'usage',
      render: (_, record) => (
        <Text style={{ fontVariantNumeric: 'tabular-nums' }}>
          {record.usedCount || 0} / {record.usageLimit || '∞'}
        </Text>
      ),
    },
    {
      title: 'Valid Until',
      dataIndex: 'validUntil',
      key: 'validUntil',
      render: (d) =>
        d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—',
    },
    {
      title: 'Status',
      key: 'lifecycleStatus',
      render: (_, record) => (
        <Tag color={STATUS_TAG_COLORS[record.lifecycleStatus] || 'default'}>
          {record.lifecycleStatus || 'Active'}
        </Tag>
      ),
    },
    {
      title: 'Actions',
      key: 'actions',
      align: 'right',
      render: (_, record) => (
        <Space>
          <Switch
            size="small"
            checked={Boolean(record.isActive)}
            onChange={() => void handleToggle(record)}
          />
          <Popconfirm
            title="Delete this coupon?"
            okText="Delete"
            okButtonProps={{ danger: true }}
            onConfirm={() => void handleDelete(record)}
          >
            <Button type="text" danger size="small" icon={<DeleteOutlined />} aria-label="Delete coupon" />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div style={{ maxWidth: 1320, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <div>
          <Title level={4} style={{ margin: 0 }}>
            Coupons & Promo Codes
          </Title>
          <Text type="secondary" style={{ fontSize: 13 }}>
            Generate gym-exclusive discount codes for memberships, sessions, and group classes.
          </Text>
        </div>
        <Space>
          <Button icon={<ReloadOutlined spin={loading} />} onClick={() => void fetchCoupons()}>
            Refresh
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setIsModalOpen(true)}>
            Generate Coupon
          </Button>
        </Space>
      </div>

      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic title="Total Coupons" value={coupons.length} prefix={<TagOutlined />} />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic title="Active Coupons" value={activeCount} valueStyle={{ color: '#16a34a' }} />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic title="Total Redemptions" value={totalRedemptions} />
          </Card>
        </Col>
      </Row>

      <Card>
        <Table
          rowKey={(r) => r._id || r.id || r.code}
          columns={columns}
          dataSource={coupons}
          loading={loading}
          scroll={{ x: 900 }}
          locale={{
            emptyText: (
              <Empty
                description="No coupons generated yet for this gym"
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              />
            ),
          }}
        />
      </Card>

      <CouponGeneratorModal
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        onSuccess={() => {
          setIsModalOpen(false);
          void fetchCoupons();
        }}
        gymId={gymId}
        gymName={gymName}
      />
    </div>
  );
};

export default CouponsManagement;
