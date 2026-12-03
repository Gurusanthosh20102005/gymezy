import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  Modal,
  ActivityIndicator,
  Switch,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { AppColors } from '../theme/appTheme';
import { useToast } from './CustomScaffoldMessage';
import { useAuth } from '../context/AuthContext';
import { apiService } from '../services/apiService';
import { ClockTimePickerModal } from './ClockTimePickerModal';
import { pickImageFromDevice, capturePhotoFromCamera } from '../utils/filePickerUtils';
import {
  validateName,
  validateMobile,
  validateEmail,
  validateDateString,
  validateTimeRange,
  validatePositiveNumber,
  sanitizeMobile,
  regionFromCountryCode,
} from '../utils/formValidation';

export const TEMP_ROLES = ['Trainer'];

export const DAYS_OF_WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const PAY_TYPES = [
  { key: 'Hourly', label: 'Per Hour' },
  { key: 'Session', label: 'Per Session' },
  { key: 'Daily', label: 'Daily' },
  { key: 'Weekly', label: 'Weekly' },
  { key: 'Monthly', label: 'Monthly' },
];

export const PAY_FREQUENCIES = [
  'Daily',
  'Weekly',
  'Monthly',
  'Per Session',
  'Per Hour',
];

export const TIME_OPTIONS = [
  '05:00 AM', '05:30 AM', '06:00 AM', '06:30 AM', '07:00 AM', '07:30 AM',
  '08:00 AM', '08:30 AM', '09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM',
  '11:00 AM', '11:30 AM', '12:00 PM', '12:30 PM', '01:00 PM', '01:30 PM',
  '02:00 PM', '02:30 PM', '03:00 PM', '03:30 PM', '04:00 PM', '04:30 PM',
  '05:00 PM', '05:30 PM', '06:00 PM', '06:30 PM', '07:00 PM', '07:30 PM',
  '08:00 PM', '08:30 PM', '09:00 PM', '09:30 PM', '10:00 PM', '10:30 PM',
];

const formatDateDDMMYYYY = (d) => {
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
};

const parseDDMMYYYYToDate = (str) => {
  const match = String(str ?? '').trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!match) return new Date();
  return new Date(`${match[3]}-${match[2]}-${match[1]}T00:00:00`);
};

