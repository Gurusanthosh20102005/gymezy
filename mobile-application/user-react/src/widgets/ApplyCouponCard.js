import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { AppColors } from '../theme/appTheme';
import { couponService } from '../services/couponService';

export const ApplyCouponCard = ({
  gymId,
  targetType = 'ALL',
  baseAmount = 0,
  bannerId = null,
  planId = '',
  hasBannerOffer = false,
  appliedCoupon = null,
  onApply,
  onRemove,
  style,
}) => {
  const { isDark, colors } = useTheme();
  const [codeInput, setCodeInput] = useState('');
  const [validating, setValidating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [publicCoupons, setPublicCoupons] = useState([]);
  const [showList, setShowList] = useState(false);
  const [loadingList, setLoadingList] = useState(false);

  const loadPublicCoupons = useCallback(async () => {
    if (!gymId || hasBannerOffer) {
      setPublicCoupons([]);
      return;
    }
    setLoadingList(true);
    try {
      const list = await couponService.getPublicGymCoupons(gymId, targetType);
      setPublicCoupons(Array.isArray(list) ? list : []);
    } catch {
      setPublicCoupons([]);
    } finally {
      setLoadingList(false);
    }
  }, [gymId, targetType, hasBannerOffer]);

  useEffect(() => {
    void loadPublicCoupons();
  }, [loadPublicCoupons]);

  const handleApplyCode = async (rawCode) => {
    if (hasBannerOffer) return;
    const clean = String(rawCode ?? codeInput).trim().toUpperCase();
    if (!clean) {
      setErrorMsg('Enter a coupon code');
      return;
    }

    setValidating(true);
    setErrorMsg('');
    try {
      const res = await couponService.validateCoupon({
        code: clean,
        gymId,
        targetType,
        baseAmount,
        bannerId,
        planId,
      });
      if (res?.valid && res?.discountAmount > 0) {
        onApply &&
          onApply({
            couponCode: res.couponCode || clean,
            discountAmount: Number(res.discountAmount || 0),
          });
        setCodeInput('');
        setShowList(false);
      } else {
        setErrorMsg('Coupon could not be applied');
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Invalid coupon code for this gym');
    } finally {
      setValidating(false);
    }
  };

  const cardBg = colors.card;
  const surfaceBg = colors.surface;
  const textColor = colors.text;
  const subColor = colors.subtitle;
  const borderColor = colors.border;
  const primary = isDark ? '#93C5FD' : AppColors.primaryColor;

  return (
    <View style={[styles.card, { backgroundColor: cardBg, borderColor }, style]}>
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <MaterialIcons name="local-offer" size={18} color={primary} />
          <Text style={[styles.title, { color: textColor }]}>Apply Coupon</Text>
        </View>
        {!hasBannerOffer && !appliedCoupon && publicCoupons.length > 0 && (
          <TouchableOpacity onPress={() => setShowList((v) => !v)} activeOpacity={0.7}>
            <Text style={[styles.linkText, { color: primary }]}>
              {showList ? 'Hide offers' : `View offers (${publicCoupons.length})`}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {hasBannerOffer ? (
        <View style={[styles.infoBanner, { backgroundColor: surfaceBg, borderColor }]}>
          <MaterialIcons name="info-outline" size={16} color={subColor} />
          <Text style={[styles.infoText, { color: subColor }]}>
            Coupon disabled — a banner offer is already applied.
          </Text>
        </View>
      ) : appliedCoupon ? (
        <View
          style={[
            styles.appliedBox,
            {
              backgroundColor: isDark ? 'rgba(22, 163, 74, 0.16)' : '#ECFDF5',
              borderColor: isDark ? 'rgba(74, 222, 128, 0.35)' : '#A7F3D0',
            },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.appliedCode, { color: isDark ? '#4ADE80' : '#15803D' }]}>
              {appliedCoupon.couponCode} applied
            </Text>
            <Text style={[styles.appliedSavings, { color: isDark ? '#BBF7D0' : '#166534' }]}>
              You save ₹{Math.round(appliedCoupon.discountAmount)}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              setErrorMsg('');
              onRemove && onRemove();
            }}
            style={styles.removeBtn}
          >
            <Text style={{ color: AppColors.dangerRed, fontWeight: '700', fontSize: 12.5 }}>
              Remove
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <View style={styles.inputRow}>
            <TextInput
              value={codeInput}
              onChangeText={(t) => {
                setCodeInput(t.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24));
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="Enter coupon code"
              placeholderTextColor={subColor}
              autoCapitalize="characters"
              style={[
                styles.input,
                { backgroundColor: surfaceBg, color: textColor, borderColor },
              ]}
            />
            <TouchableOpacity
              onPress={() => void handleApplyCode()}
              disabled={validating}
              activeOpacity={0.8}
              style={[
                styles.applyBtn,
                { backgroundColor: AppColors.primaryColor },
                validating && { opacity: 0.7 },
              ]}
            >
              {validating ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.applyBtnText}>Apply</Text>
              )}
            </TouchableOpacity>
          </View>

          {!!errorMsg && (
            <Text style={[styles.errorText, { color: colors.danger }]}>{errorMsg}</Text>
          )}

          {showList && (
            <View style={{ marginTop: 10, gap: 8 }}>
              {loadingList ? (
                <ActivityIndicator size="small" color={primary} />
              ) : (
                publicCoupons.map((c) => (
                  <TouchableOpacity
                    key={c._id || c.code}
                    activeOpacity={0.75}
                    onPress={() => void handleApplyCode(c.code)}
                    style={[styles.offerItem, { backgroundColor: surfaceBg, borderColor }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.offerCode, { color: textColor }]}>
                        {c.code}{' '}
                        <Text style={{ color: colors.success, fontWeight: '700' }}>
                          {c.discountType === 'PERCENT'
                            ? `${c.discountValue}% OFF`
                            : `₹${c.discountValue} OFF`}
                        </Text>
                      </Text>
                      <Text style={{ color: subColor, fontSize: 11.5, marginTop: 2 }}>
                        {c.title ? `${c.title} • ` : ''}
                        {c.minOrderAmount > 0 ? `Min ₹${c.minOrderAmount}` : 'No minimum order'}
                        {c.maxDiscountAmount ? ` • Max ₹${c.maxDiscountAmount}` : ''}
                      </Text>
                    </View>
                    <Text style={{ color: primary, fontWeight: '700', fontSize: 12.5 }}>APPLY</Text>
                  </TouchableOpacity>
                ))
              )}
            </View>
          )}
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
  },
  linkText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  infoText: {
    flex: 1,
    fontSize: 12,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '600',
  },
  applyBtn: {
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13.5,
  },
  errorText: {
    fontSize: 12,
    marginTop: 6,
    fontWeight: '500',
  },
  appliedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  appliedCode: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  appliedSavings: {
    fontSize: 12,
    marginTop: 2,
  },
  removeBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  offerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    gap: 10,
  },
  offerCode: {
    fontSize: 13,
    fontWeight: '800',
  },
});

export default ApplyCouponCard;
