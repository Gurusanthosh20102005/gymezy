import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Image,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { AppColors } from '../theme/appTheme';
import { useToast } from './CustomScaffoldMessage';
import { useAuth } from '../context/AuthContext';
import { apiService } from '../services/apiService';
import { DropdownSelect } from './DropdownSelect';
import { DatePickerField, formatIsoToDDMMYYYY, toIsoDate } from './DatePickerField';
import { pickImageFromDevice, capturePhotoFromCamera } from '../utils/filePickerUtils';
import {
  validatePersonName,
  validatePhone,
  validateEmail,
  digitsOnly,
} from '../utils/validationUtils';

export const SESSION_TIERS = [
  { key: 'PER_DAY', label: '1 Day Pass', days: 1, desc: 'Single session pass' },
  { key: 'WEEKLY', label: '7 Days Pass', days: 7, desc: 'Consecutive week' },
  { key: 'CUSTOM', label: 'Custom Dates', days: null, desc: 'Pick specific dates' },
];

export const PAYMENT_METHODS = [
  { key: 'Cash', label: 'Cash at Desk', icon: 'payments' },
  { key: 'UPI', label: 'Counter UPI / QR', icon: 'qr-code-2' },
  { key: 'Card', label: 'Card / POS Swipe', icon: 'credit-card' },
];

export const ENTRY_STATUSES = [
  { key: 'Checked-in', label: 'Check-in Now', desc: 'Grant gate access immediately' },
  { key: 'Upcoming', label: 'Upcoming Slot', desc: 'Check-in upon arrival at desk' },
];

export const DEFAULT_TIME_SLOTS = [
  '06:00 AM',
  '07:00 AM',
  '08:00 AM',
  '09:00 AM',
  '10:00 AM',
  '11:00 AM',
  '04:00 PM',
  '05:00 PM',
  '06:00 PM',
  '07:00 PM',
  '08:00 PM',
  '09:00 PM',
];

