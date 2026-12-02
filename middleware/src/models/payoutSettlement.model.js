import mongoose from 'mongoose';

const payoutSettlementSchema = new mongoose.Schema(
  {
    settlementId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    gymId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Gym',
      required: true,
      index: true,
    },
    gymPartnerId: { type: String, trim: true, default: '' },
    gymName: { type: String, trim: true, default: '' },
    financialYear: { type: String, required: true, trim: true, index: true },
    periodMonth: { type: String, required: true, trim: true, index: true }, // e.g. '2026-12'
    supplierGstin: { type: String, trim: true, uppercase: true, default: '' },
    supplierPan: { type: String, trim: true, uppercase: true, default: '' },
    supplierEntityType: {
      type: String,
      enum: ['INDIVIDUAL', 'HUF', 'COMPANY', 'PARTNERSHIP', 'UNKNOWN'],
      default: 'UNKNOWN',
    },
    transactionCount: { type: Number, default: 0 },
    grossBookingPaise: { type: Number, default: 0 },
    cancellationsRefundsPaise: { type: Number, default: 0 },
    netBookingGrossPaise: { type: Number, default: 0 },
    netMonthlyTaxableValuePaise: { type: Number, default: 0 },
    supplierGstCollectedPaise: { type: Number, default: 0 },
    platformConvenienceFeePaise: { type: Number, default: 0 },
    platformCommissionRatePercent: { type: Number, default: 10 },
    platformCommissionPaise: { type: Number, default: 0 },
    commissionGstPaise: { type: Number, default: 0 }, // 18% GST on commission
    b2bCommissionInvoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      default: null,
    },
    gstTcsRatePercent: { type: Number, default: 0 }, // 0.5% if GSTIN present else 0%
    gstTcsPaise: { type: Number, default: 0 },
    tdsRatePercent: { type: Number, default: 0 }, // 0.1% if PAN valid, 5% if missing, 0% if Ind/HUF <= 5L
    tdsPaise: { type: Number, default: 0 },
    cumulativeFyGrossPaise: { type: Number, default: 0 },
    tdsExemptionApplied: { type: Boolean, default: false },
    netPayableToPartnerPaise: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['DRAFT', 'SETTLED'],
      default: 'DRAFT',
      index: true,
    },
    settledAt: { type: Date, default: null },
    settledBy: { type: String, trim: true, default: '' },
    transactionIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'PaymentTransaction' }],
  },
  { timestamps: true }
);

payoutSettlementSchema.index({ gymId: 1, periodMonth: 1 }, { unique: true });

export const PayoutSettlement = mongoose.model('PayoutSettlement', payoutSettlementSchema);
