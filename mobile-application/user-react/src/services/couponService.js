import { apiService } from './apiService';

export const couponService = {
  async getPublicGymCoupons(gymId, targetType = 'ALL') {
    if (!gymId) return [];
    const res = await apiService.get(`/coupons/public/${gymId}?targetType=${encodeURIComponent(targetType)}`);
    return res?.data?.coupons || res?.coupons || [];
  },

  async validateCoupon({ code, gymId, targetType = 'ALL', baseAmount = 0, bannerId = null, planId = '' }) {
    const res = await apiService.post('/coupons/validate', {
      code,
      gymId,
      targetType,
      baseAmount,
      bannerId,
      planId,
    });
    return res?.data || res;
  },
};

export default couponService;
