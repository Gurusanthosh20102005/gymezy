import React, { useState, useMemo, useEffect } from 'react';
import { useDispatch } from 'react-redux';
import {
  Card,
  Row,
  Col,
  Tag,
  Button,
  Typography,
  Avatar,
  Tabs,
  Table,
  Badge,
  Descriptions,
  Space,
  Input,
  Select,
  Divider,
  message,
  Image,
  Rate,
  Dropdown,
  Modal,
  Form,
  InputNumber,
  Checkbox,
  Radio,
  Segmented,
  Progress,
  Empty,
} from 'antd';
import {
  EnvironmentOutlined,
  PhoneOutlined,
  MailOutlined,
  CalendarOutlined,
  ShopOutlined,
  DollarOutlined,
  PictureOutlined,
  CheckCircleOutlined,
  FileTextOutlined,
  SaveOutlined,
  UserOutlined,
  SearchOutlined,
  EditOutlined,
  AimOutlined,
  CheckOutlined,
  CloseOutlined,
  CloseCircleOutlined,
  ClockCircleOutlined,
  TeamOutlined,
  InfoCircleOutlined,
  ExclamationCircleOutlined,
  EyeOutlined,
  FireOutlined,
  ThunderboltOutlined,
  IdcardOutlined,
  StarFilled,
  StarOutlined,
  BankOutlined,
  GlobalOutlined,
  SafetyCertificateOutlined,
  CheckCircleFilled,
  InstagramOutlined,
  WhatsAppOutlined,
  LinkOutlined,
} from '@ant-design/icons';
import { useTheme } from '../../theme/ThemeContext';
import { apiClient } from '../../services/apiClient';
import { fetchGyms } from '../../redux/slices/gymSlice';
import { BANKS, getBankByName } from '../../utils/bankData';
import {
  validateEmail,
  validatePhone,
  validatePersonName,
  validateGymName,
  validateNoEmojiText,
  validateYearEstablished,
  validateGstNumber,
  validatePanNumber,
  toAntdValidator,
} from '../../utils/validationUtils';

const { Title, Text, Paragraph } = Typography;
const { Option } = Select;
const { TextArea } = Input;

const hasValidProfilePic = (avatar) => {
  if (!avatar || typeof avatar !== 'string') return false;
  const trimmed = avatar.trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return false;
  if (trimmed.includes('dicebear.com')) return false;
  return true;
};

const getGymLogoSrc = (gym) => {
  if (!gym) return '';
  // 1. Direct logo fileData (Base64 WebP/PNG)
  if (gym.logo && typeof gym.logo.fileData === 'string' && gym.logo.fileData.trim()) {
    return gym.logo.fileData.trim();
  }
  // 2. Direct logo URL/string
  if (typeof gym.logo === 'string' && gym.logo.trim()) {
    return gym.logo.trim();
  }
  // 3. logoUrl convenience field
  if (typeof gym.logoUrl === 'string' && gym.logoUrl.trim()) {
    return gym.logoUrl.trim();
  }
  // 4. coverPhoto fileData
  if (gym.coverPhoto && typeof gym.coverPhoto.fileData === 'string' && gym.coverPhoto.fileData.trim()) {
    return gym.coverPhoto.fileData.trim();
  }
  // 5. coverPhoto URL/string
  if (typeof gym.coverPhoto === 'string' && gym.coverPhoto.trim()) {
    return gym.coverPhoto.trim();
  }
  // 6. coverPhotoUrl convenience field
  if (typeof gym.coverPhotoUrl === 'string' && gym.coverPhotoUrl.trim()) {
    return gym.coverPhotoUrl.trim();
  }
  // 7. imageUrl or image
  if (typeof gym.imageUrl === 'string' && gym.imageUrl.trim()) {
    return gym.imageUrl.trim();
  }
  if (typeof gym.image === 'string' && gym.image.trim()) {
    return gym.image.trim();
  }
  if (typeof gym.thumbnailImage === 'string' && gym.thumbnailImage.trim()) {
    return gym.thumbnailImage.trim();
  }
  // 8. Gallery / images array
  if (Array.isArray(gym.images) && gym.images.length > 0 && typeof gym.images[0] === 'string' && gym.images[0].trim()) {
    return gym.images[0].trim();
  }
  if (Array.isArray(gym.galleryPhotos) && gym.galleryPhotos.length > 0 && gym.galleryPhotos[0]?.fileData) {
    return gym.galleryPhotos[0].fileData.trim();
  }
  return '';
};

// Helper function to extract initials
const getGymInitials = (name) => {
  if (!name || typeof name !== 'string') return 'GY';
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'GY';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
};

const DAYS_OF_WEEK = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

const getDayByDaySchedule = (gym) => {
  const oh = gym?.openingHours || {};
  const scheduleArray = Array.isArray(oh.schedule) && oh.schedule.length > 0 ? oh.schedule : null;

  return DAYS_OF_WEEK.map((dayName) => {
    if (scheduleArray) {
      const found = scheduleArray.find((s) => s.day?.toLowerCase() === dayName.toLowerCase());
      if (found) {
        if (!found.isOpen || found.mode === 'CLOSED') {
          return { day: dayName, isOpen: false, text: 'Closed', mode: 'CLOSED' };
        }
        if (found.mode === 'SPLIT_SHIFT') {
          const mOpen = found.morningShift?.openTime || oh.morningOpen || '05:30 AM';
          const mClose = found.morningShift?.closeTime || oh.morningClose || '11:30 AM';
          const eOpen = found.eveningShift?.openTime || oh.eveningOpen || '04:30 PM';
          const eClose = found.eveningShift?.closeTime || oh.eveningClose || '10:30 PM';
          return {
            day: dayName,
            isOpen: true,
            text: `${mOpen} – ${mClose} & ${eOpen} – ${eClose}`,
            mode: 'SPLIT_SHIFT',
            morning: `${mOpen} – ${mClose}`,
            evening: `${eOpen} – ${eClose}`,
          };
        }
        if (found.mode === '24_HOURS') {
          return { day: dayName, isOpen: true, text: '24 Hours Open', mode: '24_HOURS' };
        }
        return {
          day: dayName,
          isOpen: true,
          text: `${found.openTime || oh.weekdayOpen || '05:30 AM'} – ${found.closeTime || oh.weekdayClose || '10:30 PM'}`,
          mode: 'REGULAR',
        };
      }
    }

    const isWeekend = dayName === 'Saturday' || dayName === 'Sunday';
    const isSunday = dayName === 'Sunday';

    if (oh.mode === '24_HOURS' || oh.is24Hours) {
      return { day: dayName, isOpen: true, text: '24 Hours Open', mode: '24_HOURS' };
    }

    if (oh.mode === 'SPLIT_SHIFT' || oh.isSplitShift) {
      const mOpen = oh.morningOpen || '05:30 AM';
      const mClose = oh.morningClose || (isSunday ? '01:00 PM' : '11:30 AM');
      const eOpen = oh.eveningOpen || '04:30 PM';
      const eClose = oh.eveningClose || (isSunday ? '08:00 PM' : '10:30 PM');
      return {
        day: dayName,
        isOpen: true,
        text: `${mOpen} – ${mClose} & ${eOpen} – ${eClose}`,
        mode: 'SPLIT_SHIFT',
        morning: `${mOpen} – ${mClose}`,
        evening: `${eOpen} – ${eClose}`,
      };
    }

    const openTime = isWeekend ? (oh.weekendOpen || '06:00 AM') : (oh.weekdayOpen || '05:30 AM');
    const closeTime = isSunday
      ? (oh.weekendClose || '08:00 PM')
      : isWeekend
        ? (oh.weekendClose || '09:00 PM')
        : (oh.weekdayClose || '10:30 PM');

    return {
      day: dayName,
      isOpen: true,
      text: `${openTime} – ${closeTime}`,
      mode: 'REGULAR',
    };
  });
};