const formatDateYYYYMMDD = (date) => {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * AddWalkInBookingModal - Front Desk Walk-in Booking Creator
 * Implements the exact logic and schema from WALKIN_MODEL_AND_DESK_OPERATIONS.md & BookingsManagement.jsx
 */
export const AddWalkInBookingModal = ({
  visible,
  onClose,
  onSuccess,
  initialDate,
}) => {
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const { gym, user } = useAuth();

  const targetGymId = gym?._id || gym?.id || user?.gymId;

  // Form Fields
  const [photoUri, setPhotoUri] = useState(null);
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [countryCode, setCountryCode] = useState('+91');

  // Session & Pass Configuration
  const [sessionTier, setSessionTier] = useState('PER_DAY'); // 'PER_DAY' | 'WEEKLY' | 'CUSTOM'
  const [startDate, setStartDate] = useState(formatDateYYYYMMDD(new Date()));
  const [timeSlot, setTimeSlot] = useState('07:00 AM');
  const [customDatesList, setCustomDatesList] = useState([]);
  const [newCustomDateInput, setNewCustomDateInput] = useState(formatDateYYYYMMDD(new Date()));

  // Activity / Section & Trainer Add-on
  const [gymSections, setGymSections] = useState([]);
  const [gymTrainers, setGymTrainers] = useState([]);
  const [enabledSessionCategories, setEnabledSessionCategories] = useState(
    Array.isArray(gym?.enabledSessionCategories) ? gym.enabledSessionCategories : null
  );
  const [selectedSectionId, setSelectedSectionId] = useState('Gym Access');
  const [selectedTrainerId, setSelectedTrainerId] = useState('none'); // 'none' or trainer employeeId

  const DAY_PASS_CATEGORIES = [
    { value: 'Gym Access', label: 'Gym Access' },
    { value: 'Group Classes', label: 'Group Classes' },
    { value: 'Yoga Classes', label: 'Yoga Classes' },
    { value: 'Zumba Sessions', label: 'Zumba Sessions' },
    { value: 'HIIT', label: 'HIIT' },
    { value: 'CrossFit', label: 'CrossFit Training' },
    { value: 'Pilates', label: 'Pilates Core' },
    { value: 'Kickboxing', label: 'Kickboxing Cardio' },
    { value: 'Dance Fitness', label: 'Dance Fitness' },
  ];

  const activeDayPassCategories = useMemo(() => {
    if (!Array.isArray(enabledSessionCategories)) return DAY_PASS_CATEGORIES;
    return DAY_PASS_CATEGORIES.filter((cat) => enabledSessionCategories.includes(cat.value));
  }, [enabledSessionCategories]);

  useEffect(() => {
    if (!activeDayPassCategories.some((cat) => cat.value === selectedSectionId)) {
      setSelectedSectionId(activeDayPassCategories[0]?.value || '');
    }
  }, [activeDayPassCategories, selectedSectionId]);

  // Payment & Entry
  const [amount, setAmount] = useState('150');
  const [isPriceCustomized, setIsPriceCustomized] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [entryStatus, setEntryStatus] = useState('Checked-in'); // 'Checked-in' | 'Upcoming'

  // Loading States
  const [isLoadingCatalogs, setIsLoadingCatalogs] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Default Single Session Base Price
  const gymBasePrice = useMemo(() => {
    if (gym?.pricingPlans?.singleSession) return Number(gym.pricingPlans.singleSession);
    if (gym?.singleSessionPrice) return Number(gym.singleSessionPrice);
    if (gym?.customPricingPlans?.find?.((p) => p.name?.toLowerCase().includes('day') || p.name?.toLowerCase().includes('walk'))) {
      const match = gym.customPricingPlans.find(
        (p) => p.name?.toLowerCase().includes('day') || p.name?.toLowerCase().includes('walk')
      );
      return Number(match.price) || 150;
    }
    return 150;
  }, [gym]);

  // Load Sections and Trainers catalogs when modal opens
  useEffect(() => {
    if (visible && targetGymId) {
      let isMounted = true;
      setIsLoadingCatalogs(true);

      Promise.all([
        apiService.getSections({ gymId: targetGymId }).catch(() => []),
        apiService.getEmployees({ gymId: targetGymId, limit: 100 }).catch(() => null),
        apiService.getGym(targetGymId).catch(() => null),
      ])
        .then(([sectionsData, employeesData, gymData]) => {
          if (!isMounted) return;
          if (Array.isArray(gymData?.enabledSessionCategories)) {
            setEnabledSessionCategories(gymData.enabledSessionCategories);
          } else if (Array.isArray(gym?.enabledSessionCategories)) {
            setEnabledSessionCategories(gym.enabledSessionCategories);
          }
          if (Array.isArray(sectionsData)) {
            setGymSections(sectionsData.filter((s) => s.isActive !== false));
          }
          const employees = Array.isArray(employeesData)
            ? employeesData
            : Array.isArray(employeesData?.employees)
              ? employeesData.employees
              : [];
          setGymTrainers(
            employees.filter(
              (e) =>
                ((e.role || '').toLowerCase().includes('train') ||
                  (e.role || '').toLowerCase().includes('coach')) &&
                e.status !== 'Inactive' &&
                e.approvalStatus !== 'Rejected'
            )
          );
        })
        .finally(() => {
          if (isMounted) setIsLoadingCatalogs(false);
        });

      return () => {
        isMounted = false;
      };
    }
  }, [visible, targetGymId]);

  const resetForm = useCallback(() => {
    setPhotoUri(null);
    setCustomerName('');
    setPhone('');
    setEmail('');
    setCountryCode('+91');
    setSessionTier('PER_DAY');
    const todayStr = initialDate ? formatDateYYYYMMDD(initialDate) : formatDateYYYYMMDD(new Date());
    setStartDate(todayStr);
    setNewCustomDateInput(todayStr);
    setTimeSlot('07:00 AM');
    setCustomDatesList([todayStr]);
    setSelectedSectionId('general');
    setSelectedTrainerId('none');
    setPaymentMethod('Cash');
    setEntryStatus('Checked-in');
    setIsPriceCustomized(false);
    setAmount(String(gymBasePrice));
  }, [initialDate, gymBasePrice]);

  // Reset form when modal opens or closes
  useEffect(() => {
    resetForm();
  }, [visible, resetForm]);

  // Selected Activity Object
  const selectedSection = useMemo(() => {
    if (selectedSectionId === 'general') return null;
    return gymSections.find((s) => String(s._id || s.id) === String(selectedSectionId)) || null;
  }, [selectedSectionId, gymSections]);

  // Selected Trainer Object
  const selectedTrainer = useMemo(() => {
    if (selectedTrainerId === 'none') return null;
    return (
      gymTrainers.find(
        (t) => String(t._id || t.id || t.employeeId) === String(selectedTrainerId)
      ) || null
    );
  }, [selectedTrainerId, gymTrainers]);

  // Auto-calculate fee based on session tier, section cost, trainer add-on rate & days count
  useEffect(() => {
    if (isPriceCustomized) return; // Respect manual desk override

    const baseUnitCost = selectedSection
      ? Number(selectedSection.cost || gymBasePrice)
      : gymBasePrice;

    const trainerDailyFee = selectedTrainer
      ? Number(selectedTrainer.trainerPricing?.singleSession || 0)
      : 0;

    let total = baseUnitCost + trainerDailyFee;

    if (sessionTier === 'WEEKLY') {
      total = (baseUnitCost + trainerDailyFee) * 7;
    } else if (sessionTier === 'CUSTOM') {
      const daysCount = Math.max(1, customDatesList.length);
      total = (baseUnitCost + trainerDailyFee) * daysCount;
    }

    setAmount(String(Math.round(total)));
  }, [
    sessionTier,
    selectedSection,
    selectedTrainer,
    customDatesList.length,
    gymBasePrice,
    isPriceCustomized,
  ]);

  // Add custom date to list
  const handleAddCustomDate = () => {
    if (!newCustomDateInput) return;
    if (customDatesList.includes(newCustomDateInput)) {
      showToast({ message: 'Date is already added to schedule.', isError: true });
      return;
    }
    const updated = [...customDatesList, newCustomDateInput].sort();
    setCustomDatesList(updated);
  };

  const handleRemoveCustomDate = (dateToRemove) => {
    setCustomDatesList((prev) => prev.filter((d) => d !== dateToRemove));
  };

  // Add preset days to new custom date
  const handleAddPresetDays = (days) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    const dStr = formatDateYYYYMMDD(d);
    if (!customDatesList.includes(dStr)) {
      setCustomDatesList((prev) => [...prev, dStr].sort());
    }
  };

  // Submission handler
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});

  const validateBookingField = (field, val) => {
    let msg = '';
    if (field === 'customerName') {
      msg = validatePersonName(val, 'Customer full name', 2, 100);
    } else if (field === 'phone') {
      msg = validatePhone(val);
    } else if (field === 'email') {
      msg = String(val ?? '').trim() ? validateEmail(val) : '';
    }
    setErrors((prev) => ({ ...prev, [field]: msg }));
    return msg;
  };

  const handleSubmit = async () => {
    setTouched({ customerName: true, phone: true, email: true });
    const nameErr = validateBookingField('customerName', customerName);
    const phoneErr = validateBookingField('phone', phone);
    const emailErr = validateBookingField('email', email);
    const firstErr = nameErr || phoneErr || emailErr;
    if (firstErr) {
      showToast({ message: firstErr, isError: true });
      return;
    }
    const cleanName = customerName.trim();
    const cleanPhone = digitsOnly(phone);
    if (sessionTier === 'CUSTOM' && customDatesList.length === 0) {
      showToast({ message: 'Please select at least one date for custom schedule', isError: true });
      return;
    }
    const numericAmount = Number(amount);
    if (isNaN(numericAmount) || numericAmount < 0) {
      showToast({ message: 'Please enter a valid pass fee', isError: true });
      return;
    }

    setIsSubmitting(true);
    try {
      const selectedCategory = activeDayPassCategories.find((c) => c.value === selectedSectionId);

      let calculatedStartDate = startDate || formatDateYYYYMMDD(new Date());
      let calculatedEndDate = calculatedStartDate;

      if (sessionTier === 'WEEKLY') {
        const start = new Date(calculatedStartDate);
        const end = new Date(start.getTime() + 6 * 24 * 60 * 60 * 1000);
        calculatedEndDate = formatDateYYYYMMDD(end);
      } else if (sessionTier === 'CUSTOM' && customDatesList.length > 0) {
        const sorted = [...customDatesList].sort();
        calculatedStartDate = sorted[0];
        calculatedEndDate = sorted[sorted.length - 1];
      }

      const passTitle = selectedCategory && selectedCategory.value !== 'Gym Access'
        ? selectedCategory.value
        : sessionTier === 'WEEKLY'
        ? 'Weekly Gym Access Pass'
        : sessionTier === 'CUSTOM'
        ? `Custom ${customDatesList.length}-Days Pass`
        : 'Gym Session Access';

      const payload = {
        customerName: cleanName,
        phone: cleanPhone,
        email: email.trim() || undefined,
        avatar: photoUri || undefined,
        bookingType: 'GYM_SESSION',
        title: passTitle,
        sectionId: undefined,
        trainerId: selectedTrainer
          ? selectedTrainer._id || selectedTrainer.id || selectedTrainer.employeeId
          : undefined,
        startDate: calculatedStartDate,
        endDate: calculatedEndDate,
        timeSlot: timeSlot || '07:00 AM',
        amount: numericAmount,
        price: numericAmount,
        paymentMethod,
        paymentStatus: 'Completed',
        checkInNow: entryStatus === 'Checked-in',
        isCustomDates: sessionTier === 'CUSTOM',
        customDates: sessionTier === 'CUSTOM' ? customDatesList : undefined,
      };

      const result = await apiService.createWalkInBooking(targetGymId, payload);
      showToast({
        message: `Walk-in booking created for ${cleanName}!`,
        isSuccess: true,
      });

      resetForm();
      onSuccess?.(result);
      onClose?.();
    } catch (err) {
      showToast({
        message: err.message || 'Failed to create walk-in booking',
        isError: true,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.modalOverlay}
      >
        <View
          style={[
            styles.modalSheet,
            {
              backgroundColor: isDark ? AppColors.darkCard : '#FFFFFF',
              maxHeight: '92%',
              paddingBottom: Math.max(insets.bottom, 24) + 8,
            },
          ]}
        >
          {/* Header */}
          <View style={styles.sheetHeader}>
            <View style={styles.headerLeft}>
              <View style={[styles.headerIconWrap, { backgroundColor: 'rgba(0, 56, 130, 0.1)' }]}>
                <MaterialIcons name="confirmation-number" size={20} color={AppColors.primaryColor} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sheetTitle, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
                  Create Walk-in Booking
                </Text>
                <Text
                  style={[
                    styles.sheetSubtitle,
                    { color: isDark ? 'rgba(255,255,255,0.6)' : '#64748B' },
                  ]}
                >
                  Issue single session, weekly pass, or class access at front-desk
                </Text>
              </View>
            </View>

            <TouchableOpacity
              onPress={onClose}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              style={styles.closeBtn}
            >
              <MaterialIcons name="close" size={22} color={isDark ? '#FFFFFF' : '#0F172A'} />
            </TouchableOpacity>
          </View>

          {/* Scrollable Form Body */}
          <ScrollView
            style={{ flexGrow: 1, flexShrink: 1 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollBody}
          >
            {/* Section 1: Customer Details */}
            <View style={styles.formGroup}>
              <Text style={[styles.groupHeading, { color: isDark ? '#E2E8F0' : '#334155' }]}>
                Customer Details
              </Text>

              {/* Profile Photo */}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => {
                    Alert.alert('Visitor Profile Photo', 'Only JPG, PNG, or WEBP images up to 2 MB are supported.', [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Take Photo',
                        onPress: async () => {
                          const photo = await capturePhotoFromCamera({ maxSizeBytes: 2 * 1024 * 1024 });
                          if (photo?.fileData || photo?.uri) setPhotoUri(photo.fileData || photo.uri);
                        },
                      },
                      {
                        text: 'Choose from Gallery',
                        onPress: async () => {
                          const photo = await pickImageFromDevice({ maxSizeBytes: 2 * 1024 * 1024 });
                          if (photo?.fileData || photo?.uri) setPhotoUri(photo.fileData || photo.uri);
                        },
                      },
                    ]);
                  }}
                  style={{
                    width: 66,
                    height: 66,
                    borderRadius: 12,
                    borderWidth: 1.5,
                    borderStyle: 'dashed',
                    borderColor: photoUri ? AppColors.primaryColor : isDark ? '#334155' : '#CBD5E1',
                    backgroundColor: isDark ? AppColors.darkSurface : '#F8FAFC',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                  }}
                >
                  {photoUri ? (
                    <Image source={{ uri: photoUri }} style={{ width: '100%', height: '100%' }} />
                  ) : (
                    <MaterialIcons name="add-a-photo" size={22} color={AppColors.primaryColor} />
                  )}
                </TouchableOpacity>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: isDark ? '#F8FAFC' : '#0F172A' }}>
                    Visitor Profile Photo
                  </Text>
                  <Text style={{ fontSize: 11.5, color: isDark ? '#94A3B8' : '#64748B', marginTop: 2 }}>
                    Optional (JPG, PNG, WEBP up to 2 MB • No PDF)
                  </Text>
                  {photoUri ? (
                    <TouchableOpacity onPress={() => setPhotoUri(null)} style={{ marginTop: 4 }}>
                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#EF4444' }}>Remove Photo</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>

              {/* Full Name */}
              <View style={styles.inputWrap}>
                <Text style={[styles.fieldLabel, { color: isDark ? '#CBD5E1' : '#475569' }]}>
                  Customer Full Name <Text style={styles.requiredStar}>*</Text>
                </Text>
                <TextInput
                  value={customerName}
                  onChangeText={(val) => {
                    setCustomerName(val);
                    if (touched.customerName || val.trim()) validateBookingField('customerName', val);
                  }}
                  onBlur={() => {
                    setTouched((prev) => ({ ...prev, customerName: true }));
                    validateBookingField('customerName', customerName);
                  }}
                  placeholder="e.g. Arun Kumar"
                  placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                  style={[
                    styles.textInput,
                    {
                      backgroundColor: isDark ? AppColors.darkSurface : '#F8FAFC',
                      borderColor: touched.customerName && errors.customerName ? '#EF4444' : isDark ? AppColors.darkBorder : '#E2E8F0',
                      color: isDark ? '#FFFFFF' : '#0F172A',
                    },
                  ]}
                />
                {touched.customerName && !!errors.customerName && (
                  <Text style={{ fontSize: 11.5, color: '#EF4444', marginTop: 4 }}>{errors.customerName}</Text>
                )}
              </View>

              {/* Phone and Email */}
              <View style={styles.rowTwoCols}>
                <View style={{ flex: 1.1 }}>
                  <Text style={[styles.fieldLabel, { color: isDark ? '#CBD5E1' : '#475569' }]}>
                    Phone Number <Text style={styles.requiredStar}>*</Text>
                  </Text>
                  <View
                    style={[
                      styles.phoneInputRow,
                      {
                        backgroundColor: isDark ? AppColors.darkSurface : '#F8FAFC',
                        borderColor: touched.phone && errors.phone ? '#EF4444' : isDark ? AppColors.darkBorder : '#E2E8F0',
                      },
                    ]}
                  >
                    <View style={styles.countryCodeBox}>
                      <Text style={[styles.countryCodeText, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
                        {countryCode}
                      </Text>
                    </View>
                    <TextInput
                      value={phone}
                      onChangeText={(val) => {
                        const clean = digitsOnly(val).slice(0, 10);
                        setPhone(clean);
                        if (touched.phone || clean.length > 0) validateBookingField('phone', clean);
                      }}
                      onBlur={() => {
                        setTouched((prev) => ({ ...prev, phone: true }));
                        validateBookingField('phone', phone);
                      }}
                      keyboardType="phone-pad"
                      maxLength={10}
                      placeholder="9876543210"
                      placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                      style={[styles.phoneTextInput, { color: isDark ? '#FFFFFF' : '#0F172A' }]}
                    />
                  </View>
                  {touched.phone && !!errors.phone && (
                    <Text style={{ fontSize: 11.5, color: '#EF4444', marginTop: 4 }}>{errors.phone}</Text>
                  )}
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: isDark ? '#CBD5E1' : '#475569' }]}>
                    Email (Optional)
                  </Text>
                  <TextInput
                    value={email}
                    onChangeText={(val) => {
                      setEmail(val);
                      if (touched.email || val.trim()) validateBookingField('email', val);
                    }}
                    onBlur={() => {
                      setTouched((prev) => ({ ...prev, email: true }));
                      validateBookingField('email', email);
                    }}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    placeholder="name@mail.com"
                    placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                    style={[
                      styles.textInput,
                      {
                        backgroundColor: isDark ? AppColors.darkSurface : '#F8FAFC',
                        borderColor: touched.email && errors.email ? '#EF4444' : isDark ? AppColors.darkBorder : '#E2E8F0',
                        color: isDark ? '#FFFFFF' : '#0F172A',
                      },
                    ]}
                  />
                  {touched.email && !!errors.email && (
                    <Text style={{ fontSize: 11.5, color: '#EF4444', marginTop: 4 }}>{errors.email}</Text>
                  )}
                </View>
              </View>
            </View>

            {/* Section 2: Pass Type & Duration Dropdown */}
            <DropdownSelect
              label="Pass Type & Duration"
              required
              value={sessionTier}
              onSelect={(val) => setSessionTier(val)}
              options={SESSION_TIERS.map((t) => ({
                value: t.key,
                label: t.label,
                subtitle: t.desc,
              }))}
            />

            {/* Custom Multi-Date Selector (Shown only when CUSTOM is selected) */}
            {sessionTier === 'CUSTOM' && (
              <View
                style={[
                  styles.customDatesBox,
                  {
                    backgroundColor: isDark ? '#141B29' : '#F8FAFC',
                    borderColor: isDark ? '#243044' : '#E2E8F0',
                  },
                ]}
              >
                <View style={styles.customDatesHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <MaterialIcons name="event-available" size={17} color={AppColors.primaryColor} />
                    <Text style={[styles.customDatesTitle, { color: isDark ? '#F8FAFC' : '#0F172A' }]}>
                      Custom Session Dates
                    </Text>
                  </View>
                  <View style={[styles.badgePill, { backgroundColor: AppColors.primaryColor }]}>
                    <Text style={styles.badgePillText}>
                      {customDatesList.length} date{customDatesList.length === 1 ? '' : 's'}
                    </Text>
                  </View>
                </View>

                {/* Add Date Input Row */}
                <View style={styles.addDateInputRow}>
                  <View style={{ flex: 1 }}>
                    <DatePickerField
                      compact
                      value={newCustomDateInput}
                      minDate={toIsoDate(new Date())}
                      onChange={setNewCustomDateInput}
                    />
                  </View>
                  <TouchableOpacity
                    style={[styles.addDateBtn, { backgroundColor: AppColors.primaryColor }]}
                    onPress={handleAddCustomDate}
                  >
                    <MaterialIcons name="add" size={18} color="#FFFFFF" />
                    <Text style={styles.addDateBtnText}>Add</Text>
                  </TouchableOpacity>
                </View>

                {/* Quick Add Presets */}
                <View style={styles.presetChipsRow}>
                  <Text style={[styles.presetLabel, { color: isDark ? '#CBD5E1' : '#64748B' }]}>
                    Quick Presets:
                  </Text>
                  <TouchableOpacity
                    style={styles.presetChip}
                    onPress={() => handleAddPresetDays(1)}
                  >
                    <Text style={styles.presetChipText}>+ Tomorrow</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.presetChip}
                    onPress={() => handleAddPresetDays(2)}
                  >
                    <Text style={styles.presetChipText}>+ 2 Days</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.presetChip}
                    onPress={() => handleAddPresetDays(3)}
                  >
                    <Text style={styles.presetChipText}>+ 3 Days</Text>
                  </TouchableOpacity>
                </View>

                {/* Selected Dates Badges */}
                <View style={styles.datesChipsContainer}>
                  {customDatesList.length === 0 ? (
                    <Text style={{ fontSize: 12, color: AppColors.warningAmber }}>
                      No dates selected yet. Enter a date and tap Add.
                    </Text>
                  ) : (
                    customDatesList.map((dStr) => (
                      <View key={dStr} style={styles.dateTag}>
                        <Text style={styles.dateTagText}>{formatIsoToDDMMYYYY(dStr)}</Text>
                        <TouchableOpacity
                          onPress={() => handleRemoveCustomDate(dStr)}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        >
                          <MaterialIcons name="close" size={14} color={AppColors.primaryColor} />
                        </TouchableOpacity>
                      </View>
                    ))
                  )}
                </View>
              </View>
            )}

            {/* Section 3: Activity / Ongoing Section Dropdown */}
            <DropdownSelect
              label="Activity / Workout Program"
              required
              value={selectedSectionId}
              onSelect={(val) => setSelectedSectionId(val)}
              options={activeDayPassCategories.map((cat) => ({
                value: cat.value,
                label: cat.label,
              }))}
            />

            {/* Section 4: Personal Trainer Add-On Dropdown */}
            <DropdownSelect
              label="Personal Trainer Add-on (Optional)"
              value={selectedTrainerId}
              onSelect={(val) => setSelectedTrainerId(val)}
              options={[
                { value: 'none', label: 'No Trainer', subtitle: 'General gym floor access' },
                ...gymTrainers.map((tr) => {
                  const fee = Number(tr.trainerPricing?.singleSession || 0);
                  return {
                    value: String(tr._id || tr.id || tr.employeeId),
                    label: tr.name,
                    subtitle: fee > 0 ? `+₹${fee} / session` : tr.specialty || 'Trainer',
                  };
                }),
              ]}
            />

            {/* Section 5: Date & Slot Details */}
            {sessionTier !== 'CUSTOM' && (
              <View style={styles.formGroup}>
                <View style={styles.rowTwoCols}>
                  <View style={{ flex: 1 }}>
                    <DatePickerField
                      label={sessionTier === 'WEEKLY' ? 'Pass Start Date' : 'Session Date'}
                      value={startDate}
                      minDate={toIsoDate(new Date())}
                      onChange={setStartDate}
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <DropdownSelect
                      label="Slot Time"
                      value={timeSlot}
                      onSelect={(val) => setTimeSlot(val)}
                      options={DEFAULT_TIME_SLOTS.map((slot) => ({ value: slot, label: slot }))}
                    />
                  </View>
                </View>
              </View>
            )}

            {/* Section 6: Payment Method & Fee */}
            <View style={styles.formGroup}>
              <Text style={[styles.groupHeading, { color: isDark ? '#E2E8F0' : '#334155' }]}>
                Payment & Gate Entry
              </Text>

              <View style={styles.rowTwoCols}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: isDark ? '#CBD5E1' : '#475569' }]}>
                    Pass Fee (₹) <Text style={styles.requiredStar}>*</Text>
                  </Text>
                  <TextInput
                    value={amount}
                    onChangeText={(val) => {
                      setIsPriceCustomized(true);
                      setAmount(val);
                    }}
                    keyboardType="numeric"
                    style={[
                      styles.textInput,
                      {
                        backgroundColor: isDark ? AppColors.darkSurface : '#F8FAFC',
                        borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
                        color: isDark ? '#FFFFFF' : '#0F172A',
                        fontWeight: '700',
                        fontSize: 15,
                      },
                    ]}
                  />
                </View>

                <View style={{ flex: 1.2 }}>
                  <DropdownSelect
                    label="Payment Channel"
                    required
                    value={paymentMethod}
                    onSelect={(val) => setPaymentMethod(val)}
                    options={PAYMENT_METHODS.map((pm) => ({
                      value: pm.key,
                      label: pm.label,
                    }))}
                  />
                </View>
              </View>

              {/* Live Price Breakdown Banner */}
              <View
                style={[
                  styles.priceBreakdownBanner,
                  {
                    backgroundColor: isDark ? '#141B29' : '#F8FAFC',
                    borderColor: isDark ? '#243044' : '#E2E8F0',
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.priceBreakdownTitle, { color: isDark ? '#F8FAFC' : '#0F172A' }]}>
                    Total Payable:
                  </Text>
                  <Text style={[styles.priceBreakdownSub, { color: isDark ? '#94A3B8' : '#64748B' }]}>
                    {sessionTier === 'PER_DAY'
                      ? '1 Day Single Session'
                      : sessionTier === 'WEEKLY'
                      ? '7 Consecutive Days Access'
                      : `${customDatesList.length || 1} Selected Session Date(s)`}
                    {selectedTrainer ? ` + ${selectedTrainer.name}` : ''}
                  </Text>
                </View>
                <View style={[styles.autoCalcTag, { backgroundColor: AppColors.primaryColor }]}>
                  <Text style={styles.autoCalcTagText}>₹{amount}</Text>
                </View>
              </View>

              {/* Entry Status Dropdown */}
              <View style={{ marginTop: 12 }}>
                <DropdownSelect
                  label="Initial Entry Status"
                  required
                  value={entryStatus}
                  onSelect={(val) => setEntryStatus(val)}
                  options={ENTRY_STATUSES.map((st) => ({
                    value: st.key,
                    label: st.label,
                    subtitle: st.desc,
                  }))}
                />
              </View>
            </View>
          </ScrollView>

          {/* Sticky Bottom Footer Actions */}
          <View
            style={[
              styles.actionFooter,
              {
                borderTopColor: isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9',
              },
            ]}
          >
            <TouchableOpacity
              style={[
                styles.cancelBtn,
                {
                  backgroundColor: isDark ? AppColors.darkSurface : '#F1F5F9',
                  borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
                },
              ]}
              onPress={onClose}
              disabled={isSubmitting}
            >
              <Text style={[styles.cancelBtnText, { color: isDark ? '#94A3B8' : '#64748B' }]}>
                Cancel
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.submitBtn,
                { backgroundColor: AppColors.primaryColor, opacity: isSubmitting ? 0.75 : 1 },
              ]}
              onPress={handleSubmit}
              disabled={isSubmitting}
              activeOpacity={0.85}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <MaterialIcons name="add-task" size={18} color="#FFFFFF" />
                  <Text style={styles.submitBtnText}>Confirm & Create</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 18,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 163, 184, 0.2)',
    marginBottom: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  headerIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(124, 58, 237, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  sheetSubtitle: {
    fontSize: 11,
    marginTop: 1,
  },
  closeBtn: {
    padding: 4,
  },
  scrollBody: {
    paddingBottom: 16,
  },
  formGroup: {
    marginTop: 14,
  },
  groupHeading: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  inputWrap: {
    marginBottom: 10,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 5,
  },
  requiredStar: {
    color: '#EF4444',
  },
  textInput: {
    height: 44,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 13.5,
  },
  rowTwoCols: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 10,
  },
  phoneInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderWidth: 1,
    borderRadius: 10,
  },
  countryCodeBox: {
    paddingHorizontal: 10,
    borderRightWidth: 1,
    borderRightColor: 'rgba(148, 163, 184, 0.25)',
  },
  countryCodeText: {
    fontSize: 13,
    fontWeight: '700',
  },
  phoneTextInput: {
    flex: 1,
    height: 44,
    paddingHorizontal: 10,
    fontSize: 13.5,
  },
  tierSelectorRow: {
    flexDirection: 'row',
    gap: 8,
  },
  tierCard: {
    flex: 1,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  tierCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 3,
  },
  tierTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  tierSub: {
    fontSize: 10,
  },
  customDatesBox: {
    marginTop: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  customDatesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  customDatesTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  badgePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    backgroundColor: '#7C3AED',
  },
  badgePillText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  addDateInputRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  customDateInput: {
    flex: 1,
    height: 38,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 12.5,
  },
  addDateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 8,
    gap: 4,
  },
  addDateBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  presetChipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  presetLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  presetChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(0, 56, 130, 0.1)',
  },
  presetChipText: {
    color: AppColors.primaryColor,
    fontSize: 10.5,
    fontWeight: '600',
  },
  datesChipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  dateTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
    gap: 6,
  },
  dateTagText: {
    fontSize: 11.5,
    color: AppColors.primaryColor,
    fontWeight: '600',
  },
  activityOptionsList: {
    gap: 8,
  },
  activityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  activityCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  activityIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityCardTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  activityCardSub: {
    fontSize: 10.5,
    marginTop: 1,
  },
  radioCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  radioInnerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
  },
  trainersScroll: {
    flexDirection: 'row',
  },
  trainerChipCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    marginRight: 8,
    gap: 6,
  },
  trainerChipText: {
    fontSize: 12,
  },
  timeSlotChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    marginRight: 6,
  },
  timeSlotChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  payMethodsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  payMethodBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    gap: 4,
  },
  payMethodText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  priceBreakdownBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 10,
  },
  priceBreakdownTitle: {
    fontSize: 11,
    fontWeight: '700',
  },
  priceBreakdownSub: {
    fontSize: 10.5,
    marginTop: 1,
  },
  autoCalcTag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#10B981',
  },
  autoCalcTagText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
  },
  statusOptionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statusCard: {
    flex: 1,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  statusCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 2,
  },
  statusCardTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  statusCardSub: {
    fontSize: 10,
  },
  actionFooter: {
    flexDirection: 'row',
    gap: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    marginTop: 6,
  },
  cancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  submitBtn: {
    flex: 1.6,
    height: 46,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    elevation: 3,
    shadowColor: AppColors.primaryColor,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});

