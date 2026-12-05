import React, { useState, useEffect, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { useSearchParams } from 'react-router-dom';
import { apiClient } from '../../services/apiClient';
import { useDebounce } from '../../hooks/useDebounce';
import { getDidYouMeanSuggestion } from '../../utils/fuzzySearchEngine';
import {
  Card,
  Table,
  Tag,
  Button,
  Row,
  Col,
  Input,
  Select,
  Typography,
  Avatar,
  Dropdown,
  Modal,
  Form,
  DatePicker,
  Radio,
  Pagination,
  message,
  Tooltip,
  Segmented,
  Badge,
  Divider,
  Timeline,
  Empty,
  Space,
} from 'antd';
import {
  PlusOutlined,
  SearchOutlined,
  FilterOutlined,
  ReloadOutlined,
  CalendarOutlined,
  TeamOutlined,
  ClockCircleOutlined,
  UserOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  MoreOutlined,
  EyeOutlined,
  PhoneOutlined,
  CreditCardOutlined,
  DollarCircleOutlined,
  SafetyCertificateOutlined,
  InfoCircleOutlined,
  DownOutlined,
  RiseOutlined,
  EditOutlined,
  DownloadOutlined,
  DeleteOutlined,
  CameraOutlined,
  SaveOutlined,
  CheckCircleFilled,
  BarcodeOutlined,
  MobileOutlined,
  CrownOutlined,
  IdcardOutlined,
  CheckOutlined,
  ExclamationCircleOutlined,
  StopOutlined,
  SendOutlined,
  SyncOutlined,
  FileTextOutlined,
  CheckSquareOutlined,
  CloseOutlined,
} from '@ant-design/icons';
import confetti from 'canvas-confetti';
import { useTheme } from '../../theme/ThemeContext';

const { Title, Text, Paragraph } = Typography;
const { Option } = Select;

export const INITIAL_MEMBERS = [];
export const INITIAL_CANCELLATION_REQUESTS = [];

export const hasValidProfilePic = (avatar) => {
  if (!avatar || typeof avatar !== 'string') return false;
  const trimmed = avatar.trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return false;
  if (trimmed.includes('dicebear.com')) return false;
  return true;
};

// Canvas Confetti Popper Trigger
export const triggerConfettiPopper = () => {
  try {
    const end = Date.now() + 1.2 * 1000;
    const colors = ['#722ed1', '#003882', '#00bf62', '#fa8c16', '#eb2f96', '#1677ff'];

    (function frame() {
      confetti({
        particleCount: 6,
        angle: 60,
        spread: 60,
        origin: { x: 0, y: 0.65 },
        colors: colors,
        zIndex: 99999,
      });
      confetti({
        particleCount: 6,
        angle: 120,
        spread: 60,
        origin: { x: 1, y: 0.65 },
        colors: colors,
        zIndex: 99999,
      });

      if (Date.now() < end) {
        requestAnimationFrame(frame);
      }
    })();

    // Center burst
    confetti({
      particleCount: 70,
      spread: 90,
      origin: { y: 0.5 },
      colors: colors,
      zIndex: 99999,
    });
  } catch (err) {
    console.error('Confetti error:', err);
  }
};

/**
 * Reusable Membership Management Component
 */
export const MembersManagement = ({
  initialData = INITIAL_MEMBERS,
  onAddMember,
  onExtendMembership,
}) => {
  const { isDarkMode } = useTheme();
  const { user } = useSelector((state) => state.auth || {});
  const gym = user?.gym || {};
  const gymId = gym._id || gym.id || user?.gymId || user?.partnerId;
  const isManagerUser =
    String(user?.role || '').toLowerCase() === 'manager' ||
    user?.role === 'EMPLOYEE' ||
    (user?.accessType && user.accessType !== 'Admin');
  const canActOnSwitchStatus = (status) =>
    status === 'PENDING_GYM_APPROVAL' || (!isManagerUser && status === 'PENDING_GYM_ADMIN_APPROVAL');

  const [form] = Form.useForm();
  const [extendForm] = Form.useForm();
  const watchedExtendPlanKey = Form.useWatch('planKey', extendForm);
  const watchedExtendTrainerId = Form.useWatch('trainerId', extendForm);

  const [membersList, setMembersList] = useState(initialData);
  const [membershipSummary, setMembershipSummary] = useState(null);
  const [isMembersLoading, setIsMembersLoading] = useState(false);
  const [totalMembersCount, setTotalMembersCount] = useState(0);

  // Pagination & Filter States
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [activeTab, setActiveTab] = useState(
    urlTab && ['members', 'switches', 'cancellations'].includes(urlTab) ? urlTab : 'members'
  );

  useEffect(() => {
    if (urlTab && ['members', 'switches', 'cancellations'].includes(urlTab)) {
      setActiveTab(urlTab);
    }
  }, [urlTab]);

  const handleTabChange = (nextTab) => {
    setActiveTab(nextTab);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', nextTab);
      return next;
    });
  };

  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearchQuery = useDebounce(searchQuery, 350);
  const [planFilter, setPlanFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [selectedDateRange, setSelectedDateRange] = useState('All Dates');
  const [dateBounds, setDateBounds] = useState({ startDate: null, endDate: null });

  const didYouMean = useMemo(() => {
    return getDidYouMeanSuggestion(debouncedSearchQuery);
  }, [debouncedSearchQuery]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearchQuery, planFilter, statusFilter, sourceFilter]);

  // Plan Switch Requests State & Fetcher
  const [switchRequests, setSwitchRequests] = useState([]);
  const [isSwitchLoading, setIsSwitchLoading] = useState(false);
  const [selectedSwitchReq, setSelectedSwitchReq] = useState(null);
  const [isSwitchModalOpen, setIsSwitchModalOpen] = useState(false);
  const [switchRejectionModalOpen, setSwitchRejectionModalOpen] = useState(false);
  const [switchRejectionReason, setSwitchRejectionReason] = useState('');
  const [switchReqToReject, setSwitchReqToReject] = useState(null);
  const [switchSearch, setSwitchSearch] = useState('');
  const debouncedSwitchSearch = useDebounce(switchSearch, 350);
  const [switchStatusFilter, setSwitchStatusFilter] = useState('ALL');
  const [switchCurrentPage, setSwitchCurrentPage] = useState(1);
  const [switchPageSize, setSwitchPageSize] = useState(10);
  const switchDidYouMean = useMemo(() => getDidYouMeanSuggestion(debouncedSwitchSearch), [debouncedSwitchSearch]);

  useEffect(() => {
    setSwitchCurrentPage(1);
  }, [debouncedSwitchSearch, switchStatusFilter]);

  // Cancellation Requests State
  const [cancellationRequests, setCancellationRequests] = useState(INITIAL_CANCELLATION_REQUESTS);
  const [isCancelLoading, setIsCancelLoading] = useState(false);
  const [cancelSearch, setCancelSearch] = useState('');
  const debouncedCancelSearch = useDebounce(cancelSearch, 350);
  const [cancelStatusFilter, setCancelStatusFilter] = useState('ALL');
  const [selectedCancelRequest, setSelectedCancelRequest] = useState(null);
  const [isCancelDetailsModalOpen, setIsCancelDetailsModalOpen] = useState(false);
  const [quoteModalReq, setQuoteModalReq] = useState(null);
  const [quoteAmountInput, setQuoteAmountInput] = useState('');
  const [quoteError, setQuoteError] = useState('');
  const [isSubmittingQuote, setIsSubmittingQuote] = useState(false);
  const [cancelCurrentPage, setCancelCurrentPage] = useState(1);
  const [cancelPageSize, setCancelPageSize] = useState(10);
  const cancelDidYouMean = useMemo(() => getDidYouMeanSuggestion(debouncedCancelSearch), [debouncedCancelSearch]);

  useEffect(() => {
    setCancelCurrentPage(1);
  }, [debouncedCancelSearch, cancelStatusFilter]);

  // Modal States
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [memberAttendanceLogs, setMemberAttendanceLogs] = useState([]);
  const [isExtendModalOpen, setIsExtendModalOpen] = useState(false);
  const [isDateRangeModalOpen, setIsDateRangeModalOpen] = useState(false);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [selectedMember, setSelectedMember] = useState(null);

  useEffect(() => {
    const mId = selectedMember?._id || selectedMember?.id;
    if (!isViewModalOpen || !mId) {
      setMemberAttendanceLogs([]);
      return;
    }
    apiClient
      .get(`/attendance/my-history?membershipId=${mId}`)
      .then((res) => {
        const list = res.data?.data?.logs || res.data?.data || [];
        if (Array.isArray(list)) setMemberAttendanceLogs(list);
      })
      .catch(() => setMemberAttendanceLogs([]));
  }, [isViewModalOpen, selectedMember]);

  // Walk-in Direct Cancellation States (No member approval needed)
  const [walkInCancelModalOpen, setWalkInCancelModalOpen] = useState(false);
  const [memberToCancelWalkIn, setMemberToCancelWalkIn] = useState(null);
  const [walkInCancelRefund, setWalkInCancelRefund] = useState(0);
  const [walkInCancelReason, setWalkInCancelReason] = useState('Customer requested cancellation at counter');
  const [isSubmittingWalkInCancel, setIsSubmittingWalkInCancel] = useState(false);
  const [addedMemberData, setAddedMemberData] = useState(null);
  const [tempDateRange, setTempDateRange] = useState(null);

  // Add Member Form Interactive States
  const [addMemberPhoto, setAddMemberPhoto] = useState(null);
  const [selectedPlanKey, setSelectedPlanKey] = useState('monthly');
  const [membershipStartDate, setMembershipStartDate] = useState(null);
  const [selectedPaymentType, setSelectedPaymentType] = useState('Online');
  const [gymTrainers, setGymTrainers] = useState([]);
  const [selectedTrainerId, setSelectedTrainerId] = useState('none');
  const [gymPlans, setGymPlans] = useState([]);

  // Load custom pricing plans from gym settings or fallback to standard 4 tiers
  useEffect(() => {
    if (!gymId) return;
    apiClient
      .get(`/gyms/${gymId}`)
      .then((res) => {
        const gymData = res.data?.data;
        if (gymData) {
          const custom = Array.isArray(gymData.customPricingPlans) ? gymData.customPricingPlans : [];
          const flat = gymData.pricingPlans || {};

          const monthlyPlan = custom.find((p) => p?.tierId === 'monthly') || {
            name: 'Monthly Plan',
            duration: '30 Days',
            price: Number(flat.monthly || 1299),
            durationDays: 30,
            tier: 'Monthly',
          };
          const quarterlyPlan = custom.find((p) => p?.tierId === 'quarterly') || {
            name: 'Quarterly Plan',
            duration: '90 Days',
            price: Number(flat.quarterly || 3299),
            durationDays: 90,
            tier: 'Quarterly',
          };
          const halfYearlyPlan = custom.find((p) => p?.tierId === 'half_yearly' || p?.tierId === 'halfYearly') || {
            name: 'Half Yearly Plan',
            duration: '180 Days',
            price: Number(flat.halfYearly || 5999),
            durationDays: 180,
            tier: 'Half-Yearly',
          };
          const annualPlan = custom.find((p) => p?.tierId === 'annual') || {
            name: 'Annual Plan',
            duration: '365 Days',
            price: Number(flat.annual || 11999),
            durationDays: 365,
            tier: 'Annual',
          };

          const built = [
            {
              key: 'monthly',
              name: monthlyPlan.name || 'Monthly Plan',
              label: `${monthlyPlan.name || 'Monthly Plan'} (${monthlyPlan.duration || '30 Days'})`,
              tier: 'Monthly',
              durationDays: 30,
              price: Number(monthlyPlan.price || 1299),
              features: monthlyPlan.features || ['Access to all gym facilities', 'Free group workout classes', 'Locker and shower facility'],
              assignedTrainers: monthlyPlan.assignedTrainers || [],
            },
            {
              key: 'quarterly',
              name: quarterlyPlan.name || 'Quarterly Plan',
              label: `${quarterlyPlan.name || 'Quarterly Plan'} (${quarterlyPlan.duration || '90 Days'})`,
              tier: 'Quarterly',
              durationDays: 90,
              price: Number(quarterlyPlan.price || 3299),
              features: quarterlyPlan.features || ['Access to all gym facilities', 'Free group workout classes', 'Locker and shower facility', '1 Guest pass per month'],
              assignedTrainers: quarterlyPlan.assignedTrainers || [],
            },
            {
              key: 'half_yearly',
              name: halfYearlyPlan.name || 'Half Yearly Plan',
              label: `${halfYearlyPlan.name || 'Half Yearly Plan'} (${halfYearlyPlan.duration || '180 Days'})`,
              tier: 'Half-Yearly',
              durationDays: 180,
              price: Number(halfYearlyPlan.price || 5999),
              features: halfYearlyPlan.features || ['Access to all gym facilities', 'Free group workout classes', 'Locker and shower facility', 'Personalized nutrition guidance'],
              assignedTrainers: halfYearlyPlan.assignedTrainers || [],
            },
            {
              key: 'annual',
              name: annualPlan.name || 'Annual Plan',
              label: `${annualPlan.name || 'Annual Plan'} (${annualPlan.duration || '365 Days'})`,
              tier: 'Annual',
              durationDays: 365,
              price: Number(annualPlan.price || 11999),
              features: annualPlan.features || ['Access to all gym facilities', 'VIP all-access pass', 'Free sauna and steam room', 'Personalized nutrition guidance'],
              assignedTrainers: annualPlan.assignedTrainers || [],
            },
          ];

          const standardTierIds = new Set(['monthly', 'quarterly', 'half_yearly', 'halfYearly', 'annual']);
          const extraCustomPlans = custom
            .filter((p) => p && (p.isCustom || !standardTierIds.has(p.tierId)))
            .map((p, idx) => {
              const paidM = Math.max(1, Number(p.paidMonths || p.months || 1));
              const freeM = Math.max(0, Number(p.freeMonths || 0));
              const totalM = paidM + freeM;
              const dDays = Math.max(1, Number(p.durationDays) || parseInt(p.duration, 10) || totalM * 30);
              const durationLabel = p.duration || `${dDays} Days`;
              const planName = p.name || `Custom Plan ${idx + 1}`;
              return {
                key: p._id || p.id || `custom-${idx}`,
                name: planName,
                label: `${planName} (${durationLabel})`,
                tier: p.tier || 'Custom',
                durationDays: dDays,
                price: Number(p.offerPrice ?? p.price ?? p.basePrice ?? 0),
                features: Array.isArray(p.features) && p.features.length > 0
                  ? p.features
                  : ['Unlimited Gym Access', 'All Facilities', 'Floor Guidance'],
                assignedTrainers: p.assignedTrainers || [],
                isCustom: true,
              };
            });

          const allPlans = [...built, ...extraCustomPlans];
          setGymPlans(allPlans);
          setSelectedPlanKey(allPlans[0].key);
        }
      })
      .catch((err) => console.warn('Failed to load gym pricing plans:', err?.message));
  }, [gymId]);

  const activePlans = gymPlans;

  const selectedPlanObj = useMemo(() => {
    return activePlans.find((p) => p.key === selectedPlanKey) || activePlans[0];
  }, [activePlans, selectedPlanKey]);

  // Compute trainer rate mapped to the chosen membership tier (0 means not available)
  const getTrainerFeeForTier = (trainer, tier) => {
    if (!trainer || !trainer.trainerPricing) return 0;
    const tierKeyMap = {
      Monthly: 'monthly',
      Quarterly: 'quarterly',
      'Half-Yearly': 'halfYearly',
      'Half Yearly': 'halfYearly',
      Annual: 'annual',
    };
    const key = tierKeyMap[tier] || 'monthly';
    const fee = Number(trainer.trainerPricing[key] ?? 0);
    return fee > 0 ? fee : 0;
  };

  // Only list trainers whose price for this specific plan tier is GREATER THAN 0
  const availableTrainersForPlan = useMemo(() => {
    const tier = selectedPlanObj?.tier || 'Monthly';
    return gymTrainers.filter((tr) => getTrainerFeeForTier(tr, tier) > 0);
  }, [gymTrainers, selectedPlanObj]);

  // If currently selected trainer is not available for this plan, auto-reset to 'none'
  useEffect(() => {
    if (selectedTrainerId !== 'none') {
      const exists = availableTrainersForPlan.some(
        (tr) => String(tr._id || tr.id || tr.employeeId) === String(selectedTrainerId)
      );
      if (!exists) {
        setSelectedTrainerId('none');
      }
    }
  }, [availableTrainersForPlan, selectedTrainerId]);

  const activeSelectedTrainer = useMemo(() => {
    if (selectedTrainerId === 'none') return null;
    return availableTrainersForPlan.find(
      (tr) => String(tr._id || tr.id || tr.employeeId) === String(selectedTrainerId)
    );
  }, [availableTrainersForPlan, selectedTrainerId]);

  const trainerFee = useMemo(() => {
    if (!activeSelectedTrainer) return 0;
    return getTrainerFeeForTier(activeSelectedTrainer, selectedPlanObj?.tier || 'Monthly');
  }, [activeSelectedTrainer, selectedPlanObj]);

  const membershipTotalAmount = (selectedPlanObj?.price || 1599) + trainerFee;

  const calculatedEndDateFormatted = useMemo(() => {
    const start = membershipStartDate ? membershipStartDate.toDate() : new Date();
    const days = selectedPlanObj?.durationDays || 30;
    const end = new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
    return end.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }, [membershipStartDate, selectedPlanObj]);

  // Fetch approved gym trainers for personal trainer add-on
  useEffect(() => {
    if (!gymId) return;
    apiClient
      .get('/employees', { params: { gymId, role: 'Trainer', approvalStatus: 'Approved' } })
      .then((res) => {
        const empData = res.data?.data;
        const list = Array.isArray(empData) ? empData : (empData?.employees || []);
        setGymTrainers(list);
      })
      .catch((err) => console.warn('Failed to load gym trainers in MembersManagement:', err?.message));
  }, [gymId]);

  // Auto-open Add Walk-in Member modal if navigated with ?action=walkin
  useEffect(() => {
    if (searchParams.get('action') === 'walkin') {
      setIsAddModalOpen(true);
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const fetchGymMemberships = async (
    page = currentPage,
    limit = pageSize,
    search = debouncedSearchQuery,
    status = statusFilter,
    tier = planFilter,
    source = sourceFilter,
    dates = dateBounds
  ) => {
    if (!gymId) return;
    setIsMembersLoading(true);
    try {
      const params = {
        page,
        limit,
      };
      if (search?.trim()) params.search = search.trim();
      if (status && status !== 'ALL' && status !== 'All') params.status = status;
      if (tier && tier !== 'ALL' && tier !== 'All') params.tier = tier;
      if (source && source !== 'ALL') params.source = source;
      if (dates?.startDate) params.startDate = dates.startDate;
      if (dates?.endDate) params.endDate = dates.endDate;

      const res = await apiClient.get(`/memberships/gym/${gymId}`, { params });
      const data = res.data?.data?.memberships;
      const total = res.data?.data?.total;
      const summary = res.data?.data?.summary;

      if (typeof total === 'number') {
        setTotalMembersCount(total);
      }
      if (summary) {
        setMembershipSummary(summary);
      }
      if (Array.isArray(data)) {
        const mapped = data.map((m) => {
          const startStr = m.startDate
            ? new Date(m.startDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
            : '';
          const endStr = m.endDate
            ? new Date(m.endDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
            : '';
          const daysRemaining = Math.max(0, Math.ceil((new Date(m.endDate) - new Date()) / (1000 * 60 * 60 * 24)));
          const hasPendingCancellation = Boolean(m.cancellationNegotiationStatus || m.pendingCancellation);
          const resolvedStatus =
            m.status === 'Cancelled'
              ? 'Cancelled'
              : hasPendingCancellation
              ? 'Cancellation Requested'
              : m.status;
          return {
            key: m._id,
            memberId: m.membershipId,
            name: m.userId?.fullName || 'Member',
            phone: m.userId?.phone || '',
            email: m.userId?.email || '',
            avatar:
              m.userId?.avatar ||
              m.userId?.profilePicture ||
              m.avatar ||
              null,
            plan: (m.membershipTier === 'Custom' && m.planName) ? m.planName : (m.membershipTier || m.planName || 'Standard'),
            startDate: startStr,
            expiryDate: endStr,
            rawEndDate: m.endDate || null,
            daysLeft:
              resolvedStatus === 'Cancelled'
                ? 'Cancelled'
                : hasPendingCancellation
                ? 'Cancel Pending'
                : `${daysRemaining} days left`,
            status: resolvedStatus,
            source: m.source || (m.walkInDetails?.bookedBy || m.walkInDetails?.bookedByName ? 'WALK_IN' : 'APP'),
            isWalkIn: m.source === 'WALK_IN' || (m.source !== 'APP' && Boolean(m.walkInDetails?.bookedBy || (m.walkInDetails?.bookedByName && String(m.walkInDetails.bookedByName).trim() !== ''))),
            paymentType: m.payment?.method || 'Online',
            amount: `₹${m.pricing?.totalAmount || 0}`,
            rawAmount: Number(m.pricing?.totalAmount || 0),
            refundedAmount: Number(m.refundedAmount || 0),
            trainerName: m.trainerId?.name || (m.hasTrainer ? 'Assigned Trainer' : 'None'),
            trainerId: m.trainerId?._id || m.trainerId?.id || null,
            hasTrainer: Boolean(m.hasTrainer || m.trainerId),
            trainerAvatar: m.trainerId?.profilePicture || m.trainerId?.avatar || '',
            trainerSpecialty: m.trainerId?.specialty || '',
            trainerEmployeeId: m.trainerId?.employeeId || '',
            trainerSlot: m.trainerSlot || '',
            trainerFee: Number(m.pricing?.trainerFee || 0),
            checkins: Number(m.attendedSessionsCount || m.attendanceCount || (Array.isArray(m.attendanceHistory) ? m.attendanceHistory.length : 0)),
            attendanceHistory: Array.isArray(m.attendanceHistory) ? m.attendanceHistory : [],
            streak: m.streak || '',
            emergencyContact: m.userId?.emergencyContact || m.emergencyContact || null,
          };
        });
        setMembersList(mapped);
      }
    } catch (err) {
      console.warn('Failed to fetch gym memberships:', err);
    } finally {
      setIsMembersLoading(false);
    }
  };

  useEffect(() => {
    void fetchGymMemberships(currentPage, pageSize, debouncedSearchQuery, statusFilter, planFilter, sourceFilter, dateBounds);
  }, [gymId, currentPage, pageSize, debouncedSearchQuery, statusFilter, planFilter, sourceFilter, dateBounds]);

  const fetchGymSwitchRequests = async () => {
    if (!gymId) return;
    setIsSwitchLoading(true);
    try {
      const res = await apiClient.get(`/memberships/gym/${gymId}/switch-requests`);
      const data = res.data?.data?.requests;
      if (Array.isArray(data)) {
        setSwitchRequests(data);
      }
    } catch (err) {
      console.warn('Failed to fetch switch requests:', err);
    } finally {
      setIsSwitchLoading(false);
    }
  };

  useEffect(() => {
    void fetchGymSwitchRequests();
  }, [gymId]);

  const fetchCancellationNegotiations = async () => {
    if (!gymId) return;
    try {
      setIsCancelLoading(true);
      const res = await apiClient.get(`/memberships/gym/${gymId}/cancellation-negotiations`);
      const negotiations = res.data?.data?.negotiations;
      if (!Array.isArray(negotiations)) return;
      setCancellationRequests(negotiations.map((item) => {
        const maxRefund = Number(item.maximumRefundAmount || 0);
        const currentRefund = Number(item.currentOffer?.refundAmount ?? maxRefund);
        return {
          key: item._id,
          requestId: item.requestId,
          memberId: item.membershipId?.membershipId || item.membershipId?._id || 'Member',
          memberName: item.userId?.fullName || 'Member',
          phone: item.userId?.phone || '',
          avatar: item.userId?.avatar || item.userId?.profilePicture,
          plan: (item.membershipId?.membershipTier === 'Custom' && item.membershipId?.planName) ? item.membershipId.planName : (item.membershipId?.membershipTier || item.membershipId?.planName || 'Membership'),
          amount: `₹${Number(item.originalAmount || 0).toLocaleString('en-IN')}`,
          refundableAmount: `₹${currentRefund.toLocaleString('en-IN')}`,
          maximumRefundAmount: maxRefund,
          currentRefundAmount: currentRefund,
          reason: item.reason || 'Cancellation requested',
          requestDate: item.createdAt ? new Date(item.createdAt).toLocaleString() : '',
          status: item.status === 'PENDING_GYM_APPROVAL'
            ? 'Pending Gym Approval'
            : item.status === 'PENDING_MEMBER_APPROVAL'
            ? 'Quoted Refund'
            : item.status === 'COMPLETED'
            ? 'Approved'
            : item.status === 'REJECTED_BY_GYM'
            ? 'Rejected By Gym'
            : item.status,
          adminStatus: item.status,
        };
      }));
    } catch (err) {
      console.warn('Failed to fetch cancellation negotiations:', err);
    } finally {
      setIsCancelLoading(false);
    }
  };

  useEffect(() => {
    void fetchCancellationNegotiations();
  }, [gymId]);

  // Real Dynamic Metrics from DB & Current List
  const dynamicTotal = membershipSummary?.total ?? totalMembersCount;
  const dynamicActive =
    membershipSummary?.active ??
    membersList.filter((m) => (m.status || '').toLowerCase() === 'active').length;
  const dynamicExpiringSoon =
    membershipSummary?.expiringSoon ??
    membersList.filter((m) => {
      const st = (m.status || '').toLowerCase();
      if (st === 'expiring soon') return true;
      if (st === 'active') {
        const days = Number.parseInt(m.daysLeft, 10);
        return !Number.isNaN(days) && days <= 30 && days >= 0;
      }
      return false;
    }).length;
  const dynamicExpired =
    membershipSummary?.expired ??
    membersList.filter((m) => (m.status || '').toLowerCase() === 'expired').length;

  const clearFilters = () => {
    setSearchQuery('');
    setPlanFilter('ALL');
    setStatusFilter('ALL');
    setSourceFilter('ALL');
    setSelectedDateRange('All Dates');
    setDateBounds({ startDate: null, endDate: null });
    setCurrentPage(1);
    void fetchGymMemberships(1, pageSize, '', 'ALL', 'ALL', 'ALL');
    message.info('Filters cleared');
  };

  const handleView = (record) => {
    setSelectedMember(record);
    setIsViewModalOpen(true);
  };

  const handleOpenExtend = (record) => {
    if (!record) return;
    if (record.status === 'Cancelled') {
      message.warning('Cancelled memberships cannot be extended. Please enroll as a new membership.');
      return;
    }
    setSelectedMember(record);
    const matchedPlan =
      activePlans.find((p) => p.tier === record.plan || p.name === record.plan) || activePlans[0];
    const initialTrainerId = record.trainerId || 'none';
    const trainerObj =
      initialTrainerId !== 'none'
        ? gymTrainers.find((t) => String(t._id || t.id) === String(initialTrainerId))
        : null;
    const tFee = trainerObj ? getTrainerFeeForTier(trainerObj, matchedPlan?.tier || 'Monthly') : 0;
    const initialAmount = (Number(matchedPlan?.price || 0) || 0) + tFee;

    extendForm.setFieldsValue({
      planKey: matchedPlan?.key || activePlans[0]?.key,
      trainerId: initialTrainerId,
      amount: String(initialAmount || record.rawAmount || 0),
      paymentType: 'Cash',
      notes: '',
    });
    setIsExtendModalOpen(true);
  };

  const handleAddMemberSubmit = async (values) => {
    const tier = selectedPlanObj?.tier || 'Monthly';
    const basePlanPrice = selectedPlanObj?.price || 1599;
    const finalAmount = Number(values.amount || membershipTotalAmount);

    const start = values.startDate
      ? values.startDate.toDate()
      : membershipStartDate
      ? membershipStartDate.toDate()
      : new Date();
    const days = selectedPlanObj?.durationDays || 30;
    const end = new Date(start.getTime() + days * 24 * 60 * 60 * 1000);

    try {
      setIsMembersLoading(true);
      const payload = {
        customerName: values.name,
        phone: `${values.countryCode || '+91'} ${values.phone}`.trim(),
        email: values.email || undefined,
        tier: tier,
        price: basePlanPrice,
        amount: finalAmount,
        startDate: start.toISOString().split('T')[0],
        endDate: end.toISOString().split('T')[0],
        trainerId: activeSelectedTrainer ? (activeSelectedTrainer._id || activeSelectedTrainer.id) : undefined,
        trainerFee: trainerFee,
        paymentMethod: ['Online', 'Card', 'POS'].includes(selectedPaymentType)
          ? 'Card'
          : ['GPay', 'UPI'].includes(selectedPaymentType)
          ? 'UPI'
          : selectedPaymentType || values.paymentType || 'Cash',
      };

      const res = await apiClient.post(`/memberships/gym/${gymId}/walk-in`, payload);
      if (res.data?.success) {
        const created = res.data.data;
        const newMember = {
          key: created._id || Date.now().toString(),
          memberId: created.membershipId || `MEM${Date.now().toString().slice(-4)}`,
          name: values.name,
          phone: `${values.countryCode || '+91'} ${values.phone}`,
          email: values.email || `${values.name.toLowerCase().replace(/\s+/g, '')}@gmail.com`,
          avatar: addMemberPhoto || null,
          plan: selectedPlanObj?.name || tier,
          startDate: start.toLocaleDateString('en-GB'),
          expiryDate: created.endDate ? new Date(created.endDate).toLocaleDateString('en-GB') : end.toLocaleDateString('en-GB'),
          daysLeft: `${days} days left`,
          status: 'Active',
          source: 'WALK_IN',
          paymentType: selectedPaymentType || 'Cash',
          amount: `₹${finalAmount}`,
          trainerName: activeSelectedTrainer?.name || 'None',
        };

        setIsAddModalOpen(false);
        form.resetFields();
        setAddMemberPhoto(null);
        setSelectedTrainerId('none');
        setMembershipStartDate(null);
        setSelectedPlanKey(activePlans[0]?.key || 'monthly');

        // Save for Success Modal & Launch Canvas Confetti Popper
        setAddedMemberData(newMember);
        setIsSuccessModalOpen(true);
        triggerConfettiPopper();

        void fetchGymMemberships(1, pageSize, searchQuery, statusFilter, planFilter, sourceFilter);
        if (onAddMember) onAddMember(newMember);
      }
    } catch (err) {
      const errMsg = err.response?.data?.errors?.length
        ? err.response.data.errors.join(', ')
        : (err.response?.data?.message || err.message || 'Failed to create walk-in member.');
      message.error(errMsg);
    } finally {
      setIsMembersLoading(false);
    }
  };

  const handleExtendSubmit = async (values) => {
    if (!selectedMember) return;
    if (selectedMember.status === 'Cancelled') {
      message.error('Cancelled memberships cannot be extended.');
      return;
    }

    const chosenPlan =
      activePlans.find((p) => p.key === values.planKey) || activePlans[0];
    const chosenTrainer =
      values.trainerId && values.trainerId !== 'none'
        ? gymTrainers.find((t) => String(t._id || t.id) === String(values.trainerId))
        : null;
    const tFee = chosenTrainer
      ? getTrainerFeeForTier(chosenTrainer, chosenPlan?.tier || 'Monthly')
      : 0;
    try {
      setIsMembersLoading(true);
      await apiClient.patch(`/memberships/${selectedMember.key}/extend`, {
        planTier: chosenPlan?.tier || 'Monthly',
        durationDays: chosenPlan?.durationDays || 30,
        amountPaid: Number(values.amount || 0),
        paymentMethod: values.paymentType || 'Cash',
        trainerId: chosenTrainer ? (chosenTrainer._id || chosenTrainer.id) : 'none',
        trainerFee: tFee,
      });
      message.success(`Membership for ${selectedMember.name} extended!`);

      setIsExtendModalOpen(false);
      setIsViewModalOpen(false);
      await fetchGymMemberships(currentPage, pageSize, debouncedSearchQuery, statusFilter, planFilter, sourceFilter);
      if (onExtendMembership) onExtendMembership(selectedMember.key, values);
    } catch (err) {
      message.error(err?.response?.data?.message || err?.message || 'Failed to extend membership.');
    } finally {
      setIsMembersLoading(false);
    }
  };

  // Date Range Dropdown Menu
  const formatIsoDay = (d) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const dateRangeMenu = {
    items: [
      {
        key: 'all',
        label: 'All Dates',
        onClick: () => {
          setSelectedDateRange('All Dates');
          setDateBounds({ startDate: null, endDate: null });
          setCurrentPage(1);
        },
      },
      {
        key: 'today',
        label: 'Today',
        onClick: () => {
          const today = formatIsoDay(new Date());
          setSelectedDateRange('Today');
          setDateBounds({ startDate: today, endDate: today });
          setCurrentPage(1);
        },
      },
      {
        key: 'yesterday',
        label: 'Yesterday',
        onClick: () => {
          const d = new Date();
          d.setDate(d.getDate() - 1);
          const yest = formatIsoDay(d);
          setSelectedDateRange('Yesterday');
          setDateBounds({ startDate: yest, endDate: yest });
          setCurrentPage(1);
        },
      },
      {
        key: 'this_week',
        label: 'Last 7 Days',
        onClick: () => {
          const end = new Date();
          const start = new Date();
          start.setDate(end.getDate() - 6);
          setSelectedDateRange('Last 7 Days');
          setDateBounds({ startDate: formatIsoDay(start), endDate: formatIsoDay(end) });
          setCurrentPage(1);
        },
      },
      {
        key: 'this_month',
        label: 'This Month',
        onClick: () => {
          const now = new Date();
          const start = new Date(now.getFullYear(), now.getMonth(), 1);
          setSelectedDateRange('This Month');
          setDateBounds({ startDate: formatIsoDay(start), endDate: formatIsoDay(now) });
          setCurrentPage(1);
        },
      },
      { type: 'divider' },
      {
        key: 'custom',
        label: 'Custom Date Range...',
        icon: <CalendarOutlined style={{ color: 'var(--color-primary)' }} />,
        onClick: () => setIsDateRangeModalOpen(true),
      },
    ],
  };

  const handleCancelRequest = (member) => {
    if (!member) return;

    const isWalkIn = member.source === 'WALK_IN' || member.isWalkIn;
    if (isWalkIn) {
      setIsViewModalOpen(false);
      setMemberToCancelWalkIn(member);
      const paid = member.rawAmount || Number(String(member.amount || '').replace(/[^0-9.]/g, '')) || 0;
      setWalkInCancelRefund(paid);
      setWalkInCancelReason('Customer requested cancellation at counter');
      setWalkInCancelModalOpen(true);
      return;
    }

    Modal.confirm({
      title: 'Request Membership Cancellation',
      icon: <ExclamationCircleOutlined style={{ color: '#ff4d4f' }} />,
      content: (
        <div>
          <p style={{ margin: '8px 0 6px 0', fontSize: 13.5 }}>
            Are you sure you want to request cancellation for <strong>{member.name}</strong> (Member ID: <code>{member.memberId}</code>)?
          </p>
          <p style={{ fontSize: 12, color: isDarkMode ? '#888888' : '#64748b', margin: 0 }}>
            A formal cancellation request will be dispatched to the member's user app for verification and approval.
          </p>
        </div>
      ),
      okText: 'Send Cancel Request',
      okType: 'danger',
      cancelText: 'Keep Membership',
      centered: true,
      onOk: async () => {
        try {
          await apiClient.post(`/memberships/${member.key || member.id}/cancellation-negotiation`, {
            reason: 'Member requested cancellation directly via Gym Console',
          });
        } catch (e) {
          message.error(e?.response?.data?.message || e.message || 'Failed to send cancellation request.');
          return;
        }

        setMembersList((prev) =>
          prev.map((m) =>
            m.key === member.key
              ? { ...m, status: 'Cancellation Requested', daysLeft: 'Cancel Pending' }
              : m
          )
        );
        if (selectedMember && selectedMember.key === member.key) {
          setSelectedMember((prev) => ({
            ...prev,
            status: 'Cancellation Requested',
            daysLeft: 'Cancel Pending',
          }));
        }

        setIsViewModalOpen(false);
        message.success('Cancel request sent to member app for approval.');
        void fetchCancellationNegotiations();
      },
    });
  };

  const handleConfirmWalkInCancel = async () => {
    if (!memberToCancelWalkIn) return;
    setIsSubmittingWalkInCancel(true);
    try {
      await apiClient.patch(`/memberships/${memberToCancelWalkIn.key || memberToCancelWalkIn.id}/cancel`, {
        refundAmount: Number(walkInCancelRefund) || 0,
        reason: walkInCancelReason,
      });

      const cancelledName = memberToCancelWalkIn.name;
      const cancelledId = memberToCancelWalkIn.memberId || '';
      const finalRefund = Number(walkInCancelRefund || 0);

      setWalkInCancelModalOpen(false);
      setMemberToCancelWalkIn(null);
      setIsViewModalOpen(false);
      void fetchGymMemberships(currentPage, pageSize, searchQuery, statusFilter, planFilter, sourceFilter);

      Modal.success({
        title: 'Walk-in Membership Cancelled',
        content: (
          <div>
            <p style={{ margin: '6px 0 4px 0', fontSize: 13.5 }}>
              Membership <strong>{cancelledId}</strong> ({cancelledName}) has been cancelled successfully.
            </p>
            <p style={{ margin: 0, fontSize: 13, color: '#16a34a', fontWeight: '600' }}>
              Refund Quote: ₹{finalRefund.toLocaleString('en-IN')}
            </p>
          </div>
        ),
      });
    } catch (err) {
      message.error(err.message || 'Failed to cancel walk-in membership.');
    } finally {
      setIsSubmittingWalkInCancel(false);
    }
  };

  const validateQuoteAmount = (rawVal, maximumRefund) => {
    const str = String(rawVal ?? '').trim();
    if (!str) return 'Please enter a refund amount';
    const num = Number(str);
    if (!Number.isFinite(num) || num < 0) {
      return `Refund amount must be between ₹0 and ₹${maximumRefund.toLocaleString('en-IN')}`;
    }
    if (num > maximumRefund) {
      return `Refund amount cannot exceed maximum refundable ₹${maximumRefund.toLocaleString('en-IN')}`;
    }
    return '';
  };

  const handleAcceptAndSendToAdmin = (req) => {
    if (!req) return;
    const defaultAmt = Number(req.maximumRefundAmount ?? 0);
    setQuoteModalReq(req);
    setQuoteAmountInput(String(defaultAmt));
    setQuoteError('');
  };

  const handleSubmitQuoteModal = async () => {
    if (!quoteModalReq) return;
    const maximumRefund = Number(quoteModalReq.maximumRefundAmount || 0);
    const err = validateQuoteAmount(quoteAmountInput, maximumRefund);
    if (err) {
      setQuoteError(err);
      message.error(err);
      return;
    }
    const refundAmount = Number(quoteAmountInput);
    setIsSubmittingQuote(true);
    try {
      await apiClient.post(`/memberships/cancellation-negotiations/${quoteModalReq.requestId}/gym-offer`, {
        deductionAmount: Math.max(0, maximumRefund - refundAmount),
        message: 'Refund quote from gym owner',
      });
      setQuoteModalReq(null);
      setQuoteAmountInput('');
      setQuoteError('');
      setIsCancelDetailsModalOpen(false);
      message.success('Refund quote sent to the member');
      await fetchCancellationNegotiations();
    } catch (apiErr) {
      message.error(apiErr.message || 'Failed to send refund quote.');
    } finally {
      setIsSubmittingQuote(false);
    }
  };

  const handleRejectCancelRequest = (req) => {
    if (!req) return;
    Modal.confirm({
      title: 'Reject Cancellation Request',
      icon: <CloseCircleOutlined style={{ color: '#ff4d4f' }} />,
      content: (
        <div>
          <p style={{ margin: '8px 0 6px 0', fontSize: 13.5 }}>
            Are you sure you want to decline this cancellation request for <strong>{req.memberName}</strong>?
          </p>
          <p style={{ fontSize: 12, color: isDarkMode ? '#888888' : '#64748b', margin: 0 }}>
            The member's subscription will remain active.
          </p>
        </div>
      ),
      okText: 'Reject Request',
      okType: 'danger',
      cancelText: 'Keep',
      centered: true,
      onOk: async () => {
        await apiClient.patch(`/memberships/cancellation-negotiations/${req.requestId}/gym-reject`);
        if (selectedCancelRequest && selectedCancelRequest.key === req.key) {
          setSelectedCancelRequest((prev) => ({
            ...prev,
            status: 'Rejected',
          }));
        }
        setIsCancelDetailsModalOpen(false);
        message.info(`Cancellation request for ${req.memberName} was rejected.`);
        await fetchCancellationNegotiations();
      },
    });
  };

  const getActionMenuItems = (record) => [
    {
      key: 'view',
      label: 'View Member Details',
      icon: <EyeOutlined />,
      onClick: () => handleView(record),
    },
    {
      key: 'extend',
      label: 'Extend Membership',
      icon: <CalendarOutlined style={{ color: record.status === 'Cancelled' ? '#94a3b8' : 'var(--color-primary)' }} />,
      disabled: record.status === 'Cancelled',
      onClick: () => handleOpenExtend(record),
    },
    {
      key: 'receipt',
      label: 'Download Invoice',
      icon: <DownloadOutlined />,
      onClick: () => message.success(`Invoice for ${record.memberId} downloaded.`),
    },
    ...(!isManagerUser && !['Cancelled', 'Switched', 'Expired', 'Cancellation Requested'].includes(record.status)
      ? [
          { type: 'divider' },
          {
            key: 'cancel',
            label: 'Cancel Membership',
            icon: <DeleteOutlined style={{ color: '#ef4444' }} />,
            onClick: () => handleCancelRequest(record),
          },
        ]
      : []),
  ];

  const columns = [
    {
      title: 'Member ID',
      dataIndex: 'memberId',
      key: 'memberId',
      width: 130,
      ellipsis: true,
      render: (text, record) => (
        <Tooltip title={text || 'N/A'}>
          <span
            onClick={() => handleView(record)}
            style={{
              fontWeight: 750,
              color: '#1677ff',
              fontSize: 13,
              cursor: 'pointer',
              fontFamily: 'monospace',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: 'block',
            }}
          >
            {text}
          </span>
        </Tooltip>
      ),
    },
    {
      title: 'Member Name',
      key: 'memberName',
      width: 170,
      ellipsis: true,
      render: (_, record) => {
        const hasPic = hasValidProfilePic(record.avatar);
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <Avatar
              src={hasPic ? record.avatar : undefined}
              icon={!hasPic ? <UserOutlined style={{ fontSize: 16 }} /> : undefined}
              size={32}
              style={{
                backgroundColor: isDarkMode ? '#1e1b4b' : '#ede9fe',
                color: '#6366f1',
                flexShrink: 0,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            />
            <Tooltip title={record.name}>
              <span
                style={{
                  fontWeight: 650,
                  color: isDarkMode ? '#ffffff' : '#0f172a',
                  fontSize: 13,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  display: 'block',
                  flex: 1,
                  minWidth: 0,
                }}
              >
                {record.name}
              </span>
            </Tooltip>
          </div>
        );
      },
    },
    {
      title: 'Phone Number',
      dataIndex: 'phone',
      key: 'phone',
      width: 140,
      ellipsis: true,
      render: (text) => (
        <Tooltip title={text || 'N/A'}>
          <span
            style={{
              color: isDarkMode ? '#cbd5e1' : '#334155',
              fontSize: 13,
              fontWeight: 500,
              fontFamily: 'monospace',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: 'block',
            }}
          >
            {text || 'N/A'}
          </span>
        </Tooltip>
      ),
    },
    {
      title: 'Membership Plan',
      dataIndex: 'plan',
      key: 'plan',
      width: 155,
      ellipsis: true,
      render: (plan) => (
        <Tooltip title={plan || 'N/A'}>
          <span
            style={{
              color: '#722ed1',
              fontWeight: 650,
              fontSize: 13,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: 'block',
            }}
          >
            {plan || 'N/A'}
          </span>
        </Tooltip>
      ),
    },
    {
      title: 'Start Date',
      dataIndex: 'startDate',
      key: 'startDate',
      width: 120,
      ellipsis: true,
      render: (text) => (
        <Tooltip title={text || 'N/A'}>
          <span
            style={{
              fontSize: 12.5,
              color: isDarkMode ? '#cbd5e1' : '#334155',
              fontWeight: 500,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: 'block',
            }}
          >
            {text || 'N/A'}
          </span>
        </Tooltip>
      ),
    },
    {
      title: 'Expiry Date',
      key: 'expiryDate',
      width: 120,
      ellipsis: true,
      render: (_, record) => (
        <Tooltip title={record.expiryDate || 'N/A'}>
          <span
            style={{
              fontSize: 12.5,
              color: isDarkMode ? '#cbd5e1' : '#334155',
              fontWeight: 500,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: 'block',
            }}
          >
            {record.expiryDate || 'N/A'}
          </span>
        </Tooltip>
      ),
    },
    {
      title: 'Days Left',
      key: 'daysLeft',
      width: 120,
      ellipsis: true,
      render: (_, record) => {
        const isExpired = record.status === 'Expired' || record.daysLeft === 'Expired';
        const label = isExpired
          ? 'Expired'
          : record.daysLeft
          ? typeof record.daysLeft === 'number'
            ? `${record.daysLeft} days left`
            : String(record.daysLeft).includes('left')
            ? record.daysLeft
            : `${record.daysLeft} left`
          : 'N/A';
        return (
          <Tooltip title={label}>
            <span
              style={{
                fontSize: 12.5,
                fontWeight: 700,
                color: isExpired ? '#ef4444' : '#10b981',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                display: 'block',
              }}
            >
              {label}
            </span>
          </Tooltip>
        );
      },
    },
    {
      title: 'Amount',
      dataIndex: 'amount',
      key: 'amount',
      width: 130,
      ellipsis: true,
      render: (amount, record) => (
        <Tooltip title={amount || 'N/A'}>
          <div>
            <span
              style={{
                fontWeight: 700,
                fontVariantNumeric: 'tabular-nums',
                color: isDarkMode ? '#ffffff' : '#0f172a',
                fontSize: 13,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                display: 'block',
              }}
            >
              {amount || 'N/A'}
            </span>
            {Number(record?.refundedAmount || 0) > 0 && (
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: '#7c3aed',
                  display: 'block',
                  marginTop: 2,
                }}
              >
                Refunded: ₹{Number(record.refundedAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            )}
          </div>
        </Tooltip>
      ),
    },
    {
      title: 'Payment Type',
      dataIndex: 'paymentType',
      key: 'paymentType',
      width: 130,
      ellipsis: true,
      render: (text) => (
        <Tooltip title={text || 'Online'}>
          <span
            style={{
              fontSize: 12.5,
              color: isDarkMode ? '#cbd5e1' : '#475569',
              fontWeight: 500,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: 'block',
            }}
          >
            {text || 'Online'}
          </span>
        </Tooltip>
      ),
    },
    {
      title: 'Source',
      dataIndex: 'source',
      key: 'source',
      width: 105,
      ellipsis: true,
      render: (source) => {
        const isWalkIn = source === 'WALK_IN';
        return (
          <span
            style={{
              display: 'inline-block',
              fontWeight: 600,
              fontSize: 11,
              borderRadius: 6,
              padding: '2px 8px',
              backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9',
              color: isDarkMode ? '#cbd5e1' : '#475569',
              border: `1px solid ${isDarkMode ? '#334155' : '#e2e8f0'}`,
            }}
          >
            {isWalkIn ? 'WALK-IN' : 'APP'}
          </span>
        );
      },
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 140,
      ellipsis: true,
      render: (status) => {
        let dotColor = '#64748b';
        if (status === 'Active') dotColor = '#16a34a';
        else if (status === 'Cancellation Requested' || status === 'Expiring Soon') dotColor = '#d97706';
        else if (status === 'Expired') dotColor = '#dc2626';
        else if (status === 'Cancelled') dotColor = '#7c3aed';
        const label = status || 'Active';
        return (
          <Tooltip title={label}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '3px 10px',
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 600,
                backgroundColor: isDarkMode ? '#1e293b' : '#f8fafc',
                color: isDarkMode ? '#e2e8f0' : '#334155',
                border: `1px solid ${isDarkMode ? '#334155' : '#e2e8f0'}`,
                whiteSpace: 'nowrap',
                maxWidth: '100%',
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  backgroundColor: dotColor,
                  flexShrink: 0,
                }}
              />
              <span
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {label}
              </span>
            </span>
          </Tooltip>
        );
      },
    },
    {
      title: 'Action',
      key: 'action',
      width: 72,
      align: 'center',
      fixed: 'right',
      render: (_, record) => (
        <Dropdown menu={{ items: getActionMenuItems(record) }} trigger={['click']}>
          <Button
            type="text"
            size="small"
            style={{ width: 28, height: 28, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}
            icon={<MoreOutlined style={{ fontSize: 16, color: isDarkMode ? '#888888' : '#64748b' }} />}
          />
        </Dropdown>
      ),
    },
  ];

  // Filter Cancellation Requests
  const filteredCancelRequests = useMemo(() => {
    return cancellationRequests.filter((item) => {
      const q = debouncedCancelSearch.trim().toLowerCase();
      const matchQuery =
        !q ||
        (item.memberName || '').toLowerCase().includes(q) ||
        (item.phone || '').toLowerCase().includes(q) ||
        (item.requestId || '').toLowerCase().includes(q) ||
        (item.memberId || '').toLowerCase().includes(q) ||
        (item.reason && item.reason.toLowerCase().includes(q));

      const matchStatus =
        cancelStatusFilter === 'ALL' ||
        item.status === cancelStatusFilter ||
        item.adminStatus === cancelStatusFilter ||
        (cancelStatusFilter === 'REJECTED' &&
          (String(item.adminStatus || '').includes('REJECTED') ||
            String(item.status || '').toLowerCase().includes('rejected')));

      return matchQuery && matchStatus;
    });
  }, [cancellationRequests, debouncedCancelSearch, cancelStatusFilter]);

  const paginatedCancelRequests = useMemo(() => {
    const start = (cancelCurrentPage - 1) * cancelPageSize;
    return filteredCancelRequests.slice(start, start + cancelPageSize);
  }, [filteredCancelRequests, cancelCurrentPage, cancelPageSize]);

  // Filter Switch Requests
  const filteredSwitchRequests = useMemo(() => {
    return switchRequests.filter((item) => {
      const userObj = item.userId || {};
      const matchSearch =
        !debouncedSwitchSearch ||
        (userObj.fullName || '').toLowerCase().includes(debouncedSwitchSearch.toLowerCase()) ||
        (userObj.phone || '').includes(debouncedSwitchSearch) ||
        (item.requestId || '').toLowerCase().includes(debouncedSwitchSearch.toLowerCase());
      const matchStatus =
        switchStatusFilter === 'ALL' ||
        item.status === switchStatusFilter ||
        (switchStatusFilter === 'PENDING_GYM_ADMIN_APPROVAL' && item.status === 'PENDING_SUPER_ADMIN_APPROVAL') ||
        (switchStatusFilter === 'REJECTED_BY_GYM' && item.status === 'REJECTED_BY_SUPER_ADMIN');
      return matchSearch && matchStatus;
    });
  }, [switchRequests, debouncedSwitchSearch, switchStatusFilter]);

  const paginatedSwitchRequests = useMemo(() => {
    const start = (switchCurrentPage - 1) * switchPageSize;
    return filteredSwitchRequests.slice(start, start + switchPageSize);
  }, [filteredSwitchRequests, switchCurrentPage, switchPageSize]);

  const clearCancelFilters = () => {
    setCancelSearch('');
    setCancelStatusFilter('ALL');
    message.info('Cancellation filters cleared');
  };

  const cancellationColumns = [
    {
      title: 'Request ID',
      dataIndex: 'requestId',
      key: 'requestId',
      width: 140,
      ellipsis: true,
      render: (text, record) => (
        <Tooltip title={text || 'N/A'}>
          <span
            onClick={() => {
              setSelectedCancelRequest(record);
              setIsCancelDetailsModalOpen(true);
            }}
            style={{
              fontWeight: 750,
              color: '#1677ff',
              fontSize: 13,
              cursor: 'pointer',
              fontFamily: 'monospace',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: 'block',
            }}
          >
            {text}
          </span>
        </Tooltip>
      ),
    },
    {
      title: 'Member',
      key: 'member',
      width: 180,
      ellipsis: true,
      render: (_, record) => {
        const hasPic = hasValidProfilePic(record.avatar);
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <Avatar
              src={hasPic ? record.avatar : undefined}
              icon={!hasPic ? <UserOutlined style={{ fontSize: 16 }} /> : undefined}
              size={32}
              style={{
                backgroundColor: isDarkMode ? '#1e1b4b' : '#ede9fe',
                color: '#6366f1',
                flexShrink: 0,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            />
          <div style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
            <Tooltip title={record.memberName}>
              <div
                style={{
                  fontWeight: 650,
                  color: isDarkMode ? '#ffffff' : '#0f172a',
                  fontSize: 13,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {record.memberName}
              </div>
            </Tooltip>
            <Tooltip title={record.memberId}>
              <div
                style={{
                  fontSize: 11,
                  color: '#722ed1',
                  fontFamily: 'monospace',
                  marginTop: 1,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {record.memberId}
              </div>
            </Tooltip>
          </div>
        </div>
      );
    },
    },
    {
      title: 'Phone Number',
      dataIndex: 'phone',
      key: 'phone',
      width: 140,
      ellipsis: true,
      render: (phone) => (
        <Tooltip title={phone || 'N/A'}>
          <span
            style={{
              color: isDarkMode ? '#cbd5e1' : '#334155',
              fontSize: 13,
              fontWeight: 500,
              fontFamily: 'monospace',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: 'block',
            }}
          >
            {phone || 'N/A'}
          </span>
        </Tooltip>
      ),
    },
    {
      title: 'Plan & Fee Paid',
      key: 'planFee',
      width: 170,
      ellipsis: true,
      render: (_, record) => (
        <Tooltip title={`${record.plan || ''} - Paid: ${record.amount || 0}`}>
          <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            <span
              style={{
                color: '#722ed1',
                fontWeight: 650,
                fontSize: 12.5,
              }}
            >
              {record.plan}
            </span>
            <div style={{ fontSize: 12, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a', marginTop: 2 }}>
              Paid: {record.amount}{' '}
              <span style={{ fontSize: 11, fontWeight: 500, color: '#52c41a' }}>
                (Est: {record.refundableAmount})
              </span>
            </div>
          </div>
        </Tooltip>
      ),
    },
    {
      title: 'Reason for Cancellation',
      dataIndex: 'reason',
      key: 'reason',
      width: 220,
      ellipsis: true,
      render: (reason, record) => (
        <Tooltip title={`${reason || ''}${record.notes ? ` - "${record.notes}"` : ''}`}>
          <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
              {reason}
            </span>
            {record.notes && (
              <div
                style={{
                  fontSize: 11,
                  color: isDarkMode ? '#888888' : '#64748b',
                  marginTop: 2,
                  fontStyle: 'italic',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                "{record.notes}"
              </div>
            )}
          </div>
        </Tooltip>
      ),
    },
    {
      title: 'Requested Date',
      dataIndex: 'requestDate',
      key: 'requestDate',
      width: 130,
      ellipsis: true,
      render: (date) => (
        <Tooltip title={date || 'N/A'}>
          <span
            style={{
              fontSize: 12,
              color: isDarkMode ? '#888888' : '#64748b',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: 'block',
            }}
          >
            {date || 'N/A'}
          </span>
        </Tooltip>
      ),
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 160,
      ellipsis: true,
      render: (status) => {
        let color = '#64748b';
        let icon = null;

        if (status === 'Pending Gym Approval') {
          color = '#fa8c16';
          icon = <ClockCircleOutlined />;
        } else if (status === 'Pending Gym Approval') {
          color = '#1677ff';
          icon = <SyncOutlined spin />;
        } else if (status === 'Approved by Admin') {
          color = '#10b981';
          icon = <CheckCircleFilled />;
        } else {
          color = '#ef4444';
          icon = <CloseCircleOutlined />;
        }

        const label = status || 'Pending';

        return (
          <Tooltip title={label}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                color: color,
                fontWeight: 650,
                fontSize: 12.5,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                maxWidth: '100%',
              }}
            >
              <span style={{ flexShrink: 0 }}>{icon}</span>
              <span
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {label}
              </span>
            </div>
          </Tooltip>
        );
      },
    },
    {
      title: 'Action',
      key: 'action',
      align: 'right',
      width: 180,
      fixed: 'right',
      render: (_, record) => {
        if (record.status === 'Pending Gym Approval' && !isManagerUser) {
          return (
            <Space size={6}>
              <Button
                type="primary"
                size="small"
                icon={<SendOutlined />}
                onClick={() => handleAcceptAndSendToAdmin(record)}
                style={{
                  backgroundColor: 'var(--color-primary)',
                  borderColor: 'var(--color-primary)',
                  borderRadius: 'var(--radius-base)',
                  fontSize: 12,
                  fontWeight: 600,
                  height: 28,
                  padding: '0 10px',
                }}
              >
                Quote Refund
              </Button>
              <Button
                danger
                size="small"
                onClick={() => handleRejectCancelRequest(record)}
                style={{
                  borderRadius: 'var(--radius-base)',
                  fontSize: 12,
                  height: 28,
                }}
              >
                Reject
              </Button>
              <Button
                size="small"
                icon={<EyeOutlined />}
                onClick={() => {
                  setSelectedCancelRequest(record);
                  setIsCancelDetailsModalOpen(true);
                }}
                style={{
                  borderRadius: 'var(--radius-base)',
                  fontSize: 12,
                  height: 28,
                }}
              />
            </Space>
          );
        }
        return (
          <Button
            size="small"
            icon={<EyeOutlined />}
            onClick={() => {
              setSelectedCancelRequest(record);
              setIsCancelDetailsModalOpen(true);
            }}
            style={{
              borderRadius: 'var(--radius-base)',
              fontSize: 12,
              fontWeight: 500,
              height: 28,
              padding: '0 12px',
            }}
          >
            View
          </Button>
        );
      },
    },
  ];

  // Plan Switch Handlers & Columns
  const handleGymAcceptSwitch = (req) => {
    if (!req) return;
    const modalTitle = isManagerUser
      ? 'Submit Plan Switch for Admin Approval'
      : 'Approve & Execute Plan Switch';
    const modalNote = isManagerUser
      ? 'Once submitted, Gym Admin will review and execute the membership transition (unless you have direct approval permission).'
      : 'Approving will immediately execute the membership plan switch and update the member’s pass.';
    const confirmLabel = isManagerUser ? 'Accept & Send to Admin' : 'Approve & Execute';

    Modal.confirm({
      title: modalTitle,
      icon: isManagerUser
        ? <SendOutlined style={{ color: 'var(--color-primary)' }} />
        : <CheckCircleOutlined style={{ color: '#00bf62' }} />,
      content: (
        <div>
          <p style={{ margin: '8px 0 6px 0', fontSize: 13.5 }}>
            {isManagerUser ? 'Submit' : 'Approve'} switch request for <strong>{req.userId?.fullName || req.memberName || 'Member'}</strong> to <strong>{req.targetTier} Plan</strong>?
          </p>
          <div style={{ padding: '10px 12px', background: isDarkMode ? '#141414' : '#f8fafc', borderRadius: 8, fontSize: 12, marginBottom: 8 }}>
            <div>Prorated Credit Applied: <strong style={{ color: '#52c41a' }}>₹{((req.quoteSnapshot?.proRatedCreditPaise || 0) / 100).toFixed(2)}</strong></div>
            <div>Net Payable / Settlement: <strong>₹{((req.quoteSnapshot?.netAmountToPayPaise || 0) / 100).toFixed(2)}</strong></div>
            {((req.quoteSnapshot?.refundAmountPaise || (req.quoteSnapshot?.downgradePolicy === 'REFUND' ? req.quoteSnapshot?.leftoverCreditPaise : 0) || 0) > 0) && (
              <div>Refund Amount: <strong style={{ color: '#d97706' }}>₹{(((req.quoteSnapshot?.refundAmountPaise || req.quoteSnapshot?.leftoverCreditPaise || 0)) / 100).toFixed(2)}</strong></div>
            )}
          </div>
          <p style={{ fontSize: 12, color: isDarkMode ? '#888888' : '#64748b', margin: 0 }}>
            {modalNote}
          </p>
        </div>
      ),
      okText: confirmLabel,
      cancelText: 'Cancel',
      centered: true,
      onOk: async () => {
        try {
          const reqId = req._id || req.requestId;
          const res = await apiClient.patch(`/memberships/switch-requests/${reqId}/gym-action`, {
            action: 'ACCEPT',
          });
          const resData = res?.data?.data || res?.data || {};
          const updatedReq = resData.switchRequest || resData;
          const nextStatus = updatedReq?.status || (!isManagerUser ? 'APPROVED_AND_EXECUTED' : 'PENDING_GYM_ADMIN_APPROVAL');
          const successMsg = res?.data?.message || (
            nextStatus === 'APPROVED_AND_EXECUTED'
              ? 'Switch request approved and executed successfully.'
              : 'Switch request forwarded to Gym Admin for final approval.'
          );

          setSwitchRequests((prev) =>
            prev.map((r) =>
              (r._id === reqId || r.requestId === req.requestId)
                ? { ...r, status: nextStatus }
                : r
            )
          );
          if (selectedSwitchReq && (selectedSwitchReq._id === reqId || selectedSwitchReq.requestId === req.requestId)) {
            setSelectedSwitchReq((prev) => ({ ...prev, status: nextStatus }));
          }
          setIsSwitchModalOpen(false);
          triggerConfettiPopper();
          message.success(successMsg);
          if (nextStatus === 'APPROVED_AND_EXECUTED') {
            void fetchGymMemberships();
          }
        } catch (err) {
          message.error(err.response?.data?.message || err.message || 'Failed to accept switch request');
        }
      },
    });
  };

  const handleOpenRejectSwitch = (req) => {
    setSwitchReqToReject(req);
    setSwitchRejectionReason('');
    setSwitchRejectionModalOpen(true);
  };

  const handleConfirmRejectSwitch = async () => {
    if (!switchReqToReject) return;
    try {
      const reqId = switchReqToReject._id || switchReqToReject.requestId;
      await apiClient.patch(`/memberships/switch-requests/${reqId}/gym-action`, {
        action: 'REJECT',
        remarks: switchRejectionReason || 'Rejected by Gym Management',
        rejectionReason: switchRejectionReason || 'Rejected by Gym Management',
      });
      setSwitchRequests((prev) =>
        prev.map((r) =>
          (r._id === reqId || r.requestId === switchReqToReject.requestId)
            ? { ...r, status: 'REJECTED_BY_GYM', rejectionReason: switchRejectionReason }
            : r
        )
      );
      if (selectedSwitchReq && (selectedSwitchReq._id === reqId || selectedSwitchReq.requestId === switchReqToReject.requestId)) {
        setSelectedSwitchReq((prev) => ({ ...prev, status: 'REJECTED_BY_GYM' }));
      }
      setSwitchRejectionModalOpen(false);
      setIsSwitchModalOpen(false);
      message.info(`Switch request for ${switchReqToReject.userId?.fullName || 'Member'} was rejected.`);
    } catch (err) {
      message.error(err.response?.data?.message || err.message || 'Failed to reject switch request');
    }
  };

  const switchColumns = [
    {
      title: 'Request ID',
      dataIndex: 'requestId',
      key: 'requestId',
      width: 140,
      ellipsis: true,
      render: (text, record) => (
        <Tooltip title={text || 'Click to view details'}>
          <span
            onClick={() => {
              setSelectedSwitchReq(record);
              setIsSwitchModalOpen(true);
            }}
            style={{
              fontWeight: 750,
              color: '#1677ff',
              fontSize: 13,
              cursor: 'pointer',
              fontFamily: 'monospace',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: 'block',
            }}
          >
            {text}
          </span>
        </Tooltip>
      ),
    },
    {
      title: 'Member',
      key: 'member',
      width: 180,
      ellipsis: true,
      render: (_, record) => {
        const userObj = record.userId || {};
        const memberAvatar = userObj.profilePicture || userObj.avatar;
        const hasPic = hasValidProfilePic(memberAvatar);
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <Avatar
              src={hasPic ? memberAvatar : undefined}
              icon={!hasPic ? <UserOutlined style={{ fontSize: 16 }} /> : undefined}
              size={32}
              style={{
                backgroundColor: isDarkMode ? '#1e1b4b' : '#ede9fe',
                color: '#6366f1',
                flexShrink: 0,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            />
            <div style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
              <Tooltip title={userObj.fullName || 'Member'}>
                <div
                  style={{
                    fontWeight: 650,
                    color: isDarkMode ? '#ffffff' : '#0f172a',
                    fontSize: 13,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {userObj.fullName || 'Member'}
                </div>
              </Tooltip>
              <Tooltip title={userObj.phone || ''}>
                <div
                  style={{
                    fontSize: 11.5,
                    color: isDarkMode ? '#888888' : '#64748b',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    fontFamily: 'monospace',
                  }}
                >
                  {userObj.phone || ''}
                </div>
              </Tooltip>
            </div>
          </div>
        );
      },
    },
    {
      title: 'Current Plan',
      key: 'currentPlan',
      width: 150,
      ellipsis: true,
      render: (_, record) => {
        const tier = (record.membershipId?.membershipTier === 'Custom' && record.membershipId?.planName) ? record.membershipId.planName : (record.membershipId?.membershipTier || 'Current');
        const rem = record.quoteSnapshot?.daysRemaining != null ? `${record.quoteSnapshot.daysRemaining} days left` : '';
        return (
          <Tooltip title={`${tier} ${rem ? `(${rem})` : ''}`}>
            <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <span style={{ color: '#722ed1', fontWeight: 650, fontSize: 13 }}>
                {tier}
              </span>
              {rem && (
                <div style={{ fontSize: 11, color: isDarkMode ? '#888888' : '#64748b', marginTop: 2 }}>
                  {rem}
                </div>
              )}
            </div>
          </Tooltip>
        );
      },
    },
    {
      title: 'Requested Plan',
      key: 'requestedPlan',
      width: 150,
      ellipsis: true,
      render: (_, record) => {
        const switchType = record.quoteSnapshot?.switchType || 'SWITCH';
        return (
          <Tooltip title={`${record.targetTier} Plan (${switchType})`}>
            <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <span
                style={{
                  color: switchType === 'UPGRADE' ? '#1677ff' : '#d97706',
                  fontWeight: 700,
                  fontSize: 13,
                }}
              >
                {record.targetTier} Plan
              </span>
              <div style={{ fontSize: 11, fontWeight: 600, color: isDarkMode ? '#aaaaaa' : '#64748b', marginTop: 2 }}>
                {switchType}
              </div>
            </div>
          </Tooltip>
        );
      },
    },
    {
      title: 'Proration & Settlement',
      key: 'settlement',
      width: 180,
      ellipsis: true,
      render: (_, record) => {
        const quote = record.quoteSnapshot || {};
        const credit = ((quote.proRatedCreditPaise || 0) / 100).toFixed(2);
        const net = ((quote.netAmountToPayPaise || 0) / 100).toFixed(2);
        const policy = quote.downgradePolicy || 'WALLET';
        const leftover = ((quote.leftoverCreditPaise || 0) / 100).toFixed(2);
        const extraDays = quote.extraDaysAwarded || 0;
        const isUpgrade = quote.switchType === 'UPGRADE';

        return (
          <Tooltip title={`Net: ₹${net} | Credit: -₹${credit}`}>
            <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                Net: ₹{net}
              </div>
              <div style={{ fontSize: 11, color: '#52c41a', fontWeight: 600, marginTop: 1 }}>
                Credit: -₹{credit}
              </div>
              <div style={{ fontSize: 10.5, color: isDarkMode ? '#94a3b8' : '#64748b', marginTop: 2, fontWeight: 600 }}>
                {isUpgrade
                  ? record.paymentDetails?.method || 'UPI Payment'
                  : policy === 'REFUND'
                  ? `Refund: ₹${leftover}`
                  : policy === 'EXTEND'
                  ? `+${extraDays} Days Ext.`
                  : `Wallet: ₹${leftover}`}
              </div>
            </div>
          </Tooltip>
        );
      },
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 160,
      ellipsis: true,
      render: (status) => {
        let color = '#64748b';
        let icon = null;
        let label = 'Pending';

        if (status === 'PENDING_GYM_APPROVAL') {
          color = '#fa8c16';
          icon = <ClockCircleOutlined />;
          label = 'Pending Gym Review';
        } else if (status === 'PENDING_GYM_ADMIN_APPROVAL' || status === 'PENDING_SUPER_ADMIN_APPROVAL') {
          color = '#1677ff';
          icon = <SyncOutlined spin />;
          label = status === 'PENDING_GYM_ADMIN_APPROVAL' ? 'Pending Gym Admin' : 'In Admin Review';
        } else if (status === 'APPROVED_AND_EXECUTED') {
          color = '#10b981';
          icon = <CheckCircleFilled />;
          label = 'Approved & Executed';
        } else {
          color = '#ef4444';
          icon = <CloseCircleOutlined />;
          label = status === 'REJECTED_BY_GYM' ? 'Rejected by Gym' : 'Rejected by Admin';
        }

        return (
          <Tooltip title={label}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                color: color,
                fontWeight: 650,
                fontSize: 12.5,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                maxWidth: '100%',
              }}
            >
              <span style={{ flexShrink: 0 }}>{icon}</span>
              <span
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {label}
              </span>
            </div>
          </Tooltip>
        );
      },
    },
    {
      title: 'Action',
      key: 'action',
      align: 'right',
      width: 180,
      fixed: 'right',
      render: (_, record) => {
        if (canActOnSwitchStatus(record.status)) {
          return (
            <Space size={6}>
              <Button
                type="primary"
                size="small"
                icon={isManagerUser ? <SendOutlined /> : <CheckOutlined />}
                onClick={() => handleGymAcceptSwitch(record)}
                style={{
                  backgroundColor: 'var(--color-primary)',
                  borderColor: 'var(--color-primary)',
                  borderRadius: 'var(--radius-base)',
                  fontSize: 12,
                  fontWeight: 600,
                  height: 28,
                  padding: '0 10px',
                }}
              >
                {isManagerUser ? 'Send to Admin' : 'Approve'}
              </Button>
              <Button
                danger
                size="small"
                onClick={() => handleOpenRejectSwitch(record)}
                style={{
                  borderRadius: 'var(--radius-base)',
                  fontSize: 12,
                  height: 28,
                }}
              >
                Reject
              </Button>
              <Button
                size="small"
                icon={<EyeOutlined />}
                onClick={() => {
                  setSelectedSwitchReq(record);
                  setIsSwitchModalOpen(true);
                }}
                style={{
                  borderRadius: 'var(--radius-base)',
                  fontSize: 12,
                  height: 28,
                }}
              />
            </Space>
          );
        }
        return (
          <Button
            size="small"
            icon={<EyeOutlined />}
            onClick={() => {
              setSelectedSwitchReq(record);
              setIsSwitchModalOpen(true);
            }}
            style={{
              borderRadius: 'var(--radius-base)',
              fontSize: 12,
              fontWeight: 500,
              height: 28,
              padding: '0 12px',
            }}
          >
            View Details
          </Button>
        );
      },
    },
  ];

  return (
    <div>
      {/* Top Header Row: Title on Left, New Walk-in Member Button on Right */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
          marginBottom: 16,
        }}
      >
        <div>
          <Title level={2} style={{ margin: 0, color: isDarkMode ? '#ffffff' : '#0f172a', fontWeight: 700 }}>
            Membership Management
          </Title>
          <Text style={{ color: isDarkMode ? '#888888' : '#64748b', fontSize: 13.5 }}>
            Manage all gym member subscriptions and details.
          </Text>
        </div>

        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setIsAddModalOpen(true)}
          style={{
            height: 40,
            borderRadius: 'var(--radius-base)',
            fontWeight: 600,
            backgroundColor: 'var(--color-primary)',
            borderColor: 'var(--color-primary)',
            padding: '0 18px',
          }}
        >
          New Walk-in Member
        </Button>
      </div>

      {/* Search & Filters Bar (All Members Tab Only) */}
      {activeTab === 'members' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 20 }}>
          <Input
            prefix={<SearchOutlined style={{ color: isDarkMode ? '#888888' : '#94a3b8' }} />}
            placeholder="Search by name, phone, member ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onPressEnter={() => {
              setCurrentPage(1);
              void fetchGymMemberships(1, pageSize, searchQuery, statusFilter, planFilter, sourceFilter, dateBounds);
            }}
            allowClear
            style={{ width: 250, height: 40, borderRadius: 'var(--radius-base)' }}
          />

          <Select
            value={planFilter}
            onChange={(val) => {
              setPlanFilter(val);
              setCurrentPage(1);
              void fetchGymMemberships(1, pageSize, searchQuery, statusFilter, val, sourceFilter, dateBounds);
            }}
            style={{ width: 140, height: 40 }}
          >
            <Option value="ALL">All Plans</Option>
            <Option value="Monthly">Monthly</Option>
            <Option value="Quarterly">Quarterly</Option>
            <Option value="Half Yearly">Half Yearly</Option>
            <Option value="Annual">Annual</Option>
          </Select>

          <Select
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setCurrentPage(1);
              void fetchGymMemberships(1, pageSize, searchQuery, val, planFilter, sourceFilter);
            }}
            style={{ width: 140, height: 40 }}
          >
            <Option value="ALL">All Status</Option>
            <Option value="Active">Active</Option>
            <Option value="Expiring Soon">Expiring Soon</Option>
            <Option value="Switched">Switched</Option>
            <Option value="Expired">Expired</Option>
            <Option value="Cancelled">Cancelled</Option>
          </Select>

          <Select
            value={sourceFilter}
            onChange={(val) => {
              setSourceFilter(val);
              setCurrentPage(1);
              void fetchGymMemberships(1, pageSize, searchQuery, statusFilter, planFilter, val);
            }}
            style={{ width: 130, height: 40 }}
          >
            <Option value="ALL">All Sources</Option>
            <Option value="APP">GYMEZY App</Option>
            <Option value="WALK_IN">Walk-in</Option>
          </Select>

          <Dropdown menu={dateRangeMenu} trigger={['click']}>
            <div
              style={{
                height: 40,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 12px',
                backgroundColor: isDarkMode ? '#141414' : '#ffffff',
                border: `1px solid ${isDarkMode ? '#262626' : '#d9d9d9'}`,
                borderRadius: 'var(--radius-base)',
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: 500,
                color: isDarkMode ? '#ffffff' : '#0f172a',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                <CalendarOutlined style={{ color: isDarkMode ? '#888888' : '#64748b' }} />
                <span>{selectedDateRange === 'All Dates' ? 'Date Range' : selectedDateRange}</span>
              </div>
              <DownOutlined style={{ fontSize: 9, color: isDarkMode ? '#888888' : '#64748b' }} />
            </div>
          </Dropdown>

          <Button
            onClick={clearFilters}
            style={{
              height: 40,
              borderRadius: 'var(--radius-base)',
              fontWeight: 600,
              color: isDarkMode ? '#aaaaaa' : '#64748b',
              borderColor: isDarkMode ? '#333333' : '#d0d7de',
            }}
          >
            Clear
          </Button>
        </div>
        )}

      {/* VIEW 1: ALL MEMBERS TAB */}
      {activeTab === 'members' && (
        <>
          {/* 4 SUMMARY STAT CARDS */}
          <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
            {/* Total Members */}
            <Col xs={24} sm={12} lg={6}>
              <Card
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-base)',
                  boxShadow: isDarkMode ? 'none' : '0 1px 3px rgba(0,0,0,0.03)',
                }}
                styles={{ body: { padding: '20px' } }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <TeamOutlined style={{ fontSize: 22, color: isDarkMode ? '#94a3b8' : '#475569', flexShrink: 0 }} />
                  <div>
                    <div style={{ fontSize: 13, color: isDarkMode ? '#888888' : '#64748b', fontWeight: 500 }}>
                      Total Members
                    </div>
                    <div style={{ fontSize: 24, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a', lineHeight: 1.2, marginTop: 2 }}>
                      {dynamicTotal}
                    </div>
                    <div style={{ fontSize: 12, color: isDarkMode ? '#64748b' : '#94a3b8', fontWeight: 500, marginTop: 4 }}>
                      Registered members
                    </div>
                  </div>
                </div>
              </Card>
            </Col>

            {/* Active Members */}
            <Col xs={24} sm={12} lg={6}>
              <Card
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-base)',
                  boxShadow: isDarkMode ? 'none' : '0 1px 3px rgba(0,0,0,0.03)',
                }}
                styles={{ body: { padding: '20px' } }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <CheckCircleOutlined style={{ fontSize: 22, color: isDarkMode ? '#94a3b8' : '#475569', flexShrink: 0 }} />
                  <div>
                    <div style={{ fontSize: 13, color: isDarkMode ? '#888888' : '#64748b', fontWeight: 500 }}>
                      Active Members
                    </div>
                    <div style={{ fontSize: 24, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a', lineHeight: 1.2, marginTop: 2 }}>
                      {dynamicActive}
                    </div>
                    <div style={{ fontSize: 12, color: isDarkMode ? '#64748b' : '#94a3b8', fontWeight: 500, marginTop: 4 }}>
                      Current active plans
                    </div>
                  </div>
                </div>
              </Card>
            </Col>

            {/* Expiring This Month */}
            <Col xs={24} sm={12} lg={6}>
              <Card
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-base)',
                  boxShadow: isDarkMode ? 'none' : '0 1px 3px rgba(0,0,0,0.03)',
                }}
                styles={{ body: { padding: '20px' } }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <ClockCircleOutlined style={{ fontSize: 22, color: isDarkMode ? '#94a3b8' : '#475569', flexShrink: 0 }} />
                  <div>
                    <div style={{ fontSize: 13, color: isDarkMode ? '#888888' : '#64748b', fontWeight: 500 }}>
                      Expiring Soon
                    </div>
                    <div style={{ fontSize: 24, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a', lineHeight: 1.2, marginTop: 2 }}>
                      {dynamicExpiringSoon}
                    </div>
                    <div style={{ fontSize: 12, color: isDarkMode ? '#64748b' : '#94a3b8', fontWeight: 500, marginTop: 4 }}>
                      Requires renewal
                    </div>
                  </div>
                </div>
              </Card>
            </Col>

            {/* Expired Members */}
            <Col xs={24} sm={12} lg={6}>
              <Card
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-base)',
                  boxShadow: isDarkMode ? 'none' : '0 1px 3px rgba(0,0,0,0.03)',
                }}
                styles={{ body: { padding: '20px' } }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <CloseCircleOutlined style={{ fontSize: 22, color: isDarkMode ? '#94a3b8' : '#475569', flexShrink: 0 }} />
                  <div>
                    <div style={{ fontSize: 13, color: isDarkMode ? '#888888' : '#64748b', fontWeight: 500 }}>
                      Expired Members
                    </div>
                    <div style={{ fontSize: 24, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a', lineHeight: 1.2, marginTop: 2 }}>
                      {dynamicExpired}
                    </div>
                    <div style={{ fontSize: 12, color: isDarkMode ? '#64748b' : '#94a3b8', fontWeight: 500, marginTop: 4 }}>
                      Past validity date
                    </div>
                  </div>
                </div>
              </Card>
            </Col>
          </Row>

          {/* Typo-Tolerant "Did You Mean" Suggestion Banner */}
          {didYouMean &&
            debouncedSearchQuery &&
            didYouMean.toLowerCase() !== debouncedSearchQuery.toLowerCase().trim() && (
              <div
                style={{
                  marginBottom: 16,
                  padding: '12px 18px',
                  borderRadius: 'var(--radius-base)',
                  backgroundColor: isDarkMode ? '#1e293b' : '#eff6ff',
                  border: `1px solid ${isDarkMode ? '#3b82f6' : '#bfdbfe'}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: isDarkMode ? '#93c5fd' : '#1e40af' }}>
                  <SearchOutlined style={{ color: '#3b82f6' }} />
                  <span>
                    Did you mean:{' '}
                    <strong
                      onClick={() => {
                        setSearchQuery(didYouMean);
                      }}
                      style={{
                        cursor: 'pointer',
                        color: '#2563eb',
                        textDecoration: 'underline',
                      }}
                    >
                      {didYouMean}
                    </strong>
                    ?
                  </span>
                </div>
                <Button
                  size="small"
                  type="primary"
                  ghost
                  onClick={() => {
                    setSearchQuery(didYouMean);
                  }}
                  style={{ fontWeight: 700, fontSize: 12, borderRadius: 6 }}
                >
                  Search for &ldquo;{didYouMean}&rdquo;
                </Button>
              </div>
            )}

          {/* MEMBERS TABLE CARD */}
          <Card
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-base)',
              boxShadow: isDarkMode ? 'none' : '0 1px 3px rgba(0,0,0,0.03)',
            }}
            styles={{ body: { padding: '16px 20px' } }}
          >
            <Table
              loading={isMembersLoading}
              pagination={false}
              size="middle"
              scroll={{ x: 1400 }}
              dataSource={isMembersLoading ? [] : membersList}
              columns={columns}
              rowKey={(r) => r.key || r.memberId}
            />

            {/* Custom Table Footer with Pagination */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 16,
                marginTop: 20,
                paddingTop: 16,
                borderTop: `1px solid ${isDarkMode ? '#1e1e1e' : '#f1f5f9'}`,
              }}
            >
              <div style={{ fontSize: 13, color: isDarkMode ? '#888888' : '#64748b' }}>
                Showing {totalMembersCount > 0 ? (currentPage - 1) * pageSize + 1 : 0} to{' '}
                {Math.min(currentPage * pageSize, totalMembersCount)} of {totalMembersCount} members
              </div>
              <Pagination
                current={currentPage}
                onChange={(page, newPageSize) => {
                  setCurrentPage(page);
                  if (newPageSize && newPageSize !== pageSize) {
                    setPageSize(newPageSize);
                    setCurrentPage(1);
                  }
                }}
                total={totalMembersCount}
                pageSize={pageSize}
                pageSizeOptions={['10', '20', '50', '100']}
                showSizeChanger
                showQuickJumper
              />
            </div>
          </Card>
        </>
      )}

      {/* VIEW 2: PLAN SWITCH REQUESTS TAB */}
      {activeTab === 'switches' && (
        <>
          {/* 4 SUMMARY STAT CARDS FOR PLAN SWITCH REQUESTS */}
          <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
            {/* Total Switches */}
            <Col xs={24} sm={12} lg={6}>
              <Card
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-base)',
                  boxShadow: isDarkMode ? 'none' : '0 1px 3px rgba(0,0,0,0.03)',
                }}
                styles={{ body: { padding: '20px' } }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <SyncOutlined style={{ fontSize: 22, color: 'var(--color-primary)', opacity: 0.75, flexShrink: 0 }} />
                  <div>
                    <div style={{ fontSize: 13, color: isDarkMode ? '#888888' : '#64748b', fontWeight: 500 }}>
                      Total Switch Requests
                    </div>
                    <div style={{ fontSize: 24, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a', lineHeight: 1.2, marginTop: 2 }}>
                      {switchRequests.length}
                    </div>
                    <div style={{ fontSize: 12, color: '#1677ff', fontWeight: 600, marginTop: 4 }}>
                      Member initiated
                    </div>
                  </div>
                </div>
              </Card>
            </Col>

            {/* Pending Gym Review */}
            <Col xs={24} sm={12} lg={6}>
              <Card
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-base)',
                  boxShadow: isDarkMode ? 'none' : '0 1px 3px rgba(0,0,0,0.03)',
                }}
                styles={{ body: { padding: '20px' } }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <ClockCircleOutlined style={{ fontSize: 22, color: '#fa8c16', opacity: 0.75, flexShrink: 0 }} />
                  <div>
                    <div style={{ fontSize: 13, color: isDarkMode ? '#888888' : '#64748b', fontWeight: 500 }}>
                      Pending Gym Review
                    </div>
                    <div style={{ fontSize: 24, fontWeight: 700, color: '#fa8c16', lineHeight: 1.2, marginTop: 2 }}>
                      {switchRequests.filter((r) => r.status === 'PENDING_GYM_APPROVAL').length}
                    </div>
                    <div style={{ fontSize: 12, color: '#fa8c16', fontWeight: 600, marginTop: 4 }}>
                      Action required
                    </div>
                  </div>
                </div>
              </Card>
            </Col>

            {/* Pending Gym Admin Approval */}
            <Col xs={24} sm={12} lg={6}>
              <Card
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-base)',
                  boxShadow: isDarkMode ? 'none' : '0 1px 3px rgba(0,0,0,0.03)',
                }}
                styles={{ body: { padding: '20px' } }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <SendOutlined style={{ fontSize: 22, color: '#1677ff', opacity: 0.75, flexShrink: 0 }} />
                  <div>
                    <div style={{ fontSize: 13, color: isDarkMode ? '#888888' : '#64748b', fontWeight: 500 }}>
                      Pending Gym Admin
                    </div>
                    <div style={{ fontSize: 24, fontWeight: 700, color: '#1677ff', lineHeight: 1.2, marginTop: 2 }}>
                      {switchRequests.filter((r) => ['PENDING_GYM_ADMIN_APPROVAL', 'PENDING_SUPER_ADMIN_APPROVAL'].includes(r.status)).length}
                    </div>
                    <div style={{ fontSize: 12, color: '#1677ff', fontWeight: 600, marginTop: 4 }}>
                      Awaiting Admin review
                    </div>
                  </div>
                </div>
              </Card>
            </Col>

            {/* Approved & Executed */}
            <Col xs={24} sm={12} lg={6}>
              <Card
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-base)',
                  boxShadow: isDarkMode ? 'none' : '0 1px 3px rgba(0,0,0,0.03)',
                }}
                styles={{ body: { padding: '20px' } }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <CheckCircleFilled style={{ fontSize: 22, color: '#00bf62', opacity: 0.75, flexShrink: 0 }} />
                  <div>
                    <div style={{ fontSize: 13, color: isDarkMode ? '#888888' : '#64748b', fontWeight: 500 }}>
                      Completed Switches
                    </div>
                    <div style={{ fontSize: 24, fontWeight: 700, color: '#00bf62', lineHeight: 1.2, marginTop: 2 }}>
                      {switchRequests.filter((r) => r.status === 'APPROVED_AND_EXECUTED').length}
                    </div>
                    <div style={{ fontSize: 12, color: '#00bf62', fontWeight: 600, marginTop: 4 }}>
                      Active in system
                    </div>
                  </div>
                </div>
              </Card>
            </Col>
          </Row>

          {/* SEARCH & FILTER BAR */}
          <Card
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-base)',
              marginBottom: 16,
              boxShadow: isDarkMode ? 'none' : '0 1px 3px rgba(0,0,0,0.03)',
            }}
            styles={{ body: { padding: '16px 20px' } }}
          >
            <Row gutter={[16, 16]} align="middle">
              <Col xs={24} sm={12} md={10}>
                <Input
                  prefix={<SearchOutlined style={{ color: isDarkMode ? '#888888' : '#94a3b8' }} />}
                  placeholder="Search by Member name, phone or Request ID..."
                  value={switchSearch}
                  onChange={(e) => setSwitchSearch(e.target.value)}
                  allowClear
                  style={{ height: 40, borderRadius: 'var(--radius-base)' }}
                />
              </Col>
              <Col xs={24} sm={12} md={8}>
                <Select
                  value={switchStatusFilter}
                  onChange={setSwitchStatusFilter}
                  style={{ width: '100%', height: 40 }}
                >
                  <Option value="ALL">All Switch Statuses</Option>
                  <Option value="PENDING_GYM_APPROVAL">Pending Gym Review</Option>
                  <Option value="PENDING_GYM_ADMIN_APPROVAL">Pending Gym Admin</Option>
                  <Option value="APPROVED_AND_EXECUTED">Approved & Executed</Option>
                  <Option value="REJECTED_BY_GYM">Rejected by Gym</Option>
                </Select>
              </Col>
              <Col xs={24} sm={12} md={6} style={{ textAlign: 'right' }}>
                <Button
                  icon={<ReloadOutlined />}
                  onClick={() => {
                    setSwitchSearch('');
                    setSwitchStatusFilter('ALL');
                    void fetchGymSwitchRequests();
                  }}
                  style={{ height: 40, borderRadius: 'var(--radius-base)' }}
                >
                  Refresh
                </Button>
              </Col>
            </Row>
          </Card>

          {/* Typo-Tolerant "Did You Mean" Suggestion Banner for Switches */}
          {switchDidYouMean &&
            debouncedSwitchSearch &&
            switchDidYouMean.toLowerCase() !== debouncedSwitchSearch.toLowerCase().trim() && (
              <div
                style={{
                  marginBottom: 16,
                  padding: '12px 18px',
                  borderRadius: 'var(--radius-base)',
                  backgroundColor: isDarkMode ? '#1e293b' : '#eff6ff',
                  border: `1px solid ${isDarkMode ? '#3b82f6' : '#bfdbfe'}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: isDarkMode ? '#93c5fd' : '#1e40af' }}>
                  <SearchOutlined style={{ color: '#3b82f6' }} />
                  <span>
                    Did you mean:{' '}
                    <strong
                      onClick={() => {
                        setSwitchSearch(switchDidYouMean);
                      }}
                      style={{
                        cursor: 'pointer',
                        color: '#2563eb',
                        textDecoration: 'underline',
                      }}
                    >
                      {switchDidYouMean}
                    </strong>
                    ?
                  </span>
                </div>
                <Button
                  size="small"
                  type="primary"
                  ghost
                  onClick={() => {
                    setSwitchSearch(switchDidYouMean);
                  }}
                  style={{ fontWeight: 700, fontSize: 12, borderRadius: 6 }}
                >
                  Search for &ldquo;{switchDidYouMean}&rdquo;
                </Button>
              </div>
            )}

          {/* PLAN SWITCH REQUESTS TABLE */}
          <Card
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-base)',
              boxShadow: isDarkMode ? 'none' : '0 1px 3px rgba(0,0,0,0.03)',
            }}
            styles={{ body: { padding: '16px 20px' } }}
          >
            <Table
              loading={isSwitchLoading}
              pagination={false}
              size="middle"
              scroll={{ x: 1300 }}
              dataSource={isSwitchLoading ? [] : paginatedSwitchRequests}
              columns={switchColumns}
              rowKey={(r) => r._id || r.requestId}
            />

            {/* Custom Table Footer with Pagination */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 16,
                marginTop: 20,
                paddingTop: 16,
                borderTop: `1px solid ${isDarkMode ? '#1e1e1e' : '#f1f5f9'}`,
              }}
            >
              <div style={{ fontSize: 13, color: isDarkMode ? '#888888' : '#64748b' }}>
                Showing {filteredSwitchRequests.length > 0 ? (switchCurrentPage - 1) * switchPageSize + 1 : 0} to{' '}
                {Math.min(switchCurrentPage * switchPageSize, filteredSwitchRequests.length)} of {filteredSwitchRequests.length} switch requests
              </div>
              <Pagination
                current={switchCurrentPage}
                onChange={(page, newPageSize) => {
                  setSwitchCurrentPage(page);
                  if (newPageSize && newPageSize !== switchPageSize) {
                    setSwitchPageSize(newPageSize);
                    setSwitchCurrentPage(1);
                  }
                }}
                total={filteredSwitchRequests.length}
                pageSize={switchPageSize}
                pageSizeOptions={['10', '20', '50', '100']}
                showSizeChanger
                showQuickJumper
              />
            </div>
          </Card>
        </>
      )}

      {/* VIEW 3: CANCELLATION REQUESTS TAB */}
      {activeTab === 'cancellations' && (
        <>
          {/* 4 SUMMARY STAT CARDS FOR CANCELLATION REQUESTS */}
          <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
            {/* Total Requests */}
            <Col xs={24} sm={12} lg={6}>
              <Card
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-base)',
                  boxShadow: isDarkMode ? 'none' : '0 1px 3px rgba(0,0,0,0.03)',
                }}
                styles={{ body: { padding: '20px' } }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: '50%',
                      backgroundColor: isDarkMode ? 'rgba(114, 46, 209, 0.2)' : '#f3effe',
                      color: isDarkMode ? '#b37feb' : '#722ed1',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 20,
                      flexShrink: 0,
                    }}
                  >
                    <FileTextOutlined />
                  </div>
                  <div>
                    <div style={{ fontSize: 13, color: isDarkMode ? '#888888' : '#64748b', fontWeight: 500 }}>
                      Total Cancellation Requests
                    </div>
                    <div style={{ fontSize: 24, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a', lineHeight: 1.2, marginTop: 2 }}>
                      {cancellationRequests.length}
                    </div>
                    <div style={{ fontSize: 12, color: isDarkMode ? '#888888' : '#64748b', marginTop: 4 }}>
                      Across all plans
                    </div>
                  </div>
                </div>
              </Card>
            </Col>

            {/* Pending Gym Approval */}
            <Col xs={24} sm={12} lg={6}>
              <Card
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-base)',
                  boxShadow: isDarkMode ? 'none' : '0 1px 3px rgba(0,0,0,0.03)',
                }}
                styles={{ body: { padding: '20px' } }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: '50%',
                      backgroundColor: isDarkMode ? 'rgba(250, 140, 22, 0.2)' : '#fef4e8',
                      color: '#fa8c16',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 20,
                      flexShrink: 0,
                    }}
                  >
                    <ClockCircleOutlined />
                  </div>
                  <div>
                    <div style={{ fontSize: 13, color: isDarkMode ? '#888888' : '#64748b', fontWeight: 500 }}>
                      Pending Gym Approval
                    </div>
                    <div style={{ fontSize: 24, fontWeight: 700, color: '#fa8c16', lineHeight: 1.2, marginTop: 2 }}>
                      {cancellationRequests.filter((r) => r.status === 'Pending Gym Approval').length}
                    </div>
                    <div style={{ fontSize: 12, color: '#fa8c16', fontWeight: 600, marginTop: 4 }}>
                      Action required by gym
                    </div>
                  </div>
                </div>
              </Card>
            </Col>

            {/* Pending Gym Approval */}
            <Col xs={24} sm={12} lg={6}>
              <Card
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-base)',
                  boxShadow: isDarkMode ? 'none' : '0 1px 3px rgba(0,0,0,0.03)',
                }}
                styles={{ body: { padding: '20px' } }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: '50%',
                      backgroundColor: isDarkMode ? 'rgba(22, 119, 255, 0.2)' : '#e6f4ff',
                      color: '#1677ff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 20,
                      flexShrink: 0,
                    }}
                  >
                    <SendOutlined />
                  </div>
                  <div>
                    <div style={{ fontSize: 13, color: isDarkMode ? '#888888' : '#64748b', fontWeight: 500 }}>
                      Awaiting Refund Quote
                    </div>
                    <div style={{ fontSize: 24, fontWeight: 700, color: '#1677ff', lineHeight: 1.2, marginTop: 2 }}>
                      {cancellationRequests.filter((r) => r.status === 'Pending Gym Approval').length}
                    </div>
                    <div style={{ fontSize: 12, color: '#1677ff', fontWeight: 600, marginTop: 4 }}>
                      In admin refund review
                    </div>
                  </div>
                </div>
              </Card>
            </Col>

            {/* Approved by Admin */}
            <Col xs={24} sm={12} lg={6}>
              <Card
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-base)',
                  boxShadow: isDarkMode ? 'none' : '0 1px 3px rgba(0,0,0,0.03)',
                }}
                styles={{ body: { padding: '20px' } }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: '50%',
                      backgroundColor: isDarkMode ? 'rgba(0, 191, 98, 0.2)' : '#eaf8ef',
                      color: '#00bf62',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 20,
                      flexShrink: 0,
                    }}
                  >
                    <CheckCircleFilled />
                  </div>
                  <div>
                    <div style={{ fontSize: 13, color: isDarkMode ? '#888888' : '#64748b', fontWeight: 500 }}>
                      Approved & Settled
                    </div>
                    <div style={{ fontSize: 24, fontWeight: 700, color: '#00bf62', lineHeight: 1.2, marginTop: 2 }}>
                      {cancellationRequests.filter((r) => r.status === 'Approved by Admin').length}
                    </div>
                    <div style={{ fontSize: 12, color: '#00bf62', fontWeight: 600, marginTop: 4 }}>
                      Refund completed
                    </div>
                  </div>
                </div>
              </Card>
            </Col>
          </Row>

          {/* CANCELLATION REQUESTS FILTER CARD */}
          <Card
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-base)',
              marginBottom: 24,
              boxShadow: isDarkMode ? 'none' : '0 1px 3px rgba(0,0,0,0.03)',
            }}
            styles={{ body: { padding: '20px 24px' } }}
          >
            <Row gutter={[16, 16]} align="bottom">
              {/* Search by Name / Phone / Request ID / Reason */}
              <Col xs={24} sm={14} md={12} lg={10}>
                <div style={{ fontSize: 12, fontWeight: 600, color: isDarkMode ? '#cccccc' : '#475569', marginBottom: 6 }}>
                  Search Cancellation Requests
                </div>
                <Input
                  prefix={<SearchOutlined style={{ color: isDarkMode ? '#888888' : '#94a3b8' }} />}
                  placeholder="Search by Member Name, Phone, Request ID, Member ID, or Reason..."
                  value={cancelSearch}
                  onChange={(e) => setCancelSearch(e.target.value)}
                  allowClear
                  style={{ height: 42, borderRadius: 'var(--radius-base)' }}
                />
              </Col>

              {/* Status Filter */}
              <Col xs={24} sm={10} md={6} lg={6}>
                <div style={{ fontSize: 12, fontWeight: 600, color: isDarkMode ? '#cccccc' : '#475569', marginBottom: 6 }}>
                  Approval Status
                </div>
                <Select
                  value={cancelStatusFilter}
                  onChange={setCancelStatusFilter}
                  style={{ width: '100%', height: 42 }}
                >
                  <Option value="ALL">All Statuses</Option>
                  <Option value="PENDING_GYM_APPROVAL">Pending Gym Approval</Option>
                  <Option value="PENDING_MEMBER_APPROVAL">Quoted Refund</Option>
                  <Option value="COMPLETED">Approved & Completed</Option>
                  <Option value="REJECTED">Rejected</Option>
                </Select>
              </Col>

              {/* Actions */}
              <Col xs={24} sm={24} md={6} lg={8}>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                  <Button
                    icon={<FilterOutlined />}
                    onClick={() => message.info(`Found ${filteredCancelRequests.length} cancellation requests.`)}
                    style={{
                      height: 42,
                      padding: '0 20px',
                      borderRadius: 'var(--radius-base)',
                      fontWeight: 600,
                      color: 'var(--color-primary)',
                      borderColor: isDarkMode ? '#333333' : '#d0d7de',
                    }}
                  >
                    Filter
                  </Button>
                  <Button
                    onClick={clearCancelFilters}
                    style={{
                      height: 42,
                      padding: '0 18px',
                      borderRadius: 'var(--radius-base)',
                      fontWeight: 600,
                      color: isDarkMode ? '#aaaaaa' : '#64748b',
                      borderColor: isDarkMode ? '#333333' : '#d0d7de',
                    }}
                  >
                    Clear Filters
                  </Button>
                </div>
              </Col>
            </Row>
          </Card>

          {/* Typo-Tolerant "Did You Mean" Suggestion Banner for Cancellations */}
          {cancelDidYouMean &&
            debouncedCancelSearch &&
            cancelDidYouMean.toLowerCase() !== debouncedCancelSearch.toLowerCase().trim() && (
              <div
                style={{
                  marginBottom: 16,
                  padding: '12px 18px',
                  borderRadius: 'var(--radius-base)',
                  backgroundColor: isDarkMode ? '#1e293b' : '#eff6ff',
                  border: `1px solid ${isDarkMode ? '#3b82f6' : '#bfdbfe'}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: isDarkMode ? '#93c5fd' : '#1e40af' }}>
                  <SearchOutlined style={{ color: '#3b82f6' }} />
                  <span>
                    Did you mean:{' '}
                    <strong
                      onClick={() => {
                        setCancelSearch(cancelDidYouMean);
                      }}
                      style={{
                        cursor: 'pointer',
                        color: '#2563eb',
                        textDecoration: 'underline',
                      }}
                    >
                      {cancelDidYouMean}
                    </strong>
                    ?
                  </span>
                </div>
                <Button
                  size="small"
                  type="primary"
                  ghost
                  onClick={() => {
                    setCancelSearch(cancelDidYouMean);
                  }}
                  style={{ fontWeight: 700, fontSize: 12, borderRadius: 6 }}
                >
                  Search for &ldquo;{cancelDidYouMean}&rdquo;
                </Button>
              </div>
            )}

          {/* CANCELLATION REQUESTS TABLE CARD */}
          <Card
            title={
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, fontWeight: 700 }}>
                <StopOutlined style={{ color: '#ef4444' }} />
                <span>All Cancellation Requests</span>
              </div>
            }
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-base)',
              boxShadow: isDarkMode ? 'none' : '0 1px 3px rgba(0,0,0,0.03)',
            }}
            styles={{ body: { padding: '16px 20px' } }}
          >
            <Table
              loading={isCancelLoading}
              pagination={false}
              size="middle"
              scroll={{ x: 1300 }}
              dataSource={isCancelLoading ? [] : paginatedCancelRequests}
              columns={cancellationColumns}
              locale={{
                emptyText: (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="No cancellation requests found matching your filter criteria."
                  />
                ),
              }}
            />

            {/* Custom Table Footer with Pagination */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 16,
                marginTop: 20,
                paddingTop: 16,
                borderTop: `1px solid ${isDarkMode ? '#1e1e1e' : '#f1f5f9'}`,
              }}
            >
              <div style={{ fontSize: 13, color: isDarkMode ? '#888888' : '#64748b' }}>
                Showing {filteredCancelRequests.length > 0 ? (cancelCurrentPage - 1) * cancelPageSize + 1 : 0} to{' '}
                {Math.min(cancelCurrentPage * cancelPageSize, filteredCancelRequests.length)} of {filteredCancelRequests.length} cancellation requests
              </div>
              <Pagination
                current={cancelCurrentPage}
                onChange={(page, newPageSize) => {
                  setCancelCurrentPage(page);
                  if (newPageSize && newPageSize !== cancelPageSize) {
                    setCancelPageSize(newPageSize);
                    setCancelCurrentPage(1);
                  }
                }}
                total={filteredCancelRequests.length}
                pageSize={cancelPageSize}
                pageSizeOptions={['10', '20', '50', '100']}
                showSizeChanger
                showQuickJumper
              />
            </div>
          </Card>
        </>
      )}

      {/* CANCELLATION REQUEST DETAILS REVIEW MODAL */}
      <Modal
        title={
          <div style={{ fontSize: 18, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
            Cancellation Request Review
          </div>
        }
        open={isCancelDetailsModalOpen}
        onCancel={() => setIsCancelDetailsModalOpen(false)}
        footer={null}
        width={540}
        centered
        destroyOnClose
        styles={{ body: { padding: '8px 4px 12px 4px' } }}
      >
        {selectedCancelRequest && (
          <div>
            {/* Header profile info */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20, marginTop: 6 }}>
              <Avatar
                src={hasValidProfilePic(selectedCancelRequest.avatar) ? selectedCancelRequest.avatar : undefined}
                icon={!hasValidProfilePic(selectedCancelRequest.avatar) ? <UserOutlined style={{ fontSize: 28 }} /> : undefined}
                size={64}
                style={{
                  backgroundColor: isDarkMode ? '#1e1b4b' : '#ede9fe',
                  color: '#6366f1',
                  border: `2px solid ${isDarkMode ? '#222222' : '#e2e8f0'}`,
                  flexShrink: 0,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              />
              <div>
                <div style={{ fontSize: 19, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                  {selectedCancelRequest.memberName}
                </div>
                <div style={{ fontSize: 13, color: isDarkMode ? '#888888' : '#64748b', marginTop: 2, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <PhoneOutlined /> {selectedCancelRequest.phone}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                  <Tag color="purple" style={{ borderRadius: 4, fontWeight: 650, fontSize: 11.5, margin: 0 }}>
                    Member ID: {selectedCancelRequest.memberId}
                  </Tag>
                  <Tag color="blue" style={{ borderRadius: 4, fontWeight: 700, fontFamily: 'monospace', fontSize: 11.5, margin: 0 }}>
                    Request ID: {selectedCancelRequest.requestId}
                  </Tag>
                </div>
              </div>
            </div>

            {/* Key-Value Details */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 20 }}>
              {/* Plan */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13.5, color: isDarkMode ? '#888888' : '#64748b' }}>Membership Plan</span>
                <span style={{ fontSize: 14, fontWeight: 600, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                  {selectedCancelRequest.plan}
                </span>
              </div>

              {/* Fee Paid */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13.5, color: isDarkMode ? '#888888' : '#64748b' }}>Original Fee Paid</span>
                <span style={{ fontSize: 14, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                  {selectedCancelRequest.amount}
                </span>
              </div>

              {/* Estimated Refundable Amount */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13.5, color: isDarkMode ? '#888888' : '#64748b' }}>Estimated Refund Balance</span>
                <Tag color="green" style={{ fontSize: 13, fontWeight: 700, borderRadius: 4, margin: 0 }}>
                  {selectedCancelRequest.refundableAmount}
                </Tag>
              </div>

              {/* Requested On */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13.5, color: isDarkMode ? '#888888' : '#64748b' }}>Requested Date & Time</span>
                <span style={{ fontSize: 13, color: isDarkMode ? '#cccccc' : '#334155', fontWeight: 500 }}>
                  {selectedCancelRequest.requestDate}
                </span>
              </div>

              {/* Approval Status */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13.5, color: isDarkMode ? '#888888' : '#64748b' }}>Current Status</span>
                <div>
                  {selectedCancelRequest.status === 'Pending Gym Approval' && !isManagerUser && (
                    <Tag color="orange" icon={<ClockCircleOutlined />} style={{ borderRadius: 4, fontWeight: 650 }}>
                      Pending Gym Approval
                    </Tag>
                  )}
                  {selectedCancelRequest.status === 'Quoted Refund' && (
                    <Tag color="processing" icon={<SyncOutlined spin />} style={{ borderRadius: 4, fontWeight: 650 }}>
                      Quoted Refund
                    </Tag>
                  )}
                  {selectedCancelRequest.status === 'Approved by Admin' && (
                    <Tag color="success" icon={<CheckCircleFilled />} style={{ borderRadius: 4, fontWeight: 650 }}>
                      Approved by Admin
                    </Tag>
                  )}
                  {selectedCancelRequest.status === 'Rejected' && (
                    <Tag color="error" icon={<CloseCircleOutlined />} style={{ borderRadius: 4, fontWeight: 650 }}>
                      Rejected
                    </Tag>
                  )}
                </div>
              </div>
            </div>

            {/* Cancellation Reason Box */}
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 'var(--radius-base)',
                backgroundColor: isDarkMode ? '#141414' : '#f8fafc',
                border: `1px solid ${isDarkMode ? '#222222' : '#e2e8f0'}`,
                marginBottom: 20,
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 700, color: isDarkMode ? '#aaaaaa' : '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Reason for Cancellation
              </div>
              <div style={{ fontSize: 14, fontWeight: 600, color: '#ef4444', marginTop: 4 }}>
                {selectedCancelRequest.reason}
              </div>
              {selectedCancelRequest.notes && (
                <div style={{ fontSize: 12.5, color: isDarkMode ? '#cccccc' : '#475569', marginTop: 6, lineHeight: 1.4 }}>
                  <strong>Notes:</strong> {selectedCancelRequest.notes}
                </div>
              )}
            </div>

            {/* Admin Workflow Note */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '12px 14px',
                borderRadius: 'var(--radius-base)',
                backgroundColor: isDarkMode ? 'rgba(22, 119, 255, 0.12)' : '#e6f4ff',
                marginBottom: 24,
              }}
            >
              <InfoCircleOutlined style={{ color: '#1677ff', fontSize: 16, flexShrink: 0 }} />
              <div style={{ fontSize: 12.5, color: isDarkMode ? '#91caff' : '#0958d9', lineHeight: 1.4 }}>
                {selectedCancelRequest.status === 'Pending Gym Approval'
                  ? 'Enter a refund amount to send a quote directly to the member.'
                  : selectedCancelRequest.status === 'Quoted Refund'
                  ? 'The refund quote is waiting for the member to accept or re-request negotiation.'
                  : 'This cancellation request has been resolved and closed.'}
              </div>
            </div>

            {/* Modal Actions */}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <Button
                onClick={() => setIsCancelDetailsModalOpen(false)}
                style={{
                  flex: 1,
                  minWidth: 80,
                  height: 44,
                  borderRadius: 'var(--radius-base)',
                  fontWeight: 600,
                  fontSize: 14,
                  borderColor: isDarkMode ? '#333333' : '#d0d7de',
                  color: isDarkMode ? '#ffffff' : '#0f172a',
                  backgroundColor: isDarkMode ? '#141414' : '#ffffff',
                }}
              >
                Close
              </Button>
              {selectedCancelRequest.status === 'Pending Gym Approval' && !isManagerUser && (
                <>
                  <Button
                    danger
                    onClick={() => handleRejectCancelRequest(selectedCancelRequest)}
                    style={{
                      flex: 1,
                      minWidth: 100,
                      height: 44,
                      borderRadius: 'var(--radius-base)',
                      fontWeight: 600,
                      fontSize: 13.5,
                    }}
                  >
                    Reject
                  </Button>
                  <Button
                    type="primary"
                    icon={<SendOutlined />}
                    onClick={() => handleAcceptAndSendToAdmin(selectedCancelRequest)}
                    style={{
                      flex: 1.4,
                      minWidth: 190,
                      height: 44,
                      borderRadius: 'var(--radius-base)',
                      fontWeight: 600,
                      fontSize: 13.5,
                      backgroundColor: 'var(--color-primary)',
                      borderColor: 'var(--color-primary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                    }}
                  >
                    Send Refund Quote
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* PLAN SWITCH REQUEST DETAILS MODAL */}
      <Modal
        title={
          <div style={{ fontSize: 18, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
            Plan Switch Request Details
          </div>
        }
        open={isSwitchModalOpen}
        onCancel={() => setIsSwitchModalOpen(false)}
        footer={null}
        width={540}
        centered
        destroyOnClose
        styles={{ body: { padding: '8px 4px 12px 4px' } }}
      >
        {selectedSwitchReq && (
          <div>
            {/* User Profile Header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20, marginTop: 6 }}>
              <Avatar
                src={hasValidProfilePic(selectedSwitchReq.userId?.avatar || selectedSwitchReq.userId?.profilePicture) ? (selectedSwitchReq.userId?.avatar || selectedSwitchReq.userId?.profilePicture) : undefined}
                icon={!hasValidProfilePic(selectedSwitchReq.userId?.avatar || selectedSwitchReq.userId?.profilePicture) ? <UserOutlined style={{ fontSize: 28 }} /> : undefined}
                size={64}
                style={{
                  backgroundColor: isDarkMode ? '#1e1b4b' : '#ede9fe',
                  color: '#6366f1',
                  border: `2px solid ${isDarkMode ? '#222222' : '#e2e8f0'}`,
                  flexShrink: 0,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              />
              <div>
                <div style={{ fontSize: 19, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                  {selectedSwitchReq.userId?.fullName || 'Gym Member'}
                </div>
                <div style={{ fontSize: 13, color: isDarkMode ? '#888888' : '#64748b', marginTop: 2, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <PhoneOutlined /> {selectedSwitchReq.userId?.phone || 'No phone recorded'}
                </div>
                <div style={{ marginTop: 6, display: 'flex', gap: 8 }}>
                  <Tag color="blue" style={{ borderRadius: 4, fontWeight: 700, fontFamily: 'monospace', fontSize: 11.5, margin: 0 }}>
                    {selectedSwitchReq.requestId}
                  </Tag>
                </div>
              </div>
            </div>

            {/* Workflow Stage Banner */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '12px 14px',
                borderRadius: 'var(--radius-base)',
                backgroundColor:
                  selectedSwitchReq.status === 'PENDING_GYM_APPROVAL'
                    ? isDarkMode ? 'rgba(250, 140, 22, 0.15)' : '#fff7e6'
                    : ['PENDING_GYM_ADMIN_APPROVAL', 'PENDING_SUPER_ADMIN_APPROVAL'].includes(selectedSwitchReq.status)
                    ? isDarkMode ? 'rgba(22, 119, 255, 0.15)' : '#e6f4ff'
                    : isDarkMode ? 'rgba(0, 191, 98, 0.15)' : '#eaf8ef',
                marginBottom: 20,
              }}
            >
              <InfoCircleOutlined
                style={{
                  color:
                    selectedSwitchReq.status === 'PENDING_GYM_APPROVAL'
                      ? '#fa8c16'
                      : ['PENDING_GYM_ADMIN_APPROVAL', 'PENDING_SUPER_ADMIN_APPROVAL'].includes(selectedSwitchReq.status)
                      ? '#1677ff'
                      : '#00bf62',
                  fontSize: 16,
                  flexShrink: 0,
                }}
              />
              <div style={{ fontSize: 12.5, color: isDarkMode ? '#ffffff' : '#0f172a', lineHeight: 1.4 }}>
                {selectedSwitchReq.status === 'PENDING_GYM_APPROVAL' && (
                  <span><strong>Pending Review:</strong> Owner approval executes immediately; Manager approval routes to Gym Admin.</span>
                )}
                {['PENDING_GYM_ADMIN_APPROVAL', 'PENDING_SUPER_ADMIN_APPROVAL'].includes(selectedSwitchReq.status) && (
                  <span><strong>Pending Gym Admin:</strong> Submitted by Manager. Awaiting Gym Admin final approval and execution.</span>
                )}
                {selectedSwitchReq.status === 'APPROVED_AND_EXECUTED' && (
                  <span><strong>Completed:</strong> Plan switch verified and executed. Member pass is updated.</span>
                )}
                {selectedSwitchReq.status.includes('REJECTED') && (
                  <span><strong>Rejected:</strong> {selectedSwitchReq.gymApproval?.remarks || selectedSwitchReq.superAdminApproval?.remarks || selectedSwitchReq.rejectionReason || selectedSwitchReq.remarks || 'Switch request was declined.'}</span>
                )}
              </div>
            </div>

            {/* Proration Breakdown Summary */}
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 'var(--radius-base)',
                backgroundColor: isDarkMode ? '#141414' : '#f8fafc',
                border: `1px solid ${isDarkMode ? '#222222' : '#e2e8f0'}`,
                marginBottom: 20,
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 700, color: isDarkMode ? '#aaaaaa' : '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 10 }}>
                Proration & Calculation Breakdown
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span style={{ color: isDarkMode ? '#888888' : '#64748b' }}>Current Plan:</span>
                  <span style={{ fontWeight: 600, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                    {((selectedSwitchReq.membershipId?.membershipTier === 'Custom' && selectedSwitchReq.membershipId?.planName) ? selectedSwitchReq.membershipId.planName : (selectedSwitchReq.membershipId?.membershipTier || 'Current'))} ({selectedSwitchReq.quoteSnapshot?.daysRemaining} days left)
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span style={{ color: isDarkMode ? '#888888' : '#64748b' }}>Target Plan:</span>
                  <span style={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                    {selectedSwitchReq.targetTier} Plan
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span style={{ color: isDarkMode ? '#888888' : '#64748b' }}>Unused Credit Deducted:</span>
                  <span style={{ fontWeight: 800, color: '#52c41a' }}>
                    - ₹{((selectedSwitchReq.quoteSnapshot?.proRatedCreditPaise || 0) / 100).toFixed(2)}
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span style={{ color: isDarkMode ? '#888888' : '#64748b' }}>Target Plan Price:</span>
                  <span style={{ fontWeight: 600, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                    ₹{((selectedSwitchReq.quoteSnapshot?.newPricePaise || 0) / 100).toFixed(2)}
                  </span>
                </div>

                <div style={{ height: 1, backgroundColor: isDarkMode ? '#222222' : '#e2e8f0', margin: '4px 0' }} />

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 14, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                    Net Amount Payable:
                  </span>
                  <span style={{ fontSize: 16, fontWeight: 900, color: 'var(--color-primary)' }}>
                    ₹{((selectedSwitchReq.quoteSnapshot?.netAmountToPayPaise || 0) / 100).toFixed(2)}
                  </span>
                </div>
                {(selectedSwitchReq.quoteSnapshot?.leftoverCreditPaise || 0) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 13.5, fontWeight: 700, color: isDarkMode ? '#e2e8f0' : '#334155' }}>
                      {selectedSwitchReq.quoteSnapshot?.downgradePolicy === 'WALLET'
                        ? 'Wallet Credit to Member:'
                        : 'Refund Amount (to Member):'}
                    </span>
                    <span style={{ fontSize: 15, fontWeight: 800, color: '#16a34a' }}>
                      ₹{((selectedSwitchReq.quoteSnapshot?.leftoverCreditPaise || 0) / 100).toFixed(2)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Actions */}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <Button
                onClick={() => setIsSwitchModalOpen(false)}
                style={{
                  flex: 1,
                  minWidth: 80,
                  height: 44,
                  borderRadius: 'var(--radius-base)',
                  fontWeight: 600,
                  fontSize: 14,
                  borderColor: isDarkMode ? '#333333' : '#d0d7de',
                  color: isDarkMode ? '#ffffff' : '#0f172a',
                  backgroundColor: isDarkMode ? '#141414' : '#ffffff',
                }}
              >
                Close
              </Button>
              {canActOnSwitchStatus(selectedSwitchReq.status) && (
                <>
                  <Button
                    danger
                    onClick={() => handleOpenRejectSwitch(selectedSwitchReq)}
                    style={{
                      flex: 1,
                      minWidth: 100,
                      height: 44,
                      borderRadius: 'var(--radius-base)',
                      fontWeight: 600,
                      fontSize: 13.5,
                    }}
                  >
                    Reject
                  </Button>
                  <Button
                    type="primary"
                    icon={isManagerUser ? <SendOutlined /> : <CheckOutlined />}
                    onClick={() => handleGymAcceptSwitch(selectedSwitchReq)}
                    style={{
                      flex: 1.4,
                      minWidth: 190,
                      height: 44,
                      borderRadius: 'var(--radius-base)',
                      fontWeight: 600,
                      fontSize: 13.5,
                      backgroundColor: 'var(--color-primary)',
                      borderColor: 'var(--color-primary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                    }}
                  >
                    {isManagerUser ? 'Accept & Send to Admin' : 'Approve & Execute'}
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* REJECTION REASON MODAL */}
      <Modal
        title="Decline Plan Switch Request"
        open={switchRejectionModalOpen}
        onCancel={() => setSwitchRejectionModalOpen(false)}
        onOk={handleConfirmRejectSwitch}
        okText="Confirm Reject"
        okType="danger"
        destroyOnClose
      >
        <div style={{ padding: '12px 0' }}>
          <Paragraph style={{ color: isDarkMode ? '#888888' : '#64748b', fontSize: 13, marginBottom: 12 }}>
            Please state the reason for declining this switch request. This note will be recorded for member reference.
          </Paragraph>
          <Input.TextArea
            rows={3}
            value={switchRejectionReason}
            onChange={(e) => setSwitchRejectionReason(e.target.value)}
            placeholder="e.g. Plan switch criteria not met or slot fully occupied..."
            style={{ borderRadius: 'var(--radius-base)' }}
          />
        </div>
      </Modal>

      {/* VIEW MEMBER DETAILS MODAL */}
      <Modal
        title={
          <div style={{ fontSize: 18, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
            Member Details
          </div>
        }
        open={isViewModalOpen}
        onCancel={() => setIsViewModalOpen(false)}
        footer={null}
        width={860}
        centered
        destroyOnClose
        styles={{ body: { padding: '8px 4px 12px 4px' } }}
      >
        {selectedMember && (
          <div>
            {/* Customer Profile Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 18, marginTop: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <Avatar
                  src={hasValidProfilePic(selectedMember.avatar) ? selectedMember.avatar : undefined}
                  icon={!hasValidProfilePic(selectedMember.avatar) ? <UserOutlined style={{ fontSize: 30 }} /> : undefined}
                  size={64}
                  style={{
                    backgroundColor: isDarkMode ? '#1e1b4b' : '#ede9fe',
                    color: '#6366f1',
                    border: `2px solid ${isDarkMode ? '#222222' : '#e2e8f0'}`,
                    flexShrink: 0,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                />
                <div>
                  <div style={{ fontSize: 20, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                    {selectedMember.name}
                  </div>
                  <div style={{ fontSize: 13, color: isDarkMode ? '#888888' : '#64748b', marginTop: 3, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <PhoneOutlined /> {selectedMember.phone}
                  </div>
                  <div style={{ marginTop: 6 }}>
                    <Tag
                      style={{
                        backgroundColor: isDarkMode ? 'rgba(114, 46, 209, 0.2)' : '#f3effe',
                        color: isDarkMode ? '#b37feb' : '#722ed1',
                        border: 'none',
                        borderRadius: 'var(--radius-base)',
                        fontWeight: 650,
                        fontSize: 12,
                        padding: '2px 10px',
                      }}
                    >
                      Member ID: {selectedMember.memberId}
                    </Tag>
                  </div>
                </div>
              </div>

              <Tag
                style={{
                  backgroundColor:
                    selectedMember.status === 'Active'
                      ? isDarkMode
                        ? 'rgba(0, 191, 98, 0.15)'
                        : '#eaf8ef'
                      : selectedMember.status === 'Cancellation Requested'
                      ? isDarkMode
                        ? 'rgba(250, 140, 22, 0.15)'
                        : '#fff7e6'
                      : isDarkMode
                      ? 'rgba(225, 29, 72, 0.15)'
                      : '#fdeeed',
                  color:
                    selectedMember.status === 'Active'
                      ? '#00bf62'
                      : selectedMember.status === 'Cancellation Requested'
                      ? '#fa8c16'
                      : '#e11d48',
                  border: 'none',
                  borderRadius: 'var(--radius-base)',
                  fontWeight: 600,
                  fontSize: 12.5,
                  padding: '4px 12px',
                  margin: 0,
                }}
              >
                {selectedMember.status}
              </Tag>
            </div>

            {/* Landscape 2-Column Details */}
            <Row gutter={[20, 16]} style={{ marginBottom: 18 }}>
              <Col xs={24} md={12}>
                <div
                  style={{
                    padding: '14px 16px',
                    borderRadius: 'var(--radius-base)',
                    backgroundColor: isDarkMode ? '#141414' : '#f8fafc',
                    border: `1px solid ${isDarkMode ? '#27272a' : '#e2e8f0'}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 14,
                    height: '100%',
                  }}
                >
                  {/* Row 1: Start Date */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: isDarkMode ? '#cccccc' : '#334155', fontSize: 13.5, fontWeight: 500 }}>
                      <CalendarOutlined style={{ color: isDarkMode ? '#888888' : '#64748b', fontSize: 15 }} />
                      <span>Start Date</span>
                    </div>
                    <div style={{ fontSize: 13.5, fontWeight: 600, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                      {selectedMember.startDate}
                    </div>
                  </div>

                  {/* Row 2: End Date */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: isDarkMode ? '#cccccc' : '#334155', fontSize: 13.5, fontWeight: 500 }}>
                      <CalendarOutlined style={{ color: isDarkMode ? '#888888' : '#64748b', fontSize: 15 }} />
                      <span>End Date</span>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 13.5, fontWeight: 600, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                        {selectedMember.expiryDate}
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          color: selectedMember.status === 'Expired' || selectedMember.daysLeft === 'Expired' ? '#e11d48' : '#fa8c16',
                          fontWeight: 600,
                          marginTop: 2,
                        }}
                      >
                        ({selectedMember.daysLeft})
                      </div>
                    </div>
                  </div>

                  {/* Row 3: Payment Made */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: isDarkMode ? '#cccccc' : '#334155', fontSize: 13.5, fontWeight: 500 }}>
                      <DollarCircleOutlined style={{ color: isDarkMode ? '#888888' : '#64748b', fontSize: 15 }} />
                      <span>Payment Made</span>
                    </div>
                    <div style={{ fontSize: 14.5, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                      {selectedMember.amount}
                    </div>
                  </div>

                  {/* Row 4: Payment Type */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: isDarkMode ? '#cccccc' : '#334155', fontSize: 13.5, fontWeight: 500 }}>
                      <CreditCardOutlined style={{ color: isDarkMode ? '#888888' : '#64748b', fontSize: 15 }} />
                      <span>Payment Type</span>
                    </div>
                    <div style={{ fontSize: 13.5, fontWeight: 500, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                      {selectedMember.paymentType}
                    </div>
                  </div>

                  {/* Row 5: Membership Plan */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: isDarkMode ? '#cccccc' : '#334155', fontSize: 13.5, fontWeight: 500 }}>
                      <SafetyCertificateOutlined style={{ color: isDarkMode ? '#888888' : '#64748b', fontSize: 15 }} />
                      <span>Membership Plan</span>
                    </div>
                    <Tag
                      style={{
                        backgroundColor: isDarkMode ? 'rgba(114, 46, 209, 0.2)' : '#f3effe',
                        color: isDarkMode ? '#b37feb' : '#722ed1',
                        border: 'none',
                        borderRadius: 'var(--radius-base)',
                        fontWeight: 600,
                        fontSize: 12,
                        padding: '2px 10px',
                        margin: 0,
                      }}
                    >
                      {selectedMember.plan}
                    </Tag>
                  </div>

                  {/* Booked Personal Trainer Details (if booked) */}
                  {Boolean(selectedMember.hasTrainer || (selectedMember.trainerName && selectedMember.trainerName !== 'None')) && (
                    <div
                      style={{
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-base)',
                        backgroundColor: isDarkMode ? 'rgba(37, 99, 235, 0.1)' : '#eff6ff',
                        border: `1px solid ${isDarkMode ? 'rgba(59, 130, 246, 0.3)' : '#bfdbfe'}`,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                        marginTop: 'auto',
                      }}
                    >
                      <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#2563eb' }}>
                        Booked Personal Trainer
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <Avatar
                            size={36}
                            src={hasValidProfilePic(selectedMember.trainerAvatar) ? selectedMember.trainerAvatar : undefined}
                            icon={<UserOutlined />}
                            style={{
                              backgroundColor: isDarkMode ? '#1e3a8a' : '#dbeafe',
                              color: '#2563eb',
                              flexShrink: 0,
                            }}
                          />
                          <div>
                            <div style={{ fontSize: 13.5, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                              {selectedMember.trainerName}
                              {selectedMember.trainerEmployeeId ? ` (${selectedMember.trainerEmployeeId})` : ''}
                            </div>
                            {(selectedMember.trainerSpecialty || selectedMember.trainerSlot) && (
                              <div style={{ fontSize: 11.5, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
                                {[selectedMember.trainerSpecialty, selectedMember.trainerSlot].filter(Boolean).join(' • ')}
                              </div>
                            )}
                          </div>
                        </div>
                        {selectedMember.trainerFee > 0 && (
                          <Tag color="green" style={{ margin: 0, fontWeight: 700 }}>
                            +₹{Number(selectedMember.trainerFee).toLocaleString('en-IN')}
                          </Tag>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </Col>

              <Col xs={24} md={12}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, height: '100%' }}>
                  {/* Contact Details Section */}
                  <div
                    style={{
                      padding: '12px 14px',
                      borderRadius: 'var(--radius-base)',
                      backgroundColor: isDarkMode ? '#141414' : '#f8fafc',
                      border: `1px solid ${isDarkMode ? '#27272a' : '#e2e8f0'}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div style={{ fontSize: 12, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                      Contact Details
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                      <span style={{ color: isDarkMode ? '#94a3b8' : '#64748b' }}>Member Phone</span>
                      <span style={{ fontWeight: 600, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                        {selectedMember.phone || '—'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                      <span style={{ color: isDarkMode ? '#94a3b8' : '#64748b' }}>Member Email</span>
                      <span style={{ fontWeight: 600, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                        {selectedMember.email || '—'}
                      </span>
                    </div>
                    {Boolean(selectedMember.emergencyContact?.name) && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                        <span style={{ color: isDarkMode ? '#94a3b8' : '#64748b' }}>Emergency Contact</span>
                        <span style={{ fontWeight: 600, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                          {selectedMember.emergencyContact.name}
                          {selectedMember.emergencyContact.relation ? ` (${selectedMember.emergencyContact.relation})` : ''}
                        </span>
                      </div>
                    )}
                    {Boolean(selectedMember.emergencyContact?.phone) && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                        <span style={{ color: isDarkMode ? '#94a3b8' : '#64748b' }}>Emergency Phone</span>
                        <span style={{ fontWeight: 600, color: '#ef4444' }}>
                          {selectedMember.emergencyContact.phone}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Attendance & Check-ins Section */}
                  <div
                    style={{
                      padding: '12px 14px',
                      borderRadius: 'var(--radius-base)',
                      backgroundColor: isDarkMode ? '#141414' : '#f8fafc',
                      border: `1px solid ${isDarkMode ? '#27272a' : '#e2e8f0'}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                      flex: 1,
                    }}
                  >
                    <div style={{ fontSize: 12, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                      Attendance &amp; Check-ins
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <div
                        style={{
                          padding: '10px',
                          borderRadius: 8,
                          textAlign: 'center',
                          backgroundColor: isDarkMode ? '#1e293b' : '#ffffff',
                          border: `1px solid ${isDarkMode ? '#334155' : '#e2e8f0'}`,
                        }}
                      >
                        <div style={{ fontSize: 18, fontWeight: 800, color: '#2563eb' }}>
                          {selectedMember.checkins || 0}
                        </div>
                        <div style={{ fontSize: 11, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
                          Total Check-ins
                        </div>
                      </div>
                      <div
                        style={{
                          padding: '10px',
                          borderRadius: 8,
                          textAlign: 'center',
                          backgroundColor: isDarkMode ? '#1e293b' : '#ffffff',
                          border: `1px solid ${isDarkMode ? '#334155' : '#e2e8f0'}`,
                        }}
                      >
                        <div style={{ fontSize: 18, fontWeight: 800, color: '#10b981' }}>
                          {selectedMember.streak || (selectedMember.checkins > 0 ? `${selectedMember.checkins} Day${selectedMember.checkins > 1 ? 's' : ''}` : '0 Days')}
                        </div>
                        <div style={{ fontSize: 11, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
                          Active Streak
                        </div>
                      </div>
                    </div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                      Recent Attendance Activity
                    </div>
                    {(() => {
                      const historyList =
                        memberAttendanceLogs.length > 0
                          ? memberAttendanceLogs
                          : Array.isArray(selectedMember.attendanceHistory)
                          ? selectedMember.attendanceHistory
                          : [];
                      return historyList.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 180, overflowY: 'auto', paddingRight: 4 }}>
                          {historyList.map((item, idx) => (
                            <div key={item._id || idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: isDarkMode ? '#cbd5e1' : '#334155' }}>
                              <span>{item.area || item.method || 'Gym Check-in'}</span>
                              <span style={{ color: isDarkMode ? '#94a3b8' : '#64748b' }}>
                                {(item.attendedAt || item.checkInTime)
                                  ? new Date(item.attendedAt || item.checkInTime).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
                                  : '—'}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={{ fontSize: 12, color: isDarkMode ? '#94a3b8' : '#64748b', textAlign: 'center', padding: '4px 0' }}>
                          No past check-in sessions recorded yet.
                        </div>
                      );
                    })()}
                  </div>

                  {/* Expiry Notice Banner */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '10px 14px',
                      borderRadius: 'var(--radius-base)',
                      backgroundColor: isDarkMode ? 'rgba(114, 46, 209, 0.15)' : '#f3effe',
                    }}
                  >
                    <InfoCircleOutlined style={{ color: '#722ed1', fontSize: 16, flexShrink: 0 }} />
                    <div style={{ fontSize: 12.5, color: isDarkMode ? '#d3adf7' : '#531dab', lineHeight: 1.4 }}>
                      This membership will expire on {selectedMember.expiryDate}.
                    </div>
                  </div>
                </div>
              </Col>
            </Row>

            {/* Modal Actions */}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <Button
                onClick={() => setIsViewModalOpen(false)}
                style={{
                  flex: 1,
                  minWidth: 80,
                  height: 44,
                  borderRadius: 'var(--radius-base)',
                  fontWeight: 600,
                  fontSize: 14,
                  borderColor: isDarkMode ? '#333333' : '#d0d7de',
                  color: isDarkMode ? '#ffffff' : '#0f172a',
                  backgroundColor: isDarkMode ? '#141414' : '#ffffff',
                }}
              >
                Close
              </Button>
              {!isManagerUser && selectedMember.status !== 'Cancelled' && selectedMember.status !== 'Cancellation Requested' && (
                <Button
                  danger
                  icon={<StopOutlined />}
                  onClick={() => handleCancelRequest(selectedMember)}
                  style={{
                    flex: 1.15,
                    minWidth: 150,
                    height: 44,
                    borderRadius: 'var(--radius-base)',
                    fontWeight: 600,
                    fontSize: 13.5,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  }}
                >
                  Cancel Membership
                </Button>
              )}
              {selectedMember.status !== 'Cancelled' && selectedMember.status !== 'Cancellation Requested' && (
                <Button
                  type="primary"
                  icon={<CalendarOutlined style={{ color: '#ffffff' }} />}
                  onClick={() => {
                    setIsViewModalOpen(false);
                    handleOpenExtend(selectedMember);
                  }}
                  style={{
                    flex: 1.25,
                    minWidth: 160,
                    height: 44,
                    borderRadius: 'var(--radius-base)',
                    fontWeight: 600,
                    fontSize: 13.5,
                    backgroundColor: 'var(--color-primary)',
                    borderColor: 'var(--color-primary)',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  }}
                >
                  Extend Membership
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* WALK-IN DIRECT CANCELLATION MODAL */}
      <Modal
        title="Cancel Walk-in Membership"
        open={walkInCancelModalOpen}
        onCancel={() => {
          if (!isSubmittingWalkInCancel) {
            setWalkInCancelModalOpen(false);
            setMemberToCancelWalkIn(null);
          }
        }}
        footer={null}
        destroyOnClose
        centered
      >
        {memberToCancelWalkIn && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingTop: 8 }}>
            <div
              style={{
                padding: 12,
                borderRadius: 8,
                backgroundColor: isDarkMode ? '#1f2937' : '#f8fafc',
                border: `1px solid ${isDarkMode ? '#374151' : '#e2e8f0'}`,
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 14 }}>{memberToCancelWalkIn.name}</div>
              <div style={{ fontSize: 12.5, color: isDarkMode ? '#94a3b8' : '#64748b', marginTop: 2 }}>
                Member ID: {memberToCancelWalkIn.memberId} • Paid: {memberToCancelWalkIn.amount}
              </div>
            </div>

            <div>
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>Refund Amount (₹)</div>
              <InputNumber
                min={0}
                max={Number(memberToCancelWalkIn.rawAmount || 0) || undefined}
                value={walkInCancelRefund}
                onChange={(val) => setWalkInCancelRefund(val ?? 0)}
                style={{ width: '100%' }}
              />
            </div>

            <div>
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>Cancellation Reason</div>
              <Input.TextArea
                rows={3}
                value={walkInCancelReason}
                onChange={(e) => setWalkInCancelReason(e.target.value)}
                placeholder="Enter reason for cancellation"
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
              <Button
                disabled={isSubmittingWalkInCancel}
                onClick={() => {
                  setWalkInCancelModalOpen(false);
                  setMemberToCancelWalkIn(null);
                }}
              >
                Keep Membership
              </Button>
              <Button
                danger
                type="primary"
                loading={isSubmittingWalkInCancel}
                onClick={() => void handleConfirmWalkInCancel()}
              >
                Confirm Cancel
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* EXTEND MEMBERSHIP MODAL */}
      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 'var(--radius-base)',
                backgroundColor: 'var(--color-primary-bg)',
                color: 'var(--color-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 16,
              }}
            >
              <CalendarOutlined />
            </div>
            <span>Extend Membership Subscription</span>
          </div>
        }
        open={isExtendModalOpen}
        onCancel={() => {
          setIsExtendModalOpen(false);
          extendForm.resetFields();
        }}
        footer={null}
        destroyOnClose
      >
        {selectedMember && (() => {
          const isWalkIn = selectedMember.source === 'WALK_IN' || selectedMember.isWalkIn;
          const watchedPlanKey = watchedExtendPlanKey || activePlans[0]?.key;
          const watchedTrainerId = watchedExtendTrainerId || 'none';
          const previewPlan = activePlans.find((p) => p.key === watchedPlanKey) || activePlans[0];
          const now = new Date();
          const curEnd = selectedMember.rawEndDate ? new Date(selectedMember.rawEndDate) : now;
          const baseDate = curEnd > now ? curEnd : now;
          const previewNewEnd = new Date(baseDate.getTime() + (previewPlan?.durationDays || 30) * 24 * 60 * 60 * 1000);

          const syncAmount = (nextPlanKey, nextTrainerId) => {
            const pObj = activePlans.find((p) => p.key === nextPlanKey) || activePlans[0];
            const tObj = nextTrainerId && nextTrainerId !== 'none'
              ? gymTrainers.find((t) => String(t._id || t.id) === String(nextTrainerId))
              : null;
            const fee = tObj ? getTrainerFeeForTier(tObj, pObj?.tier || 'Monthly') : 0;
            extendForm.setFieldValue('amount', String((Number(pObj?.price || 0) || 0) + fee));
          };

          return (
            <Form form={extendForm} layout="vertical" onFinish={handleExtendSubmit} style={{ marginTop: 16 }}>
              <div style={{ marginBottom: 14, padding: '12px 16px', backgroundColor: isDarkMode ? '#141414' : '#f8fafc', borderRadius: 'var(--radius-base)', border: `1px solid ${isDarkMode ? '#27272a' : '#e2e8f0'}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontWeight: 700, fontSize: 15, color: isDarkMode ? '#ffffff' : '#0f172a' }}>{selectedMember.name}</div>
                  <Tag color={isWalkIn ? 'cyan' : 'blue'} style={{ margin: 0, fontWeight: 600 }}>
                    {isWalkIn ? 'Walk-in POS' : 'Online App'}
                  </Tag>
                </div>
                <div style={{ fontSize: 12, color: isDarkMode ? '#888888' : '#64748b', marginTop: 3 }}>
                  {selectedMember.memberId} • Current Plan: {selectedMember.plan} • Current Expiry: {selectedMember.expiryDate || '—'}
                </div>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#16a34a', marginTop: 6 }}>
                  New Stacked Expiry: {previewNewEnd.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })} (+{previewPlan?.durationDays || 30} days)
                </div>
              </div>

              {!isWalkIn && (
                <div style={{ marginBottom: 14, padding: '10px 14px', borderRadius: 'var(--radius-base)', backgroundColor: isDarkMode ? 'rgba(37, 99, 235, 0.12)' : '#eff6ff', border: `1px solid ${isDarkMode ? 'rgba(59, 130, 246, 0.35)' : '#bfdbfe'}`, fontSize: 12.5, color: isDarkMode ? '#93c5fd' : '#1e40af' }}>
                  Desk Extension: Extends immediately and converts this membership to Walk-in POS.
                </div>
              )}

              <Form.Item label="Select Extension Plan" name="planKey" rules={[{ required: true }]}>
                <Select
                  style={{ height: 42 }}
                  onChange={(val) => syncAmount(val, watchedTrainerId)}
                >
                  {activePlans.map((p) => (
                    <Option key={p.key} value={p.key}>
                      {p.name} ({p.durationDays} Days) - ₹{Number(p.price || 0).toLocaleString('en-IN')}
                    </Option>
                  ))}
                </Select>
              </Form.Item>

              <Form.Item label="Personal Trainer (Optional Add-on)" name="trainerId">
                <Select
                  style={{ height: 42 }}
                  onChange={(val) => syncAmount(watchedPlanKey, val)}
                >
                  <Option value="none">No Personal Trainer (General Gym Access)</Option>
                  {gymTrainers.map((tr) => {
                    const fee = getTrainerFeeForTier(tr, previewPlan?.tier || 'Monthly');
                    return (
                      <Option key={tr._id || tr.id} value={tr._id || tr.id}>
                        {tr.name} {tr.specialty ? `(${tr.specialty})` : ''} {fee > 0 ? `+₹${fee.toLocaleString('en-IN')}` : ''}
                      </Option>
                    );
                  })}
                </Select>
              </Form.Item>

              <Row gutter={16}>
                <Col xs={24} sm={12}>
                  <Form.Item label="Payment Method" name="paymentType" rules={[{ required: true }]}>
                    <Select style={{ height: 42 }}>
                      <Option value="Cash">Cash at Frontdesk</Option>
                      <Option value="UPI">UPI / QR</Option>
                      <Option value="Card">Card / POS</Option>
                      <Option value="Online">Online Payment</Option>
                    </Select>
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item label="Renewal Amount (₹)" name="amount" rules={[{ required: true }]}>
                    <Input prefix="₹" type="number" style={{ height: 42, borderRadius: 'var(--radius-base)' }} />
                  </Form.Item>
                </Col>
              </Row>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
                <Button onClick={() => setIsExtendModalOpen(false)} style={{ borderRadius: 'var(--radius-base)', height: 40 }}>
                  Cancel
                </Button>
                <Button
                  type="primary"
                  htmlType="submit"
                  icon={<CalendarOutlined />}
                  style={{
                    backgroundColor: 'var(--color-primary)',
                    borderColor: 'var(--color-primary)',
                    borderRadius: 'var(--radius-base)',
                    fontWeight: 600,
                    height: 40,
                  }}
                >
                  Confirm Extension
                </Button>
              </div>
            </Form>
          );
        })()}
      </Modal>

      {/* ADD NEW MEMBER MODAL (PIXEL-PERFECT FROM USER REFERENCE) */}
      <Modal
        title={
          <div style={{ fontSize: 18, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
            Add New Member
          </div>
        }
        open={isAddModalOpen}
        onCancel={() => {
          setIsAddModalOpen(false);
          form.resetFields();
          setAddMemberPhoto(null);
          setSelectedPlanKey(activePlans[0]?.key || 'monthly');
          setSelectedPaymentType('Online');
          setSelectedTrainerId('none');
          setMembershipStartDate(null);
        }}
        footer={null}
        width={980}
        centered
        destroyOnClose
        styles={{ body: { padding: '8px 4px 12px 4px' } }}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleAddMemberSubmit}
          initialValues={{
            countryCode: '+91',
            plan: activePlans[0]?.key || 'monthly',
            paymentType: 'Online',
          }}
          style={{ marginTop: 12 }}
        >
          <Row gutter={24} align="top">
            {/* LEFT COLUMN: Member Profile & Plan */}
            <Col xs={24} lg={12}>
              {/* Member Photo + Customer Details */}
              <Row gutter={14} align="top" style={{ marginBottom: 14 }}>
                <Col xs={24} sm={8}>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: isDarkMode ? '#cccccc' : '#334155', marginBottom: 6 }}>
                    Member Photo
                  </div>
                  <div
                    onClick={() => {
                      const input = document.createElement('input');
                      input.type = 'file';
                      input.accept = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';
                      input.onchange = (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
                        if (!allowed.includes(file.type.toLowerCase()) || file.name.toLowerCase().endsWith('.pdf')) {
                          message.error('Only JPG, PNG, or WEBP images are supported (PDF is not allowed).');
                          return;
                        }
                        if (file.size > 2 * 1024 * 1024) {
                          message.error('Image size must be 2 MB or smaller.');
                          return;
                        }
                        const reader = new FileReader();
                        reader.onload = (re) => setAddMemberPhoto(re.target?.result);
                        reader.readAsDataURL(file);
                        message.success('Photo uploaded');
                      };
                      input.click();
                    }}
                    style={{
                      height: 132,
                      borderRadius: 'var(--radius-base)',
                      border: `2px dashed ${addMemberPhoto ? 'var(--color-primary)' : isDarkMode ? '#333333' : '#d0d7de'}`,
                      backgroundColor: isDarkMode ? '#141414' : '#fafafa',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      padding: 8,
                      textAlign: 'center',
                      transition: 'all 0.2s ease',
                      overflow: 'hidden',
                      position: 'relative',
                    }}
                  >
                    {addMemberPhoto ? (
                      <img
                        src={addMemberPhoto}
                        alt="Member Preview"
                        style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 6 }}
                      />
                    ) : (
                      <>
                        <CameraOutlined style={{ fontSize: 24, color: 'var(--color-primary)', marginBottom: 6 }} />
                        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-primary)' }}>
                          Upload Photo
                        </div>
                        <div style={{ fontSize: 10, color: isDarkMode ? '#888888' : '#64748b', marginTop: 2 }}>
                          JPG, PNG, WEBP (2MB)
                        </div>
                      </>
                    )}
                  </div>
                </Col>

                <Col xs={24} sm={16}>
                  <Form.Item
                    label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Customer Name</span>}
                    name="name"
                    rules={[{ required: true, message: 'Please enter customer name' }]}
                    style={{ marginBottom: 10 }}
                  >
                    <Input
                      placeholder="Enter customer name"
                      style={{ height: 40, borderRadius: 'var(--radius-base)' }}
                    />
                  </Form.Item>

                  <div style={{ fontSize: 12.5, fontWeight: 600, color: isDarkMode ? '#cccccc' : '#334155', marginBottom: 6 }}>
                    Phone Number <span style={{ color: '#ef4444' }}>*</span>
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                    <Form.Item name="countryCode" initialValue="+91" noStyle>
                      <Select style={{ width: 80, height: 40 }} dropdownMatchSelectWidth={false}>
                        <Option value="+91">+91</Option>
                        <Option value="+1">+1</Option>
                        <Option value="+44">+44</Option>
                        <Option value="+971">+971</Option>
                      </Select>
                    </Form.Item>
                    <Form.Item
                      name="phone"
                      rules={[
                        { required: true, message: 'Please enter phone number' },
                        { pattern: /^[6-9]\d{9}$/, message: 'Enter valid 10-digit mobile' },
                      ]}
                      noStyle
                    >
                      <Input
                        maxLength={10}
                        placeholder="9876543210"
                        style={{ flex: 1, height: 40, borderRadius: 'var(--radius-base)' }}
                      />
                    </Form.Item>
                  </div>

                  <Form.Item
                    label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Email Address (Optional)</span>}
                    name="email"
                    rules={[{ type: 'email', message: 'Enter a valid email address' }]}
                    style={{ marginBottom: 0 }}
                  >
                    <Input
                      placeholder="customer@example.com"
                      style={{ height: 40, borderRadius: 'var(--radius-base)' }}
                    />
                  </Form.Item>
                </Col>
              </Row>

              {/* Membership Plan */}
              <div style={{ marginBottom: 12 }}>
                <Form.Item
                  label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Membership Plan</span>}
                  name="plan"
                  initialValue={activePlans[0]?.key || 'monthly'}
                  rules={[{ required: true }]}
                  style={{ marginBottom: 8 }}
                >
                  <Select
                    value={selectedPlanKey}
                    onChange={(val) => setSelectedPlanKey(val)}
                    style={{ width: '100%', height: 40 }}
                  >
                    {activePlans.map((p) => (
                      <Option key={p.key} value={p.key}>
                        {p.label || `${p.name} (${p.durationDays} Days)`}
                      </Option>
                    ))}
                  </Select>
                </Form.Item>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-base)',
                    backgroundColor: isDarkMode ? '#141414' : '#f8fafc',
                    border: `1px solid ${isDarkMode ? '#262626' : '#e2e8f0'}`,
                    color: isDarkMode ? '#cbd5e1' : '#475569',
                    fontSize: 11.5,
                  }}
                >
                  <InfoCircleOutlined style={{ color: 'var(--color-primary)', fontSize: 13, marginRight: 8 }} />
                  <span>
                    {Array.isArray(selectedPlanObj?.features) && selectedPlanObj.features.length > 0
                      ? selectedPlanObj.features
                          .map((f) => String(f || '').replace(/^[•\-*\s]+/, '').trim())
                          .filter(Boolean)
                          .join('  •  ')
                      : 'Unlimited gym access  •  All gym facilities  •  Floor guidance'}
                  </span>
                </div>
              </div>

              {/* Start Date & Plan Duration */}
              <Row gutter={12}>
                <Col xs={24} sm={12}>
                  <Form.Item
                    label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Membership Start Date</span>}
                    name="startDate"
                    style={{ marginBottom: 0 }}
                  >
                    <DatePicker
                      format="DD-MM-YYYY"
                      disabledDate={(current) => current && current.valueOf() < new Date().setHours(0, 0, 0, 0)}
                      style={{ width: '100%', height: 40, borderRadius: 'var(--radius-base)' }}
                      placeholder="DD-MM-YYYY"
                      onChange={(d) => setMembershipStartDate(d)}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <div style={{ marginBottom: 6, fontSize: 12.5, fontWeight: 600, color: isDarkMode ? '#cccccc' : '#334155' }}>
                    Plan Duration
                  </div>
                  <div
                    style={{
                      height: 40,
                      padding: '0 12px',
                      borderRadius: 'var(--radius-base)',
                      backgroundColor: isDarkMode ? '#1e1e1e' : '#f8fafc',
                      border: `1px solid ${isDarkMode ? '#333333' : '#e2e8f0'}`,
                      display: 'flex',
                      alignItems: 'center',
                      fontSize: 12.5,
                      fontWeight: 600,
                      color: isDarkMode ? '#ffffff' : '#0f172a',
                    }}
                  >
                    <CalendarOutlined style={{ marginRight: 8, color: 'var(--color-primary)' }} />
                    <span>{selectedPlanObj?.durationDays || 30} Days ({selectedPlanObj?.name || 'Monthly'})</span>
                  </div>
                </Col>
              </Row>
            </Col>

            {/* RIGHT COLUMN: Trainer, Validity & Payment */}
            <Col xs={24} lg={12}>
              {/* Personal Trainer Selector */}
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: isDarkMode ? '#cccccc' : '#334155', marginBottom: 6 }}>
                  Personal Trainer (Optional Add-on)
                </div>
                <Select
                  value={selectedTrainerId}
                  onChange={(val) => setSelectedTrainerId(val)}
                  style={{ width: '100%', height: 40 }}
                >
                  <Option value="none">No Personal Trainer (General Gym Access)</Option>
                  {availableTrainersForPlan.map((tr) => (
                    <Option key={tr._id || tr.id || tr.employeeId} value={tr._id || tr.id || tr.employeeId}>
                      <UserOutlined style={{ marginRight: 6, color: 'var(--color-primary)' }} />
                      {tr.name} ({tr.specialty || tr.role || 'Certified Trainer'}) — +₹{getTrainerFeeForTier(tr, selectedPlanObj?.tier).toLocaleString('en-IN')}
                    </Option>
                  ))}
                </Select>
                <div style={{ fontSize: 11, color: availableTrainersForPlan.length === 0 ? '#d97706' : isDarkMode ? '#888888' : '#64748b', marginTop: 4 }}>
                  {availableTrainersForPlan.length === 0
                    ? 'No personal trainers have configured pricing for this plan tier.'
                    : 'Assign a certified trainer dedicated to workout regimes and diet plans.'}
                </div>
              </div>

              {/* Start & End Summary Banner */}
              <div
                style={{
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-base)',
                  backgroundColor: isDarkMode ? 'rgba(0, 56, 130, 0.15)' : '#edf4fe',
                  border: `1px solid ${isDarkMode ? 'rgba(0, 56, 130, 0.3)' : '#bfdbfe'}`,
                  marginBottom: 14,
                  fontSize: 12,
                }}
              >
                <div style={{ fontWeight: 700, color: isDarkMode ? '#93c5fd' : '#003882' }}>
                  Membership will start on {membershipStartDate ? membershipStartDate.format('DD MMM YYYY') : new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                </div>
                <div style={{ fontSize: 11, color: isDarkMode ? '#888888' : '#64748b', marginTop: 3 }}>
                  Valid until {calculatedEndDateFormatted} ({selectedPlanObj?.durationDays || 30} Days Total Access)
                </div>
              </div>

              {/* Amount to Pay Box */}
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: isDarkMode ? '#cccccc' : '#334155', marginBottom: 6 }}>
                  Amount to Pay
                </div>
                <div
                  style={{
                    height: 50,
                    padding: '0 14px',
                    borderRadius: 'var(--radius-base)',
                    backgroundColor: isDarkMode ? '#141414' : '#ffffff',
                    border: `1px solid ${isDarkMode ? '#262626' : '#e2e8f0'}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                    <span style={{ fontSize: 20, fontWeight: 800, color: isDarkMode ? '#ffffff' : '#003882' }}>
                      ₹{membershipTotalAmount.toLocaleString('en-IN')}
                    </span>
                    {activeSelectedTrainer && (
                      <span style={{ fontSize: 11.5, color: isDarkMode ? '#888888' : '#64748b' }}>
                        (Base: ₹{(selectedPlanObj?.price || 0).toLocaleString('en-IN')} + Trainer: ₹{trainerFee.toLocaleString('en-IN')})
                      </span>
                    )}
                  </div>
                  <Tag
                    style={{
                      backgroundColor: isDarkMode ? 'rgba(0, 191, 98, 0.15)' : '#eaf8ef',
                      color: '#00bf62',
                      border: 'none',
                      borderRadius: 'var(--radius-base)',
                      fontWeight: 600,
                      fontSize: 11,
                      padding: '2px 10px',
                      margin: 0,
                    }}
                  >
                    Amount auto-filled
                  </Tag>
                </div>
              </div>

              {/* Payment Type Grid Cards */}
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: isDarkMode ? '#cccccc' : '#334155', marginBottom: 8 }}>
                  Payment Type <span style={{ color: '#ef4444' }}>*</span>
                </div>
                <Row gutter={[10, 10]}>
                  {[
                    { key: 'Online', label: 'Online', icon: <CreditCardOutlined /> },
                    { key: 'GPay', label: 'GPay', icon: <MobileOutlined /> },
                    { key: 'Cash', label: 'Cash', icon: <DollarCircleOutlined /> },
                    { key: 'COD', label: 'COD', icon: <BarcodeOutlined /> },
                  ].map((p) => {
                    const isSelected = selectedPaymentType === p.key;
                    return (
                      <Col xs={12} sm={6} key={p.key}>
                        <div
                          onClick={() => setSelectedPaymentType(p.key)}
                          style={{
                            height: 42,
                            padding: '0 8px',
                            borderRadius: 'var(--radius-base)',
                            border: `1.5px solid ${isSelected ? 'var(--color-primary)' : isDarkMode ? '#262626' : '#e2e8f0'}`,
                            backgroundColor: isSelected
                              ? isDarkMode
                                ? 'rgba(0, 56, 130, 0.25)'
                                : '#edf4fe'
                              : isDarkMode
                              ? '#141414'
                              : '#ffffff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 6,
                            cursor: 'pointer',
                            transition: 'all 0.2s ease',
                          }}
                    >
                      <span style={{ fontSize: 14, color: isSelected ? 'var(--color-primary)' : isDarkMode ? '#888888' : '#64748b' }}>
                        {p.icon}
                      </span>
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          color: isSelected ? (isDarkMode ? '#ffffff' : '#003882') : isDarkMode ? '#cccccc' : '#334155',
                        }}
                      >
                        {p.label}
                      </span>
                      {isSelected && (
                        <CheckCircleFilled style={{ color: 'var(--color-primary)', fontSize: 13 }} />
                      )}
                    </div>
                  </Col>
                );
              })}
                </Row>
              </div>
            </Col>
          </Row>

          {/* Modal Footer Actions */}
          <div style={{ display: 'flex', gap: 12, marginTop: 16 }}>
            <Button
              onClick={() => {
                setIsAddModalOpen(false);
                form.resetFields();
                setAddMemberPhoto(null);
              }}
              style={{
                flex: 1,
                height: 44,
                borderRadius: 'var(--radius-base)',
                fontWeight: 600,
                fontSize: 14,
                borderColor: isDarkMode ? '#333333' : '#d0d7de',
                color: isDarkMode ? '#ffffff' : '#0f172a',
                backgroundColor: isDarkMode ? '#141414' : '#ffffff',
              }}
            >
              Cancel
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              icon={<SaveOutlined style={{ fontSize: 15 }} />}
              style={{
                flex: 1.3,
                height: 44,
                borderRadius: 'var(--radius-base)',
                fontWeight: 600,
                fontSize: 14,
                backgroundColor: 'var(--color-primary)',
                borderColor: 'var(--color-primary)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              Add Member
            </Button>
          </div>
        </Form>
      </Modal>

      {/* CUSTOM DATE RANGE MODAL */}
      <Modal
        title="Select Custom Date Range"
        open={isDateRangeModalOpen}
        onCancel={() => {
          setIsDateRangeModalOpen(false);
          setTempDateRange(null);
        }}
        onOk={() => {
          if (tempDateRange && tempDateRange.length === 2 && tempDateRange[0] && tempDateRange[1]) {
            const start = tempDateRange[0].format('DD MMM YYYY');
            const end = tempDateRange[1].format('DD MMM YYYY');
            setSelectedDateRange(`${start} - ${end}`);
            setDateBounds({
              startDate: tempDateRange[0].format('YYYY-MM-DD'),
              endDate: tempDateRange[1].format('YYYY-MM-DD'),
            });
            setCurrentPage(1);
            setIsDateRangeModalOpen(false);
            message.success(`Date filter set: ${start} - ${end}`);
          } else {
            message.warning('Please pick both start and end dates');
          }
        }}
        okText="Apply Filter"
        cancelText="Cancel"
        destroyOnClose
      >
        <div style={{ padding: '16px 0' }}>
          <Paragraph style={{ color: isDarkMode ? '#888888' : '#64748b', fontSize: 13, marginBottom: 16 }}>
            Pick start date and end date to filter member subscriptions:
          </Paragraph>
          <DatePicker.RangePicker
            style={{ width: '100%', height: 42 }}
            disabledDate={(current) => current && current.isAfter(new Date(), 'day')}
            onChange={(dates) => setTempDateRange(dates)}
          />
        </div>
      </Modal>

      {/* MEMBER ADDED SUCCESSFULLY MODAL (WITH CANVAS CONFETTI POPPER) */}
      <Modal
        open={isSuccessModalOpen}
        onCancel={() => setIsSuccessModalOpen(false)}
        footer={null}
        width={460}
        centered
        destroyOnClose
        styles={{ body: { padding: '24px 20px 16px 20px' } }}
      >
        {addedMemberData && (
          <div>
            {/* Header: Success Icon Badge & Confetti Graphic Background */}
            <div style={{ textAlign: 'center', marginBottom: 20, position: 'relative' }}>
              <div
                style={{
                  width: 68,
                  height: 68,
                  borderRadius: '50%',
                  backgroundColor: isDarkMode ? 'rgba(0, 191, 98, 0.15)' : '#eaf8ef',
                  border: `2px solid ${isDarkMode ? 'rgba(0, 191, 98, 0.3)' : '#b7eb8f'}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 16px auto',
                  fontSize: 30,
                  color: '#00bf62',
                  boxShadow: '0 4px 16px rgba(0, 191, 98, 0.25)',
                }}
              >
                <CheckOutlined style={{ strokeWidth: 2.5 }} />
              </div>

              <div
                style={{
                  fontSize: 20,
                  fontWeight: 800,
                  color: isDarkMode ? '#ffffff' : '#0f172a',
                  fontFamily: 'var(--font-display)',
                }}
              >
                Member Added Successfully!
              </div>
              <div
                style={{
                  fontSize: 13,
                  color: isDarkMode ? '#888888' : '#64748b',
                  marginTop: 4,
                }}
              >
                The membership has been created and payment recorded.
              </div>
            </div>

            {/* Key-Value Details Rows */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
                padding: '16px 0',
                borderTop: `1px solid ${isDarkMode ? '#1e1e1e' : '#f1f5f9'}`,
                borderBottom: `1px solid ${isDarkMode ? '#1e1e1e' : '#f1f5f9'}`,
                marginBottom: 16,
              }}
            >
              {/* Row 1: Member Name */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: isDarkMode ? '#cccccc' : '#475569', fontSize: 13.5, fontWeight: 500, flexShrink: 0 }}>
                  <UserOutlined style={{ color: isDarkMode ? '#888888' : '#64748b' }} />
                  <span>Member Name</span>
                </div>
                <div
                  title={addedMemberData.name}
                  style={{
                    fontSize: 14,
                    fontWeight: 700,
                    color: '#722ed1',
                    minWidth: 0,
                    maxWidth: '60%',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    textAlign: 'right',
                  }}
                >
                  {addedMemberData.name}
                </div>
              </div>

              {/* Row 2: Phone Number */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: isDarkMode ? '#cccccc' : '#475569', fontSize: 13.5, fontWeight: 500 }}>
                  <PhoneOutlined style={{ color: isDarkMode ? '#888888' : '#64748b' }} />
                  <span>Phone Number</span>
                </div>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                  {addedMemberData.phone}
                </div>
              </div>

              {/* Row 3: Member ID */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: isDarkMode ? '#cccccc' : '#475569', fontSize: 13.5, fontWeight: 500 }}>
                  <IdcardOutlined style={{ color: isDarkMode ? '#888888' : '#64748b' }} />
                  <span>Member ID</span>
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#722ed1' }}>
                  {addedMemberData.memberId}
                </div>
              </div>

              {/* Row 4: Start Date */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: isDarkMode ? '#cccccc' : '#475569', fontSize: 13.5, fontWeight: 500 }}>
                  <CalendarOutlined style={{ color: isDarkMode ? '#888888' : '#64748b' }} />
                  <span>Start Date</span>
                </div>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                  {addedMemberData.startDate}
                </div>
              </div>

              {/* Row 5: End Date */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: isDarkMode ? '#cccccc' : '#475569', fontSize: 13.5, fontWeight: 500 }}>
                  <CalendarOutlined style={{ color: isDarkMode ? '#888888' : '#64748b' }} />
                  <span>End Date</span>
                </div>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                  {addedMemberData.expiryDate}
                </div>
              </div>

              {/* Row 6: Membership Type */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: isDarkMode ? '#cccccc' : '#475569', fontSize: 13.5, fontWeight: 500 }}>
                  <CrownOutlined style={{ color: isDarkMode ? '#888888' : '#64748b' }} />
                  <span>Membership Type</span>
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#722ed1' }}>
                  {addedMemberData.plan}
                </div>
              </div>

              {/* Row 7: Amount Paid */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: isDarkMode ? '#cccccc' : '#475569', fontSize: 13.5, fontWeight: 500 }}>
                  <DollarCircleOutlined style={{ color: isDarkMode ? '#888888' : '#64748b' }} />
                  <span>Amount Paid</span>
                </div>
                <div style={{ fontSize: 15, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                  {addedMemberData.amount}
                </div>
              </div>

              {/* Row 8: Payment Type */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: isDarkMode ? '#cccccc' : '#475569', fontSize: 13.5, fontWeight: 500 }}>
                  <CreditCardOutlined style={{ color: isDarkMode ? '#888888' : '#64748b' }} />
                  <span>Payment Type</span>
                </div>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                  {addedMemberData.paymentType}
                </div>
              </div>
            </div>

            {/* Notice Box */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '12px 14px',
                borderRadius: 'var(--radius-base)',
                backgroundColor: isDarkMode ? 'rgba(114, 46, 209, 0.12)' : '#f3effe',
                marginBottom: 20,
              }}
            >
              <InfoCircleOutlined style={{ color: '#722ed1', fontSize: 16, flexShrink: 0 }} />
              <div style={{ fontSize: 12.5, color: isDarkMode ? '#d3adf7' : '#531dab', lineHeight: 1.4 }}>
                An invoice has been generated for this membership.
              </div>
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'flex', gap: 12 }}>
              <Button
                icon={<DownloadOutlined />}
                onClick={() => message.success(`Invoice for ${addedMemberData.memberId} downloaded!`)}
                style={{
                  flex: 1,
                  height: 44,
                  borderRadius: 'var(--radius-base)',
                  fontWeight: 600,
                  fontSize: 14,
                  borderColor: isDarkMode ? '#333333' : '#d0d7de',
                  color: isDarkMode ? '#ffffff' : '#0f172a',
                  backgroundColor: isDarkMode ? '#141414' : '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                Download Invoice
              </Button>
              <Button
                type="primary"
                onClick={() => setIsSuccessModalOpen(false)}
                style={{
                  flex: 1.2,
                  height: 44,
                  borderRadius: 'var(--radius-base)',
                  fontWeight: 600,
                  fontSize: 14,
                  backgroundColor: 'var(--color-primary)',
                  borderColor: 'var(--color-primary)',
                  color: '#ffffff',
                }}
              >
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Quote Refund to Member Modal (with strict max refund validation) */}
      <Modal
        open={Boolean(quoteModalReq)}
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <SendOutlined style={{ color: 'var(--color-primary)' }} />
            <span>Quote Refund to Member</span>
          </div>
        }
        onCancel={() => {
          if (isSubmittingQuote) return;
          setQuoteModalReq(null);
          setQuoteAmountInput('');
          setQuoteError('');
        }}
        onOk={handleSubmitQuoteModal}
        okText="Send Quote"
        cancelText="Cancel"
        confirmLoading={isSubmittingQuote}
        okButtonProps={{ disabled: Boolean(quoteError) || quoteAmountInput.trim() === '' }}
        centered
        destroyOnClose
      >
        {quoteModalReq && (
          <div style={{ paddingTop: 4 }}>
            <p style={{ margin: '0 0 10px 0', fontSize: 13.5 }}>
              Quote the refund for <strong>{quoteModalReq.memberName}</strong> ({quoteModalReq.requestId}).
            </p>
            <Input
              type="number"
              addonBefore="₹"
              value={quoteAmountInput}
              min={0}
              max={Number(quoteModalReq.maximumRefundAmount || 0)}
              status={quoteError ? 'error' : ''}
              onChange={(event) => {
                const val = event.target.value;
                setQuoteAmountInput(val);
                setQuoteError(validateQuoteAmount(val, Number(quoteModalReq.maximumRefundAmount || 0)));
              }}
              placeholder="Enter refund amount"
            />
            {quoteError ? (
              <div style={{ color: '#ef4444', fontSize: 12, fontWeight: 500, marginTop: 6 }}>
                {quoteError}
              </div>
            ) : (
              <div style={{ color: isDarkMode ? '#94a3b8' : '#64748b', fontSize: 12, marginTop: 6 }}>
                Max refundable amount: ₹{Number(quoteModalReq.maximumRefundAmount || 0).toLocaleString('en-IN')}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};

export default MembersManagement;
