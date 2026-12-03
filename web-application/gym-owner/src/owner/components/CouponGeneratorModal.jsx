import React, { useState, useEffect } from 'react';
import {
  Modal,
  Form,
  Input,
  InputNumber,
  Select,
  DatePicker,
  Radio,
  Button,
  Row,
  Col,
  Space,
  Typography,
  message,
} from 'antd';
import { ThunderboltOutlined, TagOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { couponService } from '../../services/couponService';

const { Option } = Select;
const { RangePicker } = DatePicker;
const { Text } = Typography;

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function buildRandomCode(prefix = 'GYM') {
  const cleanPrefix = String(prefix || 'GYM')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);
  let suffix = '';
  for (let i = 0; i < Math.max(4, 8 - cleanPrefix.length); i += 1) {
    suffix += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return `${cleanPrefix}${suffix}`;
}

export const CouponGeneratorModal = ({
  open,
  onCancel,
  onSuccess,
  gymId,
  gymName = 'GYM',
}) => {
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const discountType = Form.useWatch('discountType', form) || 'PERCENT';

  useEffect(() => {
    if (open) {
      form.resetFields();
      form.setFieldsValue({
        discountType: 'PERCENT',
        discountValue: 15,
        minOrderAmount: 0,
        applicableTo: 'ALL',
        visibility: 'PUBLIC',
        perUserLimit: 1,
        validRange: [dayjs(), dayjs().add(30, 'day')],
      });
    }
  }, [open, form]);

  const handleAutoGenerate = () => {
    form.setFieldValue('code', buildRandomCode(gymName));
  };

  const handleFinish = async (values) => {
    setSubmitting(true);
    try {
      const [fromDate, toDate] = values.validRange || [];
      const payload = {
        gymId,
        code: values.code,
        title: values.title || '',
        discountType: values.discountType,
        discountValue: Number(values.discountValue),
        maxDiscountAmount:
          values.discountType === 'PERCENT' && values.maxDiscountAmount
            ? Number(values.maxDiscountAmount)
            : null,
        minOrderAmount: Number(values.minOrderAmount || 0),
        applicableTo: values.applicableTo,
        visibility: values.visibility,
        validFrom: fromDate ? fromDate.startOf('day').toISOString() : new Date().toISOString(),
        validUntil: toDate ? toDate.endOf('day').toISOString() : undefined,
        usageLimit: values.usageLimit ? Number(values.usageLimit) : null,
        perUserLimit: Number(values.perUserLimit || 1),
      };

      const created = await couponService.createCoupon(payload);
      message.success(`Coupon "${created?.code || values.code}" created for this gym.`);
      if (onSuccess) onSuccess(created);
    } catch (err) {
      message.error(err?.response?.data?.message || err.message || 'Failed to create coupon');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={
        <Space>
          <TagOutlined style={{ color: '#003882' }} />
          <span>Generate Gym Coupon</span>
        </Space>
      }
      open={open}
      onCancel={onCancel}
      footer={null}
      width={640}
      centered
      destroyOnClose
    >
      <Text type="secondary" style={{ display: 'block', marginBottom: 16, fontSize: 13 }}>
        This coupon will only work for bookings and memberships at your gym.
      </Text>

      <Form form={form} layout="vertical" onFinish={handleFinish}>
        <Row gutter={14}>
          <Col xs={24} sm={14}>
            <Form.Item
              name="code"
              label="Coupon Code"
              normalize={(val) =>
                val ? String(val).toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24) : ''
              }
              rules={[
                { required: true, message: 'Enter or generate a coupon code' },
                { min: 3, message: 'Code must be at least 3 characters' },
              ]}
            >
              <Input
                placeholder="e.g. WELCOME20"
                maxLength={24}
                addonAfter={
                  <Button
                    type="link"
                    size="small"
                    icon={<ThunderboltOutlined />}
                    onClick={handleAutoGenerate}
                    style={{ padding: 0, height: 'auto', fontWeight: 600 }}
                  >
                    Auto
                  </Button>
                }
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={10}>
            <Form.Item name="visibility" label="Checkout Visibility">
              <Radio.Group optionType="button" buttonStyle="solid" style={{ width: '100%' }}>
                <Radio.Button value="PUBLIC" style={{ width: '50%', textAlign: 'center' }}>
                  Public
                </Radio.Button>
                <Radio.Button value="PRIVATE" style={{ width: '50%', textAlign: 'center' }}>
                  Private
                </Radio.Button>
              </Radio.Group>
            </Form.Item>
          </Col>
        </Row>

        <Form.Item
          name="title"
          label="Offer Label (Optional)"
          rules={[{ max: 80, message: 'Keep offer label under 80 characters' }]}
        >
          <Input placeholder="e.g. New Member Launch Discount" maxLength={80} />
        </Form.Item>

        <Row gutter={14}>
          <Col xs={24} sm={8}>
            <Form.Item name="discountType" label="Discount Type">
              <Select>
                <Option value="PERCENT">Percentage (%)</Option>
                <Option value="FLAT">Flat Amount (₹)</Option>
              </Select>
            </Form.Item>
          </Col>
          <Col xs={24} sm={8}>
            <Form.Item
              name="discountValue"
              label={discountType === 'PERCENT' ? 'Discount (%)' : 'Discount (₹)'}
              rules={[
                { required: true, message: 'Enter discount value' },
                {
                  validator: (_, val) => {
                    const num = Number(val);
                    if (!Number.isFinite(num) || num < 1) {
                      return Promise.reject(new Error('Must be at least 1'));
                    }
                    if (discountType === 'PERCENT' && num > 95) {
                      return Promise.reject(new Error('Max 95% allowed'));
                    }
                    return Promise.resolve();
                  },
                },
              ]}
            >
              <InputNumber
                min={1}
                max={discountType === 'PERCENT' ? 95 : 100000}
                style={{ width: '100%' }}
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8}>
            <Form.Item
              name="maxDiscountAmount"
              label="Max Cap (₹)"
              tooltip="Optional cap for percentage discounts"
            >
              <InputNumber
                min={1}
                disabled={discountType !== 'PERCENT'}
                placeholder={discountType === 'PERCENT' ? 'No cap' : 'N/A'}
                style={{ width: '100%' }}
              />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={14}>
          <Col xs={24} sm={12}>
            <Form.Item name="applicableTo" label="Applicable To">
              <Select>
                <Option value="ALL">All Bookings & Memberships</Option>
                <Option value="MEMBERSHIP">Memberships Only</Option>
                <Option value="GYM_SESSION">Session Bookings Only</Option>
                <Option value="GROUP_CLASS">Group Classes Only</Option>
              </Select>
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item name="minOrderAmount" label="Minimum Order Amount (₹)">
              <InputNumber min={0} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={14}>
          <Col xs={24} sm={12}>
            <Form.Item
              name="validRange"
              label="Validity Period"
              rules={[{ required: true, message: 'Select start and expiry dates' }]}
            >
              <RangePicker format="DD MMM YYYY" style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col xs={12} sm={6}>
            <Form.Item name="usageLimit" label="Total Uses Limit" tooltip="Leave empty for unlimited">
              <InputNumber min={1} placeholder="Unlimited" style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col xs={12} sm={6}>
            <Form.Item name="perUserLimit" label="Per User Limit">
              <InputNumber min={1} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
        </Row>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
          <Button onClick={onCancel}>Cancel</Button>
          <Button type="primary" htmlType="submit" loading={submitting}>
            Generate Coupon
          </Button>
        </div>
      </Form>
    </Modal>
  );
};

export default CouponGeneratorModal;
