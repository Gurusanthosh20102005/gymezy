import { apiService } from './apiService';

export const couponService = {
  async getGymCoupons(gymId) {
    const res = await apiService.get(`/coupons/gym/${gymId}`);
    return res?.data?.coupons || res?.coupons || [];
  },

  async createCoupon(payload) {
    const res = await apiService.post('/coupons', payload);
    return res?.data?.coupon || res?.coupon;
  },

  async toggleCouponStatus(couponId) {
    const res = await apiService.patch(`/coupons/${couponId}/toggle`, {});
    return res?.data?.coupon || res?.coupon;
  },

  async deleteCoupon(couponId) {
    return apiService.delete(`/coupons/${couponId}`);
  },
};

export default couponService;
