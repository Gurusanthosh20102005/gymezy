<!-- covers: middleware/src/models/gym.model.js, middleware/src/models/membership.model.js, middleware/src/controllers/gym.controller.js, middleware/src/controllers/membership.controller.js, middleware/src/controllers/payment.controller.js, web-application/gym-owner/src/owner/components/GymProfileManagement.jsx, web-application/super-admin/src/admin/components/GymDetailsView.jsx, mobile-application/gym-owner/src/pages/tabs/SettingsTab.js, mobile-application/user-react/src/pages/BuyMembershipScreen.js, mobile-application/user-react/src/pages/MembershipDetailsScreen.js -->
# Membership Tiers & Custom Plans Specification

This specification documents how gyms configure, validate, sell, and prorate both **Standard Membership Tiers** (`Monthly`, `Quarterly`, `Half Yearly`, `Annual`) and **Custom Promotional Plans** (such as **8 + 2 Months Free** or **1 + 6 Months Free**) across all GYMEZY platforms.

## Standard Membership Tiers

Defined in [`membership.controller.js`](../middleware/src/controllers/membership.controller.js) and [`gym.model.js`](../middleware/src/models/gym.model.js):

| Plan Tier | Default Duration | Gym `pricingPlans` Key | `customPricingPlans.tierId` |
|---|---|---|---|
| **Monthly** | `30` days (`1` month) | `monthly` | `monthly` |
| **Quarterly** | `90` days (`3` months) | `quarterly` | `quarterly` |
| **Half Yearly** | `180` days (`6` months) | `halfYearly` | `half_yearly` |
| **Annual** | `365` days (`12` months) | `annual` | `annual` |
| **Custom** | `(paidMonths + freeMonths) * 30` days | Stored in `customPricingPlans` | `custom` (`isCustom: true`) |

## Overview & Flow

```mermaid
flowchart LR
    Owner["Gym Owner Web / Mobile"] -->|"Add Plan (paidMonths + freeMonths + price)"| GymAPI["PUT /api/v1/gyms/:id"]
    GymAPI -->|"Preserve extraCustomPlans"| DB[("Gym.customPricingPlans")]
    User["User Mobile: BuyMembershipScreen.js"] -->|"Select Custom Plan (planId)"| Pay["POST /api/v1/payments/create-order"]
    Pay -->|"resolvePlanForPurchase + proportional trainerFee"| RZP["Razorpay Checkout"]
    RZP -->|"Verify & Fulfill"| Mem[("Membership (tier: Custom, durationDays)")]
```

## Data Model

### `Gym.customPricingPlans` ([`gym.model.js`](../middleware/src/models/gym.model.js))

| Field | Type | Description |
|---|---|---|
| `id` | `String` | Unique plan ID (e.g. `plan-custom-...`) |
| `tierId` | `String` | `'custom'` for custom promo plans; standard tiers use `monthly`, `quarterly`, `half_yearly`, `annual` |
| `isCustom` | `Boolean` | `true` for custom promo plans so `buildStandardCustomPricingPlans` preserves them |
| `paidMonths` | `Number` | Paid duration in months (`1–36`) |
| `freeMonths` | `Number` | Bonus free months (`0–24`) |
| `months` | `Number` | `paidMonths + freeMonths` |
| `durationDays` | `Number` | Total validity in days (`(paidMonths + freeMonths) * 30`) |
| `badge` | `String` | Category/promo badge (`Monthly`, `Quarterly`, `Semi-Annual`, `Annual VIP`, or auto-generated `"X Months Free"`) |
| `popular` | `Boolean` | Marks plan as "Most Popular" |

### `Membership` ([`membership.model.js`](../middleware/src/models/membership.model.js))

- `MEMBERSHIP_TIERS` includes `'Custom'`.
- Stores `planId`, `planName`, `paidMonths`, `freeMonths`, and total `durationDays`.

## Pricing, Trainer & Proration Rules

1. **Plan Resolution**: [`resolvePlanForPurchase`](../middleware/src/controllers/membership.controller.js) resolves custom plans by `planId` for both `POST /api/v1/payments/create-order` (`MEMBERSHIP_PURCHASE`) and `POST /api/v1/memberships`.
2. **Proportional Personal Trainer Fee**: [`getTrainerFeeForPlan`](../middleware/src/controllers/membership.controller.js) calculates trainer add-ons for `'Custom'` plans as `trainer.trainerPricing.monthly × paidMonths`.
3. **Proration & Refunds**: `ProrationEngine` prorates mid-term plan switches and cancellations across total validity days (`amountPaid / totalDurationDays`).

## Form Validation & UI Parity

Both **Gym Owner Web** ([`GymProfileManagement.jsx`](../web-application/gym-owner/src/owner/components/GymProfileManagement.jsx)) and **Gym Owner Mobile** ([`SettingsTab.js`](../mobile-application/gym-owner/src/pages/tabs/SettingsTab.js)) enforce identical rules:
- **Plan Name**: `2–60` characters, required, emojis stripped and rejected.
- **Paid Months**: Integer `1–36`; **Free Bonus Months**: Integer `0–24` (auto-computes `Total Validity Duration`).
- **Price (₹)**: Integer `₹1–₹5,00,000`.
- **Category / Badge**: `Monthly`, `Quarterly`, `Semi-Annual`, `Annual VIP`.
- **Short Description** (`<= 200` chars, no emojis), **Included Features** (no emojis), and **Mark as "Most Popular" Plan** toggle.
- Mobile modal wraps content in `KeyboardAvoidingView` with `keyboardShouldPersistTaps="handled"`.

## Verification

- `cd middleware && npm test && node --test tests/*.test.js`
- `cd web-application/gym-owner && npm run build`
- `cd web-application/super-admin && npm run build`
