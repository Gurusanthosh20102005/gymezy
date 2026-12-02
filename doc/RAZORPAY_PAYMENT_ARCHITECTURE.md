<!-- covers: middleware/src/services/razorpay.service.js, middleware/src/services/gstInvoice.service.js, middleware/src/services/payoutSettlement.service.js, middleware/src/services/proration.service.js, middleware/src/routes/payment.routes.js, middleware/src/controllers/payment.controller.js, middleware/src/controllers/booking.controller.js, middleware/src/controllers/membership.controller.js, middleware/src/controllers/admin.controller.js, middleware/src/models/paymentTransaction.model.js, middleware/src/models/platformConfig.model.js, middleware/src/models/invoice.model.js, middleware/src/models/payoutSettlement.model.js, middleware/src/config/env.js, middleware/src/routes/admin.routes.js, middleware/src/routes/index.js, mobile-application/user-react/src/services/paymentService.js, web-application/super-admin/src/admin/TransactionsManagement.jsx, web-application/gym-owner/src/owner/components/TransactionsManagement.jsx, web-application/gym-owner/src/services/transactionService.js, mobile-application/gym-owner/src/pages/TransactionsScreen.js -->

# Razorpay Payment, Indian GST Two-Invoice & ECO Settlement Architecture

This document describes GYMEZY's enterprise Razorpay payment gateway, **Indian GST Two-Invoice billing**, **Credit Note / Refund reconciliation**, and **E-Commerce Operator (ECO) Partner Payout Settlement** architecture across the Express middleware API, Super Admin portal, Gym Owner web/mobile apps, and User Mobile App (`mobile-application/user-react`).

> [!IMPORTANT]
> **No Wallet Concept & Walk-in Isolation**:
> - `WALLET_TOPUP` and wallet-balance payments/credits have been removed. All online (`APP`) cancellations and plan downgrades refund directly to the customer's original bank/UPI/card method via Razorpay upon Gym Owner approval.
> - `WALK_IN` bookings and memberships are settled at the gym counter without Razorpay or Gymezy platform fee dependency.

## Key Components

| Component | Path | Responsibility |
|---|---|---|
| Environment Config | [`middleware/src/config/env.js`](../middleware/src/config/env.js) | Loads Razorpay keys and fallback defaults (`PLATFORM_LEGAL_NAME`, `PLATFORM_GSTIN`, `PLATFORM_STATE`, `PLATFORM_SAC_CODE`, `PLATFORM_CONVENIENCE_FEE_*`) |
| Platform Config Model | [`middleware/src/models/platformConfig.model.js`](../middleware/src/models/platformConfig.model.js) | Singleton (`key: 'DEFAULT'`) storing Super Admin-editable Platform GSTIN, Legal Name, State, SAC, and Convenience Fee settings (`getPlatformConfig()`) |
| GST & Two-Invoice Service | [`middleware/src/services/gstInvoice.service.js`](../middleware/src/services/gstInvoice.service.js) | Pure GST split calculator (`calculateCheckoutTaxSplit`), Credit Note math (`calculateCreditNoteBreakdown`), GSTIN/PAN validation, and `Invoice` persistence (`issueTwoInvoicesForTransaction`, `issueCreditNote`) |
| Invoice Ledger Model | [`middleware/src/models/invoice.model.js`](../middleware/src/models/invoice.model.js) | Stores `TAX_INVOICE`, `BILL_OF_SUPPLY`, `CREDIT_NOTE`, `PLATFORM_TAX_INVOICE`, and `B2B_COMMISSION_INVOICE` documents |
| ECO Payout Settlement Service & Model | [`middleware/src/services/payoutSettlement.service.js`](../middleware/src/services/payoutSettlement.service.js), [`middleware/src/models/payoutSettlement.model.js`](../middleware/src/models/payoutSettlement.model.js) | Computes monthly partner settlements (`gymId` + `periodMonth`), B2B Commission Invoice + 18% GST, 0.5% GST TCS (Sec 52), and 0.1%/5% Income-Tax TDS (Sec 194-O with ₹5L Ind/HUF exemption) |
| Razorpay Service | [`middleware/src/services/razorpay.service.js`](../middleware/src/services/razorpay.service.js) | SDK client singleton, order creation, timing-safe HMAC checkout/webhook verification, automated refunds, Route linked accounts & transfers |
| Payment Ledger Model | [`middleware/src/models/paymentTransaction.model.js`](../middleware/src/models/paymentTransaction.model.js) | Tracks `orderId`, `paymentId`, `idempotencyKey`, `flowType`, `amountPaise`, `taxBreakdown`, `supplierInvoiceId`, `platformInvoiceId`, `creditNoteIds`, `status`, `refunds[]`, `routeTransfer`, and `draftPayload` |
| Payment Controller & Routes | [`middleware/src/controllers/payment.controller.js`](../middleware/src/controllers/payment.controller.js), [`middleware/src/routes/payment.routes.js`](../middleware/src/routes/payment.routes.js) | Mounted at `/api/v1/payments` via [`middleware/src/routes/index.js`](../middleware/src/routes/index.js) |
| Proration & Cancellation Controllers | [`middleware/src/services/proration.service.js`](../middleware/src/services/proration.service.js), [`middleware/src/controllers/booking.controller.js`](../middleware/src/controllers/booking.controller.js), [`middleware/src/controllers/membership.controller.js`](../middleware/src/controllers/membership.controller.js) | Issues GST Credit Notes on cancellations/downgrades and Credit Note + fresh Supplier Invoice on plan upgrades, triggering Razorpay refunds for `APP` records |
| Super Admin Governance & UI | [`middleware/src/controllers/admin.controller.js`](../middleware/src/controllers/admin.controller.js), [`middleware/src/routes/admin.routes.js`](../middleware/src/routes/admin.routes.js), [`TransactionsManagement.jsx`](../web-application/super-admin/src/admin/TransactionsManagement.jsx) | Platform GST & Convenience Fee Config modal, ECO Monthly Settlement generator, and Route transfers |
| Gym Owner Receipt & Filters | [`TransactionsManagement.jsx`](../web-application/gym-owner/src/owner/components/TransactionsManagement.jsx), [`transactionService.js`](../web-application/gym-owner/src/services/transactionService.js), [`TransactionsScreen.js`](../mobile-application/gym-owner/src/pages/TransactionsScreen.js) | Fetches `/payments/invoices/:referenceId` to render Two-Invoice GST & Credit Note breakdown in Receipt Modal; Wallet filter removed |

