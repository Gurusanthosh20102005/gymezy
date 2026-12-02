import { apiClient } from './apiClient';

/**
 * Gym Owner Transactions & Payments Service (SSOT)
 * Fetches transactions and collections metrics strictly for this gym alone.
 */
export const transactionService = {
  /**
   * Fetch paginated transactions and financial stats for a gym
   * @param {string} gymId - The target gym ID or 'me'
   * @param {Object} params - { page, limit, search, paymentMode, status }
   */
  getGymTransactions: async (gymId, params = {}) => {
    const target = gymId || 'me';
    const response = await apiClient.get(`/gyms/${target}/transactions`, { params });
    return response.data?.data || response.data;
  },

  /**
   * Fetch GST invoices (Supplier Tax Invoice / Bill of Supply, Platform Convenience Fee Invoice, Credit Notes)
   * linked to a transaction, booking, or membership reference ID.
   */
  getInvoicesByReference: async (referenceId) => {
    if (!referenceId) return [];
    const response = await apiClient.get(`/payments/invoices/${referenceId}`);
    return response.data?.data?.invoices || response.data?.invoices || [];
  },
};

export default transactionService;

