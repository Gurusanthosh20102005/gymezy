<!-- covers: middleware/src/models/banner.model.js, middleware/src/services/bannerOffer.service.js, middleware/src/controllers/banner.controller.js, web-application/super-admin/src/admin/BannerManagement.jsx, mobile-application/user-react/src/pages/HomeScreen.js, mobile-application/user-react/src/pages/BuyMembershipScreen.js, mobile-application/user-react/src/pages/BookingSessionScreen.js -->
# Promotional Banner Offers Specification

This specification defines how Super Admins tag promotional discounts on gym banners and how those offers are validated and applied across User Mobile and Razorpay checkout.

## Overview & Flow

```mermaid
flowchart LR
    SA["Super Admin: BannerManagement.jsx"] -->|"Tag Offer (Target Plan/Pass + % or ₹)"| API["POST/PUT /api/v1/banners"]
    API -->|"Persist offer subdocument"| DB[("Banner Collection")]
    Home["User Mobile: HomeScreen.js"] -->|"Tap Banner -> attach bannerOffer"| Details["GymDetailsScreen.js"]
    Details -->|"Buy Membership"| BuyMem["BuyMembershipScreen.js"]
    Details -->|"Book Session / Group Class"| BookSess["BookingSessionScreen.js"]
    BuyMem -->|"bannerId + MEMBERSHIP_PURCHASE"| Pay["Payment Controller + bannerOffer.service.js"]
    BookSess -->|"bannerId + BOOKING_PASS"| Pay
```

## Banner Offer Data Model

Defined in [`middleware/src/models/banner.model.js`](../middleware/src/models/banner.model.js):

| Field | Type | Values / Rules |
|---|---|---|
| `offer.enabled` | `Boolean` | `false` by default; enables discount calculation when `true` |
| `offer.targetTier` | `String` | `ALL`, `Monthly`, `Quarterly`, `Half Yearly`, `Annual`, `Custom`, `SINGLE_SESSION`, `GROUP_CLASS` |
| `offer.targetPlanId` | `String` | Optional custom plan ID when `targetTier` is `Custom` |
| `offer.discountType` | `String` | `PERCENT` (1–95%) or `FLAT` (₹) |
| `offer.discountValue` | `Number` | Positive numeric discount value (`> 0`) |

## Discount Rules (`bannerOffer.service.js`)

Authoritative calculation in [`computeBannerDiscount`](../middleware/src/services/bannerOffer.service.js):

1. **Eligibility**: Requires `banner.isActive === true`, `banner.offer.enabled === true`, unexpired `validUntil`, and matching `gymId`.
2. **Target Match**: Applies when `targetTier === 'ALL'` or `targetTier` matches the selected membership tier (`Monthly`, `Quarterly`, `Half Yearly`, `Annual`, `Custom`) or booking type (`SINGLE_SESSION`, `GROUP_CLASS`).
3. **Base-Price Scope**: Discounts apply **only to the membership base price, single-session subtotal, or group-class cost**. Personal Trainer add-on fees are not discounted.
4. **Checkout Integration**:
   - [`payment.controller.js`](../middleware/src/controllers/payment.controller.js): Re-computes the discounted amount server-side for `MEMBERSHIP_PURCHASE` and `BOOKING_PASS` when `bannerId` is supplied.
   - [`membership.controller.js`](../middleware/src/controllers/membership.controller.js) & [`booking.controller.js`](../middleware/src/controllers/booking.controller.js): Record `discountAmount` / `bannerId` on fulfilled records.

## Platform Interfaces

- **Super Admin Web** ([`BannerManagement.jsx`](../web-application/super-admin/src/admin/BannerManagement.jsx)): Toggle **Tag Plan / Session / Group Class Offer**, choose Target Plan/Pass, Discount Type (`%` / `₹`), and Discount Value.
- **User Mobile** ([`HomeScreen.js`](../mobile-application/user-react/src/pages/HomeScreen.js), [`GymDetailsScreen.js`](../mobile-application/user-react/src/pages/GymDetailsScreen.js), [`BuyMembershipScreen.js`](../mobile-application/user-react/src/pages/BuyMembershipScreen.js), [`BookingSessionScreen.js`](../mobile-application/user-react/src/pages/BookingSessionScreen.js), [`PaymentSummaryScreen.js`](../mobile-application/user-react/src/pages/PaymentSummaryScreen.js)):
  - Tapping a banner passes `bannerOffer` into `GymDetailsScreen`, which forwards it to `BuyMembershipScreen` and `BookingSessionScreen` (auto-selecting the targeted membership plan).
  - Direct gym visitors (from Search, Nearby Gyms, or Bookmarks without tapping a banner) also automatically receive the gym's `activeBannerOffer` returned by `GET /api/v1/gyms/:id`, displaying the red scalloped `OfferBadge` and applying the same discount at checkout.

## Verification

- Unit tests: `cd middleware && node --test tests/banner_offer.test.js`
- Super Admin build: `cd web-application/super-admin && npm run build`
