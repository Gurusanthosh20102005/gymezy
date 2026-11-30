import React, { useState } from 'react';
import { Link } from 'react-router-dom';

const getApiBaseUrl = () => {
  if (import.meta.env.VITE_API_URL) return import.meta.env.VITE_API_URL;
  if (typeof window !== 'undefined' && window.location.hostname === 'localhost') {
    return 'http://localhost:5001/api/v1';
  }
  return 'https://api.gymezy.com/api/v1';
};

export default function ForgotPasswordPage() {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    const normalized = email.trim().toLowerCase();
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      setError('Please enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${getApiBaseUrl()}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalized }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        throw new Error(json.message || 'Unable to send verification code.');
      }
      setEmail(normalized);
      setSuccess(json.message || 'If an account exists, a 6-digit verification code has been sent.');
      setStep(2);
    } catch (err) {
      setError(err.message || 'Unable to send verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!/^\d{6}$/.test(otp.trim())) {
      setError('Please enter the 6-digit verification code.');
      return;
    }
    if (newPassword.length < 12) {
      setError('Password must be at least 12 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${getApiBaseUrl()}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          otp: otp.trim(),
          newPassword,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        throw new Error(json.message || 'Failed to reset password.');
      }
      setSuccess('Password reset successfully! You can now sign in with your new password.');
      setStep(3);
    } catch (err) {
      setError(err.message || 'Failed to reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0f172a', padding: '24px' }}>
      <div style={{ width: '100%', maxWidth: 440, background: '#1e293b', borderRadius: 16, padding: 32, border: '1px solid #334155', color: '#f8fafc' }}>
        <div style={{ marginBottom: 20 }}>
          <Link to="/" style={{ color: '#94a3b8', fontSize: 13, textDecoration: 'none' }}>
            &larr; Back to GYMEZY
          </Link>
          <h1 style={{ fontSize: 24, fontWeight: 800, margin: '12px 0 6px' }}>Reset Password</h1>
          <p style={{ color: '#94a3b8', fontSize: 14, margin: 0 }}>
            {step === 1 && 'Enter your registered email to receive a 6-digit verification code.'}
            {step === 2 && `Enter the 6-digit code sent to ${email} and set a new password (min 12 characters).`}
            {step === 3 && 'Your password has been updated across your GYMEZY account.'}
          </p>
        </div>

        {error && (
          <div style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid #ef4444', color: '#fca5a5', padding: '10px 12px', borderRadius: 8, fontSize: 13, marginBottom: 16 }}>
            {error}
          </div>
        )}
        {success && (
          <div style={{ background: 'rgba(34,197,94,0.15)', border: '1px solid #22c55e', color: '#86efac', padding: '10px 12px', borderRadius: 8, fontSize: 13, marginBottom: 16 }}>
            {success}
          </div>
        )}

        {step === 1 && (
          <form onSubmit={handleRequestOtp}>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Email Address</label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              style={{ width: '100%', padding: '12px 14px', borderRadius: 10, border: '1px solid #475569', background: '#0f172a', color: '#fff', fontSize: 14, marginBottom: 16, boxSizing: 'border-box' }}
            />
            <button
              type="submit"
              disabled={loading}
              style={{ width: '100%', padding: '12px 16px', borderRadius: 10, border: 'none', background: '#003882', color: '#fff', fontWeight: 700, fontSize: 15, cursor: 'pointer', opacity: loading ? 0.7 : 1 }}
            >
              {loading ? 'Sending...' : 'Send 6-Digit Code'}
            </button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleResetPassword}>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>6-Digit Code</label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              autoComplete="one-time-code"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              style={{ width: '100%', padding: '12px 14px', borderRadius: 10, border: '1px solid #475569', background: '#0f172a', color: '#fff', fontSize: 16, letterSpacing: 4, marginBottom: 14, boxSizing: 'border-box' }}
            />

            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>New Password (min 12 chars)</label>
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={12}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="At least 12 characters"
              style={{ width: '100%', padding: '12px 14px', borderRadius: 10, border: '1px solid #475569', background: '#0f172a', color: '#fff', fontSize: 14, marginBottom: 14, boxSizing: 'border-box' }}
            />

            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Confirm Password</label>
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={12}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              style={{ width: '100%', padding: '12px 14px', borderRadius: 10, border: '1px solid #475569', background: '#0f172a', color: '#fff', fontSize: 14, marginBottom: 10, boxSizing: 'border-box' }}
            />

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#94a3b8', marginBottom: 16, cursor: 'pointer' }}>
              <input type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} />
              Show passwords
            </label>

            <button
              type="submit"
              disabled={loading}
              style={{ width: '100%', padding: '12px 16px', borderRadius: 10, border: 'none', background: '#003882', color: '#fff', fontWeight: 700, fontSize: 15, cursor: 'pointer', opacity: loading ? 0.7 : 1 }}
            >
              {loading ? 'Resetting...' : 'Reset Password'}
            </button>
            <button
              type="button"
              onClick={() => { setStep(1); setError(''); }}
              style={{ width: '100%', marginTop: 10, padding: '10px', borderRadius: 10, border: '1px solid #475569', background: 'transparent', color: '#cbd5e1', fontSize: 13, cursor: 'pointer' }}
            >
              Change email / Resend code
            </button>
          </form>
        )}

        {step === 3 && (
          <Link
            to="/"
            style={{ display: 'block', textAlign: 'center', padding: '12px 16px', borderRadius: 10, background: '#003882', color: '#fff', fontWeight: 700, textDecoration: 'none' }}
          >
            Return to Home
          </Link>
        )}
      </div>
    </div>
  );
}
