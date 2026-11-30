import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generateOtpCode,
  hashOtp,
  verifyOtpHash,
  validateNewPasswordPolicy,
  OTP_TTL_MS,
  OTP_MAX_ATTEMPTS,
  MIN_PASSWORD_LENGTH,
} from '../src/services/passwordReset.service.js';

test('Forgot Password OTP & Policy Unit Tests', async (t) => {
  await t.test('generates a 6-digit numeric OTP', () => {
    const otp = generateOtpCode();
    assert.match(otp, /^\d{6}$/);
  });

  await t.test('hashes and verifies OTP case-insensitively on email', () => {
    const otp = '482910';
    const hash = hashOtp('Owner@Gymezy.com', otp, 'test-secret');
    assert.equal(verifyOtpHash('owner@gymezy.com', otp, hash, 'test-secret'), true);
    assert.equal(verifyOtpHash('owner@gymezy.com', '000000', hash, 'test-secret'), false);
    assert.equal(verifyOtpHash('other@gymezy.com', otp, hash, 'test-secret'), false);
  });

  await t.test('enforces 12-character minimum NIST password policy', () => {
    assert.equal(MIN_PASSWORD_LENGTH, 12);
    assert.equal(validateNewPasswordPolicy('short123').valid, false);
    assert.equal(validateNewPasswordPolicy('11charslong').valid, false);
    assert.equal(validateNewPasswordPolicy('correct horse battery').valid, true);
    assert.equal(validateNewPasswordPolicy('a'.repeat(129)).valid, false);
  });

  await t.test('uses 10-minute TTL and max 5 attempts', () => {
    assert.equal(OTP_TTL_MS, 10 * 60 * 1000);
    assert.equal(OTP_MAX_ATTEMPTS, 5);
  });
});
