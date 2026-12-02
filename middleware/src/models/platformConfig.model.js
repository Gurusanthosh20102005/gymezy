import mongoose from 'mongoose';
import { ENV } from '../config/env.js';

const platformConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'DEFAULT',
      unique: true,
      immutable: true,
    },
    platformLegalName: {
      type: String,
      trim: true,
      default: () => ENV.PLATFORM_LEGAL_NAME || 'GYMEZY Technologies Pvt. Ltd.',
    },
    platformGstin: {
      type: String,
      trim: true,
      uppercase: true,
      default: () => ENV.PLATFORM_GSTIN || '',
    },
    platformPan: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    platformState: {
      type: String,
      trim: true,
      default: () => ENV.PLATFORM_STATE || 'Tamil Nadu',
    },
    platformAddress: {
      type: String,
      trim: true,
      default: '',
    },
    platformSacCode: {
      type: String,
      trim: true,
      default: () => ENV.PLATFORM_SAC_CODE || '998599',
    },
    convenienceFeePercent: {
      type: Number,
      default: () => Number(ENV.PLATFORM_CONVENIENCE_FEE_PERCENT ?? 2),
      min: 0,
      max: 25,
    },
    convenienceFeeMinInr: {
      type: Number,
      default: () => Number(ENV.PLATFORM_CONVENIENCE_FEE_MIN_INR ?? 0),
      min: 0,
    },
    convenienceFeeFlatInr: {
      type: Number,
      default: () => Number(ENV.PLATFORM_CONVENIENCE_FEE_FLAT_INR ?? 0),
      min: 0,
    },
    defaultCommissionPercent: {
      type: Number,
      default: () => Number(ENV.PLATFORM_COMMISSION_PERCENT ?? 10),
      min: 0,
      max: 50,
    },
    updatedBy: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

export const PlatformConfig = mongoose.model('PlatformConfig', platformConfigSchema);

export async function getPlatformConfig() {
  let doc = await PlatformConfig.findOne({ key: 'DEFAULT' }).lean();
  if (!doc) {
    const created = await PlatformConfig.create({ key: 'DEFAULT' });
    doc = created.toObject();
  }
  return doc;
}
