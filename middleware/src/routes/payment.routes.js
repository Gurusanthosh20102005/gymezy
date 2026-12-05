import { Router } from 'express';
import {
  createPaymentOrder,
  verifyPaymentAndFulfill,
  handleRazorpayWebhook,
  getInvoicesByReference,
  listInvoices,
  getCheckoutFeeConfig,
} from '../controllers/payment.controller.js';
import { optionalAuthenticate } from '../middlewares/auth.middleware.js';

const router = Router();

router.post('/create-order', optionalAuthenticate, createPaymentOrder);
router.post('/verify', optionalAuthenticate, verifyPaymentAndFulfill);
router.post('/webhook', handleRazorpayWebhook);
router.get('/checkout-fee-config', getCheckoutFeeConfig);
router.get('/invoices', optionalAuthenticate, listInvoices);
router.get('/invoices/:referenceId', optionalAuthenticate, getInvoicesByReference);

export default router;
