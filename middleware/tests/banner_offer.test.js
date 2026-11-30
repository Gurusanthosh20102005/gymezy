import assert from 'node:assert/strict';
import test from 'node:test';
import { computeBannerDiscount, validateBannerOffer } from '../src/services/bannerOffer.service.js';

test('Banner Offer Discount Unit Tests', async (t) => {
  const gymId = '65f111111111111111111111';
  const baseBanner = {
    _id: '65f222222222222222222222',
    isActive: true,
    gymId,
    validUntil: null,
    offer: {
      enabled: true,
      targetTier: 'Half Yearly',
      targetPlanId: '',
      discountType: 'PERCENT',
      discountValue: 30,
    },
  };

  await t.test('applies 30% discount to matching Half Yearly (6-month) plan', () => {
    const res = computeBannerDiscount({
      basePrice: 6000,
      targetType: 'Half Yearly',
      gymId,
      banner: baseBanner,
    });
    assert.equal(res.applied, true);
    assert.equal(res.discountAmount, 1800);
    assert.equal(res.finalBasePrice, 4200);
  });

  await t.test('does not apply Half Yearly offer to Monthly plan', () => {
    const res = computeBannerDiscount({
      basePrice: 1299,
      targetType: 'Monthly',
      gymId,
      banner: baseBanner,
    });
    assert.equal(res.applied, false);
    assert.equal(res.discountAmount, 0);
    assert.equal(res.finalBasePrice, 1299);
  });

  await t.test('applies SINGLE_SESSION and GROUP_CLASS offers accurately', () => {
    const sessionBanner = {
      ...baseBanner,
      offer: { enabled: true, targetTier: 'SINGLE_SESSION', discountType: 'FLAT', discountValue: 50 },
    };
    const resSession = computeBannerDiscount({ basePrice: 199, targetType: 'SINGLE_SESSION', gymId, banner: sessionBanner });
    assert.equal(resSession.applied, true);
    assert.equal(resSession.discountAmount, 50);
    assert.equal(resSession.finalBasePrice, 149);

    const groupBanner = {
      ...baseBanner,
      offer: { enabled: true, targetTier: 'GROUP_CLASS', discountType: 'PERCENT', discountValue: 25 },
    };
    const resGroup = computeBannerDiscount({ basePrice: 800, targetType: 'GROUP_CLASS', gymId, banner: groupBanner });
    assert.equal(resGroup.applied, true);
    assert.equal(resGroup.discountAmount, 200);
    assert.equal(resGroup.finalBasePrice, 600);
  });

  await t.test('rejects expired or mismatched-gym banners', () => {
    const expiredBanner = { ...baseBanner, validUntil: new Date('2020-01-01') };
    const resExpired = computeBannerDiscount({ basePrice: 6000, targetType: 'Half Yearly', gymId, banner: expiredBanner });
    assert.equal(resExpired.applied, false);

    const resWrongGym = computeBannerDiscount({ basePrice: 6000, targetType: 'Half Yearly', gymId: 'otherGym', banner: baseBanner });
    assert.equal(resWrongGym.applied, false);
  });

  await t.test('validates offer discount bounds', () => {
    assert.equal(validateBannerOffer({ enabled: true, discountType: 'PERCENT', discountValue: 96 }).valid, false);
    assert.equal(validateBannerOffer({ enabled: true, discountType: 'PERCENT', discountValue: 0 }).valid, false);
    assert.equal(validateBannerOffer({ enabled: true, discountType: 'PERCENT', discountValue: 30 }).valid, true);
  });
});
