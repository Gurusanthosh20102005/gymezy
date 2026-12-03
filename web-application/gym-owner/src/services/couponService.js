import { apiClient } from './apiClient';

export const couponService = {
  getGymCoupons: async (gymId) => {
    const res = await apiClient.get(`/coupons/gym/${gymId}`);
    return res.data?.data?.coupons || [];
  },

  createCoupon: async (payload) => {
    const res = await apiClient.post('/coupons', payload);
    return res.data?.data?.coupon;
  },

  toggleCouponStatus: async (couponId) => {
    const res = await apiClient.patch(`/coupons/${couponId}/toggle`);
    return res.data?.data?.coupon;
  },

  deleteCoupon: async (couponId) => {
    const res = await apiClient.delete(`/coupons/${couponId}`);
    return res.data?.data;
  },
};

export default couponService;