export const AddTempStaffModal = ({ visible, initialEmployee = null, onClose, onSuccess }) => {
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const { gym, user } = useAuth();

  // Basic Details
  const [photoUri, setPhotoUri] = useState(null);
  const [name, setName] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('Trainer');
  const [employmentType, setEmploymentType] = useState('Temporary'); // 'Temporary' | 'Part-Time'

  // Temporary Staff Period
  const todayStr = useMemo(() => formatDateDDMMYYYY(new Date()), []);
  const defaultEndStr = useMemo(() => {
    const end = new Date();
    end.setMonth(end.getMonth() + 1);
    return formatDateDDMMYYYY(end);
  }, []);

  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(defaultEndStr);
  const [datePickerTarget, setDatePickerTarget] = useState(null); // 'start' | 'end' | null
  const [calendarCursor, setCalendarCursor] = useState(new Date());

  const openDatePicker = (target) => {
    const raw = target === 'start' ? startDate : endDate;
    const parsed = raw ? parseDDMMYYYYToDate(raw) : null;
    const base = parsed && !isNaN(parsed.getTime()) ? parsed : new Date();
    setCalendarCursor(new Date(base.getFullYear(), base.getMonth(), 1));
    setDatePickerTarget(target);
  };

  // Schedule & Working Days
  const [workingDays, setWorkingDays] = useState(['Mon', 'Wed', 'Fri']);
  const [workingTimeStart, setWorkingTimeStart] = useState('09:00 AM');
  const [workingTimeEnd, setWorkingTimeEnd] = useState('06:00 PM');
  const [isDifferentDays, setIsDifferentDays] = useState(false);
  const [dayWiseHours, setDayWiseHours] = useState({});

  // Pay & Compensation
  const [payType, setPayType] = useState('Hourly');
  const [payAmount, setPayAmount] = useState('500');
  const [payFreq, setPayFreq] = useState('Weekly');
  const [notes, setNotes] = useState('');

  // Trainer Profile & Showcase
  const [description, setDescription] = useState('');
  const [servicesOfferedText, setServicesOfferedText] = useState('');
  const [languagesText, setLanguagesText] = useState('');
  const [certificationsText, setCertificationsText] = useState('');

  // Auxiliary UI States
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [timePickerTarget, setTimePickerTarget] = useState(null); // { type: 'global-start' | 'global-end' | 'day-start' | 'day-end', day?: string }
  const [showPayTypeDropdown, setShowPayTypeDropdown] = useState(false);
  const [showPayFreqDropdown, setShowPayFreqDropdown] = useState(false);

  // Toggle Day Selection
  const handleToggleDay = (day) => {
    if (workingDays.includes(day)) {
      setWorkingDays(workingDays.filter((d) => d !== day));
    } else {
      setWorkingDays([...workingDays, day]);
      if (!dayWiseHours[day]) {
        setDayWiseHours((prev) => ({
          ...prev,
          [day]: { startTime: workingTimeStart, endTime: workingTimeEnd },
        }));
      }
    }
  };

  // Add preset months to end date
  const handleAddMonthsToEndDate = (months) => {
    const base = startDate ? parseDDMMYYYYToDate(startDate) : new Date();
    base.setMonth(base.getMonth() + months);
    setEndDate(formatDateDDMMYYYY(base));
  };

  // Photo Pick Handler
  const handlePickPhoto = async () => {
    const picked = await pickImageFromDevice({
      maxWidth: 800,
      maxHeight: 800,
      maxSizeBytes: 1024 * 1024,
    });
    if (picked) {
      setPhotoUri(picked.fileData || picked.uri);
      showToast({ message: 'Photo selected successfully', isSuccess: true });
    }
  };

  // Reset form
  const [errors, setErrors] = useState({});

  const clearFieldError = (field) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const resetForm = () => {
    setPhotoUri(null);
    setName('');
    setCountryCode('+91');
    setPhone('');
    setEmail('');
    setRole('Trainer');
    setEmploymentType('Temporary');
    setStartDate(todayStr);
    setEndDate(defaultEndStr);
    setDatePickerTarget(null);
    setTimePickerTarget(null);
    setWorkingDays(['Mon', 'Wed', 'Fri']);
    setWorkingTimeStart('09:00 AM');
    setWorkingTimeEnd('06:00 PM');
    setIsDifferentDays(false);
    setDayWiseHours({});
    setPayType('Hourly');
    setPayAmount('500');
    setPayFreq('Weekly');
    setShowPayTypeDropdown(false);
    setShowPayFreqDropdown(false);
    setNotes('');
    setErrors({});
  };

  useEffect(() => {
    if (!visible) {
      resetForm();
      return;
    }
    if (initialEmployee) {
      setPhotoUri(initialEmployee.avatar || null);
      setName(initialEmployee.name || '');
      if (initialEmployee.phone) {
        const parts = String(initialEmployee.phone).split(' ');
        if (parts.length > 1 && parts[0].startsWith('+')) {
          setCountryCode(parts[0]);
          setPhone(parts.slice(1).join(' '));
        } else {
          setCountryCode('+91');
          setPhone(String(initialEmployee.phone).replace(/^\+91\s*/, ''));
        }
      } else {
        setCountryCode('+91');
        setPhone('');
      }
      setEmail(initialEmployee.email || '');
      setRole(initialEmployee.role || 'Trainer');
      setEmploymentType(initialEmployee.type === 'Part-Time' ? 'Part-Time' : 'Temporary');

      const toDDMMYYYY = (val, fallback) => {
        if (!val) return fallback;
        const s = String(val).trim();
        if (/^\d{2}-\d{2}-\d{4}$/.test(s)) return s;
        const d = new Date(s);
        return !isNaN(d.getTime()) ? formatDateDDMMYYYY(d) : fallback;
      };
      setStartDate(toDDMMYYYY(initialEmployee.schedule?.startDate, todayStr));
      setEndDate(toDDMMYYYY(initialEmployee.schedule?.endDate, defaultEndStr));

      const schedDays = Array.isArray(initialEmployee.schedule?.workingDays) && initialEmployee.schedule.workingDays.length > 0
        ? initialEmployee.schedule.workingDays
        : ['Mon', 'Wed', 'Fri'];
      setWorkingDays(schedDays);
      setWorkingTimeStart(initialEmployee.schedule?.workingTimeStart || '09:00 AM');
      setWorkingTimeEnd(initialEmployee.schedule?.workingTimeEnd || '06:00 PM');
      setIsDifferentDays(Boolean(initialEmployee.schedule?.isDifferentDays));

      const hoursMap = {};
      if (Array.isArray(initialEmployee.schedule?.dayWiseHours)) {
        initialEmployee.schedule.dayWiseHours.forEach((item) => {
          if (item?.day) {
            hoursMap[item.day] = {
              startTime: item.startTime || initialEmployee.schedule?.workingTimeStart || '09:00 AM',
              endTime: item.endTime || initialEmployee.schedule?.workingTimeEnd || '06:00 PM',
            };
          }
        });
      }
      setDayWiseHours(hoursMap);

      setPayType(initialEmployee.compensation?.payType || 'Hourly');
      setPayAmount(String(initialEmployee.compensation?.payAmount ?? initialEmployee.salary ?? 500));
      setPayFreq(initialEmployee.compensation?.payFreq || 'Weekly');
      setNotes(initialEmployee.notes || '');
      setErrors({});
    } else {
      resetForm();
    }
  }, [visible, initialEmployee]);

  const handleClose = () => {
    resetForm();
    onClose?.();
  };

  // Submit Handler matching exact Website Logic & form-input-validation rules
  const handleSubmit = async () => {
    const nextErrors = {};
    const nameRes = validateName(name, { label: 'full name' });
    if (!nameRes.valid) nextErrors.name = nameRes.message;

    const phoneRes = validateMobile(phone, countryCode);
    if (!phoneRes.valid) nextErrors.phone = phoneRes.message;

    const emailRes = validateEmail(email, { required: false });
    if (!emailRes.valid) nextErrors.email = emailRes.message;

    if (employmentType === 'Temporary') {
      const startRes = validateDateString(startDate, 'start date');
      if (!startRes.valid) nextErrors.startDate = startRes.message;
      const endRes = validateDateString(endDate, 'end date');
      if (!endRes.valid) nextErrors.endDate = endRes.message;
      if (startRes.valid && endRes.valid) {
        const startObj = parseDDMMYYYYToDate(startRes.normalized);
        const endObj = parseDDMMYYYYToDate(endRes.normalized);
        if (startObj && endObj && endObj < startObj) {
          nextErrors.endDate = 'End date cannot be earlier than start date';
        }
      }
    } else if (employmentType === 'Part-Time') {
      if (workingDays.length === 0) {
        nextErrors.workingDays = 'Please select at least one working day';
      }
      if (!isDifferentDays) {
        const timeRes = validateTimeRange(workingTimeStart, workingTimeEnd);
        if (!timeRes.valid) nextErrors.workingTime = timeRes.message;
      } else {
        for (const d of workingDays) {
          const s = dayWiseHours[d]?.startTime || workingTimeStart;
          const e = dayWiseHours[d]?.endTime || workingTimeEnd;
          const timeRes = validateTimeRange(s, e);
          if (!timeRes.valid) {
            nextErrors.workingTime = `${d}: ${timeRes.message}`;
            break;
          }
        }
      }
    }

    const payRes = validatePositiveNumber(payAmount, { label: 'pay amount', min: 1 });
    if (!payRes.valid) nextErrors.payAmount = payRes.message;

    setErrors(nextErrors);
    const firstError = Object.values(nextErrors)[0];
    if (firstError) {
      showToast({ message: firstError, isError: true });
      return;
    }

    setIsSubmitting(true);
    try {
      const activeGymId = gym?._id || gym?.id || user?.gymId || user?.gym?._id || user?.gym?.id;
      const activeGymPartnerId = gym?.partnerId || user?.gym?.partnerId || user?.partnerId || 'GYM1';
      const activeGymName = gym?.name || user?.gym?.name || 'Main Facility';

      const todayFormatted = new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

      const dayWiseArray = isDifferentDays
        ? workingDays.map((d) => ({
            day: d,
            startTime: dayWiseHours[d]?.startTime || workingTimeStart,
            endTime: dayWiseHours[d]?.endTime || workingTimeEnd,
          }))
        : [];

      const payload = {
        gymId: activeGymId,
        gymPartnerId: activeGymPartnerId,
        gymName: activeGymName,
        name: name.trim(),
        role: role || 'Trainer',
        phone: `${countryCode || '+91'} ${phone.trim()}`.trim(),
        email: email.trim() || `${name.trim().toLowerCase().replace(/\s+/g, '')}@gymezy.com`,
        avatar: photoUri || '',
        joinDate: todayFormatted,
        status: 'Active',
        attendance: 'Present',
        accessType: 'Employee',
        approvalStatus: 'Approved',
        pendingAction: 'NONE',
        type: employmentType || 'Temporary', // 'Temporary' or 'Part-Time'
        schedule: {
          workingDays: employmentType === 'Part-Time' ? workingDays : [],
          workingTimeStart,
          workingTimeEnd,
          isDifferentDays: employmentType === 'Part-Time' ? isDifferentDays : false,
          dayWiseHours: employmentType === 'Part-Time' ? dayWiseArray : [],
          startDate: employmentType === 'Temporary' ? (validateDateString(startDate, 'start date').normalized || startDate) : '',
          endDate: employmentType === 'Temporary' ? (validateDateString(endDate, 'end date').normalized || endDate) : '',
        },
        compensation: {
          payType,
          payAmount: Number(payAmount) || 500,
          payFreq,
        },
        notes: notes.trim(),
        ...(role === 'Trainer' ? {
          description: description.trim(),
          aboutMe: description.trim(),
          servicesOffered: servicesOfferedText.split(',').map((s) => s.trim()).filter(Boolean),
          languages: languagesText.split(',').map((s) => s.trim()).filter(Boolean),
          certifications: certificationsText.split(',').map((s) => s.trim()).filter(Boolean),
        } : {}),
      };

      const editId = initialEmployee?._id || initialEmployee?.id;
      const res = editId
        ? await apiService.updateEmployee(editId, payload)
        : await apiService.createEmployee(payload);
      showToast({
        message: editId
          ? `${employmentType} staff "${name.trim()}" updated successfully!`
          : `${employmentType} staff "${name.trim()}" added successfully!`,
        isSuccess: true,
      });

      resetForm();
      onClose?.();
      onSuccess?.(res);
    } catch (err) {
      showToast({ message: err.message || 'Failed to add staff', isError: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Modal
        visible={visible}
        transparent
        animationType="slide"
        onRequestClose={handleClose}
      >
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: isDark ? AppColors.darkCard : '#FFFFFF',
                maxHeight: '92%',
                paddingBottom: Math.max(insets.bottom, 24) + 16,
              },
            ]}
          >
            {/* Header */}
            <View style={styles.modalHeader}>
              <View style={styles.headerLeft}>
                <View style={[styles.headerIconWrap, { backgroundColor: isDark ? 'rgba(0, 56, 130, 0.25)' : '#EEF4FF' }]}>
                  <MaterialIcons name="group-add" size={20} color={AppColors.primaryColor} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.modalTitle, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
                    {initialEmployee ? 'Edit Temp / Part-Time Staff' : 'Add Temp / Part-Time Staff'}
                  </Text>
                  <Text style={[styles.modalSub, { color: isDark ? 'rgba(255,255,255,0.6)' : '#64748B' }]}>
                    Quick onboarding for visiting trainers & shift staff
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                onPress={handleClose}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                style={styles.closeBtn}
              >
                <MaterialIcons name="close" size={22} color={isDark ? '#FFFFFF' : '#0F172A'} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={{ flexGrow: 1, flexShrink: 1 }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.scrollContent}
            >
              {/* Photo & Name Card */}
              <View style={styles.photoAndNameCard}>
                <TouchableOpacity onPress={handlePickPhoto} activeOpacity={0.8} style={styles.photoWrap}>
                  {photoUri ? (
                    <Image source={{ uri: photoUri }} style={styles.photoImg} />
                  ) : (
                    <View
                      style={[
                        styles.photoPlaceholder,
                        {
                          backgroundColor: isDark ? AppColors.darkSurface : '#F8FAFC',
                          borderColor: isDark ? AppColors.darkBorder : '#CBD5E1',
                        },
                      ]}
                    >
                      <MaterialIcons name="add-a-photo" size={22} color={AppColors.primaryColor} />
                      <Text style={styles.photoPlaceholderText}>Photo</Text>
                    </View>
                  )}
                  <View style={styles.photoEditBadge}>
                    <MaterialIcons name="edit" size={12} color="#FFFFFF" />
                  </View>
                </TouchableOpacity>

                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: isDark ? '#E2E8F0' : '#334155' }]}>
                    Full Name <Text style={styles.requiredStar}>*</Text>
                  </Text>
                  <TextInput
                    value={name}
                    onChangeText={(val) => {
                      setName(val);
                      clearFieldError('name');
                    }}
                    onBlur={() => {
                      const res = validateName(name, { label: 'full name' });
                      if (!res.valid) setErrors((prev) => ({ ...prev, name: res.message }));
                    }}
                    placeholder="e.g. Ramesh Kumar"
                    placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                    style={[
                      styles.input,
                      {
                        backgroundColor: isDark ? AppColors.darkSurface : '#F8FAFC',
                        borderColor: errors.name ? '#EF4444' : isDark ? AppColors.darkBorder : '#E2E8F0',
                        color: isDark ? '#FFFFFF' : '#0F172A',
                      },
                    ]}
                  />
                  {errors.name && (
                    <Text style={{ fontSize: 11, color: '#EF4444', marginTop: 4 }}>{errors.name}</Text>
                  )}
                </View>
              </View>

              {/* Phone & Email */}
              <View style={styles.rowTwoCols}>
                <View style={{ flex: 1.1 }}>
                  <Text style={[styles.fieldLabel, { color: isDark ? '#E2E8F0' : '#334155' }]}>
                    Phone Number <Text style={styles.requiredStar}>*</Text>
                  </Text>
                  <View
                    style={[
                      styles.phoneInputWrap,
                      {
                        backgroundColor: isDark ? AppColors.darkSurface : '#F8FAFC',
                        borderColor: errors.phone ? '#EF4444' : isDark ? AppColors.darkBorder : '#E2E8F0',
                      },
                    ]}
                  >
                    <TouchableOpacity
                      onPress={() => {
                        setCountryCode((prev) => (prev === '+91' ? '+1' : '+91'));
                        clearFieldError('phone');
                      }}
                      style={styles.countryCodeBadge}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.countryCodeText, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
                        {countryCode}
                      </Text>
                    </TouchableOpacity>
                    <TextInput
                      value={phone}
                      onChangeText={(val) => {
                        const region = regionFromCountryCode(countryCode) || 'IN';
                        setPhone(sanitizeMobile(val, region, { pasted: val.length > 10, cap: true }));
                        clearFieldError('phone');
                      }}
                      onBlur={() => {
                        const res = validateMobile(phone, countryCode);
                        if (!res.valid) setErrors((prev) => ({ ...prev, phone: res.message }));
                      }}
                      keyboardType="phone-pad"
                      placeholder="9876543210"
                      placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                      style={[styles.phoneTextInput, { color: isDark ? '#FFFFFF' : '#0F172A' }]}
                    />
                  </View>
                  {errors.phone && (
                    <Text style={{ fontSize: 11, color: '#EF4444', marginTop: 4 }}>{errors.phone}</Text>
                  )}
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: isDark ? '#E2E8F0' : '#334155' }]}>
                    Email ID (Optional)
                  </Text>
                  <TextInput
                    value={email}
                    onChangeText={(val) => {
                      setEmail(val);
                      clearFieldError('email');
                    }}
                    onBlur={() => {
                      const res = validateEmail(email, { required: false });
                      if (!res.valid) setErrors((prev) => ({ ...prev, email: res.message }));
                    }}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    placeholder="staff@gymezy.com"
                    placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                    style={[
                      styles.input,
                      {
                        backgroundColor: isDark ? AppColors.darkSurface : '#F8FAFC',
                        borderColor: errors.email ? '#EF4444' : isDark ? AppColors.darkBorder : '#E2E8F0',
                        color: isDark ? '#FFFFFF' : '#0F172A',
                      },
                    ]}
                  />
                  {errors.email && (
                    <Text style={{ fontSize: 11, color: '#EF4444', marginTop: 4 }}>{errors.email}</Text>
                  )}
                </View>
              </View>

              {/* Role / Designation */}
              <View style={styles.sectionBlock}>
                <Text style={[styles.fieldLabel, { color: isDark ? '#E2E8F0' : '#334155' }]}>
                  Role / Designation <Text style={styles.requiredStar}>*</Text>
                </Text>
                <View style={styles.chipsWrap}>
                  {TEMP_ROLES.map((r) => {
                    const isSelected = role === r;
                    return (
                      <TouchableOpacity
                        key={r}
                        style={[
                          styles.chipItem,
                          isSelected
                            ? {
                                backgroundColor: AppColors.primaryColor,
                                borderColor: AppColors.primaryColor,
                              }
                            : {
                                backgroundColor: isDark ? AppColors.darkSurface : '#F1F5F9',
                                borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
                              },
                        ]}
                        onPress={() => setRole(r)}
                        activeOpacity={0.8}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            {
                              color: isSelected ? '#FFFFFF' : isDark ? '#CBD5E1' : '#475569',
                              fontWeight: isSelected ? '700' : '500',
                            },
                          ]}
                        >
                          {r}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Employment Type Selection (Temporary vs Part-Time) */}
              <View style={styles.sectionBlock}>
                <Text style={[styles.fieldLabel, { color: isDark ? '#E2E8F0' : '#334155' }]}>
                  Employment Type <Text style={styles.requiredStar}>*</Text>
                </Text>

                <View style={styles.typeCardsRow}>
                  {/* Temporary Card */}
                  <TouchableOpacity
                    style={[
                      styles.typeCard,
                      employmentType === 'Temporary'
                        ? {
                            backgroundColor: isDark ? 'rgba(0, 56, 130, 0.2)' : '#EEF4FF',
                            borderColor: AppColors.primaryColor,
                          }
                        : {
                            backgroundColor: isDark ? AppColors.darkSurface : '#FFFFFF',
                            borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
                          },
                    ]}
                    onPress={() => setEmploymentType('Temporary')}
                    activeOpacity={0.85}
                  >
                    <View style={styles.typeCardHeader}>
                      <MaterialIcons
                        name="event"
                        size={19}
                        color={employmentType === 'Temporary' ? AppColors.primaryColor : '#94A3B8'}
                      />
                      <Text
                        style={[
                          styles.typeCardTitle,
                          {
                            color:
                              employmentType === 'Temporary'
                                ? AppColors.primaryColor
                                : isDark
                                ? '#FFFFFF'
                                : '#0F172A',
                          },
                        ]}
                      >
                        Temporary
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.typeCardSub,
                        { color: isDark ? 'rgba(255,255,255,0.6)' : '#64748B' },
                      ]}
                    >
                      For a specific period (start & end date)
                    </Text>
                  </TouchableOpacity>

                  {/* Part-Time Card */}
                  <TouchableOpacity
                    style={[
                      styles.typeCard,
                      employmentType === 'Part-Time'
                        ? {
                            backgroundColor: isDark ? 'rgba(0, 56, 130, 0.2)' : '#EEF4FF',
                            borderColor: AppColors.primaryColor,
                          }
                        : {
                            backgroundColor: isDark ? AppColors.darkSurface : '#FFFFFF',
                            borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
                          },
                    ]}
                    onPress={() => setEmploymentType('Part-Time')}
                    activeOpacity={0.85}
                  >
                    <View style={styles.typeCardHeader}>
                      <MaterialIcons
                        name="schedule"
                        size={19}
                        color={employmentType === 'Part-Time' ? AppColors.primaryColor : '#94A3B8'}
                      />
                      <Text
                        style={[
                          styles.typeCardTitle,
                          {
                            color:
                              employmentType === 'Part-Time'
                                ? AppColors.primaryColor
                                : isDark
                                ? '#FFFFFF'
                                : '#0F172A',
                          },
                        ]}
                      >
                        Part-Time
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.typeCardSub,
                        { color: isDark ? 'rgba(255,255,255,0.6)' : '#64748B' },
                      ]}
                    >
                      Work specific days or shift timings
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Engagement Period (For Temporary Staff) */}
              {employmentType === 'Temporary' && (
                <View
                  style={[
                    styles.subSectionBox,
                    {
                      backgroundColor: isDark ? AppColors.darkSurface : '#F8FAFC',
                      borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
                    },
                  ]}
                >
                  <View style={styles.subSectionHeader}>
                    <MaterialIcons name="date-range" size={17} color={AppColors.primaryColor} />
                    <Text style={[styles.subSectionTitle, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
                      Engagement Period (For Temporary Staff)
                    </Text>
                  </View>

                  <View style={styles.rowTwoCols}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.fieldLabel, { color: isDark ? '#E2E8F0' : '#334155' }]}>
                        Start Date (DD-MM-YYYY)
                      </Text>
                      <TouchableOpacity
                        activeOpacity={0.75}
                        onPress={() => openDatePicker('start')}
                        style={[
                          styles.input,
                          styles.datePickerBtn,
                          {
                            backgroundColor: isDark ? AppColors.darkSurface : '#FFFFFF',
                            borderColor: errors.startDate ? '#EF4444' : isDark ? AppColors.darkBorder : '#E2E8F0',
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 13.5, fontWeight: '600', color: startDate ? (isDark ? '#FFFFFF' : '#0F172A') : '#94A3B8' }}>
                          {startDate || 'Select Date'}
                        </Text>
                        <MaterialIcons name="calendar-today" size={16} color={AppColors.primaryColor} />
                      </TouchableOpacity>
                      {errors.startDate && (
                        <Text style={{ fontSize: 11, color: '#EF4444', marginTop: 4 }}>{errors.startDate}</Text>
                      )}
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={[styles.fieldLabel, { color: isDark ? '#E2E8F0' : '#334155' }]}>
                        End Date (DD-MM-YYYY)
                      </Text>
                      <TouchableOpacity
                        activeOpacity={0.75}
                        onPress={() => openDatePicker('end')}
                        style={[
                          styles.input,
                          styles.datePickerBtn,
                          {
                            backgroundColor: isDark ? AppColors.darkSurface : '#FFFFFF',
                            borderColor: errors.endDate ? '#EF4444' : isDark ? AppColors.darkBorder : '#E2E8F0',
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 13.5, fontWeight: '600', color: endDate ? (isDark ? '#FFFFFF' : '#0F172A') : '#94A3B8' }}>
                          {endDate || 'Select Date'}
                        </Text>
                        <MaterialIcons name="calendar-today" size={16} color={AppColors.primaryColor} />
                      </TouchableOpacity>
                      {errors.endDate && (
                        <Text style={{ fontSize: 11, color: '#EF4444', marginTop: 4 }}>{errors.endDate}</Text>
                      )}
                    </View>
                  </View>

                  {/* Quick Duration Buttons */}
                  <View style={styles.durationChipsRow}>
                    <Text style={[styles.durationChipsLabel, { color: isDark ? '#94A3B8' : '#64748B' }]}>
                      Quick Duration:
                    </Text>
                    {[
                      { label: '+1 Month', months: 1 },
                      { label: '+3 Months', months: 3 },
                      { label: '+6 Months', months: 6 },
                    ].map((opt) => (
                      <TouchableOpacity
                        key={opt.label}
                        style={[
                          styles.durationChip,
                          {
                            backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#FFFFFF',
                            borderColor: isDark ? AppColors.darkBorder : '#CBD5E1',
                          },
                        ]}
                        onPress={() => handleAddMonthsToEndDate(opt.months)}
                      >
                        <Text style={[styles.durationChipText, { color: isDark ? '#E2E8F0' : '#334155' }]}>
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}

              {/* Working Schedule (For Part-Time Staff) */}
              {employmentType === 'Part-Time' && (
                <View
                  style={[
                    styles.subSectionBox,
                    {
                      backgroundColor: isDark ? AppColors.darkSurface : '#F8FAFC',
                      borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
                    },
                  ]}
                >
                  <View style={styles.subSectionHeader}>
                    <MaterialIcons name="event-available" size={17} color={AppColors.primaryColor} />
                    <Text style={[styles.subSectionTitle, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
                      Schedule (For Part-Time Staff)
                    </Text>
                  </View>

                  {/* Days of week selector */}
                  <Text style={[styles.fieldLabel, { color: isDark ? '#E2E8F0' : '#334155', marginBottom: 8 }]}>
                    Working Days <Text style={styles.requiredStar}>*</Text>
                  </Text>
                  <View style={styles.daysRow}>
                    {DAYS_OF_WEEK.map((day) => {
                      const isSelected = workingDays.includes(day);
                      return (
                        <TouchableOpacity
                          key={day}
                          style={[
                            styles.dayBtn,
                            isSelected
                              ? {
                                  backgroundColor: AppColors.primaryColor,
                                  borderColor: AppColors.primaryColor,
                                }
                              : {
                                  backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#FFFFFF',
                                  borderColor: isDark ? AppColors.darkBorder : '#CBD5E1',
                                },
                          ]}
                          onPress={() => handleToggleDay(day)}
                        >
                          <Text
                            style={[
                              styles.dayBtnText,
                              {
                                color: isSelected ? '#FFFFFF' : isDark ? '#94A3B8' : '#475569',
                                fontWeight: isSelected ? '700' : '600',
                              },
                            ]}
                          >
                            {day}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {/* Standard Hours */}
                  {!isDifferentDays && (
                    <View style={styles.rowTwoCols}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.fieldLabel, { color: isDark ? '#E2E8F0' : '#334155' }]}>
                          Shift Start
                        </Text>
                        <TouchableOpacity
                          style={[
                            styles.timeBtn,
                            {
                              backgroundColor: isDark ? AppColors.darkCard : '#FFFFFF',
                              borderColor: errors.workingTime ? '#EF4444' : isDark ? AppColors.darkBorder : '#E2E8F0',
                            },
                          ]}
                          onPress={() => {
                            clearFieldError('workingTime');
                            setTimePickerTarget({ type: 'global-start' });
                          }}
                        >
                          <MaterialIcons name="schedule" size={16} color={AppColors.primaryColor} />
                          <Text style={[styles.timeBtnText, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
                            {workingTimeStart}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      <View style={{ flex: 1 }}>
                        <Text style={[styles.fieldLabel, { color: isDark ? '#E2E8F0' : '#334155' }]}>
                          Shift End
                        </Text>
                        <TouchableOpacity
                          style={[
                            styles.timeBtn,
                            {
                              backgroundColor: isDark ? AppColors.darkCard : '#FFFFFF',
                              borderColor: errors.workingTime ? '#EF4444' : isDark ? AppColors.darkBorder : '#E2E8F0',
                            },
                          ]}
                          onPress={() => {
                            clearFieldError('workingTime');
                            setTimePickerTarget({ type: 'global-end' });
                          }}
                        >
                          <MaterialIcons name="schedule" size={16} color={AppColors.primaryColor} />
                          <Text style={[styles.timeBtnText, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
                            {workingTimeEnd}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                  {errors.workingTime && (
                    <Text style={{ fontSize: 11, color: '#EF4444', marginTop: 4 }}>{errors.workingTime}</Text>
                  )}

                  {/* Different time for different days toggle */}
                  <View style={styles.diffDaysToggleRow}>
                    <Text style={[styles.diffDaysText, { color: isDark ? '#CBD5E1' : '#475569' }]}>
                      Different time for different days
                    </Text>
                    <Switch
                      value={isDifferentDays}
                      onValueChange={setIsDifferentDays}
                      trackColor={{ false: '#94A3B8', true: AppColors.primaryColor }}
                      thumbColor="#FFFFFF"
                    />
                  </View>

                  {/* Day-Wise Hours List */}
                  {isDifferentDays && (
                    <View style={styles.dayWiseContainer}>
                      {workingDays.length === 0 ? (
                        <Text style={{ fontSize: 12, color: AppColors.warningAmber, marginVertical: 6 }}>
                          Please select working days first.
                        </Text>
                      ) : (
                        workingDays.map((day) => {
                          const start = dayWiseHours[day]?.startTime || workingTimeStart;
                          const end = dayWiseHours[day]?.endTime || workingTimeEnd;
                          return (
                            <View key={day} style={styles.dayWiseRow}>
                              <View style={styles.dayWiseBadge}>
                                <Text style={styles.dayWiseBadgeText}>{day}</Text>
                              </View>

                              <TouchableOpacity
                                style={[
                                  styles.dayWiseTimeBtn,
                                  {
                                    backgroundColor: isDark ? AppColors.darkCard : '#FFFFFF',
                                    borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
                                  },
                                ]}
                                onPress={() => setTimePickerTarget({ type: 'day-start', day })}
                              >
                                <Text style={[styles.dayWiseTimeText, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
                                  {start}
                                </Text>
                              </TouchableOpacity>

                              <Text style={{ color: isDark ? '#64748B' : '#94A3B8' }}>-</Text>

                              <TouchableOpacity
                                style={[
                                  styles.dayWiseTimeBtn,
                                  {
                                    backgroundColor: isDark ? AppColors.darkCard : '#FFFFFF',
                                    borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
                                  },
                                ]}
                                onPress={() => setTimePickerTarget({ type: 'day-end', day })}
                              >
                                <Text style={[styles.dayWiseTimeText, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
                                  {end}
                                </Text>
                              </TouchableOpacity>
                            </View>
                          );
                        })
                      )}
                    </View>
                  )}
                </View>
              )}

              {/* Pay / Compensation */}
              <View
                style={[
                  styles.subSectionBox,
                  {
                    backgroundColor: isDark ? AppColors.darkSurface : '#F8FAFC',
                    borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
                  },
                ]}
              >
                <View style={styles.subSectionHeader}>
                  <MaterialIcons name="payments" size={17} color={AppColors.primaryColor} />
                  <Text style={[styles.subSectionTitle, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
                    Pay & Compensation
                  </Text>
                </View>

                {/* Pay Type & Amount */}
                <View style={styles.rowTwoCols}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: isDark ? '#E2E8F0' : '#334155' }]}>
                      Pay Type <Text style={styles.requiredStar}>*</Text>
                    </Text>
                    <TouchableOpacity
                      style={[
                        styles.input,
                        {
                          backgroundColor: isDark ? AppColors.darkCard : '#FFFFFF',
                          borderColor: showPayTypeDropdown ? AppColors.primaryColor : (isDark ? AppColors.darkBorder : '#E2E8F0'),
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          height: 44,
                        },
                      ]}
                      onPress={() => {
                        setShowPayTypeDropdown(!showPayTypeDropdown);
                        setShowPayFreqDropdown(false);
                      }}
                      activeOpacity={0.8}
                    >
                      <Text style={{ fontSize: 13.5, fontWeight: '600', color: isDark ? '#FFFFFF' : '#0F172A' }}>
                        {PAY_TYPES.find((pt) => pt.key === payType)?.label || payType}
                      </Text>
                      <MaterialIcons
                        name={showPayTypeDropdown ? 'keyboard-arrow-up' : 'keyboard-arrow-down'}
                        size={20}
                        color={isDark ? '#94A3B8' : '#64748B'}
                      />
                    </TouchableOpacity>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: isDark ? '#E2E8F0' : '#334155' }]}>
                      Amount (₹) <Text style={styles.requiredStar}>*</Text>
                    </Text>
                    <TextInput
                      value={payAmount}
                      onChangeText={(val) => {
                        setPayAmount(val.replace(/[^\d.]/g, ''));
                        clearFieldError('payAmount');
                      }}
                      onBlur={() => {
                        const res = validatePositiveNumber(payAmount, { label: 'pay amount', min: 1 });
                        if (!res.valid) setErrors((prev) => ({ ...prev, payAmount: res.message }));
                      }}
                      keyboardType="numeric"
                      placeholder="500"
                      placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                      style={[
                        styles.input,
                        {
                          height: 44,
                          backgroundColor: isDark ? AppColors.darkCard : '#FFFFFF',
                          borderColor: errors.payAmount ? '#EF4444' : isDark ? AppColors.darkBorder : '#E2E8F0',
                          color: isDark ? '#FFFFFF' : '#0F172A',
                          fontWeight: '700',
                        },
                      ]}
                    />
                    {errors.payAmount && (
                      <Text style={{ fontSize: 11, color: '#EF4444', marginTop: 4 }}>{errors.payAmount}</Text>
                    )}
                  </View>
                </View>

                {showPayTypeDropdown && (
                  <View
                    style={{
                      backgroundColor: isDark ? AppColors.darkCard : '#FFFFFF',
                      borderWidth: 1,
                      borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
                      borderRadius: 12,
                      marginTop: 8,
                      overflow: 'hidden',
                    }}
                  >
                    {PAY_TYPES.map((pt) => {
                      const isSelected = payType === pt.key;
                      return (
                        <TouchableOpacity
                          key={pt.key}
                          style={{
                            paddingVertical: 11,
                            paddingHorizontal: 14,
                            backgroundColor: isSelected
                              ? (isDark ? 'rgba(0, 56, 130, 0.28)' : '#EFF6FF')
                              : 'transparent',
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            borderBottomWidth: 1,
                            borderBottomColor: isDark ? 'rgba(255,255,255,0.05)' : '#F1F5F9',
                          }}
                          onPress={() => {
                            setPayType(pt.key);
                            setShowPayTypeDropdown(false);
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 13,
                              fontWeight: isSelected ? '700' : '500',
                              color: isSelected ? AppColors.primaryColor : (isDark ? '#FFFFFF' : '#0F172A'),
                            }}
                          >
                            {pt.label}
                          </Text>
                          {isSelected && <MaterialIcons name="check" size={18} color={AppColors.primaryColor} />}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}

                {/* Payout Frequency Dropdown */}
                <View style={{ marginTop: 12 }}>
                  <Text style={[styles.fieldLabel, { color: isDark ? '#E2E8F0' : '#334155' }]}>
                    Payment Frequency <Text style={styles.requiredStar}>*</Text>
                  </Text>
                  <TouchableOpacity
                    style={[
                      styles.input,
                      {
                        backgroundColor: isDark ? AppColors.darkCard : '#FFFFFF',
                        borderColor: showPayFreqDropdown ? AppColors.primaryColor : (isDark ? AppColors.darkBorder : '#E2E8F0'),
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        height: 44,
                      },
                    ]}
                    onPress={() => {
                      setShowPayFreqDropdown(!showPayFreqDropdown);
                      setShowPayTypeDropdown(false);
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={{ fontSize: 13.5, fontWeight: '600', color: isDark ? '#FFFFFF' : '#0F172A' }}>
                      {payFreq}
                    </Text>
                    <MaterialIcons
                      name={showPayFreqDropdown ? 'keyboard-arrow-up' : 'keyboard-arrow-down'}
                      size={20}
                      color={isDark ? '#94A3B8' : '#64748B'}
                    />
                  </TouchableOpacity>
                  {showPayFreqDropdown && (
                    <View
                      style={{
                        backgroundColor: isDark ? AppColors.darkCard : '#FFFFFF',
                        borderWidth: 1,
                        borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
                        borderRadius: 12,
                        marginTop: 8,
                        overflow: 'hidden',
                      }}
                    >
                      {PAY_FREQUENCIES.map((f) => {
                        const isSelected = payFreq === f;
                        return (
                          <TouchableOpacity
                            key={f}
                            style={{
                              paddingVertical: 11,
                              paddingHorizontal: 14,
                              backgroundColor: isSelected
                                ? (isDark ? 'rgba(0, 56, 130, 0.28)' : '#EFF6FF')
                                : 'transparent',
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              borderBottomWidth: 1,
                              borderBottomColor: isDark ? 'rgba(255,255,255,0.05)' : '#F1F5F9',
                            }}
                            onPress={() => {
                              setPayFreq(f);
                              setShowPayFreqDropdown(false);
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 13,
                                fontWeight: isSelected ? '700' : '500',
                                color: isSelected ? AppColors.primaryColor : (isDark ? '#FFFFFF' : '#0F172A'),
                              }}
                            >
                              {f}
                            </Text>
                            {isSelected && <MaterialIcons name="check" size={18} color={AppColors.primaryColor} />}
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}
                </View>
              </View>

              {/* Additional Notes */}
              <View style={styles.sectionBlock}>
                <Text style={[styles.fieldLabel, { color: isDark ? '#E2E8F0' : '#334155' }]}>
                  Additional Notes (Optional)
                </Text>
                <TextInput
                  value={notes}
                  onChangeText={setNotes}
                  multiline
                  numberOfLines={2}
                  placeholder="Enter any additional shift instructions or qualifications..."
                  placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                  style={[
                    styles.textArea,
                    {
                      backgroundColor: isDark ? AppColors.darkSurface : '#F8FAFC',
                      borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
                      color: isDark ? '#FFFFFF' : '#0F172A',
                    },
                  ]}
                />
              </View>

              {/* Deactivation Notice Banner */}
              <View
                style={[
                  styles.deactivationBanner,
                  {
                    backgroundColor: isDark ? AppColors.darkSurface : '#F8FAFC',
                    borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
                  },
                ]}
              >
                <MaterialIcons name="info-outline" size={18} color={isDark ? '#94A3B8' : '#64748B'} />
                <Text style={[styles.deactivationBannerText, { color: isDark ? '#CBD5E1' : '#475569' }]}>
                  Temporary staff will be automatically deactivated after the engagement end date.
                </Text>
              </View>

              {role === 'Trainer' && (
                <View style={styles.sectionBlock}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: AppColors.primaryPurple || '#6930b9', marginBottom: 10, textTransform: 'uppercase' }}>
                    Trainer Profile & Showcase
                  </Text>
                  <Text style={[styles.fieldLabel, { color: isDark ? '#E2E8F0' : '#334155' }]}>
                    About Me / Trainer Description
                  </Text>
                  <TextInput
                    style={[
                      styles.textArea,
                      {
                        marginBottom: 12,
                        backgroundColor: isDark ? AppColors.darkSurface : '#F8FAFC',
                        borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
                        color: isDark ? '#FFFFFF' : '#0F172A',
                      },
                    ]}
                    multiline
                    numberOfLines={3}
                    placeholder="Highlight coaching background, specialties, and training philosophy..."
                    placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                    value={description}
                    onChangeText={setDescription}
                  />
                  <Text style={[styles.fieldLabel, { color: isDark ? '#E2E8F0' : '#334155' }]}>
                    Services Offered (comma-separated)
                  </Text>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        marginBottom: 12,
                        backgroundColor: isDark ? AppColors.darkSurface : '#F8FAFC',
                        borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
                        color: isDark ? '#FFFFFF' : '#0F172A',
                      },
                    ]}
                    placeholder="e.g. Weight Loss, HIIT, Strength Training"
                    placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                    value={servicesOfferedText}
                    onChangeText={setServicesOfferedText}
                  />
                  <Text style={[styles.fieldLabel, { color: isDark ? '#E2E8F0' : '#334155' }]}>
                    Languages (comma-separated)
                  </Text>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        marginBottom: 12,
                        backgroundColor: isDark ? AppColors.darkSurface : '#F8FAFC',
                        borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
                        color: isDark ? '#FFFFFF' : '#0F172A',
                      },
                    ]}
                    placeholder="e.g. English, Hindi, Tamil"
                    placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                    value={languagesText}
                    onChangeText={setLanguagesText}
                  />
                  <Text style={[styles.fieldLabel, { color: isDark ? '#E2E8F0' : '#334155' }]}>
                    Certifications (comma-separated)
                  </Text>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        backgroundColor: isDark ? AppColors.darkSurface : '#F8FAFC',
                        borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
                        color: isDark ? '#FFFFFF' : '#0F172A',
                      },
                    ]}
                    placeholder="e.g. ACE, NASM, CrossFit L1"
                    placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                    value={certificationsText}
                    onChangeText={setCertificationsText}
                  />
                </View>
              )}
            </ScrollView>

            {/* Modal Action Buttons (Fixed Footer) */}
            <View
              style={[
                styles.actionBtnRow,
                {
                  paddingTop: 12,
                  marginTop: 6,
                  borderTopWidth: 1,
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
                onPress={handleClose}
                disabled={isSubmitting}
              >
                <Text style={[styles.cancelBtnText, { color: isDark ? '#94A3B8' : '#64748B' }]}>
                  Cancel
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.submitBtn, { backgroundColor: AppColors.primaryColor }]}
                onPress={handleSubmit}
                disabled={isSubmitting}
                activeOpacity={0.88}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <MaterialIcons name="check" size={18} color="#FFFFFF" />
                    <Text style={styles.submitBtnText}>
                      {initialEmployee ? 'Save Changes' : 'Add Staff'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Auxiliary Calendar Picker Modal */}
      <Modal
        visible={!!datePickerTarget}
        transparent
        animationType="fade"
        onRequestClose={() => setDatePickerTarget(null)}
      >
        <View style={styles.calendarOverlay}>
          <View style={[styles.calendarCard, { backgroundColor: isDark ? AppColors.darkCard : '#FFFFFF' }]}>
            <View style={styles.calendarHeader}>
              <TouchableOpacity
                onPress={() => setCalendarCursor((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}
                style={styles.calendarNavBtn}
              >
                <MaterialIcons name="chevron-left" size={22} color={isDark ? '#FFFFFF' : '#0F172A'} />
              </TouchableOpacity>
              <Text style={[styles.calendarMonthTitle, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
                {calendarCursor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              </Text>
              <TouchableOpacity
                onPress={() => setCalendarCursor((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}
                style={styles.calendarNavBtn}
              >
                <MaterialIcons name="chevron-right" size={22} color={isDark ? '#FFFFFF' : '#0F172A'} />
              </TouchableOpacity>
            </View>

            <View style={styles.calendarWeekRow}>
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                <Text key={d} style={[styles.calendarWeekText, { color: isDark ? '#94A3B8' : '#64748B' }]}>
                  {d}
                </Text>
              ))}
            </View>

            <View style={styles.calendarGrid}>
              {(() => {
                const year = calendarCursor.getFullYear();
                const month = calendarCursor.getMonth();
                const firstDay = new Date(year, month, 1).getDay();
                const daysInMonth = new Date(year, month + 1, 0).getDate();
                const selectedRaw = datePickerTarget === 'start' ? startDate : endDate;
                const todayMidnight = new Date();
                todayMidnight.setHours(0, 0, 0, 0);
                const parsedStart = startDate ? parseDDMMYYYYToDate(startDate) : null;
                if (parsedStart) parsedStart.setHours(0, 0, 0, 0);
                const minDate = datePickerTarget === 'end' && parsedStart && !isNaN(parsedStart.getTime())
                  ? parsedStart
                  : todayMidnight;

                const cells = [];
                for (let i = 0; i < firstDay; i++) {
                  cells.push(<View key={`empty-${i}`} style={styles.calendarCell} />);
                }
                for (let day = 1; day <= daysInMonth; day++) {
                  const dateObj = new Date(year, month, day);
                  dateObj.setHours(0, 0, 0, 0);
                  const isDisabled = dateObj < minDate;
                  const formatted = formatDateDDMMYYYY(dateObj);
                  const isSelected = formatted === selectedRaw;
                  const isToday = formatted === todayStr;
                  cells.push(
                    <TouchableOpacity
                      key={day}
                      disabled={isDisabled}
                      onPress={() => {
                        if (datePickerTarget === 'start') {
                          setStartDate(formatted);
                          clearFieldError('startDate');
                          const parsedEnd = endDate ? parseDDMMYYYYToDate(endDate) : null;
                          if (parsedEnd && parsedEnd < dateObj) {
                            setErrors((prev) => ({
                              ...prev,
                              endDate: 'End date cannot be earlier than start date',
                            }));
                          } else {
                            clearFieldError('endDate');
                          }
                        } else {
                          setEndDate(formatted);
                          clearFieldError('endDate');
                        }
                        setDatePickerTarget(null);
                      }}
                      style={[
                        styles.calendarCell,
                        isSelected && !isDisabled && { backgroundColor: AppColors.primaryColor, borderRadius: 20 },
                        !isSelected && isToday && !isDisabled && { borderWidth: 1, borderColor: AppColors.primaryColor, borderRadius: 20 },
                        isDisabled && { opacity: 0.3 },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 13.5,
                          fontWeight: isSelected || isToday ? '700' : '500',
                          color: isSelected && !isDisabled ? '#FFFFFF' : isDark ? '#FFFFFF' : '#0F172A',
                        }}
                      >
                        {day}
                      </Text>
                    </TouchableOpacity>
                  );
                }
                return cells;
              })()}
            </View>

            <TouchableOpacity
              onPress={() => setDatePickerTarget(null)}
              style={[styles.calendarCloseBtn, { borderColor: isDark ? AppColors.darkBorder : '#E2E8F0' }]}
            >
              <Text style={{ fontSize: 13.5, fontWeight: '700', color: isDark ? '#E2E8F0' : '#475569' }}>
                Cancel
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Auxiliary Clock Time Picker */}
      <ClockTimePickerModal
        visible={!!timePickerTarget}
        title={
          timePickerTarget?.type === 'global-start' || timePickerTarget?.type === 'day-start'
            ? 'Select Start Time'
            : 'Select End Time'
        }
        value={
          timePickerTarget?.type === 'global-start'
            ? workingTimeStart
            : timePickerTarget?.type === 'global-end'
            ? workingTimeEnd
            : timePickerTarget?.type === 'day-start' && timePickerTarget?.day
            ? dayWiseHours[timePickerTarget.day]?.startTime || workingTimeStart
            : timePickerTarget?.type === 'day-end' && timePickerTarget?.day
            ? dayWiseHours[timePickerTarget.day]?.endTime || workingTimeEnd
            : workingTimeStart
        }
        onCancel={() => setTimePickerTarget(null)}
        onConfirm={(slot) => {
          if (!timePickerTarget) return;
          const { type, day } = timePickerTarget;
          if (type === 'global-start') setWorkingTimeStart(slot);
          else if (type === 'global-end') setWorkingTimeEnd(slot);
          else if (type === 'day-start' && day) {
            setDayWiseHours((prev) => ({
              ...prev,
              [day]: { ...(prev[day] || {}), startTime: slot },
            }));
          } else if (type === 'day-end' && day) {
            setDayWiseHours((prev) => ({
              ...prev,
              [day]: { ...(prev[day] || {}), endTime: slot },
            }));
          }
          setTimePickerTarget(null);
        }}
      />
    </>
  );
};

const styles = StyleSheet.create({
  datePickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  calendarOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  calendarCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 20,
    padding: 18,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  calendarNavBtn: {
    padding: 6,
    borderRadius: 8,
  },
  calendarMonthTitle: {
    fontSize: 15.5,
    fontWeight: '800',
  },
  calendarWeekRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  calendarWeekText: {
    width: '14.285%',
    textAlign: 'center',
    fontSize: 11.5,
    fontWeight: '700',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calendarCell: {
    width: '14.285%',
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 2,
  },
  calendarCloseBtn: {
    marginTop: 14,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 163, 184, 0.2)',
    marginBottom: 12,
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
  modalTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  modalSub: {
    fontSize: 11,
    marginTop: 1,
  },
  closeBtn: {
    padding: 4,
  },
  scrollContent: {
    paddingBottom: 20,
  },
  photoAndNameCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 14,
  },
  photoWrap: {
    position: 'relative',
  },
  photoImg: {
    width: 68,
    height: 68,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: AppColors.primaryColor,
  },
  photoPlaceholder: {
    width: 68,
    height: 68,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  photoPlaceholderText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: AppColors.primaryColor,
  },
  photoEditBadge: {
    position: 'absolute',
    bottom: -3,
    right: -3,
    backgroundColor: AppColors.primaryColor,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    marginBottom: 5,
  },
  requiredStar: {
    color: AppColors.dangerRed,
  },
  input: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
  },
  rowTwoCols: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  phoneInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
  },
  countryCodeBadge: {
    paddingHorizontal: 10,
    borderRightWidth: 1,
    borderRightColor: 'rgba(148, 163, 184, 0.25)',
    justifyContent: 'center',
    height: '100%',
  },
  countryCodeText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  phoneTextInput: {
    flex: 1,
    height: '100%',
    paddingHorizontal: 10,
    fontSize: 13,
  },
  sectionBlock: {
    marginBottom: 14,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chipItem: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  chipItemMini: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 11.5,
  },
  typeCardsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  typeCard: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 12,
  },
  typeCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  typeCardTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  typeCardSub: {
    fontSize: 10,
    lineHeight: 14,
  },
  subSectionBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginBottom: 14,
  },
  subSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  subSectionTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  durationChipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    flexWrap: 'wrap',
  },
  durationChipsLabel: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  durationChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  durationChipText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  dayBtn: {
    width: 40,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayBtnText: {
    fontSize: 11,
  },
  timeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    gap: 6,
  },
  timeBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  diffDaysToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    marginTop: 4,
  },
  diffDaysText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  dayWiseContainer: {
    marginTop: 8,
    gap: 6,
  },
  dayWiseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dayWiseBadge: {
    width: 40,
    alignItems: 'center',
  },
  dayWiseBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#7C3AED',
  },
  dayWiseTimeBtn: {
    flex: 1,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayWiseTimeText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  textArea: {
    minHeight: 56,
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    fontSize: 12.5,
    textAlignVertical: 'top',
  },
  deactivationBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 16,
  },
  deactivationBannerText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '500',
    lineHeight: 16,
  },
  actionBtnRow: {
    flexDirection: 'row',
    gap: 12,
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
  timePickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  timePickerContent: {
    width: '90%',
    maxWidth: 360,
    borderRadius: 18,
    padding: 18,
    elevation: 8,
  },
  timePickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 163, 184, 0.2)',
    marginBottom: 12,
  },
  timePickerTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  timeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  timeSlotPill: {
    width: '30%',
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeSlotText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
});
