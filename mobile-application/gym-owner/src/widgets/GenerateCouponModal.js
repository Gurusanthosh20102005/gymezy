import React, { useState, useEffect, useCallback } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Switch,
  ActivityIndicator,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../theme/ThemeContext';
import { AppColors } from '../theme/appTheme';
import { useToast } from './CustomScaffoldMessage';
import { DatePickerField } from './DatePickerField';
import { couponService } from '../services/couponService';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const SCOPES = [
  { key: 'ALL', label: 'All' },
  { key: 'MEMBERSHIP', label: 'Memberships' },
  { key: 'GYM_SESSION', label: 'Sessions' },
  { key: 'GROUP_CLASS', label: 'Classes' },
];

function generateRandomCode(prefix = 'GYM') {
  const clean = String(prefix || 'GYM').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  let suffix = '';
  for (let i = 0; i < Math.max(4, 8 - clean.length); i += 1) {
    suffix += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return `${clean}${suffix}`;
}

export const GenerateCouponModal = ({ visible, onClose, gymId, gymName = 'GYM' }) => {
  const { isDark } = useTheme();
  const { showToast } = useToast();

  const [activeView, setActiveView] = useState('CREATE'); // 'CREATE' | 'LIST'
  const [coupons, setCoupons] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [discountType, setDiscountType] = useState('PERCENT');
  const [discountValue, setDiscountValue] = useState('15');
  const [maxDiscountAmount, setMaxDiscountAmount] = useState('');
  const [minOrderAmount, setMinOrderAmount] = useState('0');
  const [applicableTo, setApplicableTo] = useState('ALL');
  const [visibility, setVisibility] = useState('PUBLIC');
  const [validFrom, setValidFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [validUntil, setValidUntil] = useState(() =>
    new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [usageLimit, setUsageLimit] = useState('');
  const [perUserLimit, setPerUserLimit] = useState('1');

  const fetchCoupons = useCallback(async () => {
    if (!gymId) return;
    setLoadingList(true);
    try {
      const list = await couponService.getGymCoupons(gymId);
      setCoupons(list);
    } catch (err) {
      showToast({ message: err?.message || 'Failed to load coupons', isSuccess: false });
    } finally {
      setLoadingList(false);
    }
  }, [gymId, showToast]);

  useEffect(() => {
    if (visible) {
      setCode(generateRandomCode(gymName));
      void fetchCoupons();
    }
  }, [visible, gymName, fetchCoupons]);

  const handleCreate = async () => {
    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (cleanCode.length < 3) {
      showToast({ message: 'Coupon code must be at least 3 characters', isSuccess: false });
      return;
    }
    const numVal = Number(discountValue);
    if (!Number.isFinite(numVal) || numVal < 1) {
      showToast({ message: 'Enter a valid discount value', isSuccess: false });
      return;
    }
    if (discountType === 'PERCENT' && numVal > 95) {
      showToast({ message: 'Percentage discount cannot exceed 95%', isSuccess: false });
      return;
    }

    setSubmitting(true);
    try {
      await couponService.createCoupon({
        gymId,
        code: cleanCode,
        title: title.trim(),
        discountType,
        discountValue: numVal,
        maxDiscountAmount:
          discountType === 'PERCENT' && maxDiscountAmount ? Number(maxDiscountAmount) : null,
        minOrderAmount: Number(minOrderAmount || 0),
        applicableTo,
        visibility,
        validFrom,
        validUntil,
        usageLimit: usageLimit ? Number(usageLimit) : null,
        perUserLimit: Number(perUserLimit || 1),
      });
      showToast({ message: `Coupon ${cleanCode} created!`, isSuccess: true });
      setTitle('');
      setCode(generateRandomCode(gymName));
      await fetchCoupons();
      setActiveView('LIST');
    } catch (err) {
      showToast({ message: err?.message || 'Failed to create coupon', isSuccess: false });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (item) => {
    try {
      const updated = await couponService.toggleCouponStatus(item._id || item.id);
      setCoupons((prev) =>
        prev.map((c) => ((c._id || c.id) === (item._id || item.id) ? updated : c))
      );
    } catch (err) {
      showToast({ message: err?.message || 'Failed to update coupon', isSuccess: false });
    }
  };

  const bg = isDark ? AppColors.darkCard : '#FFFFFF';
  const inputBg = isDark ? AppColors.darkSurface : '#F8FAFC';
  const textColor = isDark ? '#FFFFFF' : '#0F172A';
  const subColor = isDark ? 'rgba(255,255,255,0.6)' : '#64748B';
  const borderColor = isDark ? AppColors.darkBorder : '#E2E8F0';

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}
      >
        <View style={[styles.sheet, { backgroundColor: bg }]}>
          <View style={[styles.header, { borderBottomColor: borderColor }]}>
            <View>
              <Text style={[styles.headerTitle, { color: textColor }]}>Gym Coupons</Text>
              <Text style={[styles.headerSub, { color: subColor }]}>
                Exclusive to your gym checkout
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <MaterialIcons name="close" size={22} color={textColor} />
            </TouchableOpacity>
          </View>

          <View style={[styles.tabRow, { backgroundColor: inputBg }]}>
            {['CREATE', 'LIST'].map((tab) => {
              const active = activeView === tab;
              return (
                <TouchableOpacity
                  key={tab}
                  onPress={() => setActiveView(tab)}
                  style={[
                    styles.tabBtn,
                    active && { backgroundColor: AppColors.primaryColor },
                  ]}
                >
                  <Text style={[styles.tabText, { color: active ? '#FFFFFF' : textColor }]}>
                    {tab === 'CREATE' ? 'Generate Coupon' : `My Coupons (${coupons.length})`}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {activeView === 'CREATE' ? (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
              <Text style={[styles.label, { color: textColor }]}>Coupon Code</Text>
              <View style={styles.codeRow}>
                <TextInput
                  value={code}
                  onChangeText={(t) =>
                    setCode(t.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24))
                  }
                  placeholder="WELCOME20"
                  placeholderTextColor={subColor}
                  style={[
                    styles.input,
                    { flex: 1, backgroundColor: inputBg, color: textColor, borderColor },
                  ]}
                />
                <TouchableOpacity
                  onPress={() => setCode(generateRandomCode(gymName))}
                  style={styles.autoBtn}
                >
                  <MaterialIcons name="bolt" size={16} color="#FFFFFF" />
                  <Text style={styles.autoBtnText}>Auto</Text>
                </TouchableOpacity>
              </View>

              <Text style={[styles.label, { color: textColor }]}>Offer Title (Optional)</Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="e.g. New Member Discount"
                placeholderTextColor={subColor}
                maxLength={80}
                style={[styles.input, { backgroundColor: inputBg, color: textColor, borderColor }]}
              />

              <Text style={[styles.label, { color: textColor }]}>Discount Type</Text>
              <View style={styles.chipRow}>
                {[
                  { key: 'PERCENT', label: 'Percentage (%)' },
                  { key: 'FLAT', label: 'Flat (₹)' },
                ].map((opt) => {
                  const selected = discountType === opt.key;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      onPress={() => setDiscountType(opt.key)}
                      style={[
                        styles.chip,
                        { borderColor },
                        selected && {
                          backgroundColor: AppColors.primaryColor,
                          borderColor: AppColors.primaryColor,
                        },
                      ]}
                    >
                      <Text style={{ color: selected ? '#FFFFFF' : textColor, fontWeight: '600', fontSize: 12.5 }}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.twoCol}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: textColor }]}>
                    {discountType === 'PERCENT' ? 'Discount (%)' : 'Discount (₹)'}
                  </Text>
                  <TextInput
                    value={discountValue}
                    onChangeText={(t) => setDiscountValue(t.replace(/\D/g, ''))}
                    keyboardType="numeric"
                    style={[styles.input, { backgroundColor: inputBg, color: textColor, borderColor }]}
                  />
                </View>
                {discountType === 'PERCENT' && (
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.label, { color: textColor }]}>Max Cap (₹)</Text>
                    <TextInput
                      value={maxDiscountAmount}
                      onChangeText={(t) => setMaxDiscountAmount(t.replace(/\D/g, ''))}
                      placeholder="Optional"
                      placeholderTextColor={subColor}
                      keyboardType="numeric"
                      style={[styles.input, { backgroundColor: inputBg, color: textColor, borderColor }]}
                    />
                  </View>
                )}
              </View>

              <Text style={[styles.label, { color: textColor }]}>Applicable To</Text>
              <View style={styles.chipRow}>
                {SCOPES.map((sc) => {
                  const selected = applicableTo === sc.key;
                  return (
                    <TouchableOpacity
                      key={sc.key}
                      onPress={() => setApplicableTo(sc.key)}
                      style={[
                        styles.chip,
                        { borderColor },
                        selected && {
                          backgroundColor: AppColors.primaryColor,
                          borderColor: AppColors.primaryColor,
                        },
                      ]}
                    >
                      <Text style={{ color: selected ? '#FFFFFF' : textColor, fontWeight: '600', fontSize: 12 }}>
                        {sc.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.label, { color: textColor }]}>Checkout Visibility</Text>
              <View style={styles.chipRow}>
                {[
                  { key: 'PUBLIC', label: 'Public (Shown at checkout)' },
                  { key: 'PRIVATE', label: 'Private (Code only)' },
                ].map((v) => {
                  const selected = visibility === v.key;
                  return (
                    <TouchableOpacity
                      key={v.key}
                      onPress={() => setVisibility(v.key)}
                      style={[
                        styles.chip,
                        { borderColor },
                        selected && {
                          backgroundColor: AppColors.primaryColor,
                          borderColor: AppColors.primaryColor,
                        },
                      ]}
                    >
                      <Text style={{ color: selected ? '#FFFFFF' : textColor, fontWeight: '600', fontSize: 12 }}>
                        {v.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.twoCol}>
                <View style={{ flex: 1 }}>
                  <DatePickerField label="Valid From" value={validFrom} onChange={setValidFrom} />
                </View>
                <View style={{ flex: 1 }}>
                  <DatePickerField label="Valid Until" value={validUntil} onChange={setValidUntil} />
                </View>
              </View>

              <View style={styles.twoCol}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: textColor }]}>Min Order (₹)</Text>
                  <TextInput
                    value={minOrderAmount}
                    onChangeText={(t) => setMinOrderAmount(t.replace(/\D/g, ''))}
                    keyboardType="numeric"
                    style={[styles.input, { backgroundColor: inputBg, color: textColor, borderColor }]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: textColor }]}>Total Uses Limit</Text>
                  <TextInput
                    value={usageLimit}
                    onChangeText={(t) => setUsageLimit(t.replace(/\D/g, ''))}
                    placeholder="Unlimited"
                    placeholderTextColor={subColor}
                    keyboardType="numeric"
                    style={[styles.input, { backgroundColor: inputBg, color: textColor, borderColor }]}
                  />
                </View>
              </View>

              <TouchableOpacity
                onPress={handleCreate}
                disabled={submitting}
                style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitText}>Generate Coupon</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          ) : (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
              {loadingList ? (
                <ActivityIndicator style={{ marginTop: 24 }} color={AppColors.primaryColor} />
              ) : coupons.length === 0 ? (
                <Text style={{ textAlign: 'center', color: subColor, marginTop: 28 }}>
                  No coupons generated yet.
                </Text>
              ) : (
                coupons.map((c) => (
                  <View
                    key={c._id || c.id || c.code}
                    style={[styles.couponCard, { backgroundColor: inputBg, borderColor }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.couponCodeText, { color: textColor }]}>{c.code}</Text>
                      <Text style={{ color: subColor, fontSize: 12, marginTop: 2 }}>
                        {c.discountType === 'PERCENT' ? `${c.discountValue}% OFF` : `₹${c.discountValue} OFF`}
                        {' • '}Used {c.usedCount || 0}/{c.usageLimit || '∞'}
                        {' • '}{c.visibility === 'PRIVATE' ? 'Private' : 'Public'}
                      </Text>
                    </View>
                    <Switch
                      value={Boolean(c.isActive)}
                      onValueChange={() => void handleToggle(c)}
                    />
                  </View>
                ))
              )}
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '90%', paddingBottom: 20 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1 },
  headerTitle: { fontSize: 17, fontWeight: '700' },
  headerSub: { fontSize: 12, marginTop: 2 },
  closeBtn: { padding: 4 },
  tabRow: { flexDirection: 'row', margin: 14, borderRadius: 12, padding: 4, gap: 6 },
  tabBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
  tabText: { fontSize: 13, fontWeight: '600' },
  body: { paddingHorizontal: 16, paddingBottom: 24, gap: 10 },
  label: { fontSize: 12.5, fontWeight: '600', marginTop: 4 },
  codeRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  autoBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#003882', paddingHorizontal: 12, paddingVertical: 11, borderRadius: 10 },
  autoBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12.5 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7 },
  twoCol: { flexDirection: 'row', gap: 10 },
  submitBtn: { backgroundColor: '#003882', borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 12 },
  submitText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  couponCard: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 12, borderWidth: 1 },
  couponCodeText: { fontSize: 15, fontWeight: '800', letterSpacing: 0.5 },
});

export default GenerateCouponModal;
