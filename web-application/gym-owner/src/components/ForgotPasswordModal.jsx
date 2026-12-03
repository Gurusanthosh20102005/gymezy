import React, { useState } from 'react';
import { validatePassword } from '../utils/validationUtils';
import { Modal, Form, Input, Button, Alert, message } from 'antd';
import { MailOutlined, LockOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { apiClient } from '../services/apiClient';

export const ForgotPasswordModal = ({ open, onClose }) => {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [emailForm] = Form.useForm();
  const [resetForm] = Form.useForm();

  const handleClose = () => {
    setStep(1);
    setEmail('');
    setErrorMsg('');
    emailForm.resetFields();
    resetForm.resetFields();
    onClose?.();
  };

  const handleRequestOtp = async (values) => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      const normalized = String(values.email || '').trim().toLowerCase();
      const res = await apiClient.post('/auth/forgot-password', { email: normalized });
      setEmail(normalized);
      setStep(2);
      message.success(res?.message || 'Verification code sent if the account exists.');
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to send verification code. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (values) => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      await apiClient.post('/auth/reset-password', {
        email,
        otp: String(values.otp || '').trim(),
        newPassword: values.newPassword,
      });
      message.success('Password reset successfully. Sign in with your new password.');
      handleClose();
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to reset password. Please check your code.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={handleClose}
      footer={null}
      title={step === 1 ? 'Reset Your Password' : 'Enter Verification Code'}
      width={440}
      destroyOnClose
    >
      {errorMsg && (
        <Alert type="error" message={errorMsg} showIcon style={{ marginBottom: 16 }} />
      )}

      {step === 1 ? (
        <Form form={emailForm} layout="vertical" onFinish={handleRequestOtp}>
          <p style={{ color: '#64748b', fontSize: 13, marginBottom: 16 }}>
            Enter your registered email address. We will send a 6-digit verification code valid for 10 minutes.
          </p>
          <Form.Item
            name="email"
            label="Email Address"
            rules={[
              { required: true, message: 'Please enter your email address.' },
              { type: 'email', message: 'Please enter a valid email address.' },
            ]}
          >
            <Input
              prefix={<MailOutlined />}
              placeholder="name@example.com"
              size="large"
              autoComplete="email"
            />
          </Form.Item>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={handleClose}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={submitting}>
              Send 6-Digit Code
            </Button>
          </div>
        </Form>
      ) : (
        <Form form={resetForm} layout="vertical" onFinish={handleResetPassword}>
          <p style={{ color: '#64748b', fontSize: 13, marginBottom: 16 }}>
            Enter the 6-digit code sent to <strong>{email}</strong> and choose a new password (at least 12 characters).
          </p>
          <Form.Item
            name="otp"
            label="6-Digit Verification Code"
            rules={[
              { required: true, message: 'Enter the 6-digit code.' },
              { pattern: /^\d{6}$/, message: 'Code must be 6 digits.' },
            ]}
          >
            <Input
              prefix={<SafetyCertificateOutlined />}
              placeholder="123456"
              maxLength={6}
              size="large"
              autoComplete="one-time-code"
            />
          </Form.Item>
          <Form.Item
            name="newPassword"
            label="New Password (min 12 characters)"
            rules={[
              {
                validator: (_, value) => {
                  const err = validatePassword(value, { email });
                  return err ? Promise.reject(new Error(err)) : Promise.resolve();
                },
              },
            ]}
          >
            <Input.Password
              prefix={<LockOutlined />}
              placeholder="At least 12 characters"
              size="large"
              autoComplete="new-password"
            />
          </Form.Item>
          <Form.Item
            name="confirmPassword"
            label="Confirm New Password"
            dependencies={['newPassword']}
            rules={[
              { required: true, message: 'Please confirm your new password.' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('newPassword') === value) {
                    return Promise.resolve();
                  }
                  return Promise.reject(new Error('Passwords do not match.'));
                },
              }),
            ]}
          >
            <Input.Password
              prefix={<LockOutlined />}
              placeholder="Re-enter new password"
              size="large"
              autoComplete="new-password"
            />
          </Form.Item>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
            <Button type="link" onClick={() => setStep(1)} style={{ padding: 0 }}>
              Change email / Resend
            </Button>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button onClick={handleClose}>Cancel</Button>
              <Button type="primary" htmlType="submit" loading={submitting}>
                Reset Password
              </Button>
            </div>
          </div>
        </Form>
      )}
    </Modal>
  );
};

export default ForgotPasswordModal;
