/**
 * Normalize gym pricing plans from gym.pricingPlans (object or array) and gym.customPricingPlans
 * into a consistent list of membership plans for enrollment and extension flows.
 */

const STANDARD_TIER_IDS = new Set(['monthly', 'quarterly', 'half_yearly', 'halfYearly', 'annual']);

const resolveTierIdFromPlan = (plan) => {
  if (!plan) return null;
  const isExplicitCustom = Boolean(plan.isCustom) || String(plan.tierId || '').toLowerCase() === 'custom';
  if (isExplicitCustom) return null;
  if (plan.tierId) return plan.tierId;

  const badge = String(plan.badge || plan.tier || plan.name || '').toLowerCase();
  const duration = String(plan.duration || '').toLowerCase();
  if (badge.includes('annual') || badge.includes('year') || duration.includes('365') || duration.includes('12')) {
    return 'annual';
  }
  if (badge.includes('half') || duration.includes('180') || duration.includes('6')) {
    return 'half_yearly';
  }
  if (badge.includes('quarter') || duration.includes('90') || duration.includes('3')) {
    return 'quarterly';
  }
  if (badge.includes('month') || duration.includes('30')) {
    return 'monthly';
  }
  return null;
};

export const getGymMembershipPlans = (gym) => {
  const flat =
    gym?.pricingPlans && typeof gym.pricingPlans === 'object' && !Array.isArray(gym.pricingPlans)
      ? gym.pricingPlans
      : {};
  const customPlans = Array.isArray(gym?.customPricingPlans)
    ? gym.customPricingPlans
    : Array.isArray(gym?.pricingPlans)
      ? gym.pricingPlans
      : [];

  const planMap = {};
  const extraCustomPlans = [];

  customPlans.forEach((plan, idx) => {
    if (!plan) return;
    const tId = resolveTierIdFromPlan(plan);
    if (tId && STANDARD_TIER_IDS.has(tId)) {
      planMap[tId] = plan;
      return;
    }

    const paidM = Math.max(1, Number(plan.paidMonths || plan.months || 1));
    const freeM = Math.max(0, Number(plan.freeMonths || 0));
    const totalM = paidM + freeM;
    const dDays = Math.max(1, Number(plan.durationDays) || parseInt(plan.duration, 10) || totalM * 30);
    const price = Number(plan.offerPrice ?? plan.price ?? plan.basePrice ?? 0);

    extraCustomPlans.push({
      id: plan._id || plan.id || `custom-${idx}`,
      key: plan._id || plan.id || `custom-${idx}`,
      tier: 'Custom',
      tierId: 'custom',
      isCustom: true,
      name: plan.name || `Custom Plan ${idx + 1}`,
      duration: plan.duration || `${dDays} Days`,
      durationDays: dDays,
      days: dDays,
      price,
      popular: Boolean(plan.isPopular || plan.popular),
      features: Array.isArray(plan.features) && plan.features.length > 0
        ? plan.features
        : ['Unlimited Gym Access', 'All Facilities', 'Floor Guidance'],
    });
  });

  const hOverride = planMap.half_yearly || planMap.halfYearly;

  const standardPlans = [
    {
      id: 'plan-monthly',
      key: 'monthly',
      tier: 'Monthly',
      tierId: 'monthly',
      isCustom: false,
      name: planMap.monthly?.name || 'Monthly Plan',
      duration: planMap.monthly?.duration || '30 Days',
      durationDays: 30,
      days: 30,
      price: Number(planMap.monthly?.offerPrice ?? planMap.monthly?.price ?? flat.monthly ?? 1299),
      popular: Boolean(planMap.monthly?.isPopular || planMap.monthly?.popular),
      features: Array.isArray(planMap.monthly?.features) && planMap.monthly.features.length > 0
        ? planMap.monthly.features
        : ['Access to all gym facilities', 'Free group workout classes', 'Locker and shower facility', 'Trainer guidance on floor'],
    },
    {
      id: 'plan-quarterly',
      key: 'quarterly',
      tier: 'Quarterly',
      tierId: 'quarterly',
      isCustom: false,
      name: planMap.quarterly?.name || 'Quarterly Plan',
      duration: planMap.quarterly?.duration || '90 Days',
      durationDays: 90,
      days: 90,
      price: Number(planMap.quarterly?.offerPrice ?? planMap.quarterly?.price ?? flat.quarterly ?? 3299),
      popular: planMap.quarterly?.popular !== undefined ? Boolean(planMap.quarterly.popular) : true,
      features: Array.isArray(planMap.quarterly?.features) && planMap.quarterly.features.length > 0
        ? planMap.quarterly.features
        : ['Access to all gym facilities', 'Free group workout classes', 'Locker and shower facility', '1 Guest pass per month'],
    },
    {
      id: 'plan-half-yearly',
      key: 'halfYearly',
      tier: 'Half Yearly',
      tierId: 'half_yearly',
      isCustom: false,
      name: hOverride?.name || 'Half Yearly Plan',
      duration: hOverride?.duration || '180 Days',
      durationDays: 180,
      days: 180,
      price: Number(hOverride?.offerPrice ?? hOverride?.price ?? flat.halfYearly ?? 5999),
      popular: Boolean(hOverride?.isPopular || hOverride?.popular),
      features: Array.isArray(hOverride?.features) && hOverride.features.length > 0
        ? hOverride.features
        : ['Access to all gym facilities', 'Free group workout classes', 'Locker and shower facility', '2 Guest passes per month'],
    },
    {
      id: 'plan-annual',
      key: 'annual',
      tier: 'Annual',
      tierId: 'annual',
      isCustom: false,
      name: planMap.annual?.name || 'Annual Plan',
      duration: planMap.annual?.duration || '365 Days',
      durationDays: 365,
      days: 365,
      price: Number(planMap.annual?.offerPrice ?? planMap.annual?.price ?? flat.annual ?? 11999),
      popular: Boolean(planMap.annual?.isPopular || planMap.annual?.popular),
      features: Array.isArray(planMap.annual?.features) && planMap.annual.features.length > 0
        ? planMap.annual.features
        : ['All-access VIP gym membership', 'Priority locker & shower', 'Unlimited group classes', 'Complimentary PT assessment'],
    },
  ];

  return [...standardPlans, ...extraCustomPlans];
};