export const GymDetailsView = ({
  gym,
  allGyms = [],
  onBack,
  onSelectGym,
  onApprove,
  onHold,
  onReject,
  onStatusChange,
}) => {
  const dispatch = useDispatch();
  const { isDarkMode } = useTheme();
  const [editForm] = Form.useForm();
  const watchedTimingMode = Form.useWatch('timingMode', editForm);

  // Basic Gym Details View State
  const [activeTab, setActiveTab] = useState('overview');
  const [adminNote, setAdminNote] = useState(gym?.adminNote || '');
  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingStatusFilter, setBookingStatusFilter] = useState('All');

  const [isHoldModalOpen, setIsHoldModalOpen] = useState(false);
  const [holdNotes, setHoldNotes] = useState(gym?.remark || '');
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectNotes, setRejectNotes] = useState(gym?.remark || '');
  const [isProcessingAction, setIsProcessingAction] = useState(false);

  // Edit Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // Live Activity: Bookings, Created Sections, and Reviews
  const [bookingsData, setBookingsData] = useState([]);
  const [bookingsPagination, setBookingsPagination] = useState({ total: 0, page: 1, limit: 8, pages: 1 });
  const [bookingCounts, setBookingCounts] = useState({ total: 0, memberships: 0, sessions: 0, groupClasses: 0 });
  const [bookingDidYouMean, setBookingDidYouMean] = useState(null);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingPage, setBookingPage] = useState(1);
  const [bookingPageSize, setBookingPageSize] = useState(8);
  const [debouncedBookingSearch, setDebouncedBookingSearch] = useState('');

  const [createdSections, setCreatedSections] = useState([]);
  const [sectionsPagination, setSectionsPagination] = useState({ total: 0, page: 1, limit: 8, totalPages: 1 });
  const [sectionsSummary, setSectionsSummary] = useState({ totalClasses: 0, activeBatches: 0, totalEnrollments: 0, totalCapacity: 0 });
  const [sectionsLoading, setSectionsLoading] = useState(false);
  const [sectionPage, setSectionPage] = useState(1);
  const [sectionPageSize, setSectionPageSize] = useState(8);
  const [sectionSearch, setSectionSearch] = useState('');
  const [debouncedSectionSearch, setDebouncedSectionSearch] = useState('');
  const [sectionStatusFilter, setSectionStatusFilter] = useState('All');

  const [gymReviewsData, setGymReviewsData] = useState(null);
  const [isLoadingGymData, setIsLoadingGymData] = useState(false);
  const [bookingTypeFilter, setBookingTypeFilter] = useState('ALL'); // 'ALL' | 'MEMBERSHIP' | 'GYM_SESSION' | 'GROUP_CLASS'
  const [selectedSectionForModal, setSelectedSectionForModal] = useState(null);
  const [isSectionModalOpen, setIsSectionModalOpen] = useState(false);

  // SaaS Subscription Governance State
  const [subType, setSubType] = useState(gym?.subscriptionType || 'Hybrid');
  const [subStatus, setSubStatus] = useState(gym?.subscriptionStatus || 'Active');
  const [savingSubscription, setSavingSubscription] = useState(false);

  useEffect(() => {
    setSubType(gym?.subscriptionType || 'Hybrid');
    setSubStatus(gym?.subscriptionStatus || 'Active');
  }, [gym?._id, gym?.id, gym?.subscriptionType, gym?.subscriptionStatus]);

  const handleSaveSubscriptionPlan = async () => {
    const gymId = gym?._id || gym?.mongoId || gym?.id;
    if (!gymId) return;
    setSavingSubscription(true);
    try {
      await apiClient.patch(`/admin/subscriptions/${gymId}`, {
        subscriptionType: subType,
        subscriptionStatus: subStatus,
      });
      message.success(`Subscription updated to ${subType} (${subStatus})`);
      if (onSelectGym) {
        onSelectGym({
          ...gym,
          subscriptionType: subType,
          subscriptionStatus: subStatus,
        });
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to update subscription plan');
    } finally {
      setSavingSubscription(false);
    }
  };

  // Debounce search input before hitting backend fuzzy search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedBookingSearch(bookingSearch.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [bookingSearch]);

  // Debounce Group Classes search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSectionSearch(sectionSearch.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [sectionSearch]);

  // Reset to page 1 when filters/search/gym change
  useEffect(() => {
    setBookingPage(1);
  }, [gym?._id, gym?.id, bookingTypeFilter, bookingStatusFilter, debouncedBookingSearch]);

  useEffect(() => {
    setSectionPage(1);
  }, [gym?._id, gym?.id, sectionStatusFilter, debouncedSectionSearch]);

  const loadGymBookings = async () => {
    const gymId = gym?._id || gym?.id || gym?.mongoId;
    if (!gymId) return;
    setBookingsLoading(true);
    try {
      const res = await apiClient.get(`/gyms/${gymId}/bookings`, {
        params: {
          page: bookingPage,
          limit: bookingPageSize,
          category: bookingTypeFilter,
          status: bookingStatusFilter !== 'All' ? bookingStatusFilter : undefined,
          search: debouncedBookingSearch || undefined,
        },
      });
      const payload = res.data?.data || {};
      setBookingsData(Array.isArray(payload.bookings) ? payload.bookings : []);
      if (payload.pagination) {
        setBookingsPagination(payload.pagination);
      }
      if (payload.counts) {
        setBookingCounts(payload.counts);
      }
      setBookingDidYouMean(payload.didYouMean || null);
    } catch (err) {
      console.error('Failed to load gym bookings:', err);
      setBookingsData([]);
    } finally {
      setBookingsLoading(false);
    }
  };

  useEffect(() => {
    loadGymBookings();
  }, [gym?._id, gym?.id, bookingPage, bookingPageSize, bookingTypeFilter, bookingStatusFilter, debouncedBookingSearch]);

  const loadGymSections = async () => {
    const gymId = gym?._id || gym?.id || gym?.mongoId;
    if (!gymId) return;
    setSectionsLoading(true);
    try {
      const res = await apiClient.get('/sections', {
        params: {
          gymId,
          page: sectionPage,
          limit: sectionPageSize,
          search: debouncedSectionSearch || undefined,
          isActive: sectionStatusFilter === 'All' ? undefined : sectionStatusFilter === 'Active' ? 'true' : 'false',
        },
      });
      const sList = Array.isArray(res.data?.data) ? res.data.data : [];
      const meta = res.data?.meta || {};
      setCreatedSections(sList);
      setSectionsPagination({
        total: meta.total ?? sList.length,
        page: meta.page ?? sectionPage,
        limit: meta.limit ?? sectionPageSize,
        totalPages: meta.totalPages ?? 1,
      });
      if (meta.summary) {
        setSectionsSummary(meta.summary);
      } else {
        setSectionsSummary({
          totalClasses: meta.total ?? sList.length,
          activeBatches: sList.filter((s) => s.isActive !== false).length,
          totalEnrollments: sList.reduce((sum, s) => sum + (s.enrolledCount || 0), 0),
          totalCapacity: sList.reduce((sum, s) => sum + (s.maxCapacity || 0), 0),
        });
      }
    } catch (err) {
      console.error('Failed to load gym sections:', err);
      setCreatedSections([]);
    } finally {
      setSectionsLoading(false);
    }
  };

  useEffect(() => {
    loadGymSections();
  }, [gym?._id, gym?.id, sectionPage, sectionPageSize, sectionStatusFilter, debouncedSectionSearch]);

  const loadGymActivity = async () => {
    const gymId = gym?._id || gym?.id || gym?.mongoId;
    if (!gymId) return;
    setIsLoadingGymData(true);
    try {
      const rRes = await apiClient.get(`/gyms/${gymId}/reviews`).catch(() => ({ data: { data: null } }));
      setGymReviewsData(rRes.data?.data || null);
    } catch (err) {
      console.error('Failed to load gym activity:', err);
    } finally {
      setIsLoadingGymData(false);
    }
  };

  useEffect(() => {
    loadGymActivity();
  }, [gym?._id, gym?.id]);

  const handleOpenEditModal = () => {
    if (!gym) return;
    editForm.setFieldsValue({
      name: gym.name || '',
      tagline: gym.tagline || '',
      ownerName: gym.ownerName || gym.fullName || '',
      phone: gym.phone || '',
      email: gym.email || '',
      businessType: gym.businessType || 'Private Limited',
      yearEstablished: gym.yearEstablished || '',
      genderAllowed: gym.genderAllowed || gym.genderPolicy || 'Unisex',
      subscriptionType: gym.subscriptionType || 'Hybrid',
      gstNumber: gym.gstNumber || '',
      panNumber: gym.panNumber || '',

      address: gym.address || gym.fullAddress || '',
      area: gym.area || '',
      city: gym.city || 'Chennai',
      state: gym.state || 'Tamil Nadu',
      pincode: gym.pincode || '',
      landmark: gym.landmark || '',
      googleMapsUrl: gym.googleMapsUrl || gym.socialLinks?.googleBusinessUrl || '',

      timingMode: gym.openingHours?.mode || (gym.openingHours?.is24Hours ? '24_HOURS' : (gym.openingHours?.isSplitShift ? 'SPLIT_SHIFT' : 'REGULAR')),
      weekdayOpen: gym.openingHours?.weekdayOpen || '05:30 AM',
      weekdayClose: gym.openingHours?.weekdayClose || '10:30 PM',
      weekendOpen: gym.openingHours?.weekendOpen || '06:00 AM',
      weekendClose: gym.openingHours?.weekendClose || '09:00 PM',
      morningOpen: gym.openingHours?.morningOpen || '05:30 AM',
      morningClose: gym.openingHours?.morningClose || '11:30 AM',
      eveningOpen: gym.openingHours?.eveningOpen || '04:30 PM',
      eveningClose: gym.openingHours?.eveningClose || '10:30 PM',

      facilities: Array.isArray(gym.facilities) ? gym.facilities : [],
      workouts: Array.isArray(gym.workouts) ? gym.workouts : [],
      amenities: Array.isArray(gym.amenities) ? gym.amenities : [],
      rules: Array.isArray(gym.rules) ? gym.rules : [],
      safety: Array.isArray(gym.safetyMeasures) ? gym.safetyMeasures : (Array.isArray(gym.safety) ? gym.safety : []),

      singleSessionBookingEnabled: gym.singleSessionBookingEnabled !== undefined ? Boolean(gym.singleSessionBookingEnabled) : true,
      singleSessionPrice: gym.singleSessionPrice || gym.pricingPlans?.singleSession || 199,
      weeklyPassPrice: gym.pricingPlans?.weeklyPass || 799,
      monthlyPrice: gym.pricingPlans?.monthly || 1999,
      quarterlyPrice: gym.pricingPlans?.quarterly || 4999,
      halfYearlyPrice: gym.pricingPlans?.halfYearly || 8999,
      annualPrice: gym.pricingPlans?.annual || 14999,
      refundPercentage: gym.refundPercentage ?? 100,
      rescheduleAllowedCount: gym.rescheduleAllowedCount ?? 2,

      floorSpaceSqFt: gym.floorSpaceSqFt || 2000,
      maxFloorCapacity: gym.maxFloorCapacity || 50,
      platformCommission: gym.platformCommission || gym.commissionRate || 10,
      aboutText: gym.aboutText || '',

      accountHolder: gym.bankDetails?.accountHolder || '',
      bankName: gym.bankDetails?.bankName || '',
      accountNumber: gym.bankDetails?.accountNumber || '',
      ifscCode: gym.bankDetails?.ifscCode || '',
      bankAccountType: gym.bankDetails?.accountType || 'Current Account',
      bankBranch: gym.bankDetails?.branch || '',
      upiId: gym.bankDetails?.upiId || '',

      socialWhatsapp: gym.socialLinks?.whatsapp || '',
      socialInstagram: gym.socialLinks?.instagramHandle || '',
      socialWebsite: gym.socialLinks?.website || '',
    });
    setIsEditModalOpen(true);
  };

  const handleSaveGymDetails = async (values) => {
    const gymId = gym?.id || gym?._id;
    if (!gymId) {
      message.error('Gym ID not found.');
      return;
    }

    setSavingEdit(true);
    try {
      const payload = {
        ...values,
        genderAllowed: values.genderAllowed || gym.genderAllowed || 'Unisex',
        commissionRate: values.platformCommission ?? gym.commissionRate ?? 10,
        pricingPlans: {
          ...(gym.pricingPlans || {}),
          singleSession: Number(values.singleSessionPrice) || 0,
          weeklyPass: Number(values.weeklyPassPrice) || 0,
          monthly: Number(values.monthlyPrice) || 0,
          quarterly: Number(values.quarterlyPrice) || 0,
          halfYearly: Number(values.halfYearlyPrice) || 0,
          annual: Number(values.annualPrice) || 0,
        },
        facilities: Array.isArray(values.facilities) ? values.facilities : [],
        workouts: Array.isArray(values.workouts) ? values.workouts : [],
        amenities: Array.isArray(values.amenities) ? values.amenities : [],
        rules: Array.isArray(values.rules) ? values.rules : [],
        safety: Array.isArray(values.safety) ? values.safety : [],
        safetyMeasures: Array.isArray(values.safety) ? values.safety : [],
        bankDetails: {
          ...(gym.bankDetails || {}),
          accountHolder: values.accountHolder || '',
          bankName: values.bankName || '',
          accountNumber: values.accountNumber || '',
          ifscCode: values.ifscCode || '',
          accountType: values.bankAccountType || 'Current Account',
          branch: values.bankBranch || '',
          upiId: values.upiId || '',
        },
        socialLinks: {
          ...(gym.socialLinks || {}),
          whatsapp: values.socialWhatsapp || '',
          instagramHandle: values.socialInstagram || '',
          website: values.socialWebsite || '',
          googleBusinessUrl: values.googleMapsUrl || '',
        },
        openingHours: {
          mode: values.timingMode || gym.openingHours?.mode || 'REGULAR',
          weekdayOpen: values.weekdayOpen || gym.openingHours?.weekdayOpen || '05:30 AM',
          weekdayClose: values.weekdayClose || gym.openingHours?.weekdayClose || '10:30 PM',
          weekendOpen: values.weekendOpen || gym.openingHours?.weekendOpen || '06:00 AM',
          weekendClose: values.weekendClose || gym.openingHours?.weekendClose || '09:00 PM',
          morningOpen: values.morningOpen || gym.openingHours?.morningOpen || '05:30 AM',
          morningClose: values.morningClose || gym.openingHours?.morningClose || '11:30 AM',
          eveningOpen: values.eveningOpen || gym.openingHours?.eveningOpen || '04:30 PM',
          eveningClose: values.eveningClose || gym.openingHours?.eveningClose || '10:30 PM',
          isSplitShift: values.timingMode === 'SPLIT_SHIFT',
          is24Hours: values.timingMode === '24_HOURS',
          isOpenHolidays: values.isOpenHolidays !== false,
        },
      };
      const res = await apiClient.put(`/gyms/${gymId}`, payload);
      if (res.data?.success) {
        message.success(`Gym "${values.name || gym.name}" updated successfully.`);
        setIsEditModalOpen(false);
        const updatedGym = res.data?.data?.gym || res.data?.data;
        if (onSelectGym && updatedGym) {
          onSelectGym({ ...gym, ...updatedGym, id: updatedGym.id || updatedGym._id || gym.id });
        }
        dispatch(fetchGyms());
      } else {
        message.error(res.data?.message || 'Failed to update gym details.');
      }
    } catch (err) {
      message.error(err?.response?.data?.message || err.message || 'Error updating gym details.');
    } finally {
      setSavingEdit(false);
    }
  };

  if (!gym) return null;

  const logoSrc = getGymLogoSrc(gym);
  const locationStr = gym.fullAddress || gym.address || gym.location || `${gym.area || ''}, ${gym.city || ''}`.trim() || 'Address not specified';

  return (
    <div style={{ maxWidth: 1360, margin: '0 auto', paddingBottom: 40 }}>
      {/* REJECTION / HOLD FEEDBACK BANNER */}
      {(gym?.approvalStatus === 'Rejected' || gym?.approvalStatus === 'On Hold') && (
        <div
          style={{
            padding: '14px 18px',
            borderRadius: 10,
            backgroundColor: 'var(--bg-surface-elevated)',
            border: `1px solid ${isDarkMode ? '#1e293b' : '#e2e8f0'}`,
            borderLeft: `3px solid ${gym?.approvalStatus === 'On Hold' ? '#d97706' : '#dc2626'}`,
            marginBottom: 20,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: (gym?.rejectionNote || gym?.remark) ? 6 : 0, flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ExclamationCircleOutlined style={{ fontSize: 15, color: gym?.approvalStatus === 'On Hold' ? '#d97706' : '#dc2626' }} />
              <span style={{ fontWeight: 600, fontSize: 13.5, color: isDarkMode ? '#f8fafc' : '#0f172a' }}>
                {gym?.approvalStatus === 'On Hold' ? 'Application Put On Hold' : 'Rejection Feedback & Requirements'}
              </span>
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 500,
                  color: gym?.approvalStatus === 'On Hold' ? '#d97706' : '#dc2626',
                }}
              >
                · {gym?.approvalStatus === 'On Hold' ? 'On Hold' : 'Rejected'}
              </span>
            </div>
            {gym?.rejectionReason && (
              <span style={{ fontSize: 12, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
                Reason: <span style={{ fontWeight: 500, color: isDarkMode ? '#e2e8f0' : '#0f172a' }}>{gym.rejectionReason}</span>
              </span>
            )}
          </div>
          {(gym?.rejectionNote || gym?.remark) && (
            <div
              style={{
                fontSize: 13,
                color: isDarkMode ? '#94a3b8' : '#475569',
                lineHeight: 1.5,
                paddingLeft: 23,
              }}
            >
              <span style={{ fontWeight: 500, color: isDarkMode ? '#cbd5e1' : '#334155' }}>
                {gym?.approvalStatus === 'On Hold' ? 'Hold Note:' : 'Admin Note:'}
              </span>{' '}
              {gym.rejectionNote || gym.remark}
            </div>
          )}
        </div>
      )}

      {/* PARTNER RESUBMISSION NOTES BANNER */}
      {Boolean(gym?.resubmissionNote) && (
        <div
          style={{
            padding: '16px 20px',
            borderRadius: 8,
            backgroundColor: isDarkMode ? 'rgba(59, 130, 246, 0.08)' : '#eff6ff',
            border: '1px solid #bfdbfe',
            borderLeft: '5px solid #2563eb',
            marginBottom: 20,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <CheckCircleOutlined style={{ fontSize: 18, color: '#2563eb' }} />
              <span style={{ fontWeight: 700, fontSize: 14, color: isDarkMode ? '#f8fafc' : '#0f172a' }}>
                Owner Resubmission Description & Clarifications
              </span>
              <Tag color="processing" style={{ fontWeight: 700 }}>
                Resubmitted by Partner
              </Tag>
            </div>
            {gym?.resubmittedAt && (
              <span style={{ fontSize: 12, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
                Resubmitted on: {new Date(gym.resubmittedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
              </span>
            )}
          </div>
          <div
            style={{
              fontSize: 13,
              color: isDarkMode ? '#cbd5e1' : '#1e3a8a',
              backgroundColor: isDarkMode ? 'rgba(0,0,0,0.25)' : '#ffffff',
              padding: '12px 14px',
              borderRadius: 6,
              border: '1px solid #dbeafe',
              lineHeight: 1.6,
              fontWeight: 500,
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#2563eb', marginBottom: 4 }}>
              Changes & Corrections made by Gym Partner:
            </div>
            {gym.resubmissionNote}
          </div>
        </div>
      )}

      {/* 2. MAIN GYM HERO HEADER CARD */}
      <Card
        style={{
          borderRadius: 16,
          backgroundColor: 'var(--bg-surface-elevated)',
          borderColor: 'var(--border-color)',
          marginBottom: 24,
          overflow: 'hidden',
        }}
        styles={{ body: { padding: 24 } }}
      >
        <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          {/* Gym Logo / Avatar */}
          {logoSrc ? (
            <img
              src={logoSrc}
              alt={gym.name}
              style={{
                width: 100,
                height: 100,
                borderRadius: 16,
                objectFit: 'cover',
                border: `2px solid ${isDarkMode ? '#334155' : '#e2e8f0'}`,
                backgroundColor: isDarkMode ? '#1e293b' : '#f8fafc',
              }}
            />
          ) : (
            <Avatar
              shape="square"
              size={100}
              style={{
                backgroundColor: 'var(--color-primary)',
                color: '#ffffff',
                fontWeight: 900,
                fontSize: 32,
                borderRadius: 16,
              }}
            >
              {getGymInitials(gym.name)}
            </Avatar>
          )}

          {/* Core Info Details */}
          <div style={{ flex: 1, minWidth: 280 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
              {/* Left: Name, Tags, Rating & Address */}
              <div style={{ flex: '1 1 360px', minWidth: 260 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
                  <h1 style={{ fontSize: 22, fontWeight: 600, margin: 0, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                    {gym.name}
                  </h1>
                  {gym.partnerId && !/^[0-9a-fA-F]{24}$/.test(gym.partnerId) && gym.partnerId !== '-' ? (
                    <Tag
                      style={{
                        fontWeight: 600,
                        fontSize: 12,
                        padding: '2px 8px',
                        borderRadius: 6,
                        margin: 0,
                        border: 'none',
                        backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9',
                        color: isDarkMode ? '#cbd5e1' : '#475569',
                      }}
                    >
                      {gym.partnerId}
                    </Tag>
                  ) : (
                    <Tag style={{ fontWeight: 500, fontSize: 12, padding: '2px 8px', borderRadius: 6, margin: 0 }}>
                      -
                    </Tag>
                  )}
                  <Tag
                    color={
                      gym.approvalStatus === 'Approved' || gym.status === 'Active'
                        ? 'success'
                        : gym.approvalStatus === 'Pending Approval'
                          ? 'warning'
                          : 'error'
                    }
                    style={{ fontWeight: 500, fontSize: 12, padding: '2px 8px', borderRadius: 6, margin: 0 }}
                  >
                    {gym.approvalStatus || gym.status || 'Active'}
                  </Tag>
                  <Tag
                    style={{
                      fontWeight: 500,
                      fontSize: 12,
                      padding: '2px 8px',
                      borderRadius: 6,
                      margin: 0,
                      backgroundColor: 'transparent',
                      border: `1px solid ${isDarkMode ? '#334155' : '#e2e8f0'}`,
                      color: isDarkMode ? '#94a3b8' : '#64748b',
                    }}
                  >
                    {gym.subscriptionType || 'Listing Only Tier'}
                  </Tag>
                </div>

                <div
                  style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, cursor: 'pointer' }}
                  onClick={() => setActiveTab('reviews')}
                  title="Click to view all reviews and ratings"
                >
                  <Rate
                    disabled
                    allowHalf
                    value={Number(gymReviewsData?.rating ?? gym.rating ?? 0)}
                    style={{ fontSize: 14 }}
                  />
                  <span style={{ fontSize: 13, fontWeight: 600, color: isDarkMode ? '#f1f5f9' : '#0f172a' }}>
                    {Number(gymReviewsData?.rating ?? gym.rating ?? 0).toFixed(1)}
                  </span>
                  <span style={{ fontSize: 12, color: '#64748b' }}>
                    ({gymReviewsData?.reviewsCount ?? gym.reviewsCount ?? (Array.isArray(gym.ratings) ? gym.ratings.length : 0)} customer reviews)
                  </span>
                </div>

                <div style={{ color: isDarkMode ? '#94a3b8' : '#64748b', fontSize: 13 }}>
                  <EnvironmentOutlined style={{ marginRight: 6, color: isDarkMode ? '#64748b' : '#94a3b8' }} />
                  {locationStr}
                </div>
              </div>

              {/* Right: Actions & Contact Info below Edit */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  {(gym.approvalStatus === 'Pending Approval' || gym.approvalStatus === 'On Hold' || gym.approvalStatus === 'Rejected' || Boolean(gym.pendingChanges && Object.keys(gym.pendingChanges).length > 0) || Boolean(gym.changesCount > 0)) ? (
                    <Space size={8}>
                      <Button
                        danger
                        size="small"
                        disabled={isProcessingAction}
                        onClick={() => setIsRejectModalOpen(true)}
                        style={{ fontWeight: 500, borderRadius: 'var(--radius-base)', height: 32, padding: '0 12px' }}
                      >
                        Reject
                      </Button>
                      <Button
                        size="small"
                        disabled={isProcessingAction}
                        onClick={() => setIsHoldModalOpen(true)}
                        style={{
                          fontWeight: 500,
                          borderRadius: 'var(--radius-base)',
                          borderColor: '#fa8c16',
                          color: '#fa8c16',
                          height: 32,
                          padding: '0 12px',
                        }}
                      >
                        Put on Hold
                      </Button>
                      <Button
                        type="primary"
                        size="small"
                        loading={isProcessingAction}
                        disabled={isProcessingAction}
                        onClick={async () => {
                          if (onApprove) {
                            setIsProcessingAction(true);
                            try {
                              await onApprove(gym);
                            } finally {
                              setIsProcessingAction(false);
                            }
                          }
                        }}
                        style={{
                          fontWeight: 600,
                          backgroundColor: '#16a34a',
                          borderColor: '#16a34a',
                          borderRadius: 'var(--radius-base)',
                          height: 32,
                          padding: '0 12px',
                        }}
                      >
                        Approve & Publish
                      </Button>
                    </Space>
                  ) : (
                    <Dropdown
                      menu={{
                        items: [
                          {
                            key: 'active',
                            label: 'Set Status: Active',
                            onClick: () => onStatusChange && onStatusChange(gym.id || gym._id, 'Active'),
                          },
                          {
                            key: 'inactive',
                            label: 'Set Status: Inactive',
                            onClick: () => onStatusChange && onStatusChange(gym.id || gym._id, 'Inactive'),
                          },
                          {
                            key: 'suspended',
                            label: 'Set Status: Suspended',
                            danger: true,
                            onClick: () => onStatusChange && onStatusChange(gym.id || gym._id, 'Suspended'),
                          },
                        ],
                      }}
                    >
                      <Button size="small" style={{ fontWeight: 500, borderRadius: 'var(--radius-base)', height: 32, padding: '0 12px' }}>
                        Change Status: <span style={{ fontWeight: 600, marginLeft: 4 }}>{gym.status || 'Active'}</span>
                      </Button>
                    </Dropdown>
                  )}

                  <Button
                    size="small"
                    icon={<EditOutlined />}
                    onClick={handleOpenEditModal}
                    style={{ borderRadius: 'var(--radius-base)', fontWeight: 500, borderColor: '#2563eb', color: '#2563eb', height: 32, padding: '0 12px' }}
                  >
                    Edit Gym
                  </Button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, fontSize: 12.5, color: isDarkMode ? '#cbd5e1' : '#475569' }}>
                  <span>
                    <PhoneOutlined style={{ marginRight: 5, color: isDarkMode ? '#64748b' : '#94a3b8' }} />
                    {gym.phone || '—'}
                  </span>
                  <span>
                    <MailOutlined style={{ marginRight: 5, color: isDarkMode ? '#64748b' : '#94a3b8' }} />
                    {gym.email || '—'}
                  </span>
                  <span>
                    <UserOutlined style={{ marginRight: 5, color: isDarkMode ? '#64748b' : '#94a3b8' }} />
                    Partner: <span style={{ fontWeight: 600, color: isDarkMode ? '#f1f5f9' : '#0f172a' }}>{gym.ownerName || gym.fullName || 'Gym Partner'}</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <Divider style={{ margin: '20px 0 16px 0' }} />

        {/* High Impact Key Metrics Row */}
        <Row gutter={[12, 12]}>
          <Col xs={12} sm={8} md={4}>
            <div style={{ padding: '12px 14px', borderRadius: 8, backgroundColor: isDarkMode ? '#0f172a' : '#f8fafc', border: `1px solid ${isDarkMode ? '#1e293b' : '#e2e8f0'}` }}>
              <Text type="secondary" style={{ fontSize: 11, fontWeight: 500, letterSpacing: '0.02em' }}>ACTIVE MEMBERS</Text>
              <div style={{ fontSize: 18, fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a', marginTop: 4 }}>
                {gym.membersCount ?? gym.activeMembers ?? 0}
              </div>
            </div>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <div style={{ padding: '12px 14px', borderRadius: 8, backgroundColor: isDarkMode ? '#0f172a' : '#f8fafc', border: `1px solid ${isDarkMode ? '#1e293b' : '#e2e8f0'}` }}>
              <Text type="secondary" style={{ fontSize: 11, fontWeight: 500, letterSpacing: '0.02em' }}>MONTHLY GMV</Text>
              <div style={{ fontSize: 18, fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a', marginTop: 4 }}>
                ₹{(gym.monthlyRevenue ?? gym.monthlyGmv ?? 0).toLocaleString('en-IN')}
              </div>
            </div>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <div style={{ padding: '12px 14px', borderRadius: 8, backgroundColor: isDarkMode ? '#0f172a' : '#f8fafc', border: `1px solid ${isDarkMode ? '#1e293b' : '#e2e8f0'}` }}>
              <Text type="secondary" style={{ fontSize: 11, fontWeight: 500, letterSpacing: '0.02em' }}>TOTAL BOOKINGS</Text>
              <div style={{ fontSize: 18, fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a', marginTop: 4 }}>
                {bookingCounts.total || gym.totalBookings || gym.bookingsCount || 0}
              </div>
            </div>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <div style={{ padding: '12px 14px', borderRadius: 8, backgroundColor: isDarkMode ? '#0f172a' : '#f8fafc', border: `1px solid ${isDarkMode ? '#1e293b' : '#e2e8f0'}` }}>
              <Text type="secondary" style={{ fontSize: 11, fontWeight: 500, letterSpacing: '0.02em' }}>SINGLE SESSION</Text>
              <div style={{ fontSize: 18, fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a', marginTop: 4 }}>
                ₹{gym.singleSessionPrice ?? gym.pricingPlans?.singleSession ?? (gym.customPricingPlans && gym.customPricingPlans.length > 0 ? gym.customPricingPlans[0].price : 0)}
              </div>
            </div>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <div style={{ padding: '12px 14px', borderRadius: 8, backgroundColor: isDarkMode ? '#0f172a' : '#f8fafc', border: `1px solid ${isDarkMode ? '#1e293b' : '#e2e8f0'}` }}>
              <Text type="secondary" style={{ fontSize: 11, fontWeight: 500, letterSpacing: '0.02em' }}>COMMISSION RATE</Text>
              <div style={{ fontSize: 18, fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a', marginTop: 4 }}>
                {gym.commissionRate ?? gym.platformCommission ?? 10}%
              </div>
            </div>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <div style={{ padding: '12px 14px', borderRadius: 8, backgroundColor: isDarkMode ? '#0f172a' : '#f8fafc', border: `1px solid ${isDarkMode ? '#1e293b' : '#e2e8f0'}` }}>
              <Text type="secondary" style={{ fontSize: 11, fontWeight: 500, letterSpacing: '0.02em' }}>SETTLEMENT</Text>
              <div style={{ fontSize: 18, fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a', marginTop: 4 }}>
                {gym.settlementCycle || gym.bankDetails?.payoutSchedule || 'Monthly (1 Month)'}
              </div>
            </div>
          </Col>
        </Row>
      </Card>

      {/* 3. INTERACTIVE SECTION TABS */}
      {(() => {
        const isUnapprovedGym =
          ['Pending Approval', 'Pending', 'On Hold', 'Rejected'].includes(gym?.approvalStatus) ||
          ['Pending Approval', 'Pending', 'On Hold', 'Rejected'].includes(gym?.status);
        const hiddenTabs = new Set(['bookings', 'classes', 'reviews']);
        const resolvedActiveTab =
          (isUnapprovedGym && hiddenTabs.has(activeTab)) || (!isUnapprovedGym && activeTab === 'audit')
            ? 'overview'
            : activeTab;

        return (
          <Tabs
            activeKey={resolvedActiveTab}
            onChange={setActiveTab}
            className="gym-details-tabs"
            items={[
              {
                key: 'overview',
                label: (
                  <span>
                    <ShopOutlined /> Overview
                  </span>
                ),
                children: (() => {
                  const weekSchedule = getDayByDaySchedule(gym);
                  const gymWorkoutsList = Array.isArray(gym.workouts) ? gym.workouts.filter(Boolean) : [];
                  const gymAmenitiesList = Array.isArray(gym.amenities) && gym.amenities.length > 0
                    ? gym.amenities.filter(Boolean)
                    : Array.isArray(gym.facilities) && gym.facilities.length > 0
                      ? gym.facilities.map((f) => (typeof f === 'string' ? f : f?.name || String(f))).filter(Boolean)
                      : [];
                  const gymRulesList = Array.isArray(gym.rules) ? gym.rules.filter(Boolean) : [];
                  const gymSafetyList = Array.isArray(gym.safetyMeasures) ? gym.safetyMeasures.filter(Boolean) : [];
                  const bank = gym.bankDetails || {};
                  const social = gym.socialLinks || {};

                  return (
                    <Row gutter={[20, 20]}>
                      {/* Left Column: Facility, Workouts, Amenities, Rules, Safety, Session Pricing */}
                      <Col xs={24} lg={14}>
                        {/* 1. Facility & Business Profile */}
                        <Card
                          title="Facility & Business Profile"
                          style={{
                            borderRadius: 14,
                            backgroundColor: 'var(--bg-surface-elevated)',
                            borderColor: 'var(--border-color)',
                            marginBottom: 20,
                          }}
                        >
                          <Descriptions column={{ xs: 1, sm: 2 }} bordered size="small">
                            <Descriptions.Item label="Gym Name">{gym.name}</Descriptions.Item>
                            <Descriptions.Item label="Partner Code">{(gym.partnerId && !/^[0-9a-fA-F]{24}$/.test(gym.partnerId) && gym.partnerId !== '-') ? gym.partnerId : '-'}</Descriptions.Item>
                            <Descriptions.Item label="Gym Type">{gym.gymType || 'Unisex Fitness Center'}</Descriptions.Item>
                            <Descriptions.Item label="Gender Policy">{gym.genderAllowed || 'Unisex'}</Descriptions.Item>
                            <Descriptions.Item label="Owner Name">{gym.ownerName || gym.fullName || '—'}</Descriptions.Item>
                            <Descriptions.Item label="Contact Phone">{gym.phone || '—'}</Descriptions.Item>
                            <Descriptions.Item label="Official Email">{gym.email || '—'}</Descriptions.Item>
                            <Descriptions.Item label="Registered On">
                              {gym.registeredOn || gym.createdAt ? new Date(gym.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Active Partner'}
                            </Descriptions.Item>
                            <Descriptions.Item label="Operating Model" span={2}>
                              <Space align="center" wrap>
                                <span
                                  style={{
                                    fontSize: 12,
                                    fontWeight: 500,
                                    padding: '2px 8px',
                                    borderRadius: 6,
                                    backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9',
                                    color: isDarkMode ? '#cbd5e1' : '#475569',
                                  }}
                                >
                                  {gym.openingHours?.mode === '24_HOURS' ? '24/7 Facility' : (gym.openingHours?.mode === 'SPLIT_SHIFT' ? 'Split Shift' : 'Regular Single Shift')}
                                </span>
                                <span style={{ fontWeight: 500 }}>
                                  {gym.openingHours?.displayText || `${gym.openingHours?.weekdayOpen || '05:30 AM'} - ${gym.openingHours?.weekdayClose || '10:30 PM'}`}
                                </span>
                              </Space>
                            </Descriptions.Item>
                            <Descriptions.Item label="Full Street Address" span={2}>
                              {locationStr}
                            </Descriptions.Item>
                            <Descriptions.Item label="About Facility" span={2}>
                              {gym.about || gym.description || 'No description provided.'}
                            </Descriptions.Item>
                          </Descriptions>
                        </Card>

                        {/* 2. Workout Disciplines Offered */}
                        <Card
                          title={
                            <span style={{ fontSize: 15, fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a' }}>
                              Workout Disciplines Offered ({gymWorkoutsList.length})
                            </span>
                          }
                          style={{
                            borderRadius: 14,
                            backgroundColor: 'var(--bg-surface-elevated)',
                            borderColor: 'var(--border-color)',
                            marginBottom: 20,
                          }}
                        >
                          <div style={{ fontSize: 12, color: '#64748b', marginBottom: 12 }}>
                            All workout disciplines, training regimes, and athletic programs offered on the floor.
                          </div>
                          <Space wrap size={[8, 8]}>
                            {gymWorkoutsList.map((w, i) => (
                              <Tag
                                key={i}
                                style={{
                                  fontSize: 12.5,
                                  padding: '4px 10px',
                                  borderRadius: 6,
                                  fontWeight: 500,
                                  margin: 0,
                                  backgroundColor: isDarkMode ? '#1e293b' : '#f8fafc',
                                  borderColor: isDarkMode ? '#334155' : '#e2e8f0',
                                  color: isDarkMode ? '#e2e8f0' : '#334155',
                                }}
                              >
                                {w}
                              </Tag>
                            ))}
                          </Space>
                        </Card>

                        {/* 3. Amenities & Member Perks */}
                        <Card
                          title={
                            <span style={{ fontSize: 15, fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a' }}>
                              Amenities & Member Perks ({gymAmenitiesList.length})
                            </span>
                          }
                          style={{
                            borderRadius: 14,
                            backgroundColor: 'var(--bg-surface-elevated)',
                            borderColor: 'var(--border-color)',
                            marginBottom: 20,
                          }}
                        >
                          <div style={{ fontSize: 12, color: '#64748b', marginBottom: 12 }}>
                            Complimentary and value-added amenities available for registered members and day-pass visitors.
                          </div>
                          <Space wrap size={[8, 8]}>
                            {gymAmenitiesList.map((a, i) => (
                              <Tag
                                key={i}
                                style={{
                                  fontSize: 12.5,
                                  padding: '4px 10px',
                                  borderRadius: 6,
                                  fontWeight: 500,
                                  margin: 0,
                                  backgroundColor: isDarkMode ? '#1e293b' : '#f8fafc',
                                  borderColor: isDarkMode ? '#334155' : '#e2e8f0',
                                  color: isDarkMode ? '#e2e8f0' : '#334155',
                                }}
                              >
                                {a}
                              </Tag>
                            ))}
                          </Space>
                        </Card>

                        {/* 4. Gym Rules & Safety Measures (Side by side) */}
                        <Row gutter={[16, 16]}>
                          <Col xs={24} md={12}>
                            <Card
                              title={
                                <span style={{ fontSize: 14, fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a' }}>
                                  Gym Rules & Member Guidelines
                                </span>
                              }
                              style={{
                                borderRadius: 14,
                                backgroundColor: 'var(--bg-surface-elevated)',
                                borderColor: 'var(--border-color)',
                                height: '100%',
                              }}
                            >
                              <div style={{ display: 'flex', flexDirection: 'column' }}>
                                {gymRulesList.map((rule, idx) => (
                                  <div
                                    key={idx}
                                    style={{
                                      display: 'flex',
                                      alignItems: 'flex-start',
                                      gap: 8,
                                      padding: '8px 2px',
                                      borderBottom:
                                        idx < gymRulesList.length - 1
                                          ? `1px solid ${isDarkMode ? '#1e293b' : '#f1f5f9'}`
                                          : 'none',
                                    }}
                                  >
                                    <CheckOutlined style={{ color: isDarkMode ? '#64748b' : '#94a3b8', fontSize: 11, marginTop: 4, flexShrink: 0 }} />
                                    <span style={{ fontSize: 12.5, color: isDarkMode ? '#cbd5e1' : '#334155', lineHeight: 1.45 }}>
                                      {rule}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </Card>
                          </Col>

                          <Col xs={24} md={12}>
                            <Card
                              title={
                                <span style={{ fontSize: 14, fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a' }}>
                                  Safety Measures & Protocols
                                </span>
                              }
                              style={{
                                borderRadius: 14,
                                backgroundColor: 'var(--bg-surface-elevated)',
                                borderColor: 'var(--border-color)',
                                height: '100%',
                              }}
                            >
                              <div style={{ display: 'flex', flexDirection: 'column' }}>
                                {gymSafetyList.map((measure, idx) => (
                                  <div
                                    key={idx}
                                    style={{
                                      display: 'flex',
                                      alignItems: 'flex-start',
                                      gap: 8,
                                      padding: '8px 2px',
                                      borderBottom:
                                        idx < gymSafetyList.length - 1
                                          ? `1px solid ${isDarkMode ? '#1e293b' : '#f1f5f9'}`
                                          : 'none',
                                    }}
                                  >
                                    <CheckOutlined style={{ color: isDarkMode ? '#64748b' : '#94a3b8', fontSize: 11, marginTop: 4, flexShrink: 0 }} />
                                    <span style={{ fontSize: 12.5, color: isDarkMode ? '#cbd5e1' : '#334155', lineHeight: 1.45 }}>
                                      {measure}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </Card>
                          </Col>
                        </Row>
                      </Col>

                      {/* Right Column: Day-by-Day Hours, Bank Details & Direct Settlements, Social Media & Digital Brand Presence */}
                      <Col xs={24} lg={10}>
                        {/* 6. Day-by-Day Working Hours */}
                        <Card
                          title={
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontSize: 15, fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a' }}>
                                Working Hours
                              </span>
                              <span style={{ fontSize: 12, fontWeight: 500, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
                                {gym.openingHours?.mode === '24_HOURS' || gym.openingHours?.is24Hours
                                  ? '24/7 Facility'
                                  : gym.openingHours?.mode === 'SPLIT_SHIFT' || gym.openingHours?.isSplitShift
                                    ? 'Split Shifts'
                                    : 'Regular Hours'}
                              </span>
                            </div>
                          }
                          style={{
                            borderRadius: 14,
                            backgroundColor: 'var(--bg-surface-elevated)',
                            borderColor: 'var(--border-color)',
                            marginBottom: 20,
                          }}
                        >
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            {weekSchedule.map((item, idx) => (
                              <div
                                key={item.day}
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: item.mode === 'SPLIT_SHIFT' ? 'flex-start' : 'center',
                                  fontSize: 13,
                                  padding: '9px 2px',
                                  borderBottom:
                                    idx < weekSchedule.length - 1
                                      ? `1px solid ${isDarkMode ? '#1e293b' : '#f1f5f9'}`
                                      : 'none',
                                }}
                              >
                                <span style={{ fontWeight: 500, color: isDarkMode ? '#e2e8f0' : '#0f172a', width: 96 }}>
                                  {item.day}
                                </span>
                                <div style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                                  {item.isOpen ? (
                                    item.mode === 'SPLIT_SHIFT' ? (
                                      <div style={{ fontSize: 12.5, color: isDarkMode ? '#cbd5e1' : '#334155', fontWeight: 500, lineHeight: 1.5 }}>
                                        <div>{item.morning}</div>
                                        <div>{item.evening}</div>
                                      </div>
                                    ) : item.mode === '24_HOURS' ? (
                                      <span style={{ color: '#16a34a', fontWeight: 500 }}>
                                        24 Hours
                                      </span>
                                    ) : (
                                      <span style={{ color: isDarkMode ? '#cbd5e1' : '#334155', fontWeight: 500 }}>
                                        {item.text}
                                      </span>
                                    )
                                  ) : (
                                    <span style={{ color: '#dc2626', fontWeight: 500 }}>Closed</span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </Card>

                        {/* 7. Bank Details & Direct Settlements */}
                        <Card
                          title={
                            <span style={{ fontSize: 15, fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a' }}>
                              Bank Details & Direct Settlements
                            </span>
                          }
                          style={{
                            borderRadius: 14,
                            backgroundColor: 'var(--bg-surface-elevated)',
                            borderColor: 'var(--border-color)',
                            marginBottom: 20,
                          }}
                        >
                          <Descriptions column={1} bordered size="small">
                            <Descriptions.Item label="Account Holder">
                              <span style={{ fontWeight: 600 }}>{bank.accountHolder || gym.accountHolderName || '—'}</span>
                            </Descriptions.Item>
                            <Descriptions.Item label="Bank Name">
                              {bank.bankName || gym.bankName || '—'}
                            </Descriptions.Item>
                            <Descriptions.Item label="Account Number">
                              <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 500 }}>
                                {bank.accountNumber || gym.accountNumber ? `•••• •••• ${String(bank.accountNumber || gym.accountNumber).slice(-4)}` : '—'}
                              </span>
                            </Descriptions.Item>
                            <Descriptions.Item label="IFSC Code">
                              <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 500 }}>
                                {bank.ifscCode || gym.ifscCode || '—'}
                              </span>
                            </Descriptions.Item>
                            <Descriptions.Item label="Settlement UPI ID">
                              <span style={{ fontWeight: 500 }}>
                                {bank.upiId || gym.upiId || '—'}
                              </span>
                            </Descriptions.Item>
                            <Descriptions.Item label="Account Type">
                              {bank.accountType || '—'}
                            </Descriptions.Item>
                            <Descriptions.Item label="Branch Location">
                              {bank.branch || '—'}
                            </Descriptions.Item>
                            <Descriptions.Item label="Settlement Schedule">
                              {gym.settlementCycle || bank.payoutSchedule || 'Monthly (1 Month)'}
                            </Descriptions.Item>
                            <Descriptions.Item label="Platform Commission">
                              <span style={{ fontWeight: 600 }}>{gym.commissionRate ?? gym.platformCommission ?? 10}%</span> on app bookings
                            </Descriptions.Item>
                            <Descriptions.Item label="GST Registration">
                              <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                                {gym.gstNumber || '—'}
                              </span>
                            </Descriptions.Item>
                          </Descriptions>
                        </Card>

                        {/* 8. Social Media & Digital Brand Presence */}
                        <Card
                          title={
                            <span style={{ fontSize: 15, fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a' }}>
                              Social Media & Digital Brand Presence
                            </span>
                          }
                          style={{
                            borderRadius: 14,
                            backgroundColor: 'var(--bg-surface-elevated)',
                            borderColor: 'var(--border-color)',
                          }}
                        >
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                            {/* Instagram */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <InstagramOutlined style={{ color: isDarkMode ? '#64748b' : '#94a3b8', fontSize: 15 }} />
                                <span style={{ fontWeight: 500, color: 'var(--text-color)' }}>Instagram</span>
                              </span>
                              <span style={{ color: social.instagramHandle || social.instagram ? (isDarkMode ? '#cbd5e1' : '#0f172a') : '#64748b', fontWeight: 500 }}>
                                {social.instagramHandle || (social.instagram ? `@${social.instagram.split('/').filter(Boolean).pop()}` : 'Not Connected')}
                              </span>
                            </div>

                            {/* WhatsApp */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <WhatsAppOutlined style={{ color: isDarkMode ? '#64748b' : '#94a3b8', fontSize: 15 }} />
                                <span style={{ fontWeight: 500, color: 'var(--text-color)' }}>WhatsApp Channel</span>
                              </span>
                              <span style={{ color: social.whatsapp ? (isDarkMode ? '#cbd5e1' : '#0f172a') : '#64748b', fontWeight: 500 }}>
                                {social.whatsapp || 'Not Connected'}
                              </span>
                            </div>

                            {/* Official Website */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <GlobalOutlined style={{ color: isDarkMode ? '#64748b' : '#94a3b8', fontSize: 15 }} />
                                <span style={{ fontWeight: 500, color: 'var(--text-color)' }}>Official Website</span>
                              </span>
                              <span style={{ color: social.website ? (isDarkMode ? '#cbd5e1' : '#0f172a') : '#64748b', fontWeight: 500, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {social.website || 'Not Configured'}
                              </span>
                            </div>

                            {/* Facebook / YouTube */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <LinkOutlined style={{ color: isDarkMode ? '#64748b' : '#94a3b8', fontSize: 15 }} />
                                <span style={{ fontWeight: 500, color: 'var(--text-color)' }}>Facebook / YouTube</span>
                              </span>
                              <span style={{ color: '#64748b', fontWeight: 500 }}>
                                {social.facebook || social.youtube ? 'Connected' : 'Not Connected'}
                              </span>
                            </div>

                            {/* Google Business Rating */}
                            <div
                              style={{
                                marginTop: 4,
                                padding: '10px 14px',
                                borderRadius: 8,
                                backgroundColor: isDarkMode ? '#1e293b' : '#f0fdf4',
                                border: `1px solid ${isDarkMode ? '#334155' : '#bbf7d0'}`,
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                              }}
                            >
                              <div>
                                <div style={{ fontSize: 11, fontWeight: 700, color: '#16a34a', textTransform: 'uppercase' }}>
                                  Google Business Profile
                                </div>
                                <div style={{ fontSize: 12, color: isDarkMode ? '#e2e8f0' : '#334155', marginTop: 2 }}>
                                  {social.googleBusinessUrl || gym.googleMapsUrl ? 'Maps profile linked for local discovery' : 'Maps profile not linked'}
                                </div>
                              </div>
                              <Tag color={(Number(social.googleReviewCount) > 0 && social.googleRating) || (Number(gym.reviewsCount) > 0 && gym.rating) ? 'orange' : 'default'} style={{ fontWeight: 800, borderRadius: 6, fontSize: 12, padding: '2px 8px' }}>
                                {Number(social.googleReviewCount) > 0 && social.googleRating
                                  ? `★ ${social.googleRating} / 5.0`
                                  : Number(gym.reviewsCount) > 0 && gym.rating
                                    ? `★ ${gym.rating.toFixed(1)} / 5.0`
                                    : 'No Ratings'}
                              </Tag>
                            </div>
                          </div>
                        </Card>
                      </Col>
                    </Row>
                  );
                })(),
              },
              {
                key: 'bookings',
                label: (
                  <span>
                    <CalendarOutlined /> Bookings ({bookingCounts.total})
                  </span>
                ),
                children: (
                  <Card
                    title={
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                        <span style={{ fontSize: 15, fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a' }}>
                          Customer Bookings
                        </span>
                        <Space wrap>
                          <Input
                            placeholder="Search Customer or Booking ID..."
                            prefix={<SearchOutlined />}
                            value={bookingSearch}
                            onChange={(e) => setBookingSearch(e.target.value)}
                            style={{ width: 240, borderRadius: 'var(--radius-base)' }}
                            allowClear
                          />
                          <Select
                            value={bookingStatusFilter}
                            onChange={setBookingStatusFilter}
                            style={{ width: 135 }}
                          >
                            <Option value="All">All Status</Option>
                            <Option value="Active">Active</Option>
                            <Option value="Completed">Completed</Option>
                            <Option value="Cancelled">Cancelled</Option>
                          </Select>
                        </Space>
                      </div>
                    }
                    style={{
                      borderRadius: 14,
                      backgroundColor: 'var(--bg-surface-elevated)',
                      borderColor: 'var(--border-color)',
                    }}
                  >
                    {/* Category Filter: All, Memberships, Sessions, Group Classes */}
                    <div style={{ marginBottom: 16, overflowX: 'auto', paddingBottom: 4 }}>
                      <Segmented
                        value={bookingTypeFilter}
                        onChange={setBookingTypeFilter}
                        size="middle"
                        options={[
                          {
                            label: (
                              <span style={{ padding: '2px 6px', fontWeight: 500, fontSize: 13 }}>
                                All Bookings <span style={{ color: '#64748b', marginLeft: 4 }}>({bookingCounts.total})</span>
                              </span>
                            ),
                            value: 'ALL',
                          },
                          {
                            label: (
                              <span style={{ padding: '2px 6px', fontWeight: 500, fontSize: 13 }}>
                                Memberships <span style={{ color: '#64748b', marginLeft: 4 }}>({bookingCounts.memberships})</span>
                              </span>
                            ),
                            value: 'MEMBERSHIP',
                          },
                          {
                            label: (
                              <span style={{ padding: '2px 6px', fontWeight: 500, fontSize: 13 }}>
                                Single Sessions <span style={{ color: '#64748b', marginLeft: 4 }}>({bookingCounts.sessions})</span>
                              </span>
                            ),
                            value: 'GYM_SESSION',
                          },
                          {
                            label: (
                              <span style={{ padding: '2px 6px', fontWeight: 500, fontSize: 13 }}>
                                Group Classes <span style={{ color: '#64748b', marginLeft: 4 }}>({bookingCounts.groupClasses})</span>
                              </span>
                            ),
                            value: 'GROUP_CLASS',
                          },
                        ]}
                      />
                    </div>

                    {bookingDidYouMean && bookingDidYouMean.toLowerCase() !== debouncedBookingSearch.toLowerCase() && (
                      <div style={{ marginBottom: 12, fontSize: 12.5, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
                        Did you mean{' '}
                        <button
                          type="button"
                          onClick={() => setBookingSearch(bookingDidYouMean)}
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            color: 'var(--color-primary)',
                            fontWeight: 600,
                            cursor: 'pointer',
                            textDecoration: 'underline',
                          }}
                        >
                          {bookingDidYouMean}
                        </button>
                        ?
                      </div>
                    )}

                    <Table
                      dataSource={bookingsData}
                      loading={bookingsLoading}
                      pagination={{
                        current: bookingPage,
                        pageSize: bookingPageSize,
                        total: bookingsPagination.total,
                        showSizeChanger: true,
                        pageSizeOptions: ['8', '15', '30', '50'],
                        showTotal: (total) => `Total ${total} bookings`,
                        onChange: (page, size) => {
                          setBookingPage(page);
                          setBookingPageSize(size);
                        },
                      }}
                      rowKey="key"
                      columns={[
                        {
                          title: 'Booking ID',
                          dataIndex: 'bookingId',
                          key: 'bookingId',
                          render: (text) => (
                            <span style={{ fontWeight: 500, fontVariantNumeric: 'tabular-nums', color: isDarkMode ? '#f8fafc' : '#0f172a' }}>
                              {text}
                            </span>
                          ),
                        },
                        {
                          title: 'Customer',
                          key: 'customer',
                          render: (_, record) => (
                            <Space orientation="horizontal" size={10}>
                              <Avatar
                                size={34}
                                src={hasValidProfilePic(record.customerAvatar) ? record.customerAvatar : undefined}
                                icon={<UserOutlined />}
                                style={{
                                  backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9',
                                  color: isDarkMode ? '#94a3b8' : '#64748b',
                                  flexShrink: 0,
                                }}
                              />
                              <div>
                                <div style={{ fontWeight: 600, color: 'var(--text-color)' }}>{record.customerName}</div>
                                <div style={{ fontSize: 12, color: '#64748b' }}>{record.customerPhone}</div>
                              </div>
                            </Space>
                          ),
                        },
                        {
                          title: 'Pass Type',
                          key: 'type',
                          render: (_, record) => {
                            const typeLabel =
                              record.category === 'MEMBERSHIP'
                                ? 'Membership'
                                : record.category === 'GROUP_CLASS'
                                  ? 'Group Class'
                                  : 'Session';
                            return (
                              <div>
                                <span
                                  style={{
                                    display: 'inline-block',
                                    fontSize: 11,
                                    fontWeight: 500,
                                    padding: '1px 7px',
                                    borderRadius: 5,
                                    backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9',
                                    color: isDarkMode ? '#cbd5e1' : '#475569',
                                  }}
                                >
                                  {typeLabel}
                                </span>
                                <div style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--text-color)', marginTop: 3 }}>
                                  {record.type}
                                </div>
                              </div>
                            );
                          },
                        },
                        {
                          title: 'Slot Time',
                          dataIndex: 'slotTime',
                          key: 'slotTime',
                          render: (text) => <span style={{ fontSize: 12.5, color: isDarkMode ? '#cbd5e1' : '#475569' }}>{text}</span>,
                        },
                        {
                          title: 'Date',
                          dataIndex: 'createdAt',
                          key: 'bookingDate',
                          render: (val, record) => (
                            <span style={{ fontSize: 13 }}>
                              {record.bookingDate ||
                                (val
                                  ? new Date(val).toLocaleDateString('en-GB', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric',
                                  })
                                  : '—')}
                            </span>
                          ),
                        },
                        {
                          title: 'Amount Paid',
                          dataIndex: 'amount',
                          key: 'amount',
                          render: (amount, record) => (
                            <div>
                              <div style={{ fontWeight: 600, fontSize: 13, fontVariantNumeric: 'tabular-nums', color: isDarkMode ? '#f8fafc' : '#0f172a' }}>
                                ₹{Number(amount || 0).toLocaleString('en-IN')}
                              </div>
                              <div style={{ fontSize: 11, color: '#64748b', textTransform: 'uppercase' }}>{record.paymentMode}</div>
                            </div>
                          ),
                        },
                        {
                          title: 'Status',
                          dataIndex: 'status',
                          key: 'status',
                          render: (status) => {
                            const s = String(status).toLowerCase();
                            const badgeStatus = (s === 'completed' || s === 'active') ? 'success' : s === 'cancelled' ? 'error' : 'processing';
                            return <Badge status={badgeStatus} text={status} />;
                          },
                        },
                      ]}
                    />
                  </Card>
                ),
              },
              {
                key: 'classes',
                label: (
                  <span>
                    <TeamOutlined /> Group Classes ({sectionsSummary.totalClasses})
                  </span>
                ),
                children: (
                  <Card
                    title={
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                        <span style={{ fontSize: 15, fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a' }}>
                          Group Classes & Batches
                        </span>
                        <Space wrap>
                          <Input
                            placeholder="Search class, category, or trainer..."
                            prefix={<SearchOutlined />}
                            value={sectionSearch}
                            onChange={(e) => setSectionSearch(e.target.value)}
                            style={{ width: 250, borderRadius: 'var(--radius-base)' }}
                            allowClear
                          />
                          <Select
                            value={sectionStatusFilter}
                            onChange={setSectionStatusFilter}
                            style={{ width: 130 }}
                          >
                            <Option value="All">All Status</Option>
                            <Option value="Active">Active</Option>
                            <Option value="Inactive">Inactive</Option>
                          </Select>
                        </Space>
                      </div>
                    }
                    style={{
                      borderRadius: 14,
                      backgroundColor: 'var(--bg-surface-elevated)',
                      borderColor: 'var(--border-color)',
                    }}
                  >
                    {/* Stats Summary Cards */}
                    <Row gutter={[12, 12]} style={{ marginBottom: 20 }}>
                      <Col xs={12} sm={6}>
                        <div style={{ padding: '12px 14px', borderRadius: 8, backgroundColor: isDarkMode ? '#0f172a' : '#f8fafc', border: `1px solid ${isDarkMode ? '#1e293b' : '#e2e8f0'}` }}>
                          <Text type="secondary" style={{ fontSize: 11, fontWeight: 500, letterSpacing: '0.02em' }}>TOTAL CLASSES</Text>
                          <div style={{ fontSize: 18, fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a', marginTop: 4 }}>
                            {sectionsSummary.totalClasses}
                          </div>
                        </div>
                      </Col>
                      <Col xs={12} sm={6}>
                        <div style={{ padding: '12px 14px', borderRadius: 8, backgroundColor: isDarkMode ? '#0f172a' : '#f8fafc', border: `1px solid ${isDarkMode ? '#1e293b' : '#e2e8f0'}` }}>
                          <Text type="secondary" style={{ fontSize: 11, fontWeight: 500, letterSpacing: '0.02em' }}>ACTIVE BATCHES</Text>
                          <div style={{ fontSize: 18, fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a', marginTop: 4 }}>
                            {sectionsSummary.activeBatches}
                          </div>
                        </div>
                      </Col>
                      <Col xs={12} sm={6}>
                        <div style={{ padding: '12px 14px', borderRadius: 8, backgroundColor: isDarkMode ? '#0f172a' : '#f8fafc', border: `1px solid ${isDarkMode ? '#1e293b' : '#e2e8f0'}` }}>
                          <Text type="secondary" style={{ fontSize: 11, fontWeight: 500, letterSpacing: '0.02em' }}>TOTAL ENROLLMENTS</Text>
                          <div style={{ fontSize: 18, fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a', marginTop: 4 }}>
                            {sectionsSummary.totalEnrollments}
                          </div>
                        </div>
                      </Col>
                      <Col xs={12} sm={6}>
                        <div style={{ padding: '12px 14px', borderRadius: 8, backgroundColor: isDarkMode ? '#0f172a' : '#f8fafc', border: `1px solid ${isDarkMode ? '#1e293b' : '#e2e8f0'}` }}>
                          <Text type="secondary" style={{ fontSize: 11, fontWeight: 500, letterSpacing: '0.02em' }}>TOTAL CAPACITY</Text>
                          <div style={{ fontSize: 18, fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a', marginTop: 4 }}>
                            {sectionsSummary.totalCapacity} Seats
                          </div>
                        </div>
                      </Col>
                    </Row>

                    <Table
                      dataSource={createdSections}
                      loading={sectionsLoading}
                      rowKey={(record) => record._id || record.id || record.title}
                      pagination={{
                        current: sectionPage,
                        pageSize: sectionPageSize,
                        total: sectionsPagination.total,
                        showSizeChanger: true,
                        pageSizeOptions: ['8', '15', '30'],
                        showTotal: (total) => `Total ${total} classes`,
                        onChange: (page, size) => {
                          setSectionPage(page);
                          setSectionPageSize(size);
                        },
                      }}
                      columns={[
                        {
                          title: 'Class Name & Category',
                          key: 'title',
                          render: (_, record) => (
                            <div>
                              <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--text-color)' }}>
                                {record.title || record.name || 'Untitled Class'}
                              </div>
                              <Space size={6} style={{ marginTop: 4 }}>
                                <span
                                  style={{
                                    display: 'inline-block',
                                    fontSize: 11,
                                    fontWeight: 500,
                                    padding: '1px 7px',
                                    borderRadius: 5,
                                    textTransform: 'capitalize',
                                    backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9',
                                    color: isDarkMode ? '#cbd5e1' : '#475569',
                                  }}
                                >
                                  {record.category || 'Group Class'}
                                </span>
                                {record.durationDays ? (
                                  <span style={{ fontSize: 11.5, color: '#64748b' }}>
                                    {record.durationDays} Days Plan
                                  </span>
                                ) : null}
                              </Space>
                            </div>
                          ),
                        },
                        {
                          title: 'Trainer',
                          key: 'trainer',
                          render: (_, record) => {
                            const trainerName =
                              typeof record.trainerId === 'object' && record.trainerId?.name
                                ? record.trainerId.name
                                : record.trainerName || 'Unassigned';
                            const trainerPhone =
                              typeof record.trainerId === 'object' && record.trainerId?.phone
                                ? record.trainerId.phone
                                : record.trainerPhone || '';
                            const specialization =
                              typeof record.trainerId === 'object' && record.trainerId?.specialization
                                ? record.trainerId.specialization
                                : '';
                            const trainerRating = Number(
                              typeof record.trainerId === 'object' && record.trainerId?.rating
                                ? record.trainerId.rating
                                : record.trainerRating || 0
                            );
                            const trainerReviews = Number(
                              typeof record.trainerId === 'object' && record.trainerId?.reviewsCount
                                ? record.trainerId.reviewsCount
                                : record.trainerReviewsCount || 0
                            );

                            return (
                              <Space orientation="horizontal" size={10}>
                                <Avatar
                                  size={34}
                                  icon={<UserOutlined />}
                                  style={{
                                    backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9',
                                    color: isDarkMode ? '#94a3b8' : '#64748b',
                                    flexShrink: 0,
                                  }}
                                />
                                <div>
                                  <div style={{ fontWeight: 600, fontSize: 13 }}>{trainerName}</div>
                                  {(specialization || trainerPhone) && (
                                    <div style={{ fontSize: 11.5, color: '#64748b' }}>
                                      {specialization || trainerPhone}
                                    </div>
                                  )}
                                  {trainerRating > 0 && (
                                    <div style={{ fontSize: 11, color: '#64748b', display: 'flex', alignItems: 'center', gap: 3, marginTop: 2 }}>
                                      <StarFilled style={{ fontSize: 10, color: '#f59e0b' }} />
                                      <span style={{ fontWeight: 500, color: isDarkMode ? '#e2e8f0' : '#334155' }}>{trainerRating.toFixed(1)}</span>
                                      {trainerReviews > 0 ? <span>({trainerReviews})</span> : null}
                                    </div>
                                  )}
                                </div>
                              </Space>
                            );
                          },
                        },
                        {
                          title: 'Schedule & Timing',
                          key: 'schedule',
                          render: (_, record) => {
                            const days = Array.isArray(record.activeDays) && record.activeDays.length > 0
                              ? record.activeDays
                              : [];
                            const timeSlot = record.startTime && record.endTime
                              ? `${record.startTime} – ${record.endTime}`
                              : record.timeSlot || '—';

                            return (
                              <div>
                                <div style={{ fontWeight: 500, fontSize: 12.5, fontVariantNumeric: 'tabular-nums', color: 'var(--text-color)' }}>
                                  {timeSlot}
                                </div>
                                {days.length > 0 && (
                                  <div style={{ marginTop: 4, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                                    {days.slice(0, 4).map((d) => (
                                      <span
                                        key={d}
                                        style={{
                                          fontSize: 10.5,
                                          padding: '1px 5px',
                                          borderRadius: 4,
                                          backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9',
                                          color: isDarkMode ? '#94a3b8' : '#64748b',
                                        }}
                                      >
                                        {String(d).slice(0, 3)}
                                      </span>
                                    ))}
                                    {days.length > 4 ? (
                                      <span style={{ fontSize: 10.5, color: '#64748b' }}>
                                        +{days.length - 4}
                                      </span>
                                    ) : null}
                                  </div>
                                )}
                              </div>
                            );
                          },
                        },
                        {
                          title: 'Capacity & Enrolled',
                          key: 'capacity',
                          width: 170,
                          render: (_, record) => {
                            const enrolled = Number(record.enrolledCount || 0);
                            const capacity = Number(record.maxCapacity || 0);
                            const percent = capacity > 0 ? Math.min(100, Math.round((enrolled / capacity) * 100)) : 0;
                            return (
                              <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4 }}>
                                  <span style={{ fontWeight: 500 }}>{enrolled} Enrolled</span>
                                  <span style={{ color: '#64748b' }}>{capacity > 0 ? `Max ${capacity}` : '—'}</span>
                                </div>
                                <Progress
                                  percent={percent}
                                  size="small"
                                  showInfo={false}
                                  strokeColor={percent >= 90 ? '#ef4444' : '#475569'}
                                />
                              </div>
                            );
                          },
                        },
                        {
                          title: 'Price / Fee',
                          dataIndex: 'cost',
                          key: 'cost',
                          render: (cost) => (
                            <span style={{ fontWeight: 600, fontSize: 13.5, fontVariantNumeric: 'tabular-nums', color: isDarkMode ? '#f8fafc' : '#0f172a' }}>
                              ₹{Number(cost || 0).toLocaleString('en-IN')}
                            </span>
                          ),
                        },
                        {
                          title: 'Status',
                          key: 'status',
                          render: (_, record) => {
                            const active = record.isActive !== false;
                            return <Badge status={active ? 'success' : 'default'} text={active ? 'Active' : 'Inactive'} />;
                          },
                        },
                        {
                          title: 'Actions',
                          key: 'actions',
                          render: (_, record) => (
                            <Button
                              type="link"
                              size="small"
                              style={{ padding: 0, fontWeight: 500 }}
                              onClick={() => {
                                setSelectedSectionForModal(record);
                                setIsSectionModalOpen(true);
                              }}
                            >
                              Details
                            </Button>
                          ),
                        },
                      ]}
                    />
                  </Card>
                ),
              },
              {
                key: 'pricing',
                label: (
                  <span>
                    <DollarOutlined /> Plans & Pricing
                  </span>
                ),
                children: (() => {
                  const standardPlans = [];
                  if (gym.pricingPlans?.monthly) {
                    standardPlans.push({ name: 'Monthly Plan', badge: 'Monthly', duration: '30 Days', price: gym.pricingPlans.monthly });
                  }
                  if (gym.pricingPlans?.quarterly) {
                    standardPlans.push({ name: 'Quarterly Plan', badge: 'Quarterly', duration: '90 Days', price: gym.pricingPlans.quarterly });
                  }
                  if (gym.pricingPlans?.halfYearly) {
                    standardPlans.push({ name: 'Half Yearly Plan', badge: 'Half Yearly', duration: '180 Days', price: gym.pricingPlans.halfYearly });
                  }
                  if (gym.pricingPlans?.annual) {
                    standardPlans.push({ name: 'Annual Plan', badge: 'Annual', duration: '365 Days', price: gym.pricingPlans.annual });
                  }

                  const plans = (Array.isArray(gym.customPricingPlans) && gym.customPricingPlans.length > 0)
                    ? gym.customPricingPlans
                    : standardPlans;

                  if (plans.length === 0) {
                    return (
                      <Card style={{ borderRadius: 14, backgroundColor: 'var(--bg-surface-elevated)', borderColor: 'var(--border-color)' }}>
                        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No membership plans configured" />
                      </Card>
                    );
                  }

                  return (
                    <Row gutter={[20, 20]}>
                      {plans.map((p, idx) => (
                        <Col xs={24} sm={12} lg={6} key={p.id || p.tierId || idx}>
                          <Card
                            title={
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span style={{ fontWeight: 700 }}>{p.name || p.badge}</span>
                                {p.popular && <Tag color="blue" style={{ fontSize: 10, fontWeight: 700 }}>MOST POPULAR</Tag>}
                              </div>
                            }
                            style={{
                              borderRadius: 14,
                              backgroundColor: 'var(--bg-surface-elevated)',
                              borderColor: p.popular ? 'var(--color-primary)' : 'var(--border-color)',
                              borderWidth: p.popular ? 2 : 1,
                              height: '100%',
                            }}
                          >
                            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-primary)', textTransform: 'uppercase' }}>
                              {p.badge || 'Tier'}
                            </div>
                            <div style={{ fontSize: 26, fontWeight: 900, color: 'var(--color-primary)', margin: '8px 0 4px 0' }}>
                              ₹{Number(p.price || 0).toLocaleString('en-IN')}
                              <span style={{ fontSize: 12, fontWeight: 500, color: '#64748b' }}> / {p.duration}</span>
                            </div>
                            {p.savingsText && (
                              <Tag color="success" style={{ fontWeight: 700, marginBottom: 8, borderRadius: 4 }}>
                                {p.savingsText}
                              </Tag>
                            )}
                            {p.freeMonths > 0 && (
                              <div style={{ fontSize: 11, fontWeight: 600, color: '#059669', marginBottom: 4 }}>
                                {p.paidMonths} Paid + {p.freeMonths} Free Months ({p.durationDays || (p.paidMonths + p.freeMonths) * 30} Days)
                              </div>
                            )}
                            <p style={{ color: '#64748b', fontSize: 12, minHeight: 36, marginTop: 4 }}>
                              {p.description || 'Full gym floor access & workout facilities.'}
                            </p>
                            {Array.isArray(p.features) && p.features.length > 0 && (
                              <div style={{ marginTop: 12, borderTop: '1px solid var(--border-color)', paddingTop: 10 }}>
                                {p.features.map((feat, fIdx) => (
                                  <div key={fIdx} style={{ fontSize: 12, color: '#334155', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                                    <CheckCircleOutlined style={{ color: '#00bf62', fontSize: 12 }} />
                                    <span>{feat}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </Card>
                        </Col>
                      ))}
                    </Row>
                  );
                })(),
              },
              {
                key: 'subscription',
                label: (
                  <span>
                    <SafetyCertificateOutlined /> Subscription
                  </span>
                ),
                children: (
                  <Row gutter={[20, 20]}>
                    <Col xs={24} lg={15}>
                      <Card
                        title={
                          <span style={{ fontSize: 15, fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a' }}>
                            SaaS Subscription Tier
                          </span>
                        }
                        style={{
                          borderRadius: 14,
                          backgroundColor: 'var(--bg-surface-elevated)',
                          borderColor: 'var(--border-color)',
                        }}
                      >
                        <div style={{ fontSize: 13, color: '#64748b', marginBottom: 14 }}>
                          Select the platform tier for <strong style={{ color: isDarkMode ? '#f8fafc' : '#0f172a', fontWeight: 600 }}>{gym.name}</strong>:
                        </div>
                        <Radio.Group
                          value={subType}
                          onChange={(e) => setSubType(e.target.value)}
                          style={{ width: '100%' }}
                        >
                          <Space direction="vertical" style={{ width: '100%' }} size={10}>
                            {[
                              {
                                value: 'Hybrid',
                                title: 'Hybrid Tier (₹4,999/mo)',
                                desc: 'Full GMS ERP + GYMEZY App Marketplace Listing',
                              },
                              {
                                value: 'App Only',
                                title: 'App Only (₹2,999/mo)',
                                desc: 'Discovery Marketplace & App Walk-In Bookings',
                              },
                              {
                                value: 'GMS',
                                title: 'GMS Software (₹2,499/mo)',
                                desc: 'Standalone Gym Management Software (Members, Attendance, Billing)',
                              },
                              {
                                value: 'Listing Only',
                                title: 'Listing Only (₹999/mo)',
                                desc: 'Basic directory presence on GYMEZY discovery',
                              },
                            ].map((tier) => (
                              <div
                                key={tier.value}
                                onClick={() => setSubType(tier.value)}
                                style={{
                                  padding: '12px 14px',
                                  borderRadius: 8,
                                  border: `1px solid ${subType === tier.value
                                    ? 'var(--color-primary)'
                                    : isDarkMode ? '#1e293b' : '#e2e8f0'
                                    }`,
                                  backgroundColor:
                                    subType === tier.value
                                      ? isDarkMode ? 'rgba(22, 119, 255, 0.08)' : '#f8fafc'
                                      : 'transparent',
                                  cursor: 'pointer',
                                }}
                              >
                                <Radio value={tier.value} style={{ fontWeight: 600, fontSize: 13.5 }}>
                                  {tier.title}
                                </Radio>
                                <div style={{ fontSize: 12, color: '#64748b', paddingLeft: 24, marginTop: 2 }}>
                                  {tier.desc}
                                </div>
                              </div>
                            ))}
                          </Space>
                        </Radio.Group>
                      </Card>
                    </Col>

                    <Col xs={24} lg={9}>
                      <Card
                        title={
                          <span style={{ fontSize: 15, fontWeight: 600, color: isDarkMode ? '#f8fafc' : '#0f172a' }}>
                            Billing & Status Governance
                          </span>
                        }
                        style={{
                          borderRadius: 14,
                          backgroundColor: 'var(--bg-surface-elevated)',
                          borderColor: 'var(--border-color)',
                        }}
                      >
                        <Descriptions column={1} size="small" style={{ marginBottom: 16 }}>
                          <Descriptions.Item label="Current Tier">
                            <span style={{ fontWeight: 600 }}>{gym.subscriptionType || 'Hybrid'}</span>
                          </Descriptions.Item>
                          <Descriptions.Item label="Commission Rate">
                            <span style={{ fontWeight: 600 }}>{gym.commissionRate ?? gym.platformCommission ?? 10}%</span>
                          </Descriptions.Item>
                          <Descriptions.Item label="Settlement">
                            <span>{gym.settlementCycle || gym.bankDetails?.payoutSchedule || 'Monthly (1 Month)'}</span>
                          </Descriptions.Item>
                        </Descriptions>

                        <div style={{ marginBottom: 16 }}>
                          <div style={{ fontSize: 12.5, fontWeight: 500, color: isDarkMode ? '#cbd5e1' : '#334155', marginBottom: 6 }}>
                            Subscription Status
                          </div>
                          <Select
                            value={subStatus}
                            onChange={setSubStatus}
                            style={{ width: '100%' }}
                          >
                            <Option value="Active">Active</Option>
                            <Option value="Expiring Soon">Expiring Soon</Option>
                            <Option value="On Hold">On Hold</Option>
                            <Option value="Cancelled">Cancelled</Option>
                          </Select>
                        </div>

                        <Button
                          type="primary"
                          block
                          loading={savingSubscription}
                          onClick={handleSaveSubscriptionPlan}
                          style={{ fontWeight: 500, borderRadius: 'var(--radius-base)', height: 38 }}
                        >
                          Save Subscription Changes
                        </Button>
                      </Card>
                    </Col>
                  </Row>
                ),
              },
              {
                key: 'gallery',
                label: (
                  <span>
                    <PictureOutlined /> Photos & Media
                  </span>
                ),
                children: (
                  <Card
                    title="Gym Photos & Media Assets"
                    style={{
                      borderRadius: 14,
                      backgroundColor: 'var(--bg-surface-elevated)',
                      borderColor: 'var(--border-color)',
                    }}
                  >
                    <Row gutter={[20, 20]}>
                      <Col xs={24} md={8}>
                        <div style={{ marginBottom: 12 }}>
                          <Text strong style={{ display: 'block', marginBottom: 6 }}>
                            Primary Brand Logo:
                          </Text>
                          {logoSrc ? (
                            <Image
                              src={logoSrc}
                              alt="Gym Logo"
                              style={{ width: '100%', height: 200, objectFit: 'contain', borderRadius: 10, border: `1px solid ${isDarkMode ? '#333' : '#e2e8f0'}` }}
                            />
                          ) : (
                            <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: isDarkMode ? '#1e293b' : '#f8fafc', borderRadius: 10 }}>
                              No Logo Uploaded
                            </div>
                          )}
                        </div>
                      </Col>

                      <Col xs={24} md={16}>
                        <Text strong style={{ display: 'block', marginBottom: 6 }}>
                          Facility & Equipment Photos:
                        </Text>
                        {(() => {
                          const uploadedPhotos = (
                            Array.isArray(gym.galleryPhotos) && gym.galleryPhotos.length > 0
                              ? gym.galleryPhotos
                              : Array.isArray(gym.images) && gym.images.length > 0
                                ? gym.images
                                : Array.isArray(gym.photos) && gym.photos.length > 0
                                  ? gym.photos
                                  : []
                          )
                            .map((item) => {
                              if (!item) return null;
                              if (typeof item === 'string') return item;
                              if (item.fileData) return item.fileData;
                              if (item.url) return item.url;
                              return null;
                            })
                            .filter(Boolean);

                          if (uploadedPhotos.length === 0) {
                            return (
                              <div
                                style={{
                                  height: 200,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  backgroundColor: isDarkMode ? '#1e293b' : '#f8fafc',
                                  borderRadius: 10,
                                  border: `1px solid ${isDarkMode ? '#334155' : '#e2e8f0'}`,
                                }}
                              >
                                <Empty
                                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                                  description={
                                    <span style={{ color: '#64748b', fontSize: 13 }}>
                                      No facility photos uploaded
                                    </span>
                                  }
                                />
                              </div>
                            );
                          }

                          return (
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 14 }}>
                              {uploadedPhotos.map((imgUrl, i) => (
                                <Image
                                  key={i}
                                  src={imgUrl}
                                  alt={`Facility Photo ${i + 1}`}
                                  style={{ width: '100%', height: 130, objectFit: 'cover', borderRadius: 8 }}
                                />
                              ))}
                            </div>
                          );
                        })()}
                      </Col>
                    </Row>
                  </Card>
                ),
              },
              {
                key: 'reviews',
                label: (() => {
                  const count = gymReviewsData?.reviewsCount ?? gym.reviewsCount ?? (Array.isArray(gym.ratings) ? gym.ratings.length : 0);
                  return (
                    <span>
                      <StarFilled /> Reviews & Ratings ({count})
                    </span>
                  );
                })(),
                children: (() => {
                  const reviewsList = Array.isArray(gymReviewsData?.reviews)
                    ? gymReviewsData.reviews
                    : Array.isArray(gym.ratings)
                      ? gym.ratings
                      : [];
                  const rawHist = Array.isArray(gymReviewsData?.histograms) ? gymReviewsData.histograms : [];
                  const histograms = rawHist.length > 0 ? rawHist : [5, 4, 3, 2, 1].map((s) => ({ stars: s, count: 0, ratio: 0, percent: '0%' }));
                  const avgScore = Number(gymReviewsData?.rating ?? gym.rating ?? 0);
                  const totalReviews = gymReviewsData?.reviewsCount ?? gym.reviewsCount ?? reviewsList.length;

                  // Distinct trainers list from createdSections
                  const trainersMap = new Map();
                  createdSections.forEach((sec) => {
                    const tObj = typeof sec.trainerId === 'object' && sec.trainerId ? sec.trainerId : null;
                    const tName = tObj?.name || sec.trainerName;
                    if (tName && !trainersMap.has(tName)) {
                      trainersMap.set(tName, {
                        id: tObj?._id || sec._id,
                        name: tName,
                        specialty: tObj?.specialization || tObj?.specialty || 'Fitness Trainer',
                        phone: tObj?.phone || sec.trainerPhone || '',
                        rating: Number(tObj?.rating || sec.trainerRating || 0),
                        reviewsCount: Number(tObj?.reviewsCount || sec.trainerReviewsCount || 0),
                        avatar: tObj?.avatar || '',
                      });
                    }
                  });
                  const gymTrainers = Array.from(trainersMap.values());

                  return (
                    <Space direction="vertical" size={20} style={{ width: '100%' }}>
                      {/* 1. Rating Overview & Histogram */}
                      <Row gutter={[20, 20]}>
                        <Col xs={24} md={10}>
                          <Card
                            style={{
                              borderRadius: 14,
                              backgroundColor: 'var(--bg-surface-elevated)',
                              borderColor: 'var(--border-color)',
                              height: '100%',
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'center',
                              alignItems: 'center',
                              textAlign: 'center',
                              padding: '24px 16px',
                            }}
                          >
                            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                              Overall Facility Rating
                            </div>
                            <div style={{ fontSize: 54, fontWeight: 900, color: '#f59e0b', lineHeight: 1.2, marginTop: 8 }}>
                              {avgScore.toFixed(1)}
                            </div>
                            <Rate disabled allowHalf value={avgScore} style={{ fontSize: 24, marginTop: 4 }} />
                            <div style={{ fontSize: 13, color: '#64748b', marginTop: 10 }}>
                              Based on <strong>{totalReviews}</strong> verified member rating{totalReviews === 1 ? '' : 's'}
                            </div>
                          </Card>
                        </Col>

                        <Col xs={24} md={14}>
                          <Card
                            title="Rating Breakdown (Star Distribution)"
                            style={{
                              borderRadius: 14,
                              backgroundColor: 'var(--bg-surface-elevated)',
                              borderColor: 'var(--border-color)',
                              height: '100%',
                            }}
                          >
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                              {histograms.map((h) => (
                                <div key={h.stars} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                  <span style={{ width: 60, fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
                                    {h.stars} <StarFilled style={{ color: '#f59e0b', fontSize: 11 }} />
                                  </span>
                                  <div style={{ flex: 1 }}>
                                    <Progress
                                      percent={Math.round((h.ratio || 0) * 100)}
                                      strokeColor="#f59e0b"
                                      showInfo={false}
                                      size="small"
                                    />
                                  </div>
                                  <span style={{ width: 65, textAlign: 'right', fontSize: 12, color: '#64748b' }}>
                                    {h.count} ({h.percent || '0%'})
                                  </span>
                                </div>
                              ))}
                            </div>
                          </Card>
                        </Col>
                      </Row>

                      {/* 2. Trainer Ratings Card */}
                      {gymTrainers.length > 0 && (
                        <Card
                          title={
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <TeamOutlined style={{ color: '#2563eb' }} />
                              <span>Floor Instructors & Trainer Ratings ({gymTrainers.length})</span>
                            </div>
                          }
                          style={{
                            borderRadius: 14,
                            backgroundColor: 'var(--bg-surface-elevated)',
                            borderColor: 'var(--border-color)',
                          }}
                        >
                          <Row gutter={[16, 16]}>
                            {gymTrainers.map((t) => (
                              <Col xs={24} sm={12} md={8} key={t.id || t.name}>
                                <div
                                  style={{
                                    padding: 16,
                                    borderRadius: 10,
                                    backgroundColor: isDarkMode ? '#1e293b' : '#f8fafc',
                                    border: `1px solid ${isDarkMode ? '#334155' : '#e2e8f0'}`,
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                    <Avatar
                                      size={44}
                                      src={hasValidProfilePic(t.avatar) ? t.avatar : undefined}
                                      icon={<UserOutlined />}
                                      style={{ backgroundColor: '#fef3c7', color: '#d97706', flexShrink: 0 }}
                                    />
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                      <div style={{ fontWeight: 700, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {t.name}
                                      </div>
                                      <div style={{ fontSize: 12, color: '#64748b' }}>{t.specialty}</div>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                                        <Rate disabled allowHalf value={t.rating || 0} style={{ fontSize: 13 }} />
                                        <strong style={{ fontSize: 12, color: '#f59e0b' }}>
                                          {t.rating > 0 ? t.rating.toFixed(1) : 'No rating'}
                                        </strong>
                                        {t.reviewsCount > 0 && (
                                          <span style={{ fontSize: 11, color: '#64748b' }}>({t.reviewsCount})</span>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </Col>
                            ))}
                          </Row>
                        </Card>
                      )}

                      {/* 3. Member Reviews List */}
                      <Card
                        title={
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span>Customer Testimonials & Reviews ({reviewsList.length})</span>
                          </div>
                        }
                        style={{
                          borderRadius: 14,
                          backgroundColor: 'var(--bg-surface-elevated)',
                          borderColor: 'var(--border-color)',
                        }}
                      >
                        {reviewsList.length === 0 ? (
                          <Empty
                            image={Empty.PRESENTED_IMAGE_SIMPLE}
                            description="No member reviews or feedback submitted yet for this gym."
                          />
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                            {reviewsList.map((rev, idx) => (
                              <div
                                key={rev._id || rev.id || idx}
                                style={{
                                  padding: 16,
                                  borderRadius: 10,
                                  backgroundColor: isDarkMode ? '#1e293b' : '#f8fafc',
                                  border: `1px solid ${isDarkMode ? '#334155' : '#e2e8f0'}`,
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                    <Avatar
                                      size={38}
                                      src={hasValidProfilePic(rev.userImageUrl) ? rev.userImageUrl : undefined}
                                      icon={<UserOutlined />}
                                      style={{ backgroundColor: '#e0e7ff', color: '#4f46e5' }}
                                    />
                                    <div>
                                      <div style={{ fontWeight: 700, fontSize: 14 }}>
                                        {rev.userName || rev.fullName || 'Member'}
                                      </div>
                                      <div style={{ fontSize: 11, color: '#64748b' }}>
                                        {rev.userPhone ? `${rev.userPhone} • ` : ''}{rev.date || 'Recent'}
                                      </div>
                                    </div>
                                  </div>

                                  <Space wrap>
                                    <Rate disabled value={rev.rating || 5} style={{ fontSize: 13 }} />
                                    <Tag color="blue" style={{ borderRadius: 6, fontWeight: 600, fontSize: 11 }}>
                                      {rev.bookingType || 'Member'}
                                    </Tag>
                                  </Space>
                                </div>

                                <p style={{ margin: 0, fontSize: 13, color: isDarkMode ? '#cbd5e1' : '#334155', lineHeight: 1.5 }}>
                                  {rev.comment}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </Card>
                    </Space>
                  );
                })(),
              },
              {
                key: 'audit',
                label: (
                  <span>
                    <FileTextOutlined /> Admin Notes
                  </span>
                ),
                children: (
                  <Card
                    title="Super Admin Internal Audit & Notes"
                    style={{
                      borderRadius: 14,
                      backgroundColor: 'var(--bg-surface-elevated)',
                      borderColor: 'var(--border-color)',
                    }}
                  >
                    <div style={{ marginBottom: 16 }}>
                      <Text strong style={{ display: 'block', marginBottom: 8 }}>
                        Internal Administrative Notes (Visible only to Super Admins):
                      </Text>
                      <TextArea
                        rows={4}
                        value={adminNote}
                        onChange={(e) => setAdminNote(e.target.value)}
                        placeholder="Enter compliance notes, verification remarks, or onboarding records..."
                        style={{ borderRadius: 'var(--radius-base)', marginBottom: 14 }}
                      />
                      <Button
                        type="primary"
                        icon={<SaveOutlined />}
                        onClick={() => message.success('Admin notes saved successfully!')}
                        style={{ backgroundColor: '#003882', borderColor: '#003882', fontWeight: 600 }}
                      >
                        Save Notes
                      </Button>
                    </div>

                    <Divider />

                    <Descriptions column={2} bordered size="small">
                      <Descriptions.Item label="Partner Account Status">
                        <Badge status={gym.status === 'Active' ? 'success' : 'default'} text={gym.status || 'Active'} />
                      </Descriptions.Item>
                      <Descriptions.Item label="KYC Document Verification">Verified by Super Admin</Descriptions.Item>
                      <Descriptions.Item label="Platform Security Policy">Standard Enterprise SLA</Descriptions.Item>
                      <Descriptions.Item label="Last Audit Check">{new Date().toLocaleDateString()}</Descriptions.Item>
                    </Descriptions>
                  </Card>
                ),
              },
            ].filter((item) => !(isUnapprovedGym && hiddenTabs.has(item.key)) && !(!isUnapprovedGym && item.key === 'audit'))}
          />
        );
      })()}

      {/* Hold Modal */}
      <Modal
        title="Put Gym on Hold"
        open={isHoldModalOpen}
        onCancel={() => !isProcessingAction && setIsHoldModalOpen(false)}
        closable={!isProcessingAction}
        maskClosable={!isProcessingAction}
        footer={null}
        centered
        width={480}
      >
        <div style={{ padding: '12px 0' }}>
          <p style={{ fontSize: 13, color: isDarkMode ? '#aaaaaa' : '#64748b', marginBottom: 12 }}>
            Specify the required updates or missing information for <strong>{gym.name}</strong>:
          </p>
          <TextArea
            rows={4}
            disabled={isProcessingAction}
            value={holdNotes}
            onChange={(e) => setHoldNotes(e.target.value)}
            placeholder="e.g. Please upload clear trade license, verify gym timings..."
            style={{ marginBottom: 18 }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <Button disabled={isProcessingAction} onClick={() => setIsHoldModalOpen(false)}>Cancel</Button>
            <Button
              type="primary"
              loading={isProcessingAction}
              disabled={isProcessingAction}
              onClick={async () => {
                if (onHold) {
                  setIsProcessingAction(true);
                  try {
                    await onHold(gym, holdNotes);
                    setIsHoldModalOpen(false);
                  } finally {
                    setIsProcessingAction(false);
                  }
                }
              }}
              style={{ fontWeight: 600, backgroundColor: '#fa8c16', borderColor: '#fa8c16' }}
            >
              Confirm Hold
            </Button>
          </div>
        </div>
      </Modal>

      {/* Rejection Modal */}
      <Modal
        title="Reject Gym Application"
        open={isRejectModalOpen}
        onCancel={() => !isProcessingAction && setIsRejectModalOpen(false)}
        closable={!isProcessingAction}
        maskClosable={!isProcessingAction}
        footer={null}
        centered
        width={480}
      >
        <div style={{ padding: '12px 0' }}>
          <p style={{ fontSize: 13, color: isDarkMode ? '#aaaaaa' : '#64748b', marginBottom: 12 }}>
            Please specify the reason for rejecting <strong>{gym.name}</strong>:
          </p>
          <TextArea
            rows={4}
            disabled={isProcessingAction}
            value={rejectNotes}
            onChange={(e) => setRejectNotes(e.target.value)}
            placeholder="e.g. Incomplete documentation, equipment does not meet platform standards..."
            style={{ marginBottom: 18 }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <Button disabled={isProcessingAction} onClick={() => setIsRejectModalOpen(false)}>Cancel</Button>
            <Button
              danger
              type="primary"
              loading={isProcessingAction}
              disabled={isProcessingAction}
              onClick={async () => {
                if (onReject) {
                  setIsProcessingAction(true);
                  try {
                    await onReject(gym, rejectNotes);
                    setIsRejectModalOpen(false);
                  } finally {
                    setIsProcessingAction(false);
                  }
                }
              }}
              style={{ fontWeight: 600 }}
            >
              Confirm Rejection
            </Button>
          </div>
        </div>
      </Modal>

      {/* Edit Gym Modal */}
      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <EditOutlined style={{ color: '#2563eb' }} />
            <span>Edit Gym Details — {gym.name}</span>
          </div>
        }
        open={isEditModalOpen}
        onCancel={() => setIsEditModalOpen(false)}
        footer={null}
        width={1120}
        style={{ maxWidth: '95vw' }}
        centered
        destroyOnClose
      >
        <Form
          form={editForm}
          layout="vertical"
          onFinish={handleSaveGymDetails}
          style={{ marginTop: 8 }}
        >
          <div style={{ maxHeight: '68vh', overflowY: 'auto', overflowX: 'hidden', padding: '0 8px' }}>
            <Tabs
              defaultActiveKey="basic"
              items={[
                {
                  key: 'basic',
                  label: 'Basic Information',
                  children: (
                    <>
                      <Row gutter={16}>
                        <Col xs={24} sm={8}>
                          <Form.Item
                            name="name"
                            label="Gym Name"
                            rules={[{ required: true, validator: toAntdValidator(validateGymName) }]}
                          >
                            <Input placeholder="e.g. Super Max Gym" maxLength={100} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={8}>
                          <Form.Item
                            name="tagline"
                            label="Tagline / Slogan"
                            rules={[{ validator: toAntdValidator((v) => validateNoEmojiText(v, 'Tagline / Slogan', 150)) }]}
                          >
                            <Input placeholder="e.g. Elevate Your Strength" maxLength={150} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={8}>
                          <Form.Item
                            name="ownerName"
                            label="Owner / Contact Person"
                            rules={[{ required: true, validator: toAntdValidator((v) => validatePersonName(v, 'Owner / Contact Person', 2, 100)) }]}
                          >
                            <Input placeholder="Owner full name" maxLength={100} />
                          </Form.Item>
                        </Col>
                      </Row>
                      <Row gutter={16}>
                        <Col xs={24} sm={8}>
                          <Form.Item
                            name="phone"
                            label="Phone Number"
                            rules={[{ required: true, validator: toAntdValidator(validatePhone) }]}
                          >
                            <Input placeholder="e.g. 9876543210" maxLength={16} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={8}>
                          <Form.Item
                            name="email"
                            label="Official Email"
                            rules={[{ validator: toAntdValidator(validateEmail, { optional: true }) }]}
                          >
                            <Input placeholder="gym@example.com" maxLength={254} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={8}>
                          <Form.Item name="genderAllowed" label="Gender Policy">
                            <Select>
                              <Option value="Unisex">Unisex</Option>
                              <Option value="Men Only">Men Only</Option>
                              <Option value="Women Only">Women Only</Option>
                            </Select>
                          </Form.Item>
                        </Col>
                      </Row>
                      <Row gutter={16}>
                        <Col xs={24} sm={6}>
                          <Form.Item name="businessType" label="Business Type">
                            <Select>
                              <Option value="Sole Proprietorship">Sole Proprietorship</Option>
                              <Option value="Partnership">Partnership</Option>
                              <Option value="Private Limited">Private Limited</Option>
                              <Option value="LLP">LLP</Option>
                            </Select>
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={6}>
                          <Form.Item
                            name="yearEstablished"
                            label="Year Established"
                            rules={[{ validator: toAntdValidator(validateYearEstablished) }]}
                          >
                            <Input placeholder="e.g. 2019" maxLength={4} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={6}>
                          <Form.Item name="subscriptionType" label="Subscription Tier">
                            <Select>
                              <Option value="Listing Only">Listing Only</Option>
                              <Option value="Gym Management">Gym Management (GMS)</Option>
                              <Option value="Hybrid">Hybrid (Listing + GMS)</Option>
                              <Option value="Enterprise">Enterprise</Option>
                            </Select>
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={6}>
                          <Form.Item name="platformCommission" label="Commission (%)">
                            <InputNumber min={0} max={50} style={{ width: '100%' }} />
                          </Form.Item>
                        </Col>
                      </Row>
                      <Row gutter={16}>
                        <Col xs={24} sm={12}>
                          <Form.Item
                            name="aboutText"
                            label="About Gym / Facility Description"
                            rules={[{ validator: toAntdValidator((v) => validateNoEmojiText(v, 'About Gym / Facility Description', 2000)) }]}
                          >
                            <Input.TextArea rows={2} maxLength={2000} placeholder="Describe the facility, equipment, and coaching..." />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={6}>
                          <Form.Item
                            name="gstNumber"
                            label="GST Number"
                            normalize={(val) => (val ? val.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15) : '')}
                            rules={[{ validator: toAntdValidator(validateGstNumber) }]}
                          >
                            <Input maxLength={15} placeholder="15-digit GSTIN (e.g. 33AAAAA0000A1Z5)" />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={6}>
                          <Form.Item
                            name="panNumber"
                            label="PAN Number"
                            normalize={(val) => (val ? val.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) : '')}
                            rules={[{ validator: toAntdValidator(validatePanNumber) }]}
                          >
                            <Input maxLength={10} placeholder="10-digit PAN (e.g. ABCDE1234F)" />
                          </Form.Item>
                        </Col>
                      </Row>
                    </>
                  ),
                },
                {
                  key: 'location',
                  label: 'Location & Hours',
                  children: (
                    <>
                      <Form.Item
                        name="address"
                        label="Street Address / Building"
                        rules={[{ required: true, message: 'Address required' }]}
                      >
                        <Input placeholder="Door no, Building name, Street" />
                      </Form.Item>
                      <Row gutter={16}>
                        <Col xs={24} sm={12}>
                          <Form.Item name="area" label="Area / Locality">
                            <Input placeholder="e.g. Anna Nagar, Kundrathur" />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={12}>
                          <Form.Item name="city" label="City">
                            <Input placeholder="e.g. Chennai" />
                          </Form.Item>
                        </Col>
                      </Row>
                      <Row gutter={16}>
                        <Col xs={24} sm={12}>
                          <Form.Item name="state" label="State">
                            <Input placeholder="e.g. Tamil Nadu" />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={12}>
                          <Form.Item name="pincode" label="Pincode">
                            <Input placeholder="e.g. 600040" />
                          </Form.Item>
                        </Col>
                      </Row>
                      <Form.Item name="landmark" label="Landmark">
                        <Input placeholder="e.g. Near Metro Station" />
                      </Form.Item>
                      <Form.Item name="googleMapsUrl" label="Google Maps URL / Coordinates">
                        <Input placeholder="https://maps.google.com/?q=..." />
                      </Form.Item>
                      <Divider style={{ margin: '12px 0' }} />
                      <div style={{ fontWeight: 700, marginBottom: 8, fontSize: 13 }}>
                        Operating Hours & Shift Architecture
                      </div>
                      <Form.Item name="timingMode" label="Timing Model">
                        <Radio.Group buttonStyle="solid">
                          <Radio.Button value="REGULAR">Single Shift (Continuous 12h/16h)</Radio.Button>
                          <Radio.Button value="SPLIT_SHIFT">Split Shift (Morning + Evening)</Radio.Button>
                          <Radio.Button value="24_HOURS">24 Hours Open (24x7)</Radio.Button>
                        </Radio.Group>
                      </Form.Item>

                      {(() => {
                        const activeTimingMode = watchedTimingMode || gym?.openingHours?.mode || 'REGULAR';
                        if (activeTimingMode === '24_HOURS') {
                          return (
                            <div style={{ padding: '12px 16px', borderRadius: 'var(--radius-base)', backgroundColor: isDarkMode ? 'rgba(16,185,129,0.1)' : '#ecfdf5', border: '1px solid #6ee7b7', fontSize: 13, color: isDarkMode ? '#6ee7b7' : '#065f46', marginBottom: 12 }}>
                              <strong>24/7 Facility Access Active:</strong> All open days allow round-the-clock check-ins. Customer booking slots are generated continuously across all 24 hours.
                            </div>
                          );
                        }
                        if (activeTimingMode === 'SPLIT_SHIFT') {
                          return (
                            <>
                              <div style={{ padding: '12px 16px', borderRadius: 'var(--radius-base)', backgroundColor: isDarkMode ? 'rgba(168,85,247,0.1)' : '#faf5ff', border: '1px solid #d8b4fe', fontSize: 13, color: isDarkMode ? '#e9d5ff' : '#6b21a8', marginBottom: 14 }}>
                                <strong>Split Shift Model Active:</strong> Separate Morning and Evening sessions. Afternoon break is reserved for sanitization and staff rest.
                              </div>
                              <Row gutter={16}>
                                <Col xs={12} sm={6}>
                                  <Form.Item name="morningOpen" label="Morning Shift Open">
                                    <Input placeholder="05:30 AM" />
                                  </Form.Item>
                                </Col>
                                <Col xs={12} sm={6}>
                                  <Form.Item name="morningClose" label="Morning Shift Close">
                                    <Input placeholder="11:30 AM" />
                                  </Form.Item>
                                </Col>
                                <Col xs={12} sm={6}>
                                  <Form.Item name="eveningOpen" label="Evening Shift Open">
                                    <Input placeholder="04:30 PM" />
                                  </Form.Item>
                                </Col>
                                <Col xs={12} sm={6}>
                                  <Form.Item name="eveningClose" label="Evening Shift Close">
                                    <Input placeholder="10:30 PM" />
                                  </Form.Item>
                                </Col>
                              </Row>
                            </>
                          );
                        }
                        return (
                          <Row gutter={16}>
                            <Col xs={12} sm={6}>
                              <Form.Item name="weekdayOpen" label="Weekday Open">
                                <Input placeholder="05:30 AM" />
                              </Form.Item>
                            </Col>
                            <Col xs={12} sm={6}>
                              <Form.Item name="weekdayClose" label="Weekday Close">
                                <Input placeholder="10:30 PM" />
                              </Form.Item>
                            </Col>
                            <Col xs={12} sm={6}>
                              <Form.Item name="weekendOpen" label="Weekend Open">
                                <Input placeholder="06:00 AM" />
                              </Form.Item>
                            </Col>
                            <Col xs={12} sm={6}>
                              <Form.Item name="weekendClose" label="Weekend Close">
                                <Input placeholder="09:00 PM" />
                              </Form.Item>
                            </Col>
                          </Row>
                        );
                      })()}
                    </>
                  ),
                },
                {
                  key: 'pricing',
                  label: 'Pricing & Capacity',
                  children: (
                    <>

                      <Row gutter={16}>
                        <Col xs={24} sm={12}>
                          <Form.Item
                            name="singleSessionPrice"
                            label="Single Session Pass Base Price (₹)"
                            rules={[
                              { required: true, message: 'Single session price is required' },
                              { type: 'number', min: 1, message: 'Price must be at least ₹1' },
                            ]}
                          >
                            <InputNumber
                              min={1}
                              placeholder="e.g. 199"
                              parser={(val) => (val ? String(val).replace(/\D/g, '') : '')}
                              style={{ width: '100%' }}
                            />
                          </Form.Item>
                        </Col>
                      </Row>
                      <Row gutter={16}>
                        <Col xs={24}>
                          <Form.Item
                            name="enabledSessionCategories"
                            label="Active Day Pass Booking Categories (Checked categories are enabled for members)"
                          >
                            <Checkbox.Group style={{ width: '100%', display: 'block' }}>
                              <div style={{ width: '100%' }}>
                                <div style={{ fontSize: 12, fontWeight: 700, color: '#1677ff', marginBottom: 6 }}>
                                  PRIMARY CATEGORIES
                                </div>
                                <Row gutter={[16, 8]} style={{ marginBottom: 12 }}>
                                  {[
                                    { label: 'Gym Access', value: 'Gym Access' },
                                    { label: 'Group Classes', value: 'Group Classes' },
                                    { label: 'Yoga Classes', value: 'Yoga Classes' },
                                    { label: 'Zumba Sessions', value: 'Zumba Sessions' },
                                  ].map((cat) => (
                                    <Col xs={12} sm={6} key={cat.value}>
                                      <Checkbox value={cat.value}>{cat.label}</Checkbox>
                                    </Col>
                                  ))}
                                </Row>
                                <div style={{ fontSize: 12, fontWeight: 700, color: '#00bf62', marginBottom: 6 }}>
                                  OTHER FITNESS CLASSES GROUP
                                </div>
                                <Row gutter={[16, 8]}>
                                  {[
                                    { label: 'HIIT', value: 'HIIT' },
                                    { label: 'CrossFit', value: 'CrossFit' },
                                    { label: 'Pilates', value: 'Pilates' },
                                    { label: 'Kickboxing', value: 'Kickboxing' },
                                    { label: 'Dance Fitness', value: 'Dance Fitness' },
                                  ].map((cat) => (
                                    <Col xs={12} sm={6} md={4} key={cat.value}>
                                      <Checkbox value={cat.value}>{cat.label}</Checkbox>
                                    </Col>
                                  ))}
                                </Row>
                              </div>
                            </Checkbox.Group>
                          </Form.Item>
                        </Col>
                      </Row>
                      <Row gutter={16}>
                        <Col xs={24} sm={6}>
                          <Form.Item
                            name="weeklyPassPrice"
                            label="Weekly Pass (₹)"
                            rules={[{ type: 'number', min: 1, message: 'Must be at least ₹1' }]}
                          >
                            <InputNumber
                              min={1}
                              placeholder="e.g. 799"
                              parser={(val) => (val ? String(val).replace(/\D/g, '') : '')}
                              style={{ width: '100%' }}
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={6}>
                          <Form.Item
                            name="monthlyPrice"
                            label="Monthly Pass (₹)"
                            rules={[
                              { required: true, message: 'Monthly pass price is required' },
                              { type: 'number', min: 1, message: 'Must be at least ₹1' },
                            ]}
                          >
                            <InputNumber
                              min={1}
                              placeholder="e.g. 1999"
                              parser={(val) => (val ? String(val).replace(/\D/g, '') : '')}
                              style={{ width: '100%' }}
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={6}>
                          <Form.Item
                            name="quarterlyPrice"
                            label="Quarterly Pass (₹)"
                            rules={[{ type: 'number', min: 1, message: 'Must be at least ₹1' }]}
                          >
                            <InputNumber
                              min={1}
                              placeholder="e.g. 4999"
                              parser={(val) => (val ? String(val).replace(/\D/g, '') : '')}
                              style={{ width: '100%' }}
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={6}>
                          <Form.Item
                            name="halfYearlyPrice"
                            label="Half Yearly Pass (₹)"
                            rules={[{ type: 'number', min: 1, message: 'Must be at least ₹1' }]}
                          >
                            <InputNumber
                              min={1}
                              placeholder="e.g. 8999"
                              parser={(val) => (val ? String(val).replace(/\D/g, '') : '')}
                              style={{ width: '100%' }}
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={6}>
                          <Form.Item
                            name="annualPrice"
                            label="Annual Pass (₹)"
                            rules={[{ type: 'number', min: 1, message: 'Must be at least ₹1' }]}
                          >
                            <InputNumber
                              min={1}
                              placeholder="e.g. 14999"
                              parser={(val) => (val ? String(val).replace(/\D/g, '') : '')}
                              style={{ width: '100%' }}
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={6}>
                          <Form.Item
                            name="refundPercentage"
                            label="Refund Policy (%)"
                            rules={[{ type: 'number', min: 0, max: 100, message: 'Must be 0–100%' }]}
                          >
                            <InputNumber min={0} max={100} style={{ width: '100%' }} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={6}>
                          <Form.Item
                            name="rescheduleAllowedCount"
                            label="Max Reschedules"
                            rules={[{ type: 'number', min: 0, max: 10, message: 'Must be 0–10' }]}
                          >
                            <InputNumber min={0} max={10} style={{ width: '100%' }} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={6}>
                          <Form.Item name="singleSessionBookingEnabled" label="Day Pass Enabled" valuePropName="checked">
                            <Checkbox>Allow Single Session</Checkbox>
                          </Form.Item>
                        </Col>
                      </Row>
                      <Row gutter={16}>
                        <Col xs={24} sm={12}>
                          <Form.Item
                            name="floorSpaceSqFt"
                            label="Floor Space (Sq. Ft)"
                            rules={[
                              {
                                type: 'number',
                                min: 200,
                                max: 100000,
                                message: 'Floor space must be between 200 and 100,000 sq. ft.',
                              },
                            ]}
                          >
                            <InputNumber
                              min={200}
                              max={100000}
                              placeholder="e.g. 3500"
                              parser={(val) => (val ? String(val).replace(/\D/g, '') : '')}
                              style={{ width: '100%' }}
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={12}>
                          <Form.Item
                            name="maxFloorCapacity"
                            label="Max Floor Capacity"
                            rules={[
                              {
                                type: 'number',
                                min: 5,
                                max: 2000,
                                message: 'Capacity must be between 5 and 2,000',
                              },
                            ]}
                          >
                            <InputNumber
                              min={5}
                              max={2000}
                              placeholder="e.g. 50"
                              parser={(val) => (val ? String(val).replace(/\D/g, '') : '')}
                              style={{ width: '100%' }}
                            />
                          </Form.Item>
                        </Col>
                      </Row>
                    </>
                  ),
                },
                {
                  key: 'facilities',
                  label: 'Facilities & Rules',
                  children: (
                    <>
                      <Form.Item name="facilities" label="Facilities & Equipment">
                        <Select mode="tags" placeholder="Add facilities (e.g. AC Gym, Locker Facility, Cardio Zone)" style={{ width: '100%' }}>
                          {['AC Gym', 'Locker Facility', 'Shower Available', 'Cardio Zone', 'Free Weights', 'CrossFit Rig', 'Steam & Sauna', 'Parking Available'].map((f) => (
                            <Option key={f} value={f}>{f}</Option>
                          ))}
                        </Select>
                      </Form.Item>
                      <Form.Item name="workouts" label="Workouts Offered">
                        <Select mode="tags" placeholder="Add workout categories (e.g. GYM, Yoga, Zumba, HIIT)" style={{ width: '100%' }}>
                          {['GYM', 'Yoga', 'Zumba', 'HIIT', 'CrossFit', 'Pilates', 'Kickboxing', 'Dance Fitness'].map((w) => (
                            <Option key={w} value={w}>{w}</Option>
                          ))}
                        </Select>
                      </Form.Item>
                      <Form.Item name="amenities" label="Amenities">
                        <Select mode="tags" placeholder="Add amenities (e.g. Drinking Water, Towel Service, Wi-Fi)" style={{ width: '100%' }}>
                          {['Drinking Water', 'Towel Service', 'Parking Available', 'Free Wi-Fi', 'Changing Room', 'Protein Bar'].map((a) => (
                            <Option key={a} value={a}>{a}</Option>
                          ))}
                        </Select>
                      </Form.Item>
                      <Form.Item name="rules" label="Gym Rules">
                        <Select mode="tags" placeholder="Add gym rules" style={{ width: '100%' }} />
                      </Form.Item>
                      <Form.Item name="safety" label="Safety & Hygiene Measures">
                        <Select mode="tags" placeholder="Add safety & hygiene measures" style={{ width: '100%' }} />
                      </Form.Item>
                    </>
                  ),
                },
                {
                  key: 'banking',
                  label: 'Bank & Social',
                  children: (
                    <>
                      <Row gutter={16}>
                        <Col xs={24} sm={12}>
                          <Form.Item name="accountHolder" label="Account Holder Name">
                            <Input placeholder="Name on bank account" />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={12}>
                          <Form.Item name="bankName" label="Bank Name">
                            <Select
                              showSearch
                              optionFilterProp="children"
                              placeholder="Select bank"
                              onChange={(bankName) => {
                                const prefix = getBankByName(bankName)?.ifscPrefix || '';
                                if (prefix) {
                                  editForm.setFieldValue('ifscCode', prefix);
                                }
                              }}
                            >
                              {BANKS.map((bank) => (
                                <Option key={bank.name} value={bank.name}>{bank.name}</Option>
                              ))}
                            </Select>
                          </Form.Item>
                        </Col>
                      </Row>
                      <Row gutter={16}>
                        <Col xs={24} sm={12}>
                          <Form.Item name="accountNumber" label="Account Number" normalize={(val) => val ? val.replace(/\D/g, '').slice(0, 18) : ''}>
                            <Input placeholder="Bank account number" maxLength={18} inputMode="numeric" />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={12}>
                          <Form.Item
                            name="ifscCode"
                            label="IFSC Code"
                            rules={[
                              {
                                pattern: /^[A-Z]{4}0[A-Z0-9]{6}$/,
                                message: 'Invalid IFSC (e.g. HDFC0001234)',
                              },
                            ]}
                            normalize={(val) => {
                              if (!val) return '';
                              const selectedBank = editForm.getFieldValue('bankName');
                              const bankPrefix = getBankByName(selectedBank)?.ifscPrefix || '';
                              const raw = val.toUpperCase().replace(/[^A-Z0-9]/g, '');
                              if (bankPrefix) {
                                if (!raw.startsWith(bankPrefix)) {
                                  const branchPart = raw.replace(
                                    new RegExp(`^${bankPrefix.slice(0, 3)}|^${bankPrefix.slice(0, 2)}|^${bankPrefix.slice(0, 1)}`, 'i'),
                                    ''
                                  );
                                  return (bankPrefix + branchPart).slice(0, 11);
                                }
                                return raw.slice(0, 11);
                              }
                              return raw.slice(0, 11);
                            }}
                          >
                            <Input placeholder="e.g. HDFC0001234" maxLength={11} />
                          </Form.Item>
                        </Col>
                      </Row>
                      <Row gutter={16}>
                        <Col xs={24} sm={8}>
                          <Form.Item name="bankAccountType" label="Account Type">
                            <Select>
                              <Option value="Current Account">Current Account</Option>
                              <Option value="Savings Account">Savings Account</Option>
                            </Select>
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={8}>
                          <Form.Item name="bankBranch" label="Branch">
                            <Input placeholder="Branch name" />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={8}>
                          <Form.Item name="upiId" label="Settlement UPI ID / VPA">
                            <Input placeholder="e.g. gymezy@upi" />
                          </Form.Item>
                        </Col>
                      </Row>
                      <Divider style={{ margin: '12px 0' }} />
                      <Row gutter={16}>
                        <Col xs={24} sm={8}>
                          <Form.Item name="socialWhatsapp" label="WhatsApp Number">
                            <Input placeholder="+91 9876543210" />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={8}>
                          <Form.Item name="socialInstagram" label="Instagram Handle">
                            <Input placeholder="@yourgym" />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={8}>
                          <Form.Item name="socialWebsite" label="Website">
                            <Input placeholder="https://yourgym.com" />
                          </Form.Item>
                        </Col>
                      </Row>
                    </>
                  ),
                },
              ]}
            />
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 10,
              marginTop: 14,
              paddingTop: 14,
              borderTop: `1px solid ${isDarkMode ? '#1e293b' : '#e2e8f0'}`,
            }}
          >
            <Button onClick={() => setIsEditModalOpen(false)}>Cancel</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={savingEdit}
              icon={<SaveOutlined />}
              style={{ fontWeight: 600, backgroundColor: '#2563eb', borderColor: '#2563eb' }}
            >
              Save Changes
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Group Class Details Modal */}
      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <TeamOutlined style={{ color: '#ea580c' }} />
            <span>{selectedSectionForModal?.title || 'Group Class Details'}</span>
          </div>
        }
        open={isSectionModalOpen}
        onCancel={() => {
          setIsSectionModalOpen(false);
          setSelectedSectionForModal(null);
        }}
        footer={[
          <Button key="close" onClick={() => setIsSectionModalOpen(false)}>
            Close
          </Button>,
          <Button
            key="viewBookings"
            type="primary"
            icon={<CalendarOutlined />}
            onClick={() => {
              setIsSectionModalOpen(false);
              setBookingTypeFilter('GROUP_CLASS');
              setActiveTab('bookings');
            }}
          >
            Filter Class Bookings
          </Button>,
        ]}
        width={650}
      >
        {selectedSectionForModal && (
          <div style={{ marginTop: 16 }}>
            <Descriptions bordered column={2} size="small">
              <Descriptions.Item label="Class Title" span={2}>
                <strong>{selectedSectionForModal.title}</strong>
              </Descriptions.Item>
              <Descriptions.Item label="Category">
                <Tag color="volcano" style={{ textTransform: 'capitalize' }}>
                  {selectedSectionForModal.category || 'General'}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Status">
                <Tag color={selectedSectionForModal.isActive !== false ? 'success' : 'default'}>
                  {selectedSectionForModal.isActive !== false ? 'Active' : 'Inactive'}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Time Slot">
                {selectedSectionForModal.startTime && selectedSectionForModal.endTime
                  ? `${selectedSectionForModal.startTime} - ${selectedSectionForModal.endTime}`
                  : selectedSectionForModal.timeSlot || '—'}
              </Descriptions.Item>
              <Descriptions.Item label="Duration">
                {selectedSectionForModal.durationDays ? `${selectedSectionForModal.durationDays} Days` : 'Weekly Recurring'}
              </Descriptions.Item>
              <Descriptions.Item label="Assigned Trainer" span={2}>
                {typeof selectedSectionForModal.trainerId === 'object' && selectedSectionForModal.trainerId?.name
                  ? `${selectedSectionForModal.trainerId.name} (${selectedSectionForModal.trainerId.phone || 'No phone'})`
                  : selectedSectionForModal.trainerName || 'Assigned Floor Trainer'}
              </Descriptions.Item>
              <Descriptions.Item label="Active Days" span={2}>
                <Space wrap>
                  {(Array.isArray(selectedSectionForModal.activeDays) && selectedSectionForModal.activeDays.length > 0
                    ? selectedSectionForModal.activeDays
                    : ['Monday', 'Wednesday', 'Friday']
                  ).map((d) => (
                    <Tag key={d} color="blue">{d}</Tag>
                  ))}
                </Space>
              </Descriptions.Item>
              <Descriptions.Item label="Registration Fee">
                <strong style={{ color: '#16a34a', fontSize: 16 }}>
                  ₹{Number(selectedSectionForModal.cost || 0).toLocaleString('en-IN')}
                </strong>
              </Descriptions.Item>
              <Descriptions.Item label="Capacity & Seats">
                <span>{selectedSectionForModal.enrolledCount || 0} enrolled of {selectedSectionForModal.maxCapacity || 20} max capacity</span>
              </Descriptions.Item>
              {selectedSectionForModal.description ? (
                <Descriptions.Item label="Description" span={2}>
                  {selectedSectionForModal.description}
                </Descriptions.Item>
              ) : null}
              {Array.isArray(selectedSectionForModal.inclusions) && selectedSectionForModal.inclusions.length > 0 ? (
                <Descriptions.Item label="Inclusions" span={2}>
                  <ul style={{ paddingLeft: 18, margin: 0 }}>
                    {selectedSectionForModal.inclusions.map((inc, idx) => (
                      <li key={idx}>{inc}</li>
                    ))}
                  </ul>
                </Descriptions.Item>
              ) : null}
              {selectedSectionForModal.instructions ? (
                <Descriptions.Item label="Member Instructions" span={2}>
                  <div style={{ color: '#64748b' }}>{selectedSectionForModal.instructions}</div>
                </Descriptions.Item>
              ) : null}
            </Descriptions>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default GymDetailsView;
