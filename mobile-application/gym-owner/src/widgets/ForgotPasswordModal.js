import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { getCloudApiUrl } from '../config/envConfig';
import { validateEmail, validatePassword, digitsOnly } from '../utils/validationUtils';

export const ForgotPasswordModal = ({ visible, onClose, isDark, showToast }) => {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [touched, setTouched] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});

  const validateField = (field, val, overridePw) => {
    let msg = '';
    if (field === 'email') msg = validateEmail(val);
    else if (field === 'otp') {
      const d = digitsOnly(val);
      if (!d) msg = '6-digit verification code is required';
      else if (d.length !== 6) msg = 'Verification code must be 6 digits';
    } else if (field === 'newPassword') {
      msg = validatePassword(val, { email });
    } else if (field === 'confirmPassword') {
      const pw = overridePw !== undefined ? overridePw : newPassword;
      if (!val) msg = 'Please confirm your password';
      else if (val !== pw) msg = 'Passwords do not match';
    }
    setFieldErrors((prev) => ({ ...prev, [field]: msg }));
    return msg;
  };

  const handleClose = () => {
    setStep(1);
    setEmail('');
    setOtp('');
    setNewPassword('');
    setConfirmPassword('');
    setErrorMsg('');
    setTouched({});
    setFieldErrors({});
    onClose?.();
  };

  const handleRequestOtp = async () => {
    setErrorMsg('');
    setTouched((prev) => ({ ...prev, email: true }));
    const emailErr = validateField('email', email);
    if (emailErr) return;
    const normalized = email.trim().toLowerCase();
    setLoading(true);
    try {
      const res = await fetch(`${getCloudApiUrl()}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalized }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        throw new Error(json.message || 'Unable to send verification code.');
      }
      setEmail(normalized);
      setStep(2);
      showToast?.({ message: json.message || 'Verification code sent if the account exists.', isSuccess: true });
    } catch (err) {
      setErrorMsg(err.message || 'Unable to send verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    setErrorMsg('');
    setTouched((prev) => ({ ...prev, otp: true, newPassword: true, confirmPassword: true }));
    const otpErr = validateField('otp', otp);
    const pwErr = validateField('newPassword', newPassword);
    const confirmErr = validateField('confirmPassword', confirmPassword);
    if (otpErr || pwErr || confirmErr) return;
    setLoading(true);
    try {
      const res = await fetch(`${getCloudApiUrl()}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp: otp.trim(), newPassword }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        throw new Error(json.message || 'Failed to reset password.');
      }
      showToast?.({ message: 'Password reset successfully! Please sign in.', isSuccess: true });
      handleClose();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to reset password.');
    } finally {
      setLoading(false);
    }
  };

  const bg = isDark ? '#1E293B' : '#FFFFFF';
  const textColor = isDark ? '#F8FAFC' : '#0F172A';
  const subColor = isDark ? '#94A3B8' : '#64748B';
  const border = isDark ? '#334155' : '#E2E8F0';
  const inputBg = isDark ? '#0F172A' : '#F8FAFC';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: bg }]}>
          <Text style={[styles.title, { color: textColor }]}>
            {step === 1 ? 'Reset Password' : 'Enter 6-Digit Code'}
          </Text>
          <Text style={[styles.subtitle, { color: subColor }]}>
            {step === 1
              ? 'Enter your registered email to receive a 6-digit code (valid 10 minutes).'
              : `Enter the code sent to ${email} and choose a new password (8-16 characters).`}
          </Text>

          {!!errorMsg && <Text style={styles.error}>{errorMsg}</Text>}

          {step === 1 ? (
            <>
              <TextInput
                value={email}
                onChangeText={(val) => {
                  setEmail(val);
                  if (touched.email || val.trim()) validateField('email', val);
                }}
                onBlur={() => {
                  setTouched((prev) => ({ ...prev, email: true }));
                  validateField('email', email);
                }}
                placeholder="name@example.com"
                placeholderTextColor="#94A3B8"
                autoCapitalize="none"
                keyboardType="email-address"
                style={[
                  styles.input,
                  {
                    color: textColor,
                    borderColor: touched.email && fieldErrors.email ? '#EF4444' : border,
                    backgroundColor: inputBg,
                  },
                ]}
              />
              {touched.email && !!fieldErrors.email && (
                <Text style={styles.fieldError}>{fieldErrors.email}</Text>
              )}
              <View style={styles.actions}>
                <TouchableOpacity onPress={handleClose} style={styles.cancelBtn}>
                  <Text style={{ color: subColor, fontWeight: '600' }}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleRequestOtp} disabled={loading} style={styles.primaryBtn}>
                  {loading ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={styles.primaryText}>Send Code</Text>}
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <>
              <TextInput
                value={otp}
                onChangeText={(t) => {
                  const clean = digitsOnly(t).slice(0, 6);
                  setOtp(clean);
                  if (touched.otp || clean.length > 0) validateField('otp', clean);
                }}
                onBlur={() => {
                  setTouched((prev) => ({ ...prev, otp: true }));
                  validateField('otp', otp);
                }}
                placeholder="6-digit OTP"
                placeholderTextColor="#94A3B8"
                keyboardType="number-pad"
                maxLength={6}
                style={[
                  styles.input,
                  {
                    color: textColor,
                    borderColor: touched.otp && fieldErrors.otp ? '#EF4444' : border,
                    backgroundColor: inputBg,
                    letterSpacing: 4,
                  },
                ]}
              />
              {touched.otp && !!fieldErrors.otp && (
                <Text style={styles.fieldError}>{fieldErrors.otp}</Text>
              )}
              <TextInput
                value={newPassword}
                onChangeText={(val) => {
                  setNewPassword(val);
                  if (touched.newPassword || val.length > 0) validateField('newPassword', val);
                  if (touched.confirmPassword || confirmPassword.length > 0) {
                    validateField('confirmPassword', confirmPassword, val);
                  }
                }}
                onBlur={() => {
                  setTouched((prev) => ({ ...prev, newPassword: true }));
                  validateField('newPassword', newPassword);
                }}
                placeholder="New password (min 12 characters)"
                placeholderTextColor="#94A3B8"
                secureTextEntry={!showNewPassword}
                style={[
                  styles.input,
                  {
                    color: textColor,
                    borderColor: touched.newPassword && fieldErrors.newPassword ? '#EF4444' : border,
                    backgroundColor: inputBg,
                    paddingRight: 44,
                  },
                ]}
              />
              <TouchableOpacity
                onPress={() => setShowNewPassword((prev) => !prev)}
                style={{ position: 'absolute', right: 12, top: 13 }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Icon name={showNewPassword ? 'visibility-off' : 'visibility'} size={20} color="#94A3B8" />
              </TouchableOpacity>
              {touched.newPassword && !!fieldErrors.newPassword && (
                <Text style={styles.fieldError}>{fieldErrors.newPassword}</Text>
              )}
              <TextInput
                value={confirmPassword}
                onChangeText={(val) => {
                  setConfirmPassword(val);
                  if (touched.confirmPassword || val.length > 0) validateField('confirmPassword', val);
                }}
                onBlur={() => {
                  setTouched((prev) => ({ ...prev, confirmPassword: true }));
                  validateField('confirmPassword', confirmPassword);
                }}
                placeholder="Confirm new password"
                placeholderTextColor="#94A3B8"
                secureTextEntry={!showConfirmPassword}
                style={[
                  styles.input,
                  {
                    color: textColor,
                    borderColor: touched.confirmPassword && fieldErrors.confirmPassword ? '#EF4444' : border,
                    backgroundColor: inputBg,
                    paddingRight: 44,
                  },
                ]}
              />
              <TouchableOpacity
                onPress={() => setShowConfirmPassword((prev) => !prev)}
                style={{ position: 'absolute', right: 12, top: 13 }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Icon name={showConfirmPassword ? 'visibility-off' : 'visibility'} size={20} color="#94A3B8" />
              </TouchableOpacity>
              {touched.confirmPassword && !!fieldErrors.confirmPassword && (
                <Text style={styles.fieldError}>{fieldErrors.confirmPassword}</Text>
              )}
              <View style={styles.actions}>
                <TouchableOpacity onPress={() => { setStep(1); setErrorMsg(''); }} style={styles.cancelBtn}>
                  <Text style={{ color: subColor, fontWeight: '600' }}>Change Email</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleResetPassword} disabled={loading} style={styles.primaryBtn}>
                  {loading ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={styles.primaryText}>Reset Password</Text>}
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 20 },
  card: { borderRadius: 16, padding: 20 },
  title: { fontSize: 19, fontWeight: '800', marginBottom: 6 },
  subtitle: { fontSize: 13, lineHeight: 18, marginBottom: 14 },
  error: { color: '#EF4444', fontSize: 12, fontWeight: '600', marginBottom: 10 },
  fieldError: { color: '#EF4444', fontSize: 11.5, fontWeight: '600', marginTop: -8, marginBottom: 10 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, marginBottom: 12 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 12, marginTop: 4 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 10 },
  primaryBtn: { backgroundColor: '#003882', paddingHorizontal: 18, paddingVertical: 11, borderRadius: 10 },
  primaryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});

export default ForgotPasswordModal;
