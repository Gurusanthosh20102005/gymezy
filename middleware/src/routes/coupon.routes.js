import { Router } from 'express';
import {
  createCoupon,
  getOwnerGymCoupons,
  toggleCouponStatus,
  deleteCoupon,
  getPublicGymCoupons,
  validateCouponForCheckout,
} from '../controllers/coupon.controller.js';
import { authenticate, optionalAuthenticate } from '../middlewares/auth.middleware.js';
import { authorizeRoles } from '../middlewares/role.middleware.js';
import { USER_ROLES } from '../models/user.model.js';

const router = Router();

// User checkout endpoints (strictly scoped to gymId)
router.get('/public/:gymId', optionalAuthenticate, getPublicGymCoupons);
router.post('/validate', authenticate, validateCouponForCheckout);

// Gym Owner & Super Admin coupon management endpoints
router.post(
  '/',
  authenticate,
  authorizeRoles(USER_ROLES.GYM_OWNER, USER_ROLES.SUPER_ADMIN),
  createCoupon
);
router.get(
  '/gym/:gymId',
  authenticate,
  authorizeRoles(USER_ROLES.GYM_OWNER, USER_ROLES.SUPER_ADMIN),
  getOwnerGymCoupons
);
router.patch(
  '/:id/toggle',
  authenticate,
  authorizeRoles(USER_ROLES.GYM_OWNER, USER_ROLES.SUPER_ADMIN),
  toggleCouponStatus
);
router.delete(
  '/:id',
  authenticate,
  authorizeRoles(USER_ROLES.GYM_OWNER, USER_ROLES.SUPER_ADMIN),
  deleteCoupon
);

export default router;