## Two-Invoice Indian GST Architecture

Gym/trainer charges and platform convenience fees are **never merged onto the same tax invoice**:

1. **Supplier Invoice (`SAC 999723`, No ITC)**:
   - **GST-Registered Gym** (`gym.gstNumber` matches GSTIN regex): `TAX_INVOICE` with **5% GST** (`2.5% CGST + 2.5% SGST`, Place of Supply = gym's `state`), back-calculated from GST-inclusive price (`taxable = Math.round(gross / 1.05)`).
   - **Unregistered Gym**: `BILL_OF_SUPPLY` with **0% GST**.
2. **Platform Convenience Fee Invoice (`SAC 998599`, ITC Eligible)**:
   - `PLATFORM_TAX_INVOICE` issued under Platform GSTIN (`PlatformConfig.platformGstin`) at **18% GST** on the configurable convenience fee (`convenienceFeePercent`, `convenienceFeeMinInr`, `convenienceFeeFlatInr`).
   - Intra-state (gym state == `platformState`): `9% CGST + 9% SGST`; Inter-state: `18% IGST`.

## Cancellations, Downgrades & Upgrades

- **Cancellations & Downgrades (`APP`)**: Issue a `CREDIT_NOTE` referencing the original Supplier `Invoice` to reverse GST on the refunded/unused portion. Any retained gym cancellation fee retains 5% GST (`fee / 1.05`) if the gym is GST-registered. Refunds go directly to the customer's bank/UPI via Razorpay.
- **Plan Upgrades (`APP`)**: Issue a `CREDIT_NOTE` for the unused portion of the old plan paired with a fresh Supplier `TAX_INVOICE` / `BILL_OF_SUPPLY` for the new plan.

## ECO Partner Payout Settlements

Monthly settlements (`PayoutSettlement`, unique on `gymId + periodMonth`) compute:
- **B2B Commission Tax Invoice (`B2B_COMMISSION_INVOICE`)**: Platform commission on net monthly taxable value + **18% GST**.
- **0.5% GST TCS (Section 52)**: Deducted on net monthly taxable value (`bookings - cancellations/refunds`) for GST-registered suppliers only (`0%` for unregistered).
- **Income-Tax TDS (Section 194-O)**: **0.1%** on gross booking value (**5%** if valid PAN is missing; **0%** up to ₹5,00,000 cumulative FY gross for Individual/HUF suppliers identified by 4th PAN char `P`/`H`, applying `0.1%` on the excess once crossed).

## API Endpoints

### Public / Authenticated Payment Endpoints (`/api/v1/payments`)
- `POST /api/v1/payments/create-order`: Computes server-authoritative `amountPaise` + `taxBreakdown` (Supplier + Platform Convenience Fee) for `MEMBERSHIP_PURCHASE`, `MEMBERSHIP_EXTEND`, `PLAN_SWITCH_UPGRADE`, or `BOOKING_PASS` with optional `idempotencyKey`.
- `POST /api/v1/payments/verify`: Verifies Razorpay signature (`crypto.timingSafeEqual`), ownership, and Razorpay `payments.fetch` status/amount/order match, then idempotently fulfills the domain record (`extendWalkInMembership` for `MEMBERSHIP_EXTEND`) and issues both GST invoices.
- `POST /api/v1/payments/webhook`: Verifies `x-razorpay-signature` against raw body and reconciles `payment.captured`, `payment.failed`, `refund.processed`, and `refund.failed` (syncing both `Booking` & `Membership` and recalculating `PaymentTransaction.status`).
- `GET /api/v1/payments/invoices`: Lists GST invoices scoped to the caller.
- `GET /api/v1/payments/invoices/:referenceId`: Returns all `Invoice` documents (Supplier, Platform, Credit Notes) linked to a transaction, booking, or membership ID.

### Super Admin Governance Endpoints (`/api/v1/admin`)
- `GET /api/v1/admin/platform-config` & `PUT /api/v1/admin/platform-config`: Read/update `PlatformConfig` (Platform Legal Name, GSTIN, State, SAC Code, Convenience Fee %, Min/Flat INR, Default Commission %).
- `GET /api/v1/admin/payout-settlements` & `POST /api/v1/admin/payout-settlements/generate`: List and generate monthly ECO partner payout settlements with B2B Commission Invoice, 0.5% GST TCS, and Sec 194-O TDS.
- `GET /api/v1/admin/razorpay-payments`, `POST /api/v1/admin/gyms/:id/razorpay-account`, `POST /api/v1/admin/settlements/:transactionId/transfer`: Razorpay Route linked-account & transfer governance.
