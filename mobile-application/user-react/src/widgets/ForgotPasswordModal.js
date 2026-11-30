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
import { getCloudApiUrl } from '../config/envConfig';

export const ForgotPasswordModal = ({ visible, onClose, isDark, showToast }) => {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleClose = () => {
    setStep(1);
    setEmail('');
    setOtp('');
    setNewPassword('');
    setConfirmPassword('');
    setErrorMsg('');
    onClose?.();
  };

  const handleRequestOtp = async () => {
    setErrorMsg('');
    const normalized = email.trim().toLowerCase();
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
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
    if (!/^\d{6}$/.test(otp.trim())) {
      setErrorMsg('Please enter the 6-digit verification code.');
      return;
    }
    if (newPassword.length < 12) {
      setErrorMsg('Password must be at least 12 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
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
              : `Enter the code sent to ${email} and choose a new password (min 12 characters).`}
          </Text>

          {!!errorMsg && <Text style={styles.error}>{errorMsg}</Text>}

          {step === 1 ? (
            <>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="name@example.com"
                placeholderTextColor="#94A3B8"
                autoCapitalize="none"
                keyboardType="email-address"
                style={[styles.input, { color: textColor, borderColor: border, backgroundColor: inputBg }]}
              />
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
                onChangeText={(t) => setOtp(t.replace(/\D/g, '').slice(0, 6))}
                placeholder="6-digit OTP"
                placeholderTextColor="#94A3B8"
                keyboardType="number-pad"
                maxLength={6}
                style={[styles.input, { color: textColor, borderColor: border, backgroundColor: inputBg, letterSpacing: 4 }]}
              />
              <TextInput
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder="New password (min 12 characters)"
                placeholderTextColor="#94A3B8"
                secureTextEntry
                style={[styles.input, { color: textColor, borderColor: border, backgroundColor: inputBg }]}
              />
              <TextInput
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Confirm new password"
                placeholderTextColor="#94A3B8"
                secureTextEntry
                style={[styles.input, { color: textColor, borderColor: border, backgroundColor: inputBg }]}
              />
              <View style={styles.actions}>
                <TouchableOpacity onPress={() => { setStep(1); setErrorMsg(''); }} style={styles.cancelBtn}>
                  <Text style={{ color: subColor, fontWeight: '600' }}>Back</Text>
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
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, marginBottom: 12 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 12, marginTop: 4 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 10 },
  primaryBtn: { backgroundColor: '#003882', paddingHorizontal: 18, paddingVertical: 11, borderRadius: 10 },
  primaryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});

export default ForgotPasswordModal;
