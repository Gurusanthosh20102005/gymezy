import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Explicitly resolve middleware/.env relative to this configuration module
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config(); // fallback to current working directory if different

export const ENV = {
  PORT: process.env.PORT || 5001,
  NODE_ENV: process.env.NODE_ENV || 'development',
  MONGODB_URI: process.env.MONGODB_URI || 'mongodb://localhost:27017/gymezy_db',
  JWT_SECRET: process.env.JWT_SECRET || 'default_jwt_secret_dev_key',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  COOKIE_EXPIRES_DAYS: Number.parseInt(process.env.COOKIE_EXPIRES_DAYS || '7', 10),
  CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:5173',
  IS_PRODUCTION: process.env.NODE_ENV === 'production',
  RAZORPAY_KEY_ID: (process.env.RAZORPAY_KEY_ID || '').trim(),
  RAZORPAY_KEY_SECRET: (process.env.RAZORPAY_KEY_SECRET || '').trim(),
  RAZORPAY_WEBHOOK_SECRET: (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim(),
  PLATFORM_COMMISSION_PERCENT: Number.parseFloat(process.env.PLATFORM_COMMISSION_PERCENT || '10'),
  PLATFORM_LEGAL_NAME: (process.env.PLATFORM_LEGAL_NAME || 'GYMEZY Technologies Pvt. Ltd.').trim(),
  PLATFORM_GSTIN: (process.env.PLATFORM_GSTIN || '').trim().toUpperCase(),
  PLATFORM_STATE: (process.env.PLATFORM_STATE || 'Tamil Nadu').trim(),
  PLATFORM_SAC_CODE: (process.env.PLATFORM_SAC_CODE || '998599').trim(),
  PLATFORM_CONVENIENCE_FEE_PERCENT: Number.parseFloat(process.env.PLATFORM_CONVENIENCE_FEE_PERCENT || '2'),
  PLATFORM_CONVENIENCE_FEE_MIN_INR: Number.parseFloat(process.env.PLATFORM_CONVENIENCE_FEE_MIN_INR || '0'),
  PLATFORM_CONVENIENCE_FEE_FLAT_INR: Number.parseFloat(process.env.PLATFORM_CONVENIENCE_FEE_FLAT_INR || '0'),
  RESEND_API_KEY: (process.env.RESEND_API_KEY || '').trim(),
  RESEND_FROM_EMAIL: (process.env.RESEND_FROM_EMAIL || 'GYMEZY <no-reply@mail.gymezy.com>').trim(),
};
