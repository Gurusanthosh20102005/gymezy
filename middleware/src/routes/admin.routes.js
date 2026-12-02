import { Router } from 'express';
import {
  getDashboardStats,
  getAdminCustomers,
  getAdminCustomerDetails,
  createAdminCustomer,
  updateAdminCustomer,
  toggleCustomerStatus,
  getAdminBookings,
  getAdminTransactions,
  getAdminCustomerReports,
  getAdminPartnerSubscriptions,
  updateAdminPartnerSubscription,
  createGymRazorpayAccount,
  getRazorpayPayments,
  executeSettlementTransfer,
  getPlatformConfigController,
  updatePlatformConfigController,
  listPayoutSettlements,
  generatePayoutSettlement,
} from '../controllers/admin.controller.js';
import { getAdminGymsFleet, getGymOptions } from '../controllers/gym.controller.js';
import {
  getAdminSwitchRequests,
  superAdminActionReviewSwitchRequest,
  getAdminAllGymMemberships,
  getAdminMembershipDetails,
} from '../controllers/membership.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorizeRoles } from '../middlewares/role.middleware.js';
import { USER_ROLES } from '../models/user.model.js';

const router = Router();

// Protect all admin routes: Require authenticated SUPER_ADMIN
router.use(authenticate, authorizeRoles(USER_ROLES.SUPER_ADMIN));

// Executive Command Center Dashboard Stats
router.get('/dashboard-stats', getDashboardStats);

// Customers & Users Fleet with Server-Side Pagination
router.get('/customers', getAdminCustomers);
router.get('/customers/:id', getAdminCustomerDetails);
router.post('/customers', createAdminCustomer);
router.put('/customers/:id', updateAdminCustomer);
router.patch('/customers/:id/status', toggleCustomerStatus);

// Lightweight Gym Options / Dropdown with Infinite Scroll & Search (must be before /gyms or distinct)
router.get('/gyms/options', getGymOptions);

// Super Admin Gyms Fleet
router.get('/gyms', getAdminGymsFleet);

// All Gym Bookings & Group Classes Fleet (Super Admin)
router.get('/bookings', getAdminBookings);

// All Financial Transactions & Payments Fleet (Super Admin)
router.get('/transactions', getAdminTransactions);
router.get('/payments', getAdminTransactions);
router.get('/razorpay-payments', getRazorpayPayments);
router.post('/gyms/:id/razorpay-account', createGymRazorpayAccount);
router.post('/settlements/:transactionId/transfer', executeSettlementTransfer);

// Platform GST & Convenience Fee Configuration
router.get('/platform-config', getPlatformConfigController);
router.put('/platform-config', updatePlatformConfigController);

// ECO Partner Payout Settlements (GST TCS 0.5% + TDS 0.1%/5% + B2B Commission Invoice)
router.get('/payout-settlements', listPayoutSettlements);
router.post('/payout-settlements/generate', generatePayoutSettlement);

// All Gym Memberships Fleet (Super Admin)
router.get('/memberships', getAdminAllGymMemberships);
router.get('/memberships/:id', getAdminMembershipDetails);

// Partner Gym SaaS Subscriptions & Plan Governance Fleet
router.get('/subscriptions', getAdminPartnerSubscriptions);
router.patch('/subscriptions/:id', updateAdminPartnerSubscription);

// Membership Plan Switch Governance Inbox
router.get('/membership-switch-requests', getAdminSwitchRequests);

// Reports & Analytics Fleet (Super Admin)
router.get('/reports/customers', getAdminCustomerReports);

// Super Admin Final Approval / Rejection & Execution
router.patch('/membership-switch-requests/:requestId/admin-action', superAdminActionReviewSwitchRequest);

export default router;

