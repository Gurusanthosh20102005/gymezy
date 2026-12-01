import crypto from 'node:crypto';
import { ENV } from '../config/env.js';

export const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export function generateOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(email, otp, secret = ENV.JWT_SECRET) {
  const payload = `${normalizeEmail(email)}:${String(otp || '').trim()}`;
  return crypto.createHmac('sha256', String(secret || 'dev-otp-secret')).update(payload).digest('hex');
}

export function verifyOtpHash(email, candidateOtp, expectedHash, secret = ENV.JWT_SECRET) {
  if (!candidateOtp || !expectedHash) return false;
  const candidateHash = hashOtp(email, candidateOtp, secret);
  const a = Buffer.from(candidateHash, 'hex');
  const b = Buffer.from(String(expectedHash), 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * NIST SP 800-63B aligned password policy:
 * - Minimum 12 characters, maximum 128 characters
 * - Allows spaces and all Unicode characters; no forced composition rules
 */
export function validateNewPasswordPolicy(password) {
  if (typeof password !== 'string') {
    return { valid: false, message: 'Password is required.' };
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      valid: false,
      message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
    };
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return {
      valid: false,
      message: `Password must not exceed ${MAX_PASSWORD_LENGTH} characters.`,
    };
  }
  return { valid: true };
}
