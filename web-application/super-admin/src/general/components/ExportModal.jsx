import React, { useEffect } from 'react';
import {
  Modal,
  Form,
  Input,
  Radio,
  Button,
  Space,
} from 'antd';
import {
  DownloadOutlined,
  FileExcelOutlined,
  FileTextOutlined,
} from '@ant-design/icons';
import { useTheme } from '../../theme/ThemeContext';

/**
 * Super Admin Universal Server-Side Export Modal
 * Allows administrators to customize export filename, format, and data scope
 * (fetching all unpaginated records directly from the database backend).
 */
export const ExportModal = ({
  open,
  onCancel,
  title = 'Export Data',
  defaultFileName = 'Gymezy_Export',
  totalAvailable = null,
  onExport,
  loading = false,
}) => {
  const { isDarkMode } = useTheme();
  const [form] = Form.useForm();

  useEffect(() => {
    if (open) {
      form.setFieldsValue({
        fileName: defaultFileName,
        format: 'csv',
      });
    }
  }, [open, defaultFileName, form]);

  const handleFinish = async (values) => {
    if (onExport) {
      await onExport({
        fileName: values.fileName?.trim() || defaultFileName,
        format: values.format || 'csv',
        scope: 'filtered',
        dateRange: null,
      });
    }
  };

  return (
    <Modal
      title={
        <div>
          <div style={{ fontSize: 16, fontWeight: 600, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
            {title}
          </div>
          <div style={{ fontSize: 12, fontWeight: 400, color: isDarkMode ? '#94a3b8' : '#64748b', marginTop: 2 }}>
            Export all matching records directly from the database
          </div>
        </div>
      }
      open={open}
      onCancel={onCancel}
      footer={null}
      destroyOnClose
      centered
      width={480}
      styles={{
        content: {
          backgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
          borderColor: isDarkMode ? '#1e293b' : '#e2e8f0',
        },
      }}
    >
      <div style={{ paddingTop: 12 }}>
        {totalAvailable !== null && (
          <div
            style={{
              marginBottom: 16,
              padding: '9px 12px',
              borderRadius: 8,
              backgroundColor: isDarkMode ? '#1e293b' : '#f8fafc',
              border: `1px solid ${isDarkMode ? '#334155' : '#e2e8f0'}`,
              fontSize: 12.5,
              color: isDarkMode ? '#cbd5e1' : '#475569',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span>Matching records available</span>
            <span style={{ fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
              {totalAvailable}
            </span>
          </div>
        )}

        <Form form={form} layout="vertical" onFinish={handleFinish}>
          {/* File Name */}
          <Form.Item
            label={
              <span style={{ fontWeight: 500, fontSize: 13, color: isDarkMode ? '#e2e8f0' : '#334155' }}>
                Export File Name
              </span>
            }
            name="fileName"
            rules={[{ required: true, message: 'Please enter a file name' }]}
          >
            <Input
              addonAfter=".csv"
              placeholder="e.g. Gymezy_Customers_Report"
              style={{ borderRadius: 6 }}
            />
          </Form.Item>

          {/* Export Format */}
          <Form.Item
            label={
              <span style={{ fontWeight: 500, fontSize: 13, color: isDarkMode ? '#e2e8f0' : '#334155' }}>
                File Format
              </span>
            }
            name="format"
            initialValue="csv"
            style={{ marginBottom: 8 }}
          >
            <Radio.Group style={{ width: '100%' }}>
              <Space direction="vertical" style={{ width: '100%' }}>
                <Radio value="csv" style={{ color: isDarkMode ? '#cbd5e1' : '#334155' }}>
                  <Space size={6}>
                    <FileTextOutlined style={{ color: isDarkMode ? '#94a3b8' : '#64748b' }} />
                    <span style={{ fontWeight: 500 }}>CSV (.csv)</span>
                    <span style={{ fontSize: 12, color: '#94a3b8' }}>· UTF-8, Excel compatible</span>
                  </Space>
                </Radio>
                <Radio value="excel" style={{ color: isDarkMode ? '#cbd5e1' : '#334155' }}>
                  <Space size={6}>
                    <FileExcelOutlined style={{ color: isDarkMode ? '#94a3b8' : '#64748b' }} />
                    <span style={{ fontWeight: 500 }}>Excel Compatible Spreadsheet (.csv)</span>
                  </Space>
                </Radio>
              </Space>
            </Radio.Group>
          </Form.Item>

          {/* Actions */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 12,
              marginTop: 24,
              borderTop: `1px solid ${isDarkMode ? '#1e293b' : '#e2e8f0'}`,
              paddingTop: 16,
            }}
          >
            <Button onClick={onCancel} disabled={loading} style={{ borderRadius: 6 }}>
              Cancel
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              icon={<DownloadOutlined />}
              loading={loading}
              style={{
                borderRadius: 6,
                backgroundColor: '#4f46e5',
                borderColor: '#4f46e5',
                fontWeight: 700,
              }}
            >
              Download Export
            </Button>
          </div>
        </Form>
      </div>
    </Modal>
  );
};

export default ExportModal;

