# Gym Coupon Generation & Checkout Redemption — Implementation Plan

## Goal Description
Enable gym owners (on both **Web Portal** and **Mobile App**) to generate and manage promotional coupons via a **Coupon Generation Modal**, and allow gym users (on **User Mobile App**) to discover public coupons or enter/apply a coupon code at checkout (**Session / Group Class** and **Membership**).

Key guarantees:
1. **Strict Gym Isolation**: Coupons created by Gym A are bound to Gym A's `gymId` and **never** validate or apply on Gym B.
2. **Real-Time & Authoritative Numbers**: All discount math, eligibility checks, usage limits, and Razorpay order amounts are computed authoritatively on the backend (`middleware`), with atomic redemption tracking.
3. **No Banner Offer Stacking**: When a Banner Offer discount (`bannerId`) is already active at checkout, coupon entry is disabled in the UI and rejected by the backend.
4. **Single Source of Truth & Professional UI**: Shared enums/rules/messages on the backend, token-driven Ant Design UI on Owner Web, and `useTheme()`-driven native UI on Owner Mobile & User Mobile.

---

## Agreed Design Decisions
1. **Banner Offer vs. Coupon Stacking**: Disable coupon input when a banner offer is already active (and enforce on the backend).
2. **Owner Surfaces**: Implement the **Coupon Generation Modal** + coupon list in **both** Gym Owner Web Portal (`web-application/gym-owner`) and Gym Owner Mobile App (`mobile-application/gym-owner`).
3. **User Discovery**: Support typing/pasting a coupon code **and** browsing an **Available Coupons** list for that gym at checkout, controlled by a **Public / Private** visibility toggle when the owner creates a coupon.

---

## Architecture & End-to-End Flow

```mermaid
sequenceDiagram
    participant Owner as Gym Owner (Web / Mobile)
    participant API as Backend (middleware)
    participant DB as MongoDB (Coupon & CouponRedemption)
    participant User as User App Checkout

    Owner->>API: POST /api/v1/coupons (gymId from owner's gym, code, rules)
    API->>DB: Save Coupon (unique { gymId, code })
    API-->>Owner: 201 Created

    User->>API: GET /api/v1/coupons/public/:gymId?targetType=...
    API-->>User: Public active coupons for this gym only

    User->>API: POST /api/v1/coupons/validate { code, gymId, targetType, baseAmount, bannerId }
    API->>DB: Lookup Coupon by { gymId, code }
    API-->>User: { valid, discountAmount, finalAmount, message }

    User->>API: POST /api/v1/payments/razorpay/create-order { flowType, payload: { ..., couponCode } }
    API->>API: Re-validate Coupon + computeAuthoritativeAmountPaise()
    API-->>User: Razorpay Order (net paise)

    User->>API: POST /api/v1/payments/razorpay/verify
    API->>DB: Atomic increment usedCount + insert CouponRedemption + create Booking/Membership
    API-->>User: Confirmed Booking / Membership with discountAmount & couponCode
```

---

## Architecture & File Map

### 1. Backend (`middleware/src`)
- **`middleware/src/models/coupon.model.js`**:
  - `Coupon` schema with `gymId`, `code` (uppercase, 3–24 chars), `title`, `discountType` (`PERCENT` | `FLAT`), `discountValue`, `maxDiscountAmount`, `minOrderAmount`, `applicableTo` (`ALL` | `MEMBERSHIP` | `GYM_SESSION` | `GROUP_CLASS`), `visibility` (`PUBLIC` | `PRIVATE`), `validFrom`, `validUntil`, `usageLimit`, `perUserLimit`, `usedCount`, `isActive`, `createdBy`.
  - Unique compound index `{ gymId: 1, code: 1 }` so each gym has isolated coupon codes.
  - `CouponRedemption` schema (`couponId`, `gymId`, `userId`, `orderType`, `referenceId`, `code`, `discountAmount`, `redeemedAt`).
- **`middleware/src/services/coupon.service.js`**:
  - Single Source of Truth for coupon constants, `generateCouponCode`, `computeCouponDiscountAmount`, `validateAndComputeCoupon` (strict `gymId` lookup + banner non-stacking + cap/floor math), and `redeemCouponAtomically`.
- **`middleware/src/controllers/coupon.controller.js`** & **`middleware/src/routes/coupon.routes.js`** (mounted at `/api/v1/coupons`):
  - Owner: `POST /`, `GET /gym/:gymId`, `PATCH /:id/toggle`, `DELETE /:id` (ownership verified against `gymId`).
  - User: `GET /public/:gymId`, `POST /validate`.
- **Checkout & Razorpay Integration**:
  - `middleware/src/controllers/payment.controller.js` (`computeAuthoritativeAmountPaise`), `booking.controller.js`, `membership.controller.js`, `booking.model.js`, `membership.model.js`.

### 2. Gym Owner Web Portal (`web-application/gym-owner`)
- `web-application/gym-owner/src/services/couponService.js`
- `web-application/gym-owner/src/owner/components/CouponGeneratorModal.jsx`
- `web-application/gym-owner/src/owner/components/CouponsManagement.jsx`
- Wired at `/owner/coupons` in `App.jsx` and `AppSidebar.jsx`.

### 3. Gym Owner Mobile App (`mobile-application/gym-owner`)
- `mobile-application/gym-owner/src/services/couponService.js`
- `mobile-application/gym-owner/src/widgets/GenerateCouponModal.js`
- Entry point in `mobile-application/gym-owner/src/pages/tabs/SettingsTab.js` (**Coupons & Promo Codes**).

### 4. User Mobile App (`mobile-application/user-react`)
- `mobile-application/user-react/src/services/couponService.js`
- `mobile-application/user-react/src/widgets/ApplyCouponCard.js`
- Integrated into `PaymentSummaryScreen.js` (Session & Group Class checkout) and `BuyMembershipScreen.js` (Membership checkout).
