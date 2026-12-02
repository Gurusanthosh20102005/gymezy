import mongoose from 'mongoose';

const invoiceLineItemSchema = new mongoose.Schema(
  {
    description: { type: String, required: true, trim: true },
    sacCode: { type: String, trim: true, default: '999723' },
    quantity: { type: Number, default: 1, min: 1 },
    taxableValuePaise: { type: Number, required: true },
    gstRatePercent: { type: Number, required: true, default: 0 },
    cgstPaise: { type: Number, default: 0 },
    sgstPaise: { type: Number, default: 0 },
    igstPaise: { type: Number, default: 0 },
    totalAmountPaise: { type: Number, required: true },
  },
  { _id: false }
);

const invoiceSchema = new mongoose.Schema(
  {
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    documentType: {
      type: String,
      enum: [
        'TAX_INVOICE',
        'BILL_OF_SUPPLY',
        'CREDIT_NOTE',
        'PLATFORM_TAX_INVOICE',
        'B2B_COMMISSION_INVOICE',
      ],
      required: true,
      index: true,
    },
    issuerType: {
      type: String,
      enum: ['SUPPLIER', 'PLATFORM'],
      required: true,
    },
    financialYear: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    gymId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Gym',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    paymentTransactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PaymentTransaction',
      default: null,
      index: true,
    },
    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
      index: true,
    },
    referenceModel: {
      type: String,
      enum: ['Membership', 'Booking', 'MembershipSwitchRequest', 'PayoutSettlement', ''],
      default: '',
    },
    originalInvoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      default: null,
      index: true,
    },
    originalInvoiceNumber: {
      type: String,
      trim: true,
      default: '',
    },
    supplierLegalName: { type: String, trim: true, default: '' },
    supplierGstin: { type: String, trim: true, uppercase: true, default: '' },
    supplierState: { type: String, trim: true, default: '' },
    platformLegalName: { type: String, trim: true, default: '' },
    platformGstin: { type: String, trim: true, uppercase: true, default: '' },
    placeOfSupplyState: { type: String, trim: true, default: '' },
    sacCode: { type: String, trim: true, default: '999723' },
    isItcEligible: { type: Boolean, default: false },
    gstRatePercent: { type: Number, required: true, default: 0 },
    taxableValuePaise: { type: Number, required: true, default: 0 },
    cgstPaise: { type: Number, default: 0 },
    sgstPaise: { type: Number, default: 0 },
    igstPaise: { type: Number, default: 0 },
    totalTaxPaise: { type: Number, default: 0 },
    grossAmountPaise: { type: Number, required: true, default: 0 },
    lineItems: { type: [invoiceLineItemSchema], default: [] },
    reason: { type: String, trim: true, default: '' },
    issuedAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

export const Invoice = mongoose.model('Invoice', invoiceSchema);
