import React, { useState, useEffect, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  validateName,
  validateMobile,
  validateEmail,
  checkPassword,
  validatePositiveNumber,
} from '../../utils/formValidation';
import StringTimePicker, { parseTimeStringToMinutes } from '../../components/StringTimePicker';
import {
  Card,
  Table,
  Tag,
  Button,
  Row,
  Col,
  Input,
  InputNumber,
  Tabs,
  Select,
  Typography,
  Avatar,
  Dropdown,
  Modal,
  Form,
  DatePicker,
  TimePicker,
  Checkbox,
  Pagination,
  message,
  Space,
  Spin,
  Alert,
  Switch,
  Progress,
  Popconfirm,
} from 'antd';
import {
  DollarOutlined,
  PlusOutlined,
  SearchOutlined,
  FilterOutlined,
  ReloadOutlined,
  CalendarOutlined,
  TeamOutlined,
  UserOutlined,
  UserAddOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  MoreOutlined,
  EyeOutlined,
  EditOutlined,
  PhoneOutlined,
  MailOutlined,
  IdcardOutlined,
  CrownOutlined,
  CameraOutlined,
  UploadOutlined,
  DeleteOutlined,
  PoweroffOutlined,
  SaveOutlined,
  ArrowRightOutlined,
  ArrowLeftOutlined,
  StarFilled,
  CheckOutlined,
  FilePdfOutlined,
  FileImageOutlined,
  CheckCircleFilled,
  DownOutlined,
  UsergroupAddOutlined,
  ShopOutlined,
  InfoCircleOutlined,
  PaperClipOutlined,
  LockOutlined,
  DownloadOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';
import confetti from 'canvas-confetti';
import { useTheme } from '../../theme/ThemeContext';
import { apiClient } from '../../services/apiClient';
import { useDebounce } from '../../hooks/useDebounce';
import { getDidYouMeanSuggestion } from '../../utils/fuzzySearchEngine';

const { Title, Text, Paragraph } = Typography;
const { Option } = Select;
const { TextArea } = Input;

const getGymInitials = (name) => {
  if (!name) return 'E';
  return name
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
};

export const INITIAL_EMPLOYEES = [];

export const hasValidProfilePic = (avatar) => {
  if (!avatar || typeof avatar !== 'string') return false;
  const trimmed = avatar.trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return false;
  if (trimmed.includes('dicebear.com')) return false;
  return true;
};

/**
 * Automatically determine system access type from role (Automatic RBAC)
 * Manager -> Admin
 * Trainer / Head Trainer / Front Desk / Support / Physio / Nutritionist -> Employee
 * Housekeeping / Maintenance / Security -> None
 */
export const computeAccessTypeFromRole = (role) => {
  if (!role) return 'Employee';
  const norm = String(role).trim().toLowerCase();
  if (norm.includes('front desk') || norm.includes('reception')) return 'Employee';
  if (norm.includes('manager')) return 'Admin';
  if (
    norm.includes('trainer') ||
    norm.includes('support') ||
    norm.includes('physio') ||
    norm.includes('nutrition')
  ) {
    return 'Employee';
  }
  return 'None';
};

export const formatAmountWithCommas = (val) => {
  if (val === undefined || val === null || val === '') return '';
  const str = String(val).replace(/,/g, '');
  const [intPart, decimalPart] = str.split('.');
  const parsed = Number(intPart);
  const formattedInt = Number.isNaN(parsed) ? intPart : parsed.toLocaleString('en-IN');
  return decimalPart !== undefined ? `${formattedInt}.${decimalPart}` : formattedInt;
};

export const parseAmountWithoutCommas = (val) => (val ? String(val).replace(/[^0-9.]/g, '') : '');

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

    confetti({
      particleCount: 75,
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
 * Reusable Employee Management Component
 */
export const EmployeeManagement = ({
  initialData = INITIAL_EMPLOYEES,
  onAddEmployee,
}) => {
  const { isDarkMode } = useTheme();
  const { user } = useSelector((state) => state.auth);
  const gym = user?.gym || {};
  const gymId = gym._id || gym.id || user?.gymId;
  const gymPartnerId = gym.partnerId || user?.partnerId || (typeof gymId === 'string' && !gymId.match(/^[0-9a-fA-F]{24}$/) ? gymId : '');
  const gymName = gym.name || 'Main Facility';

  const isManager = Boolean(
    user?.isManager ||
    user?.role === 'Manager' ||
    user?.role === 'MANAGER' ||
    String(user?.role || '').toLowerCase() === 'manager'
  );

  const todayFormatted = useMemo(() => {
    return new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }, []);

  const oneYearLaterFormatted = useMemo(() => {
    return new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }, []);

  // Forms
  const [addEmployeeForm] = Form.useForm();
  const [editEmployeeForm] = Form.useForm();
  const [tempStaffForm] = Form.useForm();
  const [attachDocForm] = Form.useForm();

  const addRoleWatch = Form.useWatch('role', addEmployeeForm);
  const editRoleWatch = Form.useWatch('role', editEmployeeForm);
  const addDescWatch = Form.useWatch('description', addEmployeeForm);
  const tempRoleWatch = Form.useWatch('role', tempStaffForm);
  const tempDescWatch = Form.useWatch('description', tempStaffForm);
  const detailDescWatch = Form.useWatch('description', editEmployeeForm);

  const countWords = (text) => (text || '').trim().split(/\s+/).filter(Boolean).length;

  const SHIFT_TIME_OPTIONS = [
    '05:00 AM', '05:30 AM', '06:00 AM', '06:30 AM', '07:00 AM', '07:30 AM',
    '08:00 AM', '08:30 AM', '09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM',
    '11:00 AM', '11:30 AM', '12:00 PM', '12:30 PM', '01:00 PM', '01:30 PM',
    '02:00 PM', '02:30 PM', '03:00 PM', '03:30 PM', '04:00 PM', '04:30 PM',
    '05:00 PM', '05:30 PM', '06:00 PM', '06:30 PM', '07:00 PM', '07:30 PM',
    '08:00 PM', '08:30 PM', '09:00 PM', '09:30 PM', '10:00 PM', '10:30 PM',
  ];
  const isTrainerRole = (role) => {
    if (!role) return false;
    const norm = String(role).trim().toLowerCase();
    if (norm.includes('manager')) return false;
    return (
      norm.includes('trainer') ||
      norm.includes('coach') ||
      norm.includes('instructor') ||
      norm === 'fitness trainer' ||
      norm === 'head trainer'
    );
  };
  const isAddTrainer = isTrainerRole(addRoleWatch || 'Trainer');

  // Data, Pagination & Filters
  const [employeesList, setEmployeesList] = useState([]);
  const [isLoadingEmployees, setIsLoadingEmployees] = useState(true);
  const [isSavingDetails, setIsSavingDetails] = useState(false);
  const [isDeactivating, setIsDeactivating] = useState(false);
  const [isSubmittingAdd, setIsSubmittingAdd] = useState(false);
  const [isSubmittingTemp, setIsSubmittingTemp] = useState(false);
  const [isAttachingDoc, setIsAttachingDoc] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalServerEmployees, setTotalServerEmployees] = useState(0);
  const [employeeSummary, setEmployeeSummary] = useState(null);

  const [namePhoneSearch, setNamePhoneSearch] = useState('');
  const debouncedNamePhoneSearch = useDebounce(namePhoneSearch, 350);
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [attendanceFilter, setAttendanceFilter] = useState('ALL');
  const [selectedDateRange, setSelectedDateRange] = useState(`${todayFormatted} - ${oneYearLaterFormatted}`);
  const [isDifferentDays, setIsDifferentDays] = useState(false);
  const [dayWiseHours, setDayWiseHours] = useState({});

  const didYouMean = useMemo(() => {
    return getDidYouMeanSuggestion(debouncedNamePhoneSearch);
  }, [debouncedNamePhoneSearch]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedNamePhoneSearch, roleFilter, statusFilter]);

  // Fetch live employees from server with pagination & filters
  const loadEmployees = async (page = currentPage, limit = pageSize) => {
    try {
      setIsLoadingEmployees(true);
      const params = {
        page,
        limit,
      };
      if (gymId) params.gymId = gymId;
      if (gymPartnerId) params.gymPartnerId = gymPartnerId;
      if (debouncedNamePhoneSearch?.trim()) params.search = debouncedNamePhoneSearch.trim();
      if (roleFilter && roleFilter !== 'ALL') params.role = roleFilter;
      if (statusFilter && statusFilter !== 'ALL') params.status = statusFilter;

      const response = await apiClient.get('/employees', { params });
      const rawData = response.data?.data;
      const serverEmployees = Array.isArray(rawData) ? rawData : rawData?.employees || [];

      const totalCount = rawData?.total !== undefined ? rawData.total : (rawData?.count || serverEmployees.length);
      setTotalServerEmployees(totalCount);
      if (rawData?.summary) {
        setEmployeeSummary(rawData.summary);
      }

      const normalized = serverEmployees.map((emp, index) => ({
        ...emp,
        key: emp._id || emp.id || emp.key || `emp-srv-${index}`,
        id: emp._id || emp.id || emp.key || `emp-srv-${index}`,
        branch: emp.branch || emp.gymName || gymName,
      }));

      setEmployeesList(normalized);
    } catch (err) {
      console.error('Failed to load employees:', err);
      setEmployeesList([]);
      setTotalServerEmployees(0);
    } finally {
      setIsLoadingEmployees(false);
    }
  };

  useEffect(() => {
    loadEmployees(currentPage, pageSize);
  }, [gymId, gymPartnerId, currentPage, pageSize, debouncedNamePhoneSearch, roleFilter, statusFilter]);

  const currentMonthName = useMemo(() => {
    return new Date().toLocaleDateString('en-GB', { month: 'long' });
  }, []);

  const totalEmployeesCount = totalServerEmployees || employeesList.length;
  const activeEmployeesCount = employeesList.filter((e) => e.status === 'Active').length;
  const onLeaveEmployeesCount = employeesList.filter((e) => e.attendance === 'On Leave' || e.attendance === 'Absent').length;
  const newThisMonthCount = employeesList.filter((e) => {
    const monthShort = new Date().toLocaleDateString('en-GB', { month: 'short' });
    return e.joinDate && e.joinDate.includes(monthShort);
  }).length;

  // Modal States
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addStep, setAddStep] = useState(1);
  const [isTempStaffModalOpen, setIsTempStaffModalOpen] = useState(false);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [editModalTab, setEditModalTab] = useState('basic');
  const [detailModalMode, setDetailModalMode] = useState('edit');
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [isDateRangeModalOpen, setIsDateRangeModalOpen] = useState(false);
  const [isAttachDocModalOpen, setIsAttachDocModalOpen] = useState(false);
  const [targetDocSection, setTargetDocSection] = useState('personal'); // 'personal' | 'employment' | 'trainer'
  const [docFile, setDocFile] = useState(null);
  const [docFileError, setDocFileError] = useState('');
  const [previewDoc, setPreviewDoc] = useState(null);
  const [reviewChangesTarget, setReviewChangesTarget] = useState(null);

  const FIELD_LABELS = {
    name: 'Full Name',
    email: 'Email Address',
    phone: 'Phone Number',
    countryCode: 'Country Code',
    gender: 'Gender',
    role: 'Role / Designation',
    accessType: 'Access Type',
    employmentType: 'Employment Type',
    status: 'Platform Status',
    joinDate: 'Join Date',
    shiftStart: 'Shift Start',
    shiftEnd: 'Shift End',
    workingDays: 'Working Days',
    salary: 'Salary / Pay',
    compensationModel: 'Compensation Model',
    experienceYears: 'Experience (Years)',
    specialty: 'Primary Specialty',
    description: 'About Me / Description',
    aboutMe: 'About Me',
    servicesOffered: 'Services Offered',
    languages: 'Languages',
    certifications: 'Certifications',
    trainerPricing: 'Membership Tier Rates',
    emergencyContactName: 'Emergency Contact Name',
    emergencyContactPhone: 'Emergency Contact Phone',
    emergencyContactRelation: 'Emergency Contact Relation',
    address: 'Address',
    notes: 'Notes',
  };

  const formatDiffValue = (val) => {
    if (val === undefined || val === null || val === '') return '—';
    if (Array.isArray(val)) return val.length > 0 ? val.join(', ') : '—';
    if (typeof val === 'object') {
      return Object.entries(val)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => `${k}: ${v}`)
        .join(', ') || '—';
    }
    return String(val);
  };

  const getPendingEditDiffs = (emp) => {
    if (!emp) return [];
    const history = Array.isArray(emp.auditHistory) ? emp.auditHistory : [];
    const pendingEntry = [...history]
      .reverse()
      .find((h) => h?.changeType === 'EDIT_EMPLOYEE' && h?.approvalStatus === 'Pending Approval' && h?.editedFields);
    if (pendingEntry?.editedFields && typeof pendingEntry.editedFields === 'object') {
      return Object.entries(pendingEntry.editedFields).map(([field, diff]) => ({
        field,
        label: FIELD_LABELS[field] || field.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase()),
        oldValue: formatDiffValue(diff?.oldValue),
        newValue: formatDiffValue(diff?.newValue),
      }));
    }
    if (emp.pendingChanges && typeof emp.pendingChanges === 'object') {
      return Object.entries(emp.pendingChanges).map(([field, newVal]) => ({
        field,
        label: FIELD_LABELS[field] || field.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase()),
        oldValue: formatDiffValue(emp[field]),
        newValue: formatDiffValue(newVal),
      }));
    }
    return [];
  };

  const renderDocIcon = (name = '') => {
    const lower = (name || '').toLowerCase();
    if (lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.webp')) {
      return <FileImageOutlined style={{ color: '#10b981', flexShrink: 0 }} />;
    }
    return <FilePdfOutlined style={{ color: '#ef4444', flexShrink: 0 }} />;
  };

  const handleViewDocument = (doc) => {
    if (!doc) return;
    const url = doc.fileData || doc.url || doc.fileUrl || '';
    const name = doc.fileName || doc.name || doc.docType || doc.certType || 'Document';
    const isPdf = name.toLowerCase().endsWith('.pdf') || (typeof url === 'string' && url.startsWith('data:application/pdf'));

    if (url) {
      setPreviewDoc({
        name,
        docType: doc.docType || doc.certType || 'Document',
        url,
        isPdf,
        noPreview: false,
      });
    } else {
      setPreviewDoc({
        name,
        docType: doc.docType || doc.certType || 'Document',
        url: '',
        isPdf: false,
        noPreview: true,
      });
    }
  };

  // Selected Records & Form Aux States
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [empAttendanceLogs, setEmpAttendanceLogs] = useState([]);
  const [isLoadingEmpAttendance, setIsLoadingEmpAttendance] = useState(false);

  useEffect(() => {
    const empId = selectedEmployee?._id || selectedEmployee?.id;
    if (!isDetailsModalOpen || !empId) {
      setEmpAttendanceLogs([]);
      return;
    }
    setIsLoadingEmpAttendance(true);
    apiClient
      .get(`/attendance/employees/${empId}/history${gymId ? `?gymId=${gymId}` : ''}`)
      .then((res) => {
        if (res.data?.success && Array.isArray(res.data?.data)) {
          setEmpAttendanceLogs(res.data.data);
        }
      })
      .catch(() => setEmpAttendanceLogs([]))
      .finally(() => setIsLoadingEmpAttendance(false));
  }, [isDetailsModalOpen, selectedEmployee, gymId]);
  const [addedEmployeeData, setAddedEmployeeData] = useState(null);
  const [tempDateRange, setTempDateRange] = useState(null);

  // Add Employee Form States
  const [addPhoto, setAddPhoto] = useState(null);
  const [empDocs, setEmpDocs] = useState([]);
  const [personalDocs, setPersonalDocs] = useState([]);
  const [trainerCerts, setTrainerCerts] = useState([]);
  const [addPrevEmployments, setAddPrevEmployments] = useState([
    { id: 1, companyName: '', designation: '', experience: '' },
  ]);
  const [editPrevEmployments, setEditPrevEmployments] = useState([
    { id: 1, companyName: '', designation: '', experience: '' },
  ]);

  // Document Attachment Handlers
  const openAttachDocModal = (section = 'personal') => {
    setTargetDocSection(section);
    setDocFile(null);
    setDocFileError('');
    attachDocForm.resetFields();
    let defaultType = 'Aadhaar Card';
    if (section === 'employment') defaultType = 'Experience Letter';
    if (section === 'trainer') defaultType = 'Personal Trainer Certificate';
    attachDocForm.setFieldsValue({
      docType: defaultType,
      docNum: '',
    });
    setIsAttachDocModalOpen(true);
  };

  const handleAttachDocSubmit = async (values) => {
    if (!docFile) {
      setDocFileError('Please select or upload a document file to attach.');
      message.error('Please upload a document file to attach.');
      return;
    }
    setDocFileError('');
    setIsAttachingDoc(true);
    try {
      let fileData = '';
      try {
        fileData = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = (e) => resolve(e.target?.result || '');
          reader.onerror = () => resolve('');
          reader.readAsDataURL(docFile);
        });
      } catch {
        fileData = '';
      }

      const fileName = docFile.name;
      const addedOn = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

      if (targetDocSection === 'personal') {
        const newDoc = {
          key: `pdoc-${Date.now()}`,
          docType: values.docType,
          docNum: values.docNum || '---',
          fileName: fileName,
          fileData: fileData,
          fileSize: docFile.size,
          addedOn: addedOn,
        };
        setPersonalDocs((prev) => [...prev, newDoc]);
        message.success(`${values.docType} attached successfully!`);
      } else if (targetDocSection === 'employment') {
        const newDoc = {
          key: `edoc-${Date.now()}`,
          docType: values.docType,
          docNum: values.docNum || '---',
          fileName: fileName,
          fileData: fileData,
          fileSize: docFile.size,
          addedOn: addedOn,
        };
        setEmpDocs((prev) => [...prev, newDoc]);
        message.success(`${values.docType} attached to Employment Documents!`);
      } else if (targetDocSection === 'trainer') {
        const newDoc = {
          key: `tcert-${Date.now()}`,
          certType: values.docType,
          certNum: values.docNum || '---',
          fileName: fileName,
          fileData: fileData,
          fileSize: docFile.size,
          addedOn: addedOn,
        };
        setTrainerCerts((prev) => [...prev, newDoc]);
        message.success(`${values.docType} attached to Trainer Certificates!`);
      } else if (targetDocSection === 'edit_emp') {
        const newDoc = {
          key: `editdoc-${Date.now()}`,
          docType: values.docType,
          docNum: values.docNum || '---',
          fileName: fileName,
          fileData: fileData,
          fileSize: docFile.size,
          addedOn: addedOn,
        };
        setEditEmpDocs((prev) => [...prev, newDoc]);
        message.success(`${values.docType} attached to Employee Documents!`);
      }

      setIsAttachDocModalOpen(false);
      setDocFile(null);
      setDocFileError('');
      attachDocForm.resetFields();
    } finally {
      setIsAttachingDoc(false);
    }
  };

  // Temp Staff Form States
  const [tempStaffPhoto, setTempStaffPhoto] = useState(null);
  const [tempEmploymentType, setTempEmploymentType] = useState('Temporary');
  const [workingDays, setWorkingDays] = useState(['Mon', 'Wed', 'Fri', 'Sat']);

  // Employee Details / Full Edit States
  const [detailAccessType, setDetailAccessType] = useState('Employee');
  const [detailRole, setDetailRole] = useState('Trainer');
  const [detailEmpType, setDetailEmpType] = useState('Full-Time');
  const [editPhoto, setEditPhoto] = useState(null);
  const [editEmpDocs, setEditEmpDocs] = useState([]);
  const [editWorkingDays, setEditWorkingDays] = useState(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  const [addWorkingDays, setAddWorkingDays] = useState(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  const [editActiveTab, setEditActiveTab] = useState('personal');
  const [showTrainerShowcaseTab, setShowTrainerShowcaseTab] = useState(true);

  // Filter Logic
  const filteredEmployees = employeesList.filter((item) => {
    const searchLower = (namePhoneSearch || '').toLowerCase();
    const matchSearch =
      !namePhoneSearch ||
      item.name?.toLowerCase().includes(searchLower) ||
      item.phone?.includes(namePhoneSearch) ||
      item.employeeId?.toLowerCase().includes(searchLower);

    const matchRole = roleFilter === 'ALL' || item.role === roleFilter;
    const matchStatus =
      statusFilter === 'ALL' ||
      item.status === statusFilter ||
      item.approvalStatus === statusFilter;
    return matchSearch && matchRole && matchStatus;
  });

  const clearFilters = () => {
    setNamePhoneSearch('');
    setRoleFilter('ALL');
    setStatusFilter('ALL');
    message.info('Filters cleared');
  };

  const handleOpenDetails = (record, mode = 'edit') => {
    setDetailModalMode(mode);
    setSelectedEmployee(record);
    const empRole = record.role || 'Trainer';
    const isTrainer = isTrainerRole(empRole);
    setDetailAccessType(record.accessType || computeAccessTypeFromRole(empRole));
    setDetailRole(empRole);
    setDetailEmpType(record.type || 'Full-Time');
    setShowTrainerShowcaseTab(isTrainer);
    setEditPhoto(record.avatar || null);
    setEditEmpDocs(Array.isArray(record.documents) ? record.documents : []);
    setEditWorkingDays(
      Array.isArray(record.schedule?.workingDays) && record.schedule.workingDays.length > 0
        ? record.schedule.workingDays
        : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    );
    setEditActiveTab('personal');

    if (Array.isArray(record.previousEmployments) && record.previousEmployments.length > 0) {
      setEditPrevEmployments(
        record.previousEmployments.map((pe, idx) => ({
          id: pe.id || pe._id || idx + 1,
          companyName: pe.companyName || '',
          designation: pe.designation || '',
          experience: pe.experience || '1-2 Years',
        }))
      );
    } else if (record.previousCompany || record.previousDesignation || record.prevCompany) {
      setEditPrevEmployments([
        {
          id: 1,
          companyName: record.previousCompany || record.prevCompany || '',
          designation: record.previousDesignation || record.prevDesignation || '',
          experience: record.previousExp || record.prevExp || '1-2 Years',
        },
      ]);
    } else {
      setEditPrevEmployments([{ id: 1, companyName: '', designation: '', experience: '' }]);
    }

    const rawPhone = String(record.phone || '');
    const cleanPhone = rawPhone.replace(/^\+91\s*/, '').replace(/^\+\d+\s*/, '');
    const countryCode = rawPhone.startsWith('+') ? rawPhone.split(' ')[0] : '+91';

    editEmployeeForm.setFieldsValue({
      name: record.name || '',
      phone: cleanPhone,
      countryCode: countryCode || '+91',
      email: record.email || '',
      role: record.role || 'Trainer',
      accessType: record.accessType || 'Employee',
      gender: record.gender || 'Male',
      type: record.type || 'Full-Time',
      status: record.status || 'Active',
      joinDate: record.joinDate || '',
      specialty: record.specialty || '',
      experienceYears: record.experienceYears || 1,
      prevCompany: record.previousCompany || record.prevCompany || '',
      prevDesignation: record.previousDesignation || record.prevDesignation || '',
      prevExp: record.previousExp || record.prevExp || '1-2 Years',
      workingTimeStart: record.schedule?.workingTimeStart || '06:00 AM',
      workingTimeEnd: record.schedule?.workingTimeEnd || '02:00 PM',
      payType: record.compensation?.payType || 'Monthly',
      payAmount: record.compensation?.payAmount || record.salary || 25000,
      trainerMonthly: record.trainerPricing?.monthly ?? (typeof record.personalTrainingFee === 'number' ? record.personalTrainingFee : (record.personalTrainingFee?.monthly ?? 0)),
      trainerQuarterly: record.trainerPricing?.quarterly ?? (record.personalTrainingFee?.quarterly ?? 0),
      trainerHalfYearly: record.trainerPricing?.halfYearly ?? (record.personalTrainingFee?.halfYearly ?? 0),
      trainerAnnual: record.trainerPricing?.annual ?? (record.personalTrainingFee?.annual ?? 0),
      trainerSingleSession: record.trainerPricing?.singleSession ?? (record.personalTrainingFee?.singleSession ?? 0),
      emergencyName: record.emergencyContact?.name || '',
      emergencyRel: record.emergencyContact?.relationship || '',
      emergencyPhone: record.emergencyContact?.phone || '',
      notes: record.notes || '',
      description: record.description || record.aboutMe || '',
      servicesOffered: Array.isArray(record.servicesOffered) ? record.servicesOffered : [],
      experience: record.experience || (record.experienceYears ? `${record.experienceYears}+ Years` : ''),
      certifications: Array.isArray(record.certifications) ? record.certifications : [],
      languages: Array.isArray(record.languages) ? record.languages : [],
      requireStaffApproval: record.managerPermissions?.requireStaffApproval ?? true,
      requirePlanSwitchApproval: record.managerPermissions?.requirePlanSwitchApproval ?? true,
      requireCancellationApproval: record.managerPermissions?.requireCancellationApproval ?? true,
      requireProfileEditApproval: record.managerPermissions?.requireProfileEditApproval ?? true,
    });

    const empType = (record.type || '').toLowerCase();
    const isTempOrPart = empType === 'temporary' || empType === 'part-time' || empType === 'parttime';
    const hasShowcaseData = Boolean(
      record.description?.trim() ||
      record.aboutMe?.trim() ||
      (Array.isArray(record.servicesOffered) && record.servicesOffered.length > 0) ||
      (Array.isArray(record.certifications) && record.certifications.length > 0)
    );
    setShowTrainerShowcaseTab(!isTempOrPart || hasShowcaseData);
    setEditModalTab('basic');
    setIsDetailsModalOpen(true);
  };

  const handleSaveDetails = async (values) => {
    if (!selectedEmployee) return;
    const resolvedRole = detailRole || values.role || selectedEmployee.role || 'Trainer';
    if (isTrainerRole(resolvedRole) && showTrainerShowcaseTab) {
      const descText =
        values.description !== undefined
          ? values.description
          : (values.aboutMe !== undefined ? values.aboutMe : (selectedEmployee.description || selectedEmployee.aboutMe || ''));
      const words = countWords(descText);
      if (words < 50) {
        message.error(`About Me must be at least 50 words (currently ${words}/50).`);
        return;
      }
      const srvList = Array.isArray(values.servicesOffered) ? values.servicesOffered : (selectedEmployee.servicesOffered || []);
      if (srvList.length === 0) {
        message.error('Please select at least 1 Service Offered.');
        return;
      }
      const langList = Array.isArray(values.languages) ? values.languages : (selectedEmployee.languages || []);
      if (langList.length === 0) {
        message.error('Please select at least 1 Language.');
        return;
      }
      const certList = Array.isArray(values.certifications) ? values.certifications : (selectedEmployee.certifications || []);
      if (certList.length === 0) {
        message.error('Please add at least 1 Certification.');
        return;
      }
    }

    const targetId = selectedEmployee.id || selectedEmployee._id || selectedEmployee.key;
    setIsSavingDetails(true);

    const formattedPhone = values.phone
      ? (values.phone.startsWith('+') ? values.phone : `${values.countryCode || '+91'} ${values.phone.trim()}`)
      : selectedEmployee.phone;

    const updatePayload = {
      gymId,
      gymPartnerId,
      gymName,
      name: values.name ? values.name.trim() : (selectedEmployee.name || ''),
      phone: formattedPhone,
      email: values.email ? values.email.trim() : (selectedEmployee.email || ''),
      role: detailRole || values.role || selectedEmployee.role || 'Trainer',
      accessType: computeAccessTypeFromRole(detailRole || values.role || selectedEmployee.role || 'Trainer'),
      password: values.password && values.password.trim() ? values.password.trim() : undefined,
      gender: values.gender || selectedEmployee.gender || 'All',
      type: values.type || selectedEmployee.type || 'Full-Time',
      status: values.status || selectedEmployee.status || 'Active',
      avatar: editPhoto !== null ? editPhoto : (selectedEmployee.avatar || ''),
      specialty: values.specialty !== undefined ? values.specialty.trim() : (selectedEmployee.specialty || ''),
      description: values.description || values.aboutMe || selectedEmployee.description || '',
      aboutMe: values.aboutMe || values.description || selectedEmployee.aboutMe || '',
      servicesOffered: Array.isArray(values.servicesOffered) ? values.servicesOffered : (selectedEmployee.servicesOffered || []),
      experience: values.experience || (values.experienceYears ? (/[a-zA-Z]/.test(String(values.experienceYears)) ? String(values.experienceYears).trim() : `${values.experienceYears}+ Years`) : (selectedEmployee.experience || '')),
      certifications: Array.isArray(values.certifications) ? values.certifications : (selectedEmployee.certifications || []),
      languages: Array.isArray(values.languages) ? values.languages : (selectedEmployee.languages || []),
      experienceYears: values.experienceYears !== undefined
        ? (parseFloat(String(values.experienceYears).replace(/[^0-9.]/g, '')) || 0)
        : (Number(selectedEmployee.experienceYears) || 1),
      previousEmployments: editPrevEmployments
        .filter((pe) => pe.companyName?.trim() || pe.designation?.trim())
        .map((pe) => ({
          companyName: pe.companyName?.trim() || '',
          designation: pe.designation?.trim() || '',
          experience: pe.experience || '1-2 Years',
        })),
      previousCompany: editPrevEmployments[0]?.companyName?.trim() || (values.prevCompany !== undefined ? values.prevCompany.trim() : (selectedEmployee.previousCompany || '')),
      previousDesignation: editPrevEmployments[0]?.designation?.trim() || (values.prevDesignation !== undefined ? values.prevDesignation.trim() : (selectedEmployee.previousDesignation || '')),
      previousExp: (editPrevEmployments[0]?.companyName?.trim() || editPrevEmployments[0]?.designation?.trim())
        ? (editPrevEmployments[0]?.experience || '')
        : (values.prevExp !== undefined ? values.prevExp.trim() : (selectedEmployee.previousExp || '')),
      schedule: {
        workingDays: Array.isArray(editWorkingDays)
          ? editWorkingDays
          : (Array.isArray(selectedEmployee.schedule?.workingDays) ? selectedEmployee.schedule.workingDays : []),
        workingTimeStart: values.workingTimeStart || selectedEmployee.schedule?.workingTimeStart || '09:00 AM',
        workingTimeEnd: values.workingTimeEnd || selectedEmployee.schedule?.workingTimeEnd || '06:00 PM',
        isDifferentDays: selectedEmployee.schedule?.isDifferentDays || false,
        startDate: values.contractStartDate
          ? (typeof values.contractStartDate.format === 'function' ? values.contractStartDate.format('YYYY-MM-DD') : String(values.contractStartDate))
          : (selectedEmployee.schedule?.startDate || undefined),
        endDate: values.contractEndDate
          ? (typeof values.contractEndDate.format === 'function' ? values.contractEndDate.format('YYYY-MM-DD') : String(values.contractEndDate))
          : (selectedEmployee.schedule?.endDate || undefined),
      },
      compensation: {
        payType: values.payType || selectedEmployee.compensation?.payType || 'Monthly',
        payAmount: values.payAmount !== undefined && values.payAmount !== null && values.payAmount !== ''
          ? Number(values.payAmount)
          : (Number(selectedEmployee.compensation?.payAmount) || 0),
        payFreq: (values.payType || selectedEmployee.compensation?.payType) === 'Monthly'
          ? 'Monthly'
          : (selectedEmployee.compensation?.payFreq || 'Monthly'),
      },
      trainerPricing: {
        monthly: values.trainerMonthly !== undefined && values.trainerMonthly !== null && values.trainerMonthly !== ''
          ? Number(String(values.trainerMonthly).replace(/,/g, ''))
          : (Number(selectedEmployee.trainerPricing?.monthly) || 0),
        quarterly: values.trainerQuarterly !== undefined && values.trainerQuarterly !== null && values.trainerQuarterly !== ''
          ? Number(String(values.trainerQuarterly).replace(/,/g, ''))
          : (Number(selectedEmployee.trainerPricing?.quarterly) || 0),
        halfYearly: values.trainerHalfYearly !== undefined && values.trainerHalfYearly !== null && values.trainerHalfYearly !== ''
          ? Number(String(values.trainerHalfYearly).replace(/,/g, ''))
          : (Number(selectedEmployee.trainerPricing?.halfYearly) || 0),
        annual: values.trainerAnnual !== undefined && values.trainerAnnual !== null && values.trainerAnnual !== ''
          ? Number(String(values.trainerAnnual).replace(/,/g, ''))
          : (Number(selectedEmployee.trainerPricing?.annual) || 0),
        singleSession: values.trainerSingleSession !== undefined && values.trainerSingleSession !== null && values.trainerSingleSession !== ''
          ? Number(String(values.trainerSingleSession).replace(/,/g, ''))
          : (Number(selectedEmployee.trainerPricing?.singleSession) || 0),
      },
      personalTrainingFee: values.trainerMonthly !== undefined && values.trainerMonthly !== null && values.trainerMonthly !== ''
        ? Number(String(values.trainerMonthly).replace(/,/g, ''))
        : (Number(selectedEmployee.trainerPricing?.monthly) || Number(selectedEmployee.personalTrainingFee) || 0),
      emergencyContact: {
        name: values.emergencyName !== undefined ? values.emergencyName.trim() : (selectedEmployee.emergencyContact?.name || ''),
        relationship: values.emergencyRel !== undefined ? values.emergencyRel.trim() : (selectedEmployee.emergencyContact?.relationship || ''),
        phone: values.emergencyPhone !== undefined ? values.emergencyPhone.trim() : (selectedEmployee.emergencyContact?.phone || ''),
      },
      documents: Array.isArray(editEmpDocs) ? editEmpDocs : (selectedEmployee.documents || []),
      notes: values.notes !== undefined ? values.notes : (selectedEmployee.notes || ''),
      managerPermissions: isManager
        ? (selectedEmployee.managerPermissions || {
          requireStaffApproval: true,
          requirePlanSwitchApproval: true,
          requireCancellationApproval: true,
          requireProfileEditApproval: true,
        })
        : {
          requireStaffApproval: values.requireStaffApproval !== undefined ? values.requireStaffApproval : (selectedEmployee.managerPermissions?.requireStaffApproval ?? true),
          requirePlanSwitchApproval: values.requirePlanSwitchApproval !== undefined ? values.requirePlanSwitchApproval : (selectedEmployee.managerPermissions?.requirePlanSwitchApproval ?? true),
          requireCancellationApproval: values.requireCancellationApproval !== undefined ? values.requireCancellationApproval : (selectedEmployee.managerPermissions?.requireCancellationApproval ?? true),
          requireProfileEditApproval: values.requireProfileEditApproval !== undefined ? values.requireProfileEditApproval : (selectedEmployee.managerPermissions?.requireProfileEditApproval ?? true),
        },
    };

    try {
      let finalStatus = 'Approved';
      if (targetId && !targetId.startsWith('tr-') && !targetId.startsWith('staff-')) {
        const res = await apiClient.put(`/employees/${targetId}`, updatePayload);
        if (res.data?.approvalStatus) {
          finalStatus = res.data.approvalStatus;
        }
      }
      const updated = employeesList.map((emp) => {
        if (emp.key === selectedEmployee.key || emp.id === targetId || emp._id === targetId) {
          return {
            ...emp,
            ...updatePayload,
            approvalStatus: finalStatus,
          };
        }
        return emp;
      });
      setEmployeesList(updated);
      setIsDetailsModalOpen(false);
      message.success(
        finalStatus === 'Approved'
          ? `All updates applied directly for ${updatePayload.name}.`
          : `All updates submitted for ${updatePayload.name}. Pending Gym Admin approval.`
      );
      await loadEmployees(currentPage, pageSize);
    } catch {
      message.success(`Changes saved locally.`);
      setIsDetailsModalOpen(false);
    } finally {
      setIsSavingDetails(false);
    }
  };

  const handleDeactivate = async () => {
    if (!selectedEmployee) return;
    const targetId = selectedEmployee.id || selectedEmployee._id || selectedEmployee.key;
    setIsDeactivating(true);
    try {
      let resData = null;
      let resMsg = `Employee ${selectedEmployee.name} deactivated.`;
      if (targetId && !targetId.startsWith('tr-') && !targetId.startsWith('staff-')) {
        const res = await apiClient.delete(`/employees/${targetId}`);
        resData = res?.data || null;
        if (res?.message) resMsg = res.message;
      }
      const nextStatus = resData?.status || 'Inactive';
      const nextApprovalStatus = resData?.approvalStatus || 'Approved';
      const updated = employeesList.map((emp) =>
        emp.key === selectedEmployee.key || emp.id === targetId
          ? {
              ...emp,
              status: nextStatus,
              attendance: nextStatus === 'Inactive' ? '—' : emp.attendance,
              approvalStatus: nextApprovalStatus,
              pendingAction: resData?.pendingAction || 'NONE',
            }
          : emp
      );
      setEmployeesList(updated);
      setIsDetailsModalOpen(false);
      if (nextApprovalStatus === 'Pending Approval') {
        message.info(resMsg);
      } else {
        message.success(resMsg);
      }
    } catch {
      message.warning(`Employee ${selectedEmployee.name} marked for deactivation.`);
      setIsDetailsModalOpen(false);
    } finally {
      setIsDeactivating(false);
    }
  };

  const [reviewingEmpKey, setReviewingEmpKey] = useState(null);

  const handleReviewApproval = async (employeeId, action, reason = '') => {
    const decision = action === 'approve' || action === 'Approved' ? 'Approved' : 'Rejected';
    const payload = {
      decision,
      action,
      adminRemarks: reason,
      rejectionReason: reason,
    };
    setReviewingEmpKey(`${employeeId}:${action}`);
    try {
      try {
        await apiClient.put(`/employees/${employeeId}/approval`, payload);
      } catch (putErr) {
        if (putErr.response?.status === 404 || putErr.response?.status === 405) {
          await apiClient.patch(`/employees/${employeeId}/approval`, payload);
        } else {
          throw putErr;
        }
      }
      message.success(decision === 'Approved' ? 'Employee approved successfully!' : 'Employee approval rejected.');
      await loadEmployees(currentPage, pageSize);
    } catch (err) {
      message.error(err.response?.data?.message || `Failed to ${action} employee.`);
    } finally {
      setReviewingEmpKey(null);
    }
  };

  const handleNextToAddStep2 = async () => {
    try {
      const fieldsToValidate = ['name', 'phone', 'email', 'role'];
      if (addRoleWatch === 'Manager') {
        fieldsToValidate.push('password');
      }
      await addEmployeeForm.validateFields(fieldsToValidate);
      setAddStep(2);
    } catch {
      message.warning('Please complete all required fields on Page 1 before proceeding.');
    }
  };

  const handleCompleteAddEmployee = async (values) => {
    const allFormValues = { ...addEmployeeForm.getFieldsValue(true), ...values };
    if (isTrainerRole(allFormValues.role || 'Trainer')) {
      const descText = allFormValues.description || allFormValues.aboutMe || '';
      const words = countWords(descText);
      if (words < 50) {
        message.error(`About Me must be at least 50 words (currently ${words}/50).`);
        return;
      }
      const srvList = Array.isArray(allFormValues.servicesOffered) ? allFormValues.servicesOffered : [];
      if (srvList.length === 0) {
        message.error('Please select at least 1 Service Offered.');
        return;
      }
      const langList = Array.isArray(allFormValues.languages) ? allFormValues.languages : [];
      if (langList.length === 0) {
        message.error('Please select at least 1 Language.');
        return;
      }
      const certList = Array.isArray(allFormValues.certifications) ? allFormValues.certifications : [];
      if (certList.length === 0) {
        message.error('Please add at least 1 Certification.');
        return;
      }
    }

    setIsSubmittingAdd(true);

    const activeGymId = gymId || user?.gym?._id || user?.gym?.id || user?.gymId || user?.id || user?.userId;
    const activeGymPartnerId = gymPartnerId || user?.gym?.partnerId || user?.partnerId || 'GYM1';
    const activeGymName = gymName || user?.gym?.name || 'Main Facility';

    const cleanDocs = (personalDocs || []).concat(empDocs || []).map((doc) => ({
      docType: doc.docType || 'Document',
      docNum: doc.docNum || '',
      fileName: doc.fileName || 'document.pdf',
      fileData: doc.fileData || '',
      addedOn: doc.addedOn || todayFormatted,
    }));

    const cleanCerts = (trainerCerts || []).map((cert) => ({
      certType: cert.certType || cert.docType || 'Certification',
      certNum: cert.certNum || cert.docNum || '',
      fileName: cert.fileName || 'certificate.pdf',
      fileData: cert.fileData || '',
      addedOn: cert.addedOn || todayFormatted,
    }));

    const newEmpPayload = {
      gymId: activeGymId,
      gymPartnerId: activeGymPartnerId,
      gymName: activeGymName,
      name: allFormValues.name?.trim() || 'New Staff',
      role: allFormValues.role || 'Trainer',
      gender: allFormValues.gender || 'Male',
      phone: `${allFormValues.countryCode || '+91'} ${allFormValues.phone || ''}`.trim(),
      email: allFormValues.email?.trim() || `${allFormValues.name?.toLowerCase().replace(/\s+/g, '') || 'staff'}@gymezy.com`,
      password: allFormValues.password ? allFormValues.password.trim() : undefined,
      avatar: addPhoto || null,
      joinDate: todayFormatted,
      status: 'Active',
      attendance: 'Present',
      accessType: computeAccessTypeFromRole(allFormValues.role),
      managerPermissions: {
        requireStaffApproval: allFormValues.requireStaffApproval ?? true,
        requirePlanSwitchApproval: allFormValues.requirePlanSwitchApproval ?? true,
        requireCancellationApproval: allFormValues.requireCancellationApproval ?? true,
        requireProfileEditApproval: allFormValues.requireProfileEditApproval ?? true,
      },
      previousEmployments: addPrevEmployments
        .filter((pe) => pe.companyName?.trim() || pe.designation?.trim())
        .map((pe) => ({
          companyName: pe.companyName?.trim() || '',
          designation: pe.designation?.trim() || '',
          experience: pe.experience || '1-2 Years',
        })),
      previousCompany: addPrevEmployments[0]?.companyName?.trim() || allFormValues.prevCompany || '',
      previousDesignation: addPrevEmployments[0]?.designation?.trim() || allFormValues.prevDesignation || '',
      previousExp: addPrevEmployments[0]?.experience || allFormValues.prevExp || '',
      description: allFormValues.description || allFormValues.aboutMe || '',
      aboutMe: allFormValues.description || allFormValues.aboutMe || '',
      servicesOffered: Array.isArray(allFormValues.servicesOffered) ? allFormValues.servicesOffered : [],
      experience: allFormValues.experience || allFormValues.prevExp || '',
      certifications: Array.isArray(allFormValues.certifications) ? allFormValues.certifications : [],
      languages: Array.isArray(allFormValues.languages) ? allFormValues.languages : [],
      emergencyContact: {
        name: allFormValues.emergencyName || '',
        relationship: allFormValues.emergencyRel || '',
        phone: allFormValues.emergencyPhone || '',
      },
      schedule: {
        workingDays: addWorkingDays && addWorkingDays.length > 0 ? addWorkingDays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
        workingTimeStart: allFormValues.workingTimeStart || '06:00 AM',
        workingTimeEnd: allFormValues.workingTimeEnd || '02:00 PM',
        isDifferentDays: false,
      },
      compensation: {
        payType: allFormValues.payType || 'Monthly',
        payAmount: Number(allFormValues.payAmount) || 0,
        payFreq: (allFormValues.payType || 'Monthly') === 'Monthly' ? 'Monthly' : 'Monthly',
      },
      trainerPricing: {
        monthly: Number(String(allFormValues.trainerMonthly ?? 0).replace(/,/g, '')) || 0,
        quarterly: Number(String(allFormValues.trainerQuarterly ?? 0).replace(/,/g, '')) || 0,
        halfYearly: Number(String(allFormValues.trainerHalfYearly ?? 0).replace(/,/g, '')) || 0,
        annual: Number(String(allFormValues.trainerAnnual ?? 0).replace(/,/g, '')) || 0,
        singleSession: Number(String(allFormValues.trainerSingleSession ?? 0).replace(/,/g, '')) || 0,
      },
      personalTrainingFee: Number(String(allFormValues.trainerMonthly ?? 0).replace(/,/g, '')) || 0,
      documents: cleanDocs,
      trainerCerts: cleanCerts,
    };

    try {
      const response = await apiClient.post('/employees', newEmpPayload);
      const savedEmp = response.data?.data || { ...newEmpPayload, key: Date.now().toString() };
      const updated = [savedEmp, ...employeesList.filter((e) => (e.id || e._id) !== (savedEmp.id || savedEmp._id))];
      setEmployeesList(updated);
      setAddedEmployeeData(savedEmp);
      if (savedEmp.approvalStatus === 'Approved') {
        message.success(`Employee "${savedEmp.name}" added successfully!`);
      } else {
        message.success(`Employee "${savedEmp.name}" submitted for Gym Admin approval!`);
      }

      setIsAddModalOpen(false);
      setAddStep(1);
      addEmployeeForm.resetFields();
      setAddPhoto(null);
      setPersonalDocs([]);
      setEmpDocs([]);
      setTrainerCerts([]);
      setAddPrevEmployments([{ id: 1, companyName: '', designation: '', experience: '' }]);
      setAddWorkingDays(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);

      // Trigger Success Confirmation Modal & Canvas Confetti
      setIsSuccessModalOpen(true);
      triggerConfettiPopper();

      if (onAddEmployee) onAddEmployee(newEmpPayload);
    } catch (err) {
      console.error('Failed to create employee:', err);
      message.error(err?.response?.data?.message || err.message || 'Failed to save employee to database.');
    } finally {
      setIsSubmittingAdd(false);
    }
  };

  const handleAddTempStaffSubmit = async (values) => {
    if (tempEmploymentType === 'Temporary') {
      if (!values.startDate || !values.endDate) {
        message.warning('Please select start date and end date for temporary staff.');
        return;
      }
      if (values.endDate.isBefore(values.startDate, 'day')) {
        message.warning('End date cannot be earlier than start date.');
        return;
      }
    } else if (tempEmploymentType === 'Part-Time') {
      if (!workingDays || workingDays.length === 0) {
        message.warning('Please select at least one working day for part-time staff.');
        return;
      }
      if (!isDifferentDays) {
        if (!values.workingTimeStart || !values.workingTimeEnd) {
          message.warning('Please select start and end working time.');
          return;
        }
        if (values.workingTimeEnd.format('HH:mm') <= values.workingTimeStart.format('HH:mm')) {
          message.warning('End time must be after start time.');
          return;
        }
      } else {
        for (const d of workingDays) {
          const s = dayWiseHours[d]?.startTime;
          const e = dayWiseHours[d]?.endTime;
          if (s && e && e.format('HH:mm') <= s.format('HH:mm')) {
            message.warning(`${d}: End time must be after start time.`);
            return;
          }
        }
      }
    }

    setIsSubmittingTemp(true);
    const activeGymId = gymId || user?.gym?._id || user?.gym?.id || user?.gymId || user?.id || user?.userId;
    const activeGymPartnerId = gymPartnerId || user?.gym?.partnerId || user?.partnerId || 'GYM1';
    const activeGymName = gymName || user?.gym?.name || 'Main Facility';

    const dayWiseArray = isDifferentDays
      ? workingDays.map((d) => ({
        day: d,
        startTime: dayWiseHours[d]?.startTime ? dayWiseHours[d].startTime.format('hh:mm A') : '09:00 AM',
        endTime: dayWiseHours[d]?.endTime ? dayWiseHours[d].endTime.format('hh:mm A') : '06:00 PM',
      }))
      : [];

    const newStaffPayload = {
      gymId: activeGymId,
      gymPartnerId: activeGymPartnerId,
      gymName: activeGymName,
      name: values.name?.trim(),
      role: values.role || 'Trainer',
      phone: `${values.countryCode || '+91'} ${values.phone || ''}`.trim(),
      email: values.email?.trim() || `${values.name?.toLowerCase().replace(/\s+/g, '') || 'staff'}@gymezy.com`,
      avatar: tempStaffPhoto || '',
      joinDate: todayFormatted,
      status: 'Active',
      attendance: 'Present',
      accessType: 'Employee',
      approvalStatus: 'Approved',
      pendingAction: 'NONE',
      type: tempEmploymentType || 'Temporary',
      schedule: {
        workingDays: tempEmploymentType === 'Part-Time' ? workingDays : [],
        workingTimeStart: values.workingTimeStart ? values.workingTimeStart.format('hh:mm A') : '09:00 AM',
        workingTimeEnd: values.workingTimeEnd ? values.workingTimeEnd.format('hh:mm A') : '06:00 PM',
        isDifferentDays: tempEmploymentType === 'Part-Time' ? isDifferentDays : false,
        dayWiseHours: tempEmploymentType === 'Part-Time' ? dayWiseArray : [],
        startDate: tempEmploymentType === 'Temporary' && values.startDate ? values.startDate.format('YYYY-MM-DD') : '',
        endDate: tempEmploymentType === 'Temporary' && values.endDate ? values.endDate.format('YYYY-MM-DD') : '',
      },
      compensation: {
        payType: values.payType || 'Hourly',
        payAmount: Number(values.payAmount) || 500,
        payFreq: values.payFreq || 'Weekly',
      },
      notes: values.notes || '',
      ...(isTrainerRole(values.role) ? {
        description: values.description || '',
        aboutMe: values.description || '',
        servicesOffered: Array.isArray(values.servicesOffered) ? values.servicesOffered : [],
        languages: Array.isArray(values.languages) ? values.languages : [],
        certifications: Array.isArray(values.certifications) ? values.certifications : [],
      } : {}),
    };

    try {
      const response = await apiClient.post('/employees', newStaffPayload);
      const savedStaff = response.data?.data || { ...newStaffPayload, key: Date.now().toString() };
      const updated = [savedStaff, ...employeesList.filter((e) => (e.id || e._id) !== (savedStaff.id || savedStaff._id))];
      setEmployeesList(updated);
      setAddedEmployeeData(savedStaff);
      message.success(`Staff "${savedStaff.name}" added successfully.`);

      setIsTempStaffModalOpen(false);
      tempStaffForm.resetFields();
      setTempStaffPhoto(null);
      setIsDifferentDays(false);
      setDayWiseHours({});

      setIsSuccessModalOpen(true);
      triggerConfettiPopper();

      if (onAddEmployee) onAddEmployee(newStaffPayload);
    } catch (err) {
      console.error('Failed to create staff:', err);
      message.error(err?.response?.data?.message || err.message || 'Failed to save staff to database.');
    } finally {
      setIsSubmittingTemp(false);
    }
  };

  // Date Range Quick Menu
  const dateRangeMenu = {
    items: [
      { key: 'today', label: `Today (${todayFormatted})`, onClick: () => setSelectedDateRange(`${todayFormatted} - ${todayFormatted}`) },
      { key: 'this_year', label: `Current Year (${todayFormatted} - ${oneYearLaterFormatted})`, onClick: () => setSelectedDateRange(`${todayFormatted} - ${oneYearLaterFormatted}`) },
      { type: 'divider' },
      {
        key: 'custom',
        label: 'Custom Date Range...',
        icon: <CalendarOutlined style={{ color: 'var(--color-primary)' }} />,
        onClick: () => setIsDateRangeModalOpen(true),
      },
    ],
  };

  const getRoleTagColor = (role) => {
    switch (role) {
      case 'Manager':
        return { bg: isDarkMode ? 'rgba(79, 70, 229, 0.2)' : '#eef2ff', color: isDarkMode ? '#a5b4fc' : '#4338ca' };
      case 'Front Desk Manager':
        return { bg: isDarkMode ? 'rgba(114, 46, 209, 0.2)' : '#f3effe', color: isDarkMode ? '#b37feb' : '#722ed1' };
      case 'Trainer':
        return { bg: isDarkMode ? 'rgba(22, 119, 255, 0.2)' : '#e6f4ff', color: '#1677ff' };
      case 'Customer Support':
        return { bg: isDarkMode ? 'rgba(250, 140, 22, 0.2)' : '#fef4e8', color: '#fa8c16' };
      case 'Housekeeping':
        return { bg: isDarkMode ? 'rgba(114, 46, 209, 0.2)' : '#f3effe', color: isDarkMode ? '#b37feb' : '#722ed1' };
      case 'Maintenance':
        return { bg: isDarkMode ? 'rgba(250, 140, 22, 0.2)' : '#fef4e8', color: '#fa8c16' };
      case 'Nutritionist':
        return { bg: isDarkMode ? 'rgba(0, 191, 98, 0.2)' : '#eaf8ef', color: '#00bf62' };
      case 'Security':
        return { bg: isDarkMode ? '#1e1e1e' : '#f1f5f9', color: isDarkMode ? '#aaaaaa' : '#64748b' };
      default:
        return { bg: isDarkMode ? '#1e1e1e' : '#f1f5f9', color: isDarkMode ? '#cccccc' : '#475569' };
    }
  };

  const columns = [
    {
      title: 'Employee ID',
      dataIndex: 'employeeId',
      key: 'employeeId',
      render: (text) => (
        <span style={{ fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a', fontSize: 13 }}>
          {text}
        </span>
      ),
    },
    {
      title: 'Employee Name',
      key: 'employeeName',
      render: (_, record) => {
        const hasPic = hasValidProfilePic(record.avatar);
        const isSelf = Boolean(
          (user?.email && record.email && user.email.toLowerCase() === record.email.toLowerCase()) ||
          (user?.phone && record.phone && user.phone.replace(/[^0-9]/g, '') === String(record.phone).replace(/[^0-9]/g, '')) ||
          (user?.employeeId && record.employeeId && user.employeeId === record.employeeId) ||
          (user?.name && record.name && user.name.toLowerCase() === record.name.toLowerCase()) ||
          (user?.id && (record._id === user.id || record.id === user.id || record.userId === user.id))
        );
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Avatar
              src={hasPic ? record.avatar : undefined}
              icon={!hasPic ? <UserOutlined style={{ fontSize: 18 }} /> : undefined}
              size={38}
              style={{
                backgroundColor: isDarkMode ? '#1e1b4b' : '#ede9fe',
                color: '#6366f1',
                flexShrink: 0,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontWeight: 650, color: isDarkMode ? '#ffffff' : '#0f172a', fontSize: 13 }}>
                  {record.name}
                </span>
                {isSelf && (
                  <Tag
                    color="purple"
                    style={{
                      borderRadius: 'var(--radius-base)',
                      fontSize: 10,
                      fontWeight: 700,
                      padding: '0 6px',
                      lineHeight: '18px',
                      margin: 0,
                    }}
                  >
                    You
                  </Tag>
                )}
              </div>
              {record.role === 'Trainer' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 2, fontSize: 11, color: '#f59e0b' }}>
                  <StarFilled style={{ fontSize: 10 }} />
                  <strong>{Number(record.reviewsCount > 0 ? (record.rating || 0) : 0).toFixed(1)}</strong>
                  <span style={{ color: isDarkMode ? '#888888' : '#64748b' }}>
                    ({record.reviewsCount || 0} reviews)
                  </span>
                </div>
              )}
            </div>
          </div>
        );
      },
    },
    {
      title: 'Role',
      dataIndex: 'role',
      key: 'role',
      render: (role) => {
        const style = getRoleTagColor(role);
        return (
          <Tag
            style={{
              backgroundColor: style.bg,
              color: style.color,
              border: 'none',
              borderRadius: 'var(--radius-base)',
              fontWeight: 600,
              fontSize: 11,
              padding: '2px 10px',
            }}
          >
            {role}
          </Tag>
        );
      },
    },
    {
      title: 'Employment Type',
      dataIndex: 'type',
      key: 'type',
      render: (type, record) => {
        const empType = type || 'Full-Time';
        if (empType === 'Temporary') {
          return (
            <div>
              <Tag
                style={{
                  backgroundColor: isDarkMode ? 'rgba(250, 140, 22, 0.2)' : '#fff7e6',
                  color: '#d46b08',
                  border: '1px solid #ffd591',
                  borderRadius: 'var(--radius-base)',
                  fontWeight: 650,
                  fontSize: 11,
                  padding: '2px 8px',
                }}
              >
                Temporary
              </Tag>
              {record.schedule?.endDate && (
                <div style={{ fontSize: 10.5, color: isDarkMode ? '#888888' : '#8c8c8c', marginTop: 2 }}>
                  Until {record.schedule.endDate}
                </div>
              )}
            </div>
          );
        }
        if (empType === 'Part-Time') {
          return (
            <div>
              <Tag
                style={{
                  backgroundColor: isDarkMode ? 'rgba(19, 194, 194, 0.2)' : '#e6fffb',
                  color: '#08979c',
                  border: '1px solid #87e8de',
                  borderRadius: 'var(--radius-base)',
                  fontWeight: 650,
                  fontSize: 11,
                  padding: '2px 8px',
                }}
              >
                Part-Time
              </Tag>
              {Array.isArray(record.schedule?.workingDays) && record.schedule.workingDays.length > 0 && (
                <div style={{ fontSize: 10.5, color: isDarkMode ? '#888888' : '#8c8c8c', marginTop: 2 }}>
                  {record.schedule.workingDays.slice(0, 3).join(', ')}{record.schedule.workingDays.length > 3 ? '...' : ''}
                </div>
              )}
            </div>
          );
        }
        return (
          <Tag
            style={{
              backgroundColor: isDarkMode ? 'rgba(22, 119, 255, 0.15)' : '#e6f4ff',
              color: '#0958d9',
              border: '1px solid #91caff',
              borderRadius: 'var(--radius-base)',
              fontWeight: 650,
              fontSize: 11,
              padding: '2px 8px',
            }}
          >
            Full-Time
          </Tag>
        );
      },
    },
    {
      title: 'Phone Number',
      dataIndex: 'phone',
      key: 'phone',
      render: (text) => (
        <span style={{ color: isDarkMode ? '#cccccc' : '#334155', fontSize: 13, fontWeight: 500 }}>
          {text}
        </span>
      ),
    },
    {
      title: 'Join Date',
      dataIndex: 'joinDate',
      key: 'joinDate',
      render: (text) => (
        <span style={{ fontSize: 13, color: isDarkMode ? '#ffffff' : '#0f172a', fontWeight: 500 }}>
          {text}
        </span>
      ),
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      render: (status) => {
        if (status === 'Active') {
          return (
            <Tag
              style={{
                backgroundColor: isDarkMode ? 'rgba(0, 191, 98, 0.15)' : '#eaf8ef',
                color: '#00bf62',
                border: 'none',
                borderRadius: 'var(--radius-base)',
                fontWeight: 600,
                fontSize: 11,
                padding: '2px 10px',
              }}
            >
              Active
            </Tag>
          );
        }
        if (status === 'On Leave') {
          return (
            <Tag
              style={{
                backgroundColor: isDarkMode ? 'rgba(250, 140, 22, 0.15)' : '#fef4e8',
                color: '#fa8c16',
                border: 'none',
                borderRadius: 'var(--radius-base)',
                fontWeight: 600,
                fontSize: 11,
                padding: '2px 10px',
              }}
            >
              On Leave
            </Tag>
          );
        }
        return (
          <Tag
            style={{
              backgroundColor: isDarkMode ? '#1e1e1e' : '#f1f5f9',
              color: isDarkMode ? '#888888' : '#64748b',
              border: 'none',
              borderRadius: 'var(--radius-base)',
              fontWeight: 600,
              fontSize: 11,
              padding: '2px 10px',
            }}
          >
            Inactive
          </Tag>
        );
      },
    },
    {
      title: 'Approval Status',
      dataIndex: 'approvalStatus',
      key: 'approvalStatus',
      render: (approvalStatus, record) => {
        const status = approvalStatus || 'Approved';
        if (status === 'Approved') {
          return (
            <Tag
              color="success"
              style={{
                borderRadius: 'var(--radius-base)',
                fontWeight: 600,
                fontSize: 11,
                padding: '2px 10px',
              }}
            >
              Approved
            </Tag>
          );
        }
        if (status === 'Pending Approval') {
          return (
            <Tag
              color="warning"
              style={{
                borderRadius: 'var(--radius-base)',
                fontWeight: 600,
                fontSize: 11,
                padding: '2px 10px',
              }}
            >
              Pending Approval {record.pendingAction ? `(${record.pendingAction})` : ''}
            </Tag>
          );
        }
        if (status === 'Rejected') {
          return (
            <Tag
              color="error"
              style={{
                borderRadius: 'var(--radius-base)',
                fontWeight: 600,
                fontSize: 11,
                padding: '2px 10px',
              }}
            >
              Rejected
            </Tag>
          );
        }
        return <Tag>{status}</Tag>;
      },
    },
    {
      title: 'Actions',
      key: 'actions',
      width: 160,
      align: 'right',
      render: (_, record) => {
        const isPendingApproval = record.approvalStatus === 'Pending Approval';
        // Only Gym Admin / Owner can approve or reject staff; Managers can NEVER approve staff
        const canApprove = isPendingApproval && !isManager;
        const hasPendingDiffs = record.pendingAction === 'EDIT_DETAILS' || getPendingEditDiffs(record).length > 0;

        return (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {canApprove ? (
              <>
                {hasPendingDiffs && (
                  <Button
                    size="small"
                    icon={<EyeOutlined />}
                    onClick={(e) => {
                      e.stopPropagation();
                      setReviewChangesTarget(record);
                    }}
                    style={{
                      borderRadius: 'var(--radius-base)',
                      fontSize: 11,
                      fontWeight: 600,
                      borderColor: '#6930b9',
                      color: '#6930b9',
                    }}
                  >
                    Changes
                  </Button>
                )}
                <Popconfirm
                  title="Approve this employee?"
                  description="This will approve and apply the pending employee action."
                  onConfirm={(e) => {
                    e?.stopPropagation?.();
                    handleReviewApproval(record.id || record._id, 'approve');
                  }}
                  onCancel={(e) => e?.stopPropagation?.()}
                  okText="Approve"
                  cancelText="Cancel"
                >
                  <Button
                    type="primary"
                    size="small"
                    loading={reviewingEmpKey === `${record.id || record._id}:approve`}
                    disabled={Boolean(reviewingEmpKey)}
                    style={{
                      backgroundColor: '#10b981',
                      borderColor: '#10b981',
                      borderRadius: 'var(--radius-base)',
                      fontSize: 11,
                      fontWeight: 600,
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    Approve
                  </Button>
                </Popconfirm>
                <Popconfirm
                  title="Reject this employee request?"
                  description="This will reject the pending employee request."
                  onConfirm={(e) => {
                    e?.stopPropagation?.();
                    handleReviewApproval(record.id || record._id, 'reject', 'Rejected by Gym Admin');
                  }}
                  onCancel={(e) => e?.stopPropagation?.()}
                  okText="Reject"
                  okButtonProps={{ danger: true }}
                  cancelText="Cancel"
                >
                  <Button
                    danger
                    size="small"
                    loading={reviewingEmpKey === `${record.id || record._id}:reject`}
                    disabled={Boolean(reviewingEmpKey)}
                    style={{
                      borderRadius: 'var(--radius-base)',
                      fontSize: 11,
                      fontWeight: 600,
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    Reject
                  </Button>
                </Popconfirm>
              </>
            ) : isPendingApproval && isManager ? (
              <>
                <Tag
                  color="warning"
                  style={{
                    borderRadius: 'var(--radius-base)',
                    fontSize: 11,
                    fontWeight: 600,
                    padding: '2px 8px',
                    margin: 0,
                  }}
                >
                  Awaiting Admin
                </Tag>
                <Button
                  type="text"
                  size="small"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenDetails(record);
                  }}
                  icon={<EyeOutlined style={{ color: '#722ed1', fontSize: 15 }} />}
                  style={{
                    backgroundColor: isDarkMode ? 'rgba(114, 46, 209, 0.15)' : '#f3effe',
                    borderRadius: 'var(--radius-base)',
                    width: 32,
                    height: 32,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                />
              </>
            ) : (
              <>
                <Button
                  type="text"
                  size="small"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenDetails(record, 'view');
                  }}
                  icon={<EyeOutlined style={{ color: '#722ed1', fontSize: 15 }} />}
                  style={{
                    backgroundColor: isDarkMode ? 'rgba(114, 46, 209, 0.15)' : '#f3effe',
                    borderRadius: 'var(--radius-base)',
                    width: 32,
                    height: 32,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                />
                <Button
                  type="text"
                  size="small"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenDetails(record, 'edit');
                  }}
                  icon={<EditOutlined style={{ color: '#722ed1', fontSize: 15 }} />}
                  style={{
                    backgroundColor: isDarkMode ? 'rgba(114, 46, 209, 0.15)' : '#f3effe',
                    borderRadius: 'var(--radius-base)',
                    width: 32,
                    height: 32,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                />
              </>
            )}
            <Dropdown
              menu={{
                items: [
                  { key: 'view', label: 'View Profile', icon: <EyeOutlined />, onClick: () => handleOpenDetails(record, 'view') },
                  { key: 'edit', label: 'Edit Profile & Details', icon: <EditOutlined />, onClick: () => handleOpenDetails(record, 'edit') },
                  ...(record.status !== 'Inactive'
                    ? [
                        {
                          key: 'deactivate',
                          label: 'Deactivate',
                          icon: <DeleteOutlined style={{ color: '#ef4444' }} />,
                          onClick: () => {
                            setEmployeesList(employeesList.map((e) => (e.key === record.key ? { ...e, status: 'Inactive', attendance: '—' } : e)));
                            message.warning(`Employee ${record.name} deactivated.`);
                          },
                        },
                      ]
                    : []),
                ],
              }}
              trigger={['click']}
            >
              <Button
                type="text"
                size="small"
                onClick={(e) => e.stopPropagation()}
                icon={<MoreOutlined style={{ fontSize: 16, color: isDarkMode ? '#888888' : '#64748b' }} />}
                style={{ width: 28, height: 32 }}
              />
            </Dropdown>
          </div>
        );
      },
    },
  ];

  return (
    <div>
      {/* Top Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
          marginBottom: 24,
        }}
      >
        <div>
          <Title level={2} style={{ margin: 0, color: isDarkMode ? '#ffffff' : '#0f172a', fontWeight: 700 }}>
            Employee Management
          </Title>
          <Text style={{ color: isDarkMode ? '#888888' : '#64748b', fontSize: 14 }}>
            Manage your gym staff, roles, attendance and permissions.
          </Text>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: 10 }}>
          <Button
            icon={<ReloadOutlined spin={isLoadingEmployees} />}
            loading={isLoadingEmployees}
            onClick={() => loadEmployees(currentPage, pageSize)}
            style={{
              borderRadius: 'var(--radius-base)',
              fontWeight: 600,
              height: 42,
              padding: '0 16px',
              borderColor: isDarkMode ? '#333333' : '#d0d7de',
              color: isDarkMode ? '#ffffff' : '#0f172a',
              backgroundColor: isDarkMode ? '#141414' : '#ffffff',
            }}
          >
            Refresh
          </Button>
          <Button
            onClick={() => setIsTempStaffModalOpen(true)}
            style={{
              borderRadius: 'var(--radius-base)',
              fontWeight: 600,
              height: 42,
              padding: '0 16px',
              borderColor: isDarkMode ? '#333333' : '#d0d7de',
              color: isDarkMode ? '#ffffff' : '#0f172a',
              backgroundColor: isDarkMode ? '#141414' : '#ffffff',
            }}
            icon={<UsergroupAddOutlined />}
          >
            Add Temp / Part-Time
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              setAddStep(1);
              setIsAddModalOpen(true);
            }}
            style={{
              backgroundColor: 'var(--color-primary)',
              borderColor: 'var(--color-primary)',
              borderRadius: 'var(--radius-base)',
              fontWeight: 600,
              height: 42,
              padding: '0 20px',
              boxShadow: isDarkMode ? 'none' : '0 2px 6px rgba(0, 56, 130, 0.2)',
            }}
          >
            Add New Employee
          </Button>
        </div>
      </div>

      {/* 4 SUMMARY STAT CARDS (Matches Mobile: Total Staff, Trainers, Managers, Pending) */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        {[
          {
            title: 'Total Staff',
            value: employeeSummary?.totalEmployees ?? totalServerEmployees ?? employeesList.length,
            sub: 'All team members',
            icon: <TeamOutlined />,
            color: '#003882',
            bg: isDarkMode ? 'rgba(0, 56, 130, 0.2)' : '#edf4fe',
          },
          {
            title: 'Trainers',
            value:
              employeeSummary?.trainersCount ??
              employeesList.filter((e) => /trainer|coach/i.test(e.role || '')).length,
            sub: 'Coaches & instructors',
            icon: <UserOutlined />,
            color: '#00bf62',
            bg: isDarkMode ? 'rgba(0, 191, 98, 0.2)' : '#eaf8ef',
          },
          {
            title: 'Managers',
            value:
              employeeSummary?.managersCount ??
              employeesList.filter((e) => /manager/i.test(e.role || '')).length,
            sub: 'Portal managers',
            icon: <SafetyCertificateOutlined />,
            color: '#722ed1',
            bg: isDarkMode ? 'rgba(114, 46, 209, 0.2)' : '#f3effe',
          },
          {
            title: 'Pending',
            value:
              employeeSummary?.pendingCount ??
              employeesList.filter((e) => e.approvalStatus === 'Pending Approval').length,
            sub: 'Awaiting approval',
            icon: <ClockCircleOutlined />,
            color: '#fa8c16',
            bg: isDarkMode ? 'rgba(250, 140, 22, 0.2)' : '#fef4e8',
          },
        ].map((card) => (
          <Col xs={24} sm={12} lg={6} key={card.title}>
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
                    backgroundColor: card.bg,
                    color: card.color,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 20,
                    flexShrink: 0,
                  }}
                >
                  {card.icon}
                </div>
                <div>
                  <div style={{ fontSize: 13, color: isDarkMode ? '#888888' : '#64748b', fontWeight: 500 }}>
                    {card.title}
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a', lineHeight: 1.2, marginTop: 2 }}>
                    {card.value}
                  </div>
                  <div style={{ fontSize: 12, color: card.color, fontWeight: 600, marginTop: 4 }}>
                    {card.sub}
                  </div>
                </div>
              </div>
            </Card>
          </Col>
        ))}
      </Row>

      {/* FILTER & SEARCH CARD */}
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
          {/* Search by Name / Phone */}
          <Col xs={24} sm={12} lg={10}>
            <div style={{ fontSize: 12, fontWeight: 600, color: isDarkMode ? '#cccccc' : '#475569', marginBottom: 6 }}>
              Search by Name / Phone
            </div>
            <Input
              prefix={<SearchOutlined style={{ color: isDarkMode ? '#888888' : '#94a3b8' }} />}
              placeholder="Enter name or phone number"
              value={namePhoneSearch}
              onChange={(e) => setNamePhoneSearch(e.target.value)}
              allowClear
              style={{ height: 42, borderRadius: 'var(--radius-base)' }}
            />
          </Col>

          {/* Role */}
          <Col xs={24} sm={12} lg={7}>
            <div style={{ fontSize: 12, fontWeight: 600, color: isDarkMode ? '#cccccc' : '#475569', marginBottom: 6 }}>
              Role
            </div>
            <Select
              value={roleFilter}
              onChange={setRoleFilter}
              style={{ width: '100%', height: 42 }}
            >
              <Option value="ALL">All Roles</Option>
              <Option value="Manager">Manager</Option>
              <Option value="Trainer">Trainer</Option>
            </Select>
          </Col>

          {/* Status */}
          <Col xs={24} sm={12} lg={7}>
            <div style={{ fontSize: 12, fontWeight: 600, color: isDarkMode ? '#cccccc' : '#475569', marginBottom: 6 }}>
              Status
            </div>
            <Select
              value={statusFilter}
              onChange={setStatusFilter}
              style={{ width: '100%', height: 42 }}
            >
              <Option value="ALL">All Status</Option>
              <Option value="Active">Active</Option>
              <Option value="On Leave">On Leave</Option>
              <Option value="Inactive">Inactive</Option>
            </Select>
          </Col>
        </Row>

        {/* Row 2: Filter & Clear Filters Action Buttons */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 18 }}>
          <Button
            type="primary"
            icon={<FilterOutlined />}
            loading={isLoadingEmployees}
            onClick={() => loadEmployees(1, pageSize)}
            style={{
              height: 40,
              padding: '0 22px',
              borderRadius: 'var(--radius-base)',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            Filter
          </Button>
          <Button
            onClick={clearFilters}
            style={{
              height: 40,
              padding: '0 22px',
              borderRadius: 'var(--radius-base)',
              fontWeight: 600,
              color: isDarkMode ? '#aaaaaa' : '#64748b',
              borderColor: isDarkMode ? '#333333' : '#d0d7de',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            Clear Filters
          </Button>
        </div>
      </Card>

      {/* EMPLOYEES TABLE CARD */}
      <Card
        title={
          <div style={{ fontSize: 16, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
            Employees
          </div>
        }
      >
        {/* Typo-Tolerant "Did You Mean" Suggestion Banner */}
        {didYouMean &&
          debouncedNamePhoneSearch &&
          didYouMean.toLowerCase() !== debouncedNamePhoneSearch.toLowerCase().trim() && (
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
                      setNamePhoneSearch(didYouMean);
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
                  setNamePhoneSearch(didYouMean);
                }}
                style={{ fontWeight: 700, fontSize: 12, borderRadius: 6 }}
              >
                Search for &ldquo;{didYouMean}&rdquo;
              </Button>
            </div>
          )}

        <Table
          loading={isLoadingEmployees}
          pagination={false}
          size="middle"
          scroll={{ x: true }}
          dataSource={isLoadingEmployees ? [] : filteredEmployees}
          columns={columns}
          onRow={(record) => ({
            onClick: () => handleOpenDetails(record),
            style: { cursor: 'pointer' },
          })}
        />

        {/* Custom Table Footer with Pagination & Show Dropdown */}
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
            {totalServerEmployees === 0
              ? 'Showing 0 employees'
              : `Showing ${totalServerEmployees > 0 ? (currentPage - 1) * pageSize + 1 : 0} to ${Math.min(currentPage * pageSize, totalServerEmployees)} of ${totalServerEmployees} employee${totalServerEmployees === 1 ? '' : 's'}`}
          </div>

          <Pagination
            current={currentPage}
            onChange={(p, ps) => {
              setCurrentPage(p);
              if (ps && ps !== pageSize) {
                setPageSize(ps);
                setCurrentPage(1);
              }
            }}
            total={totalServerEmployees}
            pageSize={pageSize}
            pageSizeOptions={['10', '20', '50', '100']}
            showSizeChanger
            showQuickJumper
          />
        </div>
      </Card>

      {/* 1. EMPLOYEE DETAILS MODAL (PIXEL PERFECT SCREENSHOT 2) */}
      {/* 1. EMPLOYEE EDIT & DETAILS MODAL (FULL COMPREHENSIVE ATTRIBUTE EDITOR) */}
      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 18, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
              {detailModalMode === 'view' ? 'View Employee Profile' : 'Edit Employee Details'}
            </span>
            <Tag color="purple" style={{ fontWeight: 700, borderRadius: 4, margin: 0 }}>
              {selectedEmployee?.employeeId || 'STAFF'}
            </Tag>
          </div>
        }
        open={isDetailsModalOpen}
        onCancel={() => setIsDetailsModalOpen(false)}
        footer={null}
        width="min(1120px, 94vw)"
        centered
        destroyOnClose
        styles={{ body: { padding: '10px 20px 18px 20px', maxHeight: '78vh', overflowY: 'auto' } }}
      >
        {selectedEmployee && (
          <Form
            form={editEmployeeForm}
            layout="vertical"
            disabled={detailModalMode === 'view'}
            onFinish={handleSaveDetails}
            onFinishFailed={({ errorFields }) => {
              const firstErr = errorFields?.[0]?.errors?.[0] || 'Please fix the highlighted fields before saving.';
              message.error(firstErr);
              const firstField = String(errorFields?.[0]?.name?.[0] || '');
              if (['description', 'aboutMe', 'servicesOffered', 'languages', 'certifications'].includes(firstField)) {
                setEditModalTab('trainer_profile');
              } else if (['workingTimeStart', 'workingTimeEnd', 'payAmount'].includes(firstField)) {
                setEditModalTab('schedule_comp');
              } else if (['specialty', 'experienceYears'].includes(firstField)) {
                setEditModalTab('experience');
              } else if (['emergencyName', 'emergencyRel', 'emergencyPhone'].includes(firstField)) {
                setEditModalTab('emergency_docs');
              } else {
                setEditModalTab('basic');
              }
            }}
          >
            {/* Top Profile Summary Card */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 18px',
                borderRadius: 'var(--radius-base)',
                backgroundColor: isDarkMode ? '#141414' : '#f8fafc',
                border: `1px solid ${isDarkMode ? '#222222' : '#e2e8f0'}`,
                marginBottom: 16,
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div
                  onClick={() => {
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.accept = 'image/*';
                    input.onchange = (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (!file.type.startsWith('image/')) {
                        message.error('Only image files (JPG, PNG) are supported.');
                        return;
                      }
                      if (file.size > 1024 * 1024) {
                        message.error('File size exceeds 1MB limit. Please upload an image under 1MB.');
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = (re) => {
                        setEditPhoto(re.target?.result);
                        message.success('Employee photo updated');
                      };
                      reader.readAsDataURL(file);
                    };
                    input.click();
                  }}
                  style={{
                    position: 'relative',
                    cursor: 'pointer',
                    borderRadius: '50%',
                    flexShrink: 0,
                  }}
                  title="Click to change employee photo"
                >
                  <Avatar
                    src={hasValidProfilePic(editPhoto || selectedEmployee.avatar) ? (editPhoto || selectedEmployee.avatar) : undefined}
                    icon={!hasValidProfilePic(editPhoto || selectedEmployee.avatar) ? <UserOutlined style={{ fontSize: 28 }} /> : undefined}
                    size={64}
                    style={{
                      border: '2px solid #722ed1',
                      backgroundColor: isDarkMode ? '#1e1b4b' : '#ede9fe',
                      color: '#6366f1',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      bottom: 0,
                      right: 0,
                      backgroundColor: '#722ed1',
                      color: '#ffffff',
                      borderRadius: '50%',
                      width: 22,
                      height: 22,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 11,
                      border: '2px solid #ffffff',
                    }}
                  >
                    <CameraOutlined />
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                    {selectedEmployee.name}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                    <Tag color="purple" style={{ borderRadius: 4, fontWeight: 600, fontSize: 11, margin: 0 }}>
                      {detailRole}
                    </Tag>
                    <Tag color={selectedEmployee.status === 'Active' ? 'green' : 'orange'} style={{ borderRadius: 4, fontWeight: 600, fontSize: 11, margin: 0 }}>
                      ● {selectedEmployee.status || 'Active'}
                    </Tag>
                    <Tag color="blue" style={{ borderRadius: 4, fontWeight: 600, fontSize: 11, margin: 0 }}>
                      {detailAccessType} Access
                    </Tag>
                  </div>
                </div>
              </div>

              {/* Right Meta Badges */}
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 11, color: isDarkMode ? '#888888' : '#64748b' }}>Employee ID</div>
                <div style={{ fontSize: 15, fontWeight: 800, color: '#722ed1', marginTop: 1 }}>{selectedEmployee.employeeId}</div>
                <div style={{ fontSize: 11, color: isDarkMode ? '#888888' : '#64748b', marginTop: 6 }}>Start Date</div>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: isDarkMode ? '#ffffff' : '#0f172a', marginTop: 1 }}>{selectedEmployee.joinDate || '05 Oct 2026'}</div>
              </div>
            </div>

            {selectedEmployee.approvalStatus === 'Pending Approval' && !isManager && (() => {
              const diffs = getPendingEditDiffs(selectedEmployee);
              return (
                <div
                  style={{
                    marginBottom: 16,
                    padding: '12px 14px',
                    borderRadius: 10,
                    backgroundColor: isDarkMode ? 'rgba(105, 48, 185, 0.14)' : '#faf5ff',
                    border: `1px solid ${isDarkMode ? 'rgba(139, 92, 246, 0.35)' : '#e9d5ff'}`,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: diffs.length > 0 ? 10 : 0 }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13, color: isDarkMode ? '#e9d5ff' : '#581c87' }}>
                        Pending Manager Submission {selectedEmployee.pendingAction ? `(${selectedEmployee.pendingAction})` : ''}
                      </div>
                      <div style={{ fontSize: 12, color: isDarkMode ? '#cbd5e1' : '#64748b' }}>
                        Submitted by {selectedEmployee.submittedByManager?.managerName || 'Manager'}
                      </div>
                    </div>
                    <Space size={8}>
                      <Button
                        danger
                        size="small"
                        loading={reviewingEmpKey === `${selectedEmployee.id || selectedEmployee._id}:reject`}
                        disabled={Boolean(reviewingEmpKey)}
                        onClick={async () => {
                          await handleReviewApproval(selectedEmployee.id || selectedEmployee._id, 'reject', 'Rejected by Gym Admin');
                          setIsDetailsModalOpen(false);
                        }}
                      >
                        Reject
                      </Button>
                      <Button
                        type="primary"
                        size="small"
                        style={{ backgroundColor: '#10b981', borderColor: '#10b981' }}
                        loading={reviewingEmpKey === `${selectedEmployee.id || selectedEmployee._id}:approve`}
                        disabled={Boolean(reviewingEmpKey)}
                        onClick={async () => {
                          await handleReviewApproval(selectedEmployee.id || selectedEmployee._id, 'approve');
                          setIsDetailsModalOpen(false);
                        }}
                      >
                        Approve
                      </Button>
                    </Space>
                  </div>
                  {diffs.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, borderTop: `1px solid ${isDarkMode ? 'rgba(139, 92, 246, 0.25)' : '#e9d5ff'}`, paddingTop: 8 }}>
                      {diffs.map((d) => (
                        <div key={d.field} style={{ fontSize: 12.5, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          <span style={{ fontWeight: 600, color: isDarkMode ? '#f1f5f9' : '#0f172a' }}>{d.label}:</span>
                          <span style={{ color: '#ef4444' }}>{d.oldValue}</span>
                          <span style={{ color: '#94a3b8' }}>→</span>
                          <span style={{ color: '#10b981', fontWeight: 600 }}>{d.newValue}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Comprehensive Tabbed Sections */}
            <Tabs
              activeKey={editModalTab}
              onChange={setEditModalTab}
              tabBarGutter={14}
              more={{ icon: null }}
              destroyInactiveTabPane={false}
              items={[
                {
                  key: 'basic',
                  forceRender: true,
                  label: (
                    <span style={{ fontWeight: 600, fontSize: 13 }}>
                      <UserOutlined /> Basic & Role
                    </span>
                  ),
                  children: (
                    <div style={{ paddingTop: 8 }}>
                      <Row gutter={16}>
                        <Col xs={24} sm={12}>
                          <Form.Item
                            label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Employee Full Name</span>}
                            name="name"
                            rules={[{ required: true, message: 'Please enter employee name' }]}
                            style={{ marginBottom: 14 }}
                          >
                            <Input placeholder="Full name" style={{ height: 40, borderRadius: 'var(--radius-base)' }} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={12}>
                          <Form.Item
                            label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Phone Number</span>}
                            required
                            style={{ marginBottom: 14 }}
                          >
                            <Input.Group compact style={{ display: 'flex' }}>
                              <Form.Item name="countryCode" initialValue="+91" noStyle>
                                <Select style={{ width: '35%', height: 40 }}>
                                  <Option value="+91">+91</Option>
                                  <Option value="+1">+1</Option>
                                  <Option value="+44">+44</Option>
                                  <Option value="+971">+971</Option>
                                </Select>
                              </Form.Item>
                              <Form.Item name="phone" noStyle rules={[{ required: true, message: 'Enter phone' }]}>
                                <Input placeholder="9876543210" style={{ width: '65%', height: 40, borderRadius: '0 8px 8px 0' }} />
                              </Form.Item>
                            </Input.Group>
                          </Form.Item>
                        </Col>
                      </Row>

                      <Row gutter={16}>
                        <Col xs={24} sm={12}>
                          <Form.Item
                            label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Email Address</span>}
                            name="email"
                            rules={[{ required: true, type: 'email', message: 'Valid email required' }]}
                            style={{ marginBottom: 14 }}
                          >
                            <Input placeholder="email@gymezy.com" style={{ height: 40, borderRadius: 'var(--radius-base)' }} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={6}>
                          <Form.Item label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Gender</span>} name="gender" initialValue="Male" style={{ marginBottom: 14 }}>
                            <Select style={{ height: 40 }}>
                              <Option value="Male">Male</Option>
                              <Option value="Female">Female</Option>
                              <Option value="Other">Other</Option>
                            </Select>
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={6}>
                          <Form.Item label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Employment Type</span>} name="type" initialValue="Full-Time" style={{ marginBottom: 14 }}>
                            <Select
                              style={{ height: 40 }}
                              onChange={(val) => {
                                setDetailEmpType(val);
                                const vLower = (val || '').toLowerCase();
                                const isTemp = vLower === 'temporary' || vLower === 'part-time' || vLower === 'parttime';
                                if (isTrainerRole(detailRole)) {
                                  setShowTrainerShowcaseTab(!isTemp);
                                } else {
                                  setShowTrainerShowcaseTab(false);
                                }
                              }}
                            >
                              <Option value="Full-Time">Full-Time</Option>
                              <Option value="Part-Time">Part-Time</Option>
                              <Option value="Temporary">Temporary</Option>
                            </Select>
                          </Form.Item>
                        </Col>
                      </Row>

                      <Row gutter={16}>
                        <Col xs={24} sm={12}>
                          <Form.Item label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Role / Designation</span>} required style={{ marginBottom: 14 }}>
                            <Select
                              disabled={isManager}
                              value={detailRole}
                              onChange={(newRole) => {
                                setDetailRole(newRole);
                                setDetailAccessType(computeAccessTypeFromRole(newRole));
                                const isNowTrainer = isTrainerRole(newRole);
                                setShowTrainerShowcaseTab(isNowTrainer);
                                if (!isNowTrainer && (editActiveTab === 'trainer_profile' || editActiveTab === 'trainer_pricing')) {
                                  setEditActiveTab('personal');
                                }
                              }}
                              style={{ height: 40 }}
                            >
                              <Option value="Manager">Manager</Option>
                              <Option value="Trainer">Trainer</Option>
                            </Select>
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={12}>
                          <Form.Item label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Platform Status</span>} name="status" initialValue="Active" style={{ marginBottom: 14 }}>
                            <Select disabled={isManager} style={{ height: 40 }}>
                              <Option value="Active">Active (Live in System)</Option>
                              <Option value="Inactive">Inactive</Option>
                              <Option value="On Leave">On Leave</Option>
                              <Option value="Suspended">Suspended</Option>
                            </Select>
                          </Form.Item>
                        </Col>
                      </Row>

                      {detailRole === 'Manager' && !isManager && (
                        <Card
                          size="small"
                          style={{
                            marginBottom: 16,
                            borderRadius: 'var(--radius-base)',
                            backgroundColor: isDarkMode ? '#1e1b4b' : '#f5f3ff',
                            borderColor: isDarkMode ? '#4338ca' : '#c7d2fe',
                          }}
                        >
                          <div style={{ fontWeight: 700, fontSize: 13, color: '#4f46e5', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                            <CrownOutlined /> Manager Delegation Permissions (Admin Approval Required)
                          </div>
                          <div style={{ fontSize: 11.5, color: isDarkMode ? '#c7d2fe' : '#475569', marginBottom: 12 }}>
                            Check the operations that require your (Gym Admin) approval before taking effect. Uncheck to allow direct manager execution.
                          </div>
                          <Row gutter={[12, 10]}>
                            <Col xs={24} sm={12}>
                              <Form.Item name="requireStaffApproval" valuePropName="checked" style={{ marginBottom: 8 }}>
                                <Checkbox style={{ fontSize: 12 }}>Staff & Trainers (Add/Edit/Remove)</Checkbox>
                              </Form.Item>
                            </Col>
                            <Col xs={24} sm={12}>
                              <Form.Item name="requirePlanSwitchApproval" valuePropName="checked" style={{ marginBottom: 8 }}>
                                <Checkbox style={{ fontSize: 12 }}>Plan Switches & Prorations</Checkbox>
                              </Form.Item>
                            </Col>
                            <Col xs={24} sm={12}>
                              <Form.Item name="requireCancellationApproval" valuePropName="checked" style={{ marginBottom: 8 }}>
                                <Checkbox style={{ fontSize: 12 }}>Cancellations & Refund Claims</Checkbox>
                              </Form.Item>
                            </Col>
                            <Col xs={24} sm={12}>
                              <Form.Item name="requireProfileEditApproval" valuePropName="checked" style={{ marginBottom: 8 }}>
                                <Checkbox style={{ fontSize: 12 }}>Gym Profile & Operating Timings</Checkbox>
                              </Form.Item>
                            </Col>
                          </Row>
                        </Card>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'experience',
                  label: (
                    <span style={{ fontWeight: 600, fontSize: 13 }}>
                      <IdcardOutlined /> Professional & Experience
                    </span>
                  ),
                  children: (
                    <div style={{ paddingTop: 8 }}>
                      <Row gutter={16}>
                        <Col xs={24} sm={14}>
                          <Form.Item
                            label={
                              <span style={{ fontWeight: 600, fontSize: 12.5 }}>
                                {detailRole === 'Manager'
                                  ? 'Administrative & Operations Skills'
                                  : isTrainerRole(detailRole)
                                    ? 'Fitness Specialization / Training Focus'
                                    : 'Specialization / Key Skills'}
                              </span>
                            }
                            name="specialty"
                            style={{ marginBottom: 14 }}
                          >
                            <Input
                              placeholder={
                                detailRole === 'Manager'
                                  ? 'e.g. Gym Operations, Staff Management, Customer Retention'
                                  : isTrainerRole(detailRole)
                                    ? 'e.g. Strength Training, HIIT, Yoga, Nutrition'
                                    : 'e.g. Facility Maintenance, Front Desk Greeting'
                              }
                              style={{ height: 40, borderRadius: 'var(--radius-base)' }}
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={10}>
                          <Form.Item label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Years of Experience</span>} name="experienceYears" style={{ marginBottom: 14 }}>
                            <Input placeholder="e.g. 3 Years" style={{ height: 40, borderRadius: 'var(--radius-base)' }} />
                          </Form.Item>
                        </Col>
                      </Row>

                      <div style={{ marginTop: 16, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 700, fontSize: 13, color: '#722ed1', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <CalendarOutlined /> Previous Employment Details
                        </span>
                        <Button
                          size="small"
                          type="dashed"
                          icon={<PlusOutlined />}
                          onClick={() =>
                            setEditPrevEmployments((prev) => [
                              ...prev,
                              { id: Date.now(), companyName: '', designation: '', experience: '' },
                            ])
                          }
                          style={{
                            borderRadius: 'var(--radius-base)',
                            fontWeight: 600,
                            fontSize: 11.5,
                            color: '#722ed1',
                            borderColor: '#722ed1',
                          }}
                        >
                          Add Another
                        </Button>
                      </div>

                      {editPrevEmployments.map((emp, index) => (
                        <div
                          key={emp.id}
                          style={{
                            position: 'relative',
                            backgroundColor: isDarkMode ? '#1a1a1a' : '#f8fafc',
                            border: `1px solid ${isDarkMode ? '#2d2d2d' : '#e2e8f0'}`,
                            borderRadius: 8,
                            padding: '10px 12px 2px',
                            marginBottom: 10,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                            <span style={{ fontSize: 11.5, fontWeight: 700, color: '#722ed1' }}>
                              Employment #{index + 1}
                            </span>
                            {editPrevEmployments.length > 1 && (
                              <Button
                                type="text"
                                danger
                                size="small"
                                icon={<DeleteOutlined />}
                                onClick={() => setEditPrevEmployments((prev) => prev.filter((e) => e.id !== emp.id))}
                                style={{ height: 22, padding: '0 6px', fontSize: 11 }}
                              >
                                Remove
                              </Button>
                            )}
                          </div>

                          <Row gutter={12}>
                            <Col xs={24} sm={8}>
                              <div style={{ marginBottom: 8 }}>
                                <div style={{ fontWeight: 600, fontSize: 12, marginBottom: 4, color: isDarkMode ? '#e2e8f0' : '#334155' }}>
                                  Company Name
                                </div>
                                <Input
                                  placeholder="e.g. Gold's Gym"
                                  value={emp.companyName}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setEditPrevEmployments((prev) =>
                                      prev.map((item) => (item.id === emp.id ? { ...item, companyName: val } : item))
                                    );
                                  }}
                                  style={{
                                    height: 38,
                                    borderRadius: 'var(--radius-base)',
                                    backgroundColor: isDarkMode ? '#1e1e1e' : '#ffffff',
                                  }}
                                />
                              </div>
                            </Col>
                            <Col xs={24} sm={8}>
                              <div style={{ marginBottom: 8 }}>
                                <div style={{ fontWeight: 600, fontSize: 12, marginBottom: 4, color: isDarkMode ? '#e2e8f0' : '#334155' }}>
                                  Designation
                                </div>
                                <Input
                                  placeholder="e.g. Senior Trainer"
                                  value={emp.designation}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setEditPrevEmployments((prev) =>
                                      prev.map((item) => (item.id === emp.id ? { ...item, designation: val } : item))
                                    );
                                  }}
                                  style={{
                                    height: 38,
                                    borderRadius: 'var(--radius-base)',
                                    backgroundColor: isDarkMode ? '#1e1e1e' : '#ffffff',
                                  }}
                                />
                              </div>
                            </Col>
                            <Col xs={24} sm={8}>
                              <div style={{ marginBottom: 8 }}>
                                <div style={{ fontWeight: 600, fontSize: 12, marginBottom: 4, color: isDarkMode ? '#e2e8f0' : '#334155' }}>
                                  Years of Experience
                                </div>
                                <Input
                                  placeholder="e.g. 2 Years, 6 Months"
                                  value={emp.experience ?? ''}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setEditPrevEmployments((prev) =>
                                      prev.map((item) => (item.id === emp.id ? { ...item, experience: val } : item))
                                    );
                                  }}
                                  style={{ width: '100%', height: 38, borderRadius: 'var(--radius-base)' }}
                                />
                              </div>
                            </Col>
                          </Row>
                        </div>
                      ))}
                    </div>
                  ),
                },
                {
                  key: 'schedule_comp',
                  forceRender: true,
                  label: (
                    <span style={{ fontWeight: 600, fontSize: 13 }}>
                      <ClockCircleOutlined /> Schedule &amp; Pay
                    </span>
                  ),
                  children: (
                    <div style={{ paddingTop: 8 }}>
                      <Row gutter={16}>
                        <Col xs={24} sm={12}>
                          <Form.Item
                            label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Shift Start Time</span>}
                            name="workingTimeStart"
                            style={{ marginBottom: 14 }}
                          >
                            <StringTimePicker placeholder="09:00 AM" />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={12}>
                          <Form.Item
                            label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Shift End Time</span>}
                            name="workingTimeEnd"
                            style={{ marginBottom: 14 }}
                          >
                            <StringTimePicker placeholder="06:00 PM" />
                          </Form.Item>
                        </Col>
                      </Row>

                      <div style={{ marginBottom: 16 }}>
                        <div style={{ fontWeight: 600, fontSize: 12.5, marginBottom: 8 }}>
                          Assigned Working Days
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => {
                            const active = Array.isArray(editWorkingDays) && editWorkingDays.includes(day);
                            return (
                              <Button
                                key={day}
                                size="small"
                                type={active ? 'primary' : 'default'}
                                disabled={detailModalMode === 'view'}
                                onClick={() => {
                                  setEditWorkingDays((prev) =>
                                    Array.isArray(prev) && prev.includes(day)
                                      ? prev.filter((d) => d !== day)
                                      : [...(Array.isArray(prev) ? prev : []), day]
                                  );
                                }}
                                style={{
                                  borderRadius: 8,
                                  fontWeight: 600,
                                  backgroundColor: active ? '#722ed1' : undefined,
                                  borderColor: active ? '#722ed1' : undefined,
                                }}
                              >
                                {day}
                              </Button>
                            );
                          })}
                        </div>
                      </div>

                      <Row gutter={16}>
                        <Col xs={24} sm={12}>
                          <Form.Item
                            label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Compensation Model</span>}
                            name="payType"
                            style={{ marginBottom: 14 }}
                          >
                            <Select
                              options={[
                                { value: 'Monthly', label: 'Monthly Salary' },
                                { value: 'Hourly', label: 'Hourly Rate' },
                                { value: 'Per Session', label: 'Per Session' },
                                { value: 'Commission', label: 'Commission' },
                              ]}
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={12}>
                          <Form.Item
                            label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Salary / Pay (₹)</span>}
                            name="payAmount"
                            style={{ marginBottom: 14 }}
                          >
                            <InputNumber
                              prefix="₹"
                              min={0}
                              style={{ width: '100%' }}
                              formatter={(val) => `${val}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                              parser={(val) => val.replace(/₹\s?|(,*)/g, '')}
                            />
                          </Form.Item>
                        </Col>
                      </Row>
                    </div>
                  ),
                },
                ...(isTrainerRole(detailRole) && showTrainerShowcaseTab
                  ? [
                    {
                      key: 'trainer_profile',
                      label: (
                        <span style={{ fontWeight: 600, fontSize: 13 }}>
                          <CrownOutlined /> Trainer Profile & Showcase
                        </span>
                      ),
                      children: (
                        <div style={{ paddingTop: 8 }}>
                          <Form.Item
                            label={
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', gap: 12 }}>
                                <span style={{ fontWeight: 600, fontSize: 12.5 }}>About Me / Trainer Description</span>
                                <span style={{ fontSize: 11.5, fontWeight: 600, color: countWords(detailDescWatch) >= 50 ? '#10b981' : '#f59e0b' }}>
                                  {countWords(detailDescWatch)} / 50 words min
                                </span>
                              </div>
                            }
                            name="description"
                            rules={[
                              { required: true, message: 'About Me is required' },
                              {
                                validator: (_, val) =>
                                  countWords(val) >= 50
                                    ? Promise.resolve()
                                    : Promise.reject(new Error(`About Me must be at least 50 words (${countWords(val)}/50)`)),
                              },
                            ]}
                            style={{ marginBottom: 14 }}
                          >
                            <TextArea
                              rows={3}
                              placeholder="Describe training philosophy, specialties, and coaching background (minimum 50 words)."
                              style={{ borderRadius: 'var(--radius-base)' }}
                            />
                          </Form.Item>

                          <Row gutter={16}>
                            <Col xs={24} sm={14}>
                              <Form.Item
                                label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Services Offered</span>}
                                name="servicesOffered"
                                rules={[{ required: true, type: 'array', min: 1, message: 'Select at least 1 service' }]}
                                style={{ marginBottom: 14 }}
                              >
                                <Select mode="multiple" placeholder="Select services" style={{ width: '100%' }}>
                                  <Option value="Weight Loss Program">Weight Loss Program</Option>
                                  <Option value="Muscle Gain">Muscle Gain</Option>
                                  <Option value="Strength Training">Strength Training</Option>
                                  <Option value="Fat Loss">Fat Loss</Option>
                                  <Option value="HIIT Workouts">HIIT Workouts</Option>
                                  <Option value="Diet & Nutrition">Diet & Nutrition</Option>
                                  <Option value="Body Transformation">Body Transformation</Option>
                                </Select>
                              </Form.Item>
                            </Col>
                            <Col xs={24} sm={10}>
                              <Form.Item
                                label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Languages</span>}
                                name="languages"
                                rules={[{ required: true, type: 'array', min: 1, message: 'Select at least 1 language' }]}
                                style={{ marginBottom: 14 }}
                              >
                                <Select mode="tags" placeholder="Languages" style={{ width: '100%' }}>
                                  <Option value="English">English</Option>
                                  <Option value="Hindi">Hindi</Option>
                                  <Option value="Tamil">Tamil</Option>
                                  <Option value="Telugu">Telugu</Option>
                                  <Option value="Kannada">Kannada</Option>
                                </Select>
                              </Form.Item>
                            </Col>
                          </Row>

                          <Form.Item
                            label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Certifications</span>}
                            name="certifications"
                            rules={[{ required: true, type: 'array', min: 1, message: 'Add at least 1 certification' }]}
                            style={{ marginBottom: 14 }}
                          >
                            <Select
                              mode="tags"
                              placeholder="Type certification (e.g. ACE, ISSA, CPR) or select below"
                              notFoundContent={null}
                              style={{ width: '100%' }}
                            >
                              <Option value="ACE Certified Personal Trainer">ACE Certified Personal Trainer</Option>
                              <Option value="ISSA Certified Fitness Trainer">ISSA Certified Fitness Trainer</Option>
                              <Option value="ACSM Certified Personal Trainer">ACSM Certified Personal Trainer</Option>
                              <Option value="NASM Certified Personal Trainer">NASM Certified Personal Trainer</Option>
                              <Option value="CSCS (Strength & Conditioning)">CSCS (Strength & Conditioning)</Option>
                              <Option value="CPR / AED Certified">CPR / AED Certified</Option>
                              <Option value="Yoga Alliance RYT 200">Yoga Alliance RYT 200</Option>
                              <Option value="CrossFit Level 1 Coach">CrossFit Level 1 Coach</Option>
                            </Select>
                          </Form.Item>
                        </div>
                      ),
                    },
                  ]
                  : []),
                ...((selectedEmployee?.type === 'Part-Time' || selectedEmployee?.type === 'Temporary')
                  ? [
                      {
                        key: 'schedule_pay',
                  label: (
                    <span style={{ fontWeight: 600, fontSize: 13 }}>
                      <ClockCircleOutlined /> Schedule & Compensation
                    </span>
                  ),
                  children: (
                    <div style={{ paddingTop: 8 }}>
                      <Row gutter={16}>
                        <Col xs={24} sm={12}>
                          <Form.Item
                            label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Shift Start Time</span>}
                            name="workingTimeStart"
                            initialValue="06:00 AM"
                            rules={[{ required: true, message: 'Select shift start time' }]}
                            style={{ marginBottom: 14 }}
                          >
                            <StringTimePicker placeholder="Select start time" style={{ height: 40 }} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={12}>
                          <Form.Item
                            label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Shift End Time</span>}
                            name="workingTimeEnd"
                            initialValue="02:00 PM"
                            dependencies={['workingTimeStart']}
                            rules={[
                              { required: true, message: 'Select shift end time' },
                              ({ getFieldValue }) => ({
                                validator(_, value) {
                                  const startMins = parseTimeStringToMinutes(getFieldValue('workingTimeStart'));
                                  const endMins = parseTimeStringToMinutes(value);
                                  if (!value || startMins < 0 || endMins > startMins) {
                                    return Promise.resolve();
                                  }
                                  return Promise.reject(new Error('Shift End Time must be after Shift Start Time'));
                                },
                              }),
                            ]}
                            style={{ marginBottom: 14 }}
                          >
                            <StringTimePicker placeholder="Select end time" style={{ height: 40 }} />
                          </Form.Item>
                        </Col>
                      </Row>

                      {/* Working Days Selector */}
                      <div style={{ marginBottom: 16 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 600, color: isDarkMode ? '#cccccc' : '#334155', marginBottom: 8 }}>
                          Assigned Working Days
                        </div>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => {
                            const isSelected = editWorkingDays.includes(day);
                            return (
                              <button
                                key={day}
                                type="button"
                                onClick={() => {
                                  if (isSelected) {
                                    setEditWorkingDays(editWorkingDays.filter((d) => d !== day));
                                  } else {
                                    setEditWorkingDays([...editWorkingDays, day]);
                                  }
                                }}
                                style={{
                                  padding: '6px 14px',
                                  borderRadius: 8,
                                  border: `1.5px solid ${isSelected ? '#722ed1' : isDarkMode ? '#333' : '#d0d7de'}`,
                                  backgroundColor: isSelected ? '#722ed1' : isDarkMode ? '#1e1e1e' : '#ffffff',
                                  color: isSelected ? '#ffffff' : isDarkMode ? '#cccccc' : '#334155',
                                  fontWeight: 700,
                                  fontSize: 12,
                                  cursor: 'pointer',
                                  transition: 'all 0.15s ease',
                                }}
                              >
                                {day}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <Row gutter={16}>
                        <Col xs={24} sm={12}>
                          <Form.Item label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Compensation Model</span>} name="payType" initialValue="Monthly" style={{ marginBottom: 14 }}>
                            <Select style={{ height: 40 }}>
                              <Option value="Monthly">Monthly Fixed Salary</Option>
                              {isTrainerRole(detailRole) && <Option value="Session">Per Session / Personal Training</Option>}
                              <Option value="Hourly">Hourly Rate</Option>
                              <Option value="Daily">Daily Pay</Option>
                            </Select>
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={12}>
                          <Form.Item label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Salary / Pay Amount (₹)</span>} name="payAmount" initialValue={25000} style={{ marginBottom: 14 }}>
                            <InputNumber
                              prefix="₹"
                              formatter={formatAmountWithCommas}
                              parser={parseAmountWithoutCommas}
                              style={{ width: '100%', height: 40, borderRadius: 'var(--radius-base)' }}
                            />
                          </Form.Item>
                        </Col>
                      </Row>

                      <Form.Item label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Internal Admin Notes</span>} name="notes" style={{ marginBottom: 10 }}>
                        <TextArea rows={2} placeholder="Optional internal notes about shift, performance, or agreements" />
                      </Form.Item>
                    </div>
                  ),
                },
                    ]
                  : []),
                {
                  key: 'emergency_docs',
                  label: (
                    <span style={{ fontWeight: 600, fontSize: 13 }}>
                      <PaperClipOutlined /> Emergency & Documents
                    </span>
                  ),
                  children: (
                    <div style={{ paddingTop: 8 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 700, color: '#722ed1', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
                        <TeamOutlined /> Emergency Contact Details
                      </div>

                      <Row gutter={12}>
                        <Col xs={24} sm={8}>
                          <Form.Item label={<span style={{ fontWeight: 600, fontSize: 12 }}>Contact Person Name</span>} name="emergencyName" style={{ marginBottom: 12 }}>
                            <Input placeholder="Full name" style={{ height: 38, borderRadius: 'var(--radius-base)' }} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={8}>
                          <Form.Item label={<span style={{ fontWeight: 600, fontSize: 12 }}>Relationship</span>} name="emergencyRel" style={{ marginBottom: 12 }}>
                            <Input placeholder="e.g. Spouse / Brother" style={{ height: 38, borderRadius: 'var(--radius-base)' }} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} sm={8}>
                          <Form.Item label={<span style={{ fontWeight: 600, fontSize: 12 }}>Emergency Phone</span>} name="emergencyPhone" style={{ marginBottom: 12 }}>
                            <Input placeholder="+91 98765 43210" style={{ height: 38, borderRadius: 'var(--radius-base)' }} />
                          </Form.Item>
                        </Col>
                      </Row>

                      {/* Documents Section */}
                      <div style={{ borderTop: `1px solid ${isDarkMode ? '#222222' : '#f1f5f9'}`, paddingTop: 14, marginTop: 8 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 700, color: '#722ed1', display: 'flex', alignItems: 'center', gap: 6 }}>
                            <PaperClipOutlined /> Attached Documents ({editEmpDocs.length})
                          </div>
                          <Button
                            size="small"
                            type="primary"
                            ghost
                            icon={<PaperClipOutlined />}
                            onClick={() => openAttachDocModal('edit_emp')}
                            style={{
                              borderRadius: 'var(--radius-base)',
                              fontWeight: 600,
                              fontSize: 12,
                              borderColor: '#722ed1',
                              color: '#722ed1',
                            }}
                          >
                            Attach New Document
                          </Button>
                        </div>

                        {editEmpDocs.length > 0 ? (
                          <div style={{ width: '100%', overflow: 'hidden', borderRadius: 8, border: `1px solid ${isDarkMode ? '#333333' : '#f0f0f0'}` }}>
                            <Table
                              size="small"
                              pagination={false}
                              dataSource={editEmpDocs}
                              columns={[
                                {
                                  title: 'Document Type',
                                  dataIndex: 'docType',
                                  key: 'docType',
                                  width: 150,
                                  ellipsis: true,
                                  render: (t) => <span style={{ fontWeight: 600 }}>{t}</span>,
                                },
                                {
                                  title: 'Doc Number',
                                  dataIndex: 'docNum',
                                  key: 'docNum',
                                  width: 130,
                                  ellipsis: true,
                                  render: (n) => <span style={{ fontFamily: 'monospace' }}>{n || '—'}</span>,
                                },
                                {
                                  title: 'File Name',
                                  dataIndex: 'fileName',
                                  key: 'fileName',
                                  ellipsis: true,
                                  render: (f, rec) => (
                                    <span
                                      title={f}
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 6,
                                        color: '#1677ff',
                                        cursor: 'pointer',
                                        maxWidth: '100%',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap',
                                      }}
                                      onClick={() => handleViewDocument(rec)}
                                    >
                                      {renderDocIcon(f)}
                                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f}</span>
                                    </span>
                                  ),
                                },
                                {
                                  title: 'Action',
                                  key: 'action',
                                  width: 60,
                                  align: 'center',
                                  render: (_, rec) => (
                                    <Button
                                      type="text"
                                      size="small"
                                      danger
                                      icon={<DeleteOutlined />}
                                      onClick={() => setEditEmpDocs(editEmpDocs.filter((d) => d.key !== rec.key && d._id !== rec._id))}
                                    />
                                  ),
                                },
                              ]}
                            />
                          </div>
                        ) : (
                          <div
                            style={{
                              padding: '16px',
                              textAlign: 'center',
                              borderRadius: 'var(--radius-base)',
                              backgroundColor: isDarkMode ? '#141414' : '#fafafa',
                              border: `1px dashed ${isDarkMode ? '#262626' : '#e2e8f0'}`,
                              color: isDarkMode ? '#888888' : '#64748b',
                              fontSize: 12.5,
                            }}
                          >
                            No documents attached yet. Click "Attach New Document" to add ID proofs, certificates, or salary slips.
                          </div>
                        )}
                      </div>
                    </div>
                  ),
                },
                ...(isTrainerRole(detailRole)
                  ? [
                    {
                      key: 'trainer_pricing',
                      forceRender: true,
                      label: (
                        <span style={{ fontWeight: 600, fontSize: 13, color: '#722ed1' }}>
                          <DollarOutlined /> Membership Tier Rates
                        </span>
                      ),
                      children: (
                        <div style={{ paddingTop: 8 }}>
                          <Alert
                            type="info"
                            showIcon
                            message="Member Personal Training Pricing per Membership Tier"
                            description="Specify what members are charged when they add this trainer to their Standard Membership package. These rates reflect directly in the user mobile app booking screen."
                            style={{ marginBottom: 16, borderRadius: 'var(--radius-base)' }}
                          />
                          <Row gutter={16}>
                            <Col xs={24} sm={12}>
                              <Form.Item
                                label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Monthly Plan Add-on (₹)</span>}
                                name="trainerMonthly"
                                initialValue={0}
                                style={{ marginBottom: 14 }}
                              >
                                <InputNumber
                                  prefix="₹"
                                  placeholder="e.g. 1,500"
                                  min={0}
                                  formatter={formatAmountWithCommas}
                                  parser={parseAmountWithoutCommas}
                                  style={{ width: '100%', height: 40, borderRadius: 'var(--radius-base)' }}
                                />
                              </Form.Item>
                            </Col>
                            <Col xs={24} sm={12}>
                              <Form.Item
                                label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Quarterly Plan Add-on (₹)</span>}
                                name="trainerQuarterly"
                                initialValue={0}
                                style={{ marginBottom: 14 }}
                              >
                                <InputNumber
                                  prefix="₹"
                                  placeholder="e.g. 4,000"
                                  min={0}
                                  formatter={formatAmountWithCommas}
                                  parser={parseAmountWithoutCommas}
                                  style={{ width: '100%', height: 40, borderRadius: 'var(--radius-base)' }}
                                />
                              </Form.Item>
                            </Col>
                          </Row>
                          <Row gutter={16}>
                            <Col xs={24} sm={12}>
                              <Form.Item
                                label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Half Yearly Plan Add-on (₹)</span>}
                                name="trainerHalfYearly"
                                initialValue={0}
                                style={{ marginBottom: 14 }}
                              >
                                <InputNumber
                                  prefix="₹"
                                  placeholder="e.g. 7,500"
                                  min={0}
                                  formatter={formatAmountWithCommas}
                                  parser={parseAmountWithoutCommas}
                                  style={{ width: '100%', height: 40, borderRadius: 'var(--radius-base)' }}
                                />
                              </Form.Item>
                            </Col>
                            <Col xs={24} sm={12}>
                              <Form.Item
                                label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Annual Plan Add-on (₹)</span>}
                                name="trainerAnnual"
                                initialValue={0}
                                style={{ marginBottom: 14 }}
                              >
                                <InputNumber
                                  prefix="₹"
                                  placeholder="e.g. 14,000"
                                  min={0}
                                  formatter={formatAmountWithCommas}
                                  parser={parseAmountWithoutCommas}
                                  style={{ width: '100%', height: 40, borderRadius: 'var(--radius-base)' }}
                                />
                              </Form.Item>
                            </Col>
                          </Row>
                          <Row gutter={16}>
                            <Col xs={24} sm={12}>
                              <Form.Item
                                label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Single Session Rate (₹)</span>}
                                name="trainerSingleSession"
                                initialValue={0}
                                style={{ marginBottom: 14 }}
                              >
                                <InputNumber
                                  prefix="₹"
                                  placeholder="e.g. 200"
                                  min={0}
                                  formatter={formatAmountWithCommas}
                                  parser={parseAmountWithoutCommas}
                                  style={{ width: '100%', height: 40, borderRadius: 'var(--radius-base)' }}
                                />
                              </Form.Item>
                            </Col>
                          </Row>
                        </div>
                      ),
                    },
                    {
                      key: 'trainer_ratings',
                      label: (
                        <span style={{ fontWeight: 600, fontSize: 13, color: '#f59e0b' }}>
                          <StarFilled /> Ratings ({selectedEmployee.reviewsCount || 0})
                        </span>
                      ),
                      children: (() => {
                        const reviews = Array.isArray(selectedEmployee.ratings) ? selectedEmployee.ratings : [];
                        const totalReviews = Number(selectedEmployee.reviewsCount ?? reviews.length) || 0;
                        const avgRating = totalReviews > 0 ? Number(selectedEmployee.rating || 0) : 0;
                        return (
                          <div style={{ paddingTop: 8 }}>
                            <Row gutter={16} style={{ marginBottom: 16 }}>
                              <Col xs={24} sm={8}>
                                <div
                                  style={{
                                    padding: '16px',
                                    borderRadius: 10,
                                    textAlign: 'center',
                                    backgroundColor: isDarkMode ? '#141414' : '#f8fafc',
                                    border: `1px solid ${isDarkMode ? '#27272a' : '#e2e8f0'}`,
                                  }}
                                >
                                  <div style={{ fontSize: 32, fontWeight: 800, color: '#f59e0b', lineHeight: 1.1 }}>
                                    {avgRating.toFixed(1)}
                                  </div>
                                  <div style={{ fontSize: 12, color: isDarkMode ? '#94a3b8' : '#64748b', marginTop: 4 }}>
                                    Based on {totalReviews} review{totalReviews === 1 ? '' : 's'}
                                  </div>
                                </div>
                              </Col>
                              <Col xs={24} sm={16}>
                                <div
                                  style={{
                                    padding: '12px 16px',
                                    borderRadius: 10,
                                    backgroundColor: isDarkMode ? '#141414' : '#f8fafc',
                                    border: `1px solid ${isDarkMode ? '#27272a' : '#e2e8f0'}`,
                                  }}
                                >
                                  {[5, 4, 3, 2, 1].map((star) => {
                                    const count = reviews.filter((r) => Math.round(Number(r.rating || 0)) === star).length;
                                    const pct = reviews.length > 0 ? Math.round((count / reviews.length) * 100) : 0;
                                    return (
                                      <div key={star} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: star === 1 ? 0 : 4 }}>
                                        <span style={{ fontSize: 12, width: 28, fontWeight: 600 }}>{star}★</span>
                                        <Progress percent={pct} showInfo={false} size="small" strokeColor="#f59e0b" style={{ flex: 1, margin: 0 }} />
                                        <span style={{ fontSize: 11.5, width: 28, textAlign: 'right', color: isDarkMode ? '#94a3b8' : '#64748b' }}>
                                          {count}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              </Col>
                            </Row>

                            {reviews.length === 0 ? (
                              <div
                                style={{
                                  padding: '24px 16px',
                                  textAlign: 'center',
                                  borderRadius: 10,
                                  border: `1px dashed ${isDarkMode ? '#333333' : '#cbd5e1'}`,
                                  color: isDarkMode ? '#94a3b8' : '#64748b',
                                  fontSize: 13,
                                }}
                              >
                                No member reviews submitted yet for this trainer.
                              </div>
                            ) : (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 280, overflowY: 'auto' }}>
                                {reviews.map((rev, idx) => (
                                  <div
                                    key={rev._id || idx}
                                    style={{
                                      padding: '12px 14px',
                                      borderRadius: 10,
                                      backgroundColor: isDarkMode ? '#141414' : '#ffffff',
                                      border: `1px solid ${isDarkMode ? '#27272a' : '#e2e8f0'}`,
                                    }}
                                  >
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                      <div style={{ fontWeight: 700, fontSize: 13, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                                        {rev.userName || 'Member'}
                                        {rev.bookingType ? (
                                          <Tag style={{ marginLeft: 8, fontSize: 11 }}>{rev.bookingType}</Tag>
                                        ) : null}
                                      </div>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <span style={{ color: '#f59e0b', fontWeight: 700, fontSize: 12.5 }}>
                                          ★ {Number(rev.rating || 0).toFixed(1)}
                                        </span>
                                        <span style={{ fontSize: 11, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
                                          {rev.createdAt ? new Date(rev.createdAt).toLocaleDateString('en-IN') : rev.date || 'Recent'}
                                        </span>
                                      </div>
                                    </div>
                                    {rev.comment ? (
                                      <div style={{ fontSize: 12.5, color: isDarkMode ? '#cbd5e1' : '#334155', lineHeight: 1.45 }}>
                                        {rev.comment}
                                      </div>
                                    ) : null}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })(),
                    },
                  ]
                  : []),
                {
                  key: 'emp_attendance',
                  label: (
                    <span style={{ fontWeight: 600, fontSize: 13 }}>
                      <ClockCircleOutlined /> Attendance ({empAttendanceLogs.length})
                    </span>
                  ),
                  children: (
                    <div style={{ paddingTop: 8 }}>
                      <Table
                        dataSource={empAttendanceLogs}
                        rowKey="_id"
                        loading={isLoadingEmpAttendance}
                        pagination={{ pageSize: 5 }}
                        size="small"
                        locale={{ emptyText: 'No attendance records found for this employee yet.' }}
                        columns={[
                          {
                            title: 'Date',
                            dataIndex: 'checkInTime',
                            key: 'date',
                            render: (t) =>
                              t ? new Date(t).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-',
                          },
                          {
                            title: 'Check-In',
                            dataIndex: 'checkInTime',
                            key: 'checkIn',
                            render: (t) =>
                              t ? new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '-',
                          },
                          {
                            title: 'Check-Out',
                            dataIndex: 'checkOutTime',
                            key: 'checkOut',
                            render: (t) =>
                              t ? new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—',
                          },
                          {
                            title: 'Duration',
                            dataIndex: 'durationStr',
                            key: 'duration',
                            render: (d) => <span style={{ fontWeight: 600 }}>{d || 'On Shift'}</span>,
                          },
                          {
                            title: 'Status',
                            dataIndex: 'status',
                            key: 'status',
                            render: (s) => (
                              <Tag color={s === 'Checked-In' ? 'success' : 'blue'} style={{ fontWeight: 700 }}>
                                {s === 'Checked-In' ? 'ON SHIFT' : 'COMPLETED'}
                              </Tag>
                            ),
                          },
                        ]}
                      />
                    </div>
                  ),
                },
              ]}
            />

            {/* Modal Actions */}
            {detailModalMode !== 'view' && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 14,
                  marginTop: 20,
                  paddingTop: 14,
                  borderTop: `1px solid ${isDarkMode ? '#222222' : '#f1f5f9'}`,
                }}
              >
                {selectedEmployee?.status !== 'Inactive' ? (
                  <Button
                    danger
                    icon={<PoweroffOutlined />}
                    loading={isDeactivating}
                    onClick={handleDeactivate}
                    style={{
                      height: 42,
                      padding: '0 16px',
                      borderRadius: 'var(--radius-base)',
                      fontWeight: 600,
                      fontSize: 13,
                    }}
                  >
                    Deactivate Employee
                  </Button>
                ) : (
                  <div />
                )}

                <Space>
                  <Button
                    onClick={() => setIsDetailsModalOpen(false)}
                    style={{ height: 42, padding: '0 20px', borderRadius: 'var(--radius-base)', fontWeight: 600 }}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="primary"
                    htmlType="submit"
                    loading={isSavingDetails}
                    icon={<CheckOutlined />}
                    style={{
                      height: 42,
                      padding: '0 28px',
                      borderRadius: 'var(--radius-base)',
                      fontWeight: 700,
                      fontSize: 13.5,
                      backgroundColor: 'var(--color-primary)',
                      borderColor: 'var(--color-primary)',
                      color: '#ffffff',
                    }}
                  >
                    Save All Changes
                  </Button>
                </Space>
              </div>
            )}
          </Form>
        )}
      </Modal>

      {/* 2. ADD NEW EMPLOYEE 2-STEP MULTI-STEP MODAL (SCREENSHOT 3) */}
      <Modal
        title={
          <div style={{ fontSize: 18, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
            Add New Employee
          </div>
        }
        open={isAddModalOpen}
        onCancel={() => {
          setIsAddModalOpen(false);
          setAddStep(1);
          addEmployeeForm.resetFields();
          setAddPhoto(null);
          setPersonalDocs([]);
          setEmpDocs([]);
          setTrainerCerts([]);
          setAddPrevEmployments([{ id: 1, companyName: '', designation: '', experience: '' }]);
        }}
        footer={null}
        width={1060}
        style={{ maxWidth: '94vw' }}
        centered
        styles={{ body: { padding: '16px 24px 24px 24px', maxHeight: '85vh', overflowY: 'auto' } }}
      >
        <Form
          form={addEmployeeForm}
          layout="vertical"
          preserve={true}
          onFinish={handleCompleteAddEmployee}
        >
          {/* Unified Single Page Form */}
          <div>
            {/* Photo + Basic Details */}
            <Row gutter={16} align="top" style={{ marginBottom: 16 }}>
              <Col xs={24} sm={8}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: isDarkMode ? '#cccccc' : '#334155', marginBottom: 6 }}>
                  Employee Photo
                </div>
                <div
                  onClick={() => {
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.accept = 'image/*';
                    input.onchange = (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (!file.type.startsWith('image/')) {
                        message.error('Only image files (JPG, PNG) are supported.');
                        return;
                      }
                      if (file.size > 1024 * 1024) {
                        message.error('File size exceeds 1MB limit. Please upload an image under 1MB.');
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = (re) => setAddPhoto(re.target?.result);
                      reader.readAsDataURL(file);
                      message.success('Photo attached');
                    };
                    input.click();
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const file = e.dataTransfer.files?.[0];
                    if (!file) return;
                    if (!file.type.startsWith('image/')) {
                      message.error('Please drop an image file (JPG, PNG).');
                      return;
                    }
                    if (file.size > 1024 * 1024) {
                      message.error('File size exceeds 1MB limit. Please upload an image under 1MB.');
                      return;
                    }
                    const reader = new FileReader();
                    reader.onload = (re) => setAddPhoto(re.target?.result);
                    reader.readAsDataURL(file);
                    message.success('Photo attached');
                  }}
                  style={{
                    height: 130,
                    borderRadius: 'var(--radius-base)',
                    border: `2px dashed ${addPhoto ? '#722ed1' : isDarkMode ? '#333333' : '#d0d7de'}`,
                    backgroundColor: isDarkMode ? '#141414' : '#fafafa',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    padding: 8,
                    textAlign: 'center',
                  }}
                >
                  {addPhoto ? (
                    <img src={addPhoto} alt="Employee" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 6 }} />
                  ) : (
                    <>
                      <CameraOutlined style={{ fontSize: 28, color: '#722ed1', marginBottom: 6 }} />
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: '#722ed1' }}>Upload Photo</div>
                      <div style={{ fontSize: 10, color: isDarkMode ? '#888888' : '#64748b', marginTop: 2 }}>JPG, PNG (Max 1MB)</div>
                    </>
                  )}
                </div>
              </Col>

              <Col xs={24} sm={16}>
                <Form.Item
                  label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Employee Name</span>}
                  name="name"
                  required
                  rules={[
                    {
                      validator: (_, value) => {
                        const res = validateName(value, { label: 'employee name' });
                        return res.valid ? Promise.resolve() : Promise.reject(new Error(res.message));
                      },
                    },
                  ]}
                  style={{ marginBottom: 12 }}
                >
                  <Input placeholder="Enter employee name" style={{ height: 40, borderRadius: 'var(--radius-base)', backgroundColor: isDarkMode ? '#1e1e1e' : '#ffffff' }} />
                </Form.Item>

                <Row gutter={10}>
                  <Col xs={24} sm={12}>
                    <Form.Item label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Phone Number</span>} required style={{ marginBottom: 12 }}>
                      <Input.Group compact style={{ display: 'flex' }}>
                        <Form.Item name="countryCode" initialValue="+91" noStyle>
                          <Select style={{ width: '38%', height: 40 }}>
                            <Option value="+91">+91</Option>
                            <Option value="+1">+1</Option>
                            <Option value="+44">+44</Option>
                            <Option value="+971">+971</Option>
                          </Select>
                        </Form.Item>
                        <Form.Item
                          name="phone"
                          noStyle
                          rules={[
                            {
                              validator: (_, value) => {
                                const code = addEmployeeForm.getFieldValue('countryCode') || '+91';
                                const res = validateMobile(value, code);
                                return res.valid ? Promise.resolve() : Promise.reject(new Error(res.message));
                              },
                            },
                          ]}
                        >
                          <Input placeholder="9876543210" style={{ width: '62%', height: 40, borderRadius: '0 8px 8px 0', backgroundColor: isDarkMode ? '#1e1e1e' : '#ffffff' }} />
                        </Form.Item>
                      </Input.Group>
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12}>
                    <Form.Item
                      label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Email ID</span>}
                      name="email"
                      required
                      rules={[
                        {
                          validator: (_, value) => {
                            const res = validateEmail(value, { required: true });
                            return res.valid ? Promise.resolve() : Promise.reject(new Error(res.message));
                          },
                        },
                      ]}
                      style={{ marginBottom: 12 }}
                    >
                      <Input placeholder="staff@gymezy.com" style={{ height: 40, borderRadius: 'var(--radius-base)', backgroundColor: isDarkMode ? '#1e1e1e' : '#ffffff' }} />
                    </Form.Item>
                  </Col>
                </Row>

                <Form.Item
                  label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Gender</span>}
                  name="gender"
                  initialValue="Male"
                  style={{ marginBottom: 12 }}
                >
                  <Select style={{ height: 40 }}>
                    <Option value="Male">Male</Option>
                    <Option value="Female">Female</Option>
                    <Option value="Other">Other</Option>
                  </Select>
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={16}>
              <Col xs={24} sm={24}>
                <Form.Item label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Role</span>} name="role" initialValue="Trainer" rules={[{ required: true }]} style={{ marginBottom: 14 }}>
                  <Select style={{ height: 40 }}>
                    {!isManager && <Option value="Manager">Manager (Operational Admin)</Option>}
                    <Option value="Trainer">Trainer</Option>
                  </Select>
                </Form.Item>
              </Col>
            </Row>

            {addRoleWatch === 'Manager' && !isManager && (
              <Card
                size="small"
                style={{
                  marginBottom: 16,
                  borderRadius: 'var(--radius-base)',
                  backgroundColor: isDarkMode ? '#1e1b4b' : '#f5f3ff',
                  borderColor: isDarkMode ? '#4338ca' : '#c7d2fe',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 13, color: '#4f46e5', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <CrownOutlined /> Manager Delegation Permissions (Admin Approval Required)
                </div>
                <div style={{ fontSize: 11.5, color: isDarkMode ? '#c7d2fe' : '#475569', marginBottom: 12 }}>
                  Check the operations that require your (Gym Admin) approval before taking effect. Uncheck to allow direct manager execution.
                </div>
                <Row gutter={[12, 10]}>
                  <Col xs={24} sm={12}>
                    <Form.Item name="requireStaffApproval" valuePropName="checked" initialValue={true} style={{ marginBottom: 8 }}>
                      <Checkbox style={{ fontSize: 12 }}>Staff & Trainers (Add/Edit/Remove)</Checkbox>
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12}>
                    <Form.Item name="requirePlanSwitchApproval" valuePropName="checked" initialValue={true} style={{ marginBottom: 8 }}>
                      <Checkbox style={{ fontSize: 12 }}>Plan Switches & Prorations</Checkbox>
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12}>
                    <Form.Item name="requireCancellationApproval" valuePropName="checked" initialValue={true} style={{ marginBottom: 8 }}>
                      <Checkbox style={{ fontSize: 12 }}>Cancellations & Refund Claims</Checkbox>
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12}>
                    <Form.Item name="requireProfileEditApproval" valuePropName="checked" initialValue={true} style={{ marginBottom: 8 }}>
                      <Checkbox style={{ fontSize: 12 }}>Gym Profile & Operating Timings</Checkbox>
                    </Form.Item>
                  </Col>
                </Row>
              </Card>
            )}

            {addRoleWatch === 'Manager' && (
              <Card
                size="small"
                style={{
                  marginBottom: 16,
                  borderRadius: 'var(--radius-base)',
                  backgroundColor: isDarkMode ? '#1e1b4b' : '#f5f3ff',
                  borderColor: isDarkMode ? '#4338ca' : '#c7d2fe',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 13, color: '#4f46e5', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <LockOutlined /> Manager Portal Login Password
                </div>
                <div style={{ fontSize: 11.5, color: isDarkMode ? '#c7d2fe' : '#475569', marginBottom: 12 }}>
                  Set a secure password for this Manager. They will use their email and this password to log in to the Gym Owner Web Portal & Mobile App.
                </div>
                <Form.Item
                  label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Portal Login Password</span>}
                  name="password"
                  rules={[
                    {
                      validator: (_, value) => {
                        if (addRoleWatch !== 'Manager') return Promise.resolve();
                        const res = checkPassword(value, {
                          name: addEmployeeForm.getFieldValue('name'),
                          email: addEmployeeForm.getFieldValue('email'),
                          mobile: addEmployeeForm.getFieldValue('phone'),
                        });
                        return res.valid ? Promise.resolve() : Promise.reject(new Error(res.message));
                      },
                    },
                  ]}
                  style={{ marginBottom: 4 }}
                >
                  <Input.Password
                    placeholder="12+ chars, upper, lower, number & symbol"
                    style={{ height: 40, borderRadius: 'var(--radius-base)', backgroundColor: isDarkMode ? '#1e1e1e' : '#ffffff' }}
                  />
                </Form.Item>
              </Card>
            )}

            {/* Trainer Profile & Showcase (Only shown for Trainers) */}
            {isAddTrainer && (
              <div style={{ borderTop: `1px solid ${isDarkMode ? '#222222' : '#f1f5f9'}`, paddingTop: 14, marginTop: 6, marginBottom: 14 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#722ed1', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
                  <CrownOutlined /> Trainer Profile & Showcase (Shown in User App)
                </div>

                <Form.Item
                  label={
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', gap: 12 }}>
                      <span style={{ fontWeight: 600, fontSize: 12.5 }}>About Me / Trainer Description</span>
                      <span style={{ fontSize: 11.5, fontWeight: 600, color: countWords(addDescWatch) >= 50 ? '#10b981' : '#f59e0b' }}>
                        {countWords(addDescWatch)} / 50 words min
                      </span>
                    </div>
                  }
                  name="description"
                  rules={[
                    { required: true, message: 'About Me is required' },
                    {
                      validator: (_, val) =>
                        countWords(val) >= 50
                          ? Promise.resolve()
                          : Promise.reject(new Error(`About Me must be at least 50 words (${countWords(val)}/50)`)),
                    },
                  ]}
                  style={{ marginBottom: 12 }}
                >
                  <TextArea
                    rows={3}
                    placeholder="Describe training philosophy, specialties, and coaching background (minimum 50 words)."
                    style={{ borderRadius: 'var(--radius-base)', backgroundColor: isDarkMode ? '#1e1e1e' : '#ffffff' }}
                  />
                </Form.Item>

                <Row gutter={12}>
                  <Col xs={24} sm={14}>
                    <Form.Item
                      label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Services Offered</span>}
                      name="servicesOffered"
                      rules={[{ required: true, type: 'array', min: 1, message: 'Select at least 1 service' }]}
                      style={{ marginBottom: 12 }}
                    >
                      <Select mode="multiple" placeholder="Select services offered" style={{ width: '100%' }}>
                        <Option value="Weight Loss Program">Weight Loss Program</Option>
                        <Option value="Muscle Gain">Muscle Gain</Option>
                        <Option value="Strength Training">Strength Training</Option>
                        <Option value="Fat Loss">Fat Loss</Option>
                        <Option value="HIIT Workouts">HIIT Workouts</Option>
                        <Option value="Diet & Nutrition">Diet & Nutrition</Option>
                        <Option value="Body Transformation">Body Transformation</Option>
                      </Select>
                    </Form.Item>
                  </Col>

                  <Col xs={24} sm={10}>
                    <Form.Item
                      label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Languages</span>}
                      name="languages"
                      rules={[{ required: true, type: 'array', min: 1, message: 'Select at least 1 language' }]}
                      style={{ marginBottom: 12 }}
                    >
                      <Select mode="tags" placeholder="Languages spoken" style={{ width: '100%' }}>
                        <Option value="English">English</Option>
                        <Option value="Hindi">Hindi</Option>
                        <Option value="Tamil">Tamil</Option>
                        <Option value="Telugu">Telugu</Option>
                        <Option value="Kannada">Kannada</Option>
                      </Select>
                    </Form.Item>
                  </Col>
                </Row>

                <Form.Item
                  label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Certifications</span>}
                  name="certifications"
                  rules={[{ required: true, type: 'array', min: 1, message: 'Add at least 1 certification' }]}
                  style={{ marginBottom: 12 }}
                >
                  <Select
                    mode="tags"
                    placeholder="Type certification (e.g. ACE, ISSA, CPR) or select below"
                    notFoundContent={null}
                    style={{ width: '100%' }}
                  >
                    <Option value="ACE Certified Personal Trainer">ACE Certified Personal Trainer</Option>
                    <Option value="ISSA Certified Fitness Trainer">ISSA Certified Fitness Trainer</Option>
                    <Option value="ACSM Certified Personal Trainer">ACSM Certified Personal Trainer</Option>
                    <Option value="NASM Certified Personal Trainer">NASM Certified Personal Trainer</Option>
                    <Option value="CSCS (Strength & Conditioning)">CSCS (Strength & Conditioning)</Option>
                    <Option value="CPR / AED Certified">CPR / AED Certified</Option>
                    <Option value="Yoga Alliance RYT 200">Yoga Alliance RYT 200</Option>
                    <Option value="CrossFit Level 1 Coach">CrossFit Level 1 Coach</Option>
                  </Select>
                </Form.Item>
              </div>
            )}

            {/* Previous Employment Details */}
            <div style={{ borderTop: `1px solid ${isDarkMode ? '#222222' : '#f1f5f9'}`, paddingTop: 14, marginTop: 6, marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#722ed1', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <CalendarOutlined /> Previous Employment Details
                </div>
                <Button
                  size="small"
                  type="dashed"
                  icon={<PlusOutlined />}
                  onClick={() =>
                    setAddPrevEmployments((prev) => [
                      ...prev,
                      { id: Date.now(), companyName: '', designation: '', experience: '' },
                    ])
                  }
                  style={{
                    borderRadius: 'var(--radius-base)',
                    fontWeight: 600,
                    fontSize: 11.5,
                    color: '#722ed1',
                    borderColor: '#722ed1',
                  }}
                >
                  Add Another
                </Button>
              </div>

              {addPrevEmployments.map((emp, index) => (
                <div
                  key={emp.id}
                  style={{
                    position: 'relative',
                    backgroundColor: isDarkMode ? '#1a1a1a' : '#f8fafc',
                    border: `1px solid ${isDarkMode ? '#2d2d2d' : '#e2e8f0'}`,
                    borderRadius: 8,
                    padding: '10px 12px 2px',
                    marginBottom: 10,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#722ed1' }}>
                      Employment #{index + 1}
                    </span>
                    {addPrevEmployments.length > 1 && (
                      <Button
                        type="text"
                        danger
                        size="small"
                        icon={<DeleteOutlined />}
                        onClick={() => setAddPrevEmployments((prev) => prev.filter((e) => e.id !== emp.id))}
                        style={{ height: 22, padding: '0 6px', fontSize: 11 }}
                      >
                        Remove
                      </Button>
                    )}
                  </div>

                  <Row gutter={12}>
                    <Col xs={24} sm={8}>
                      <div style={{ marginBottom: 8 }}>
                        <div style={{ fontWeight: 600, fontSize: 12, marginBottom: 4, color: isDarkMode ? '#e2e8f0' : '#334155' }}>
                          Company Name
                        </div>
                        <Input
                          placeholder="e.g. Gold's Gym"
                          value={emp.companyName}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAddPrevEmployments((prev) =>
                              prev.map((item) => (item.id === emp.id ? { ...item, companyName: val } : item))
                            );
                          }}
                          style={{
                            height: 38,
                            borderRadius: 'var(--radius-base)',
                            backgroundColor: isDarkMode ? '#1e1e1e' : '#ffffff',
                          }}
                        />
                      </div>
                    </Col>
                    <Col xs={24} sm={8}>
                      <div style={{ marginBottom: 8 }}>
                        <div style={{ fontWeight: 600, fontSize: 12, marginBottom: 4, color: isDarkMode ? '#e2e8f0' : '#334155' }}>
                          Designation
                        </div>
                        <Input
                          placeholder="e.g. Senior Trainer"
                          value={emp.designation}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAddPrevEmployments((prev) =>
                              prev.map((item) => (item.id === emp.id ? { ...item, designation: val } : item))
                            );
                          }}
                          style={{
                            height: 38,
                            borderRadius: 'var(--radius-base)',
                            backgroundColor: isDarkMode ? '#1e1e1e' : '#ffffff',
                          }}
                        />
                      </div>
                    </Col>
                    <Col xs={24} sm={8}>
                      <div style={{ marginBottom: 8 }}>
                        <div style={{ fontWeight: 600, fontSize: 12, marginBottom: 4, color: isDarkMode ? '#e2e8f0' : '#334155' }}>
                          Years of Experience
                        </div>
                        <Input
                          placeholder="e.g. 2 Years, 6 Months"
                          value={emp.experience ?? ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAddPrevEmployments((prev) =>
                              prev.map((item) => (item.id === emp.id ? { ...item, experience: val } : item))
                            );
                          }}
                          style={{ width: '100%', height: 38, borderRadius: 'var(--radius-base)' }}
                        />
                      </div>
                    </Col>
                  </Row>
                </div>
              ))}

              {/* Added Employment Documents Table */}
              <div style={{ marginTop: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: isDarkMode ? '#cccccc' : '#475569' }}>
                    Added Employment Documents ({empDocs.length})
                  </div>
                  <Button
                    size="small"
                    type="dashed"
                    icon={<PaperClipOutlined />}
                    onClick={() => openAttachDocModal('employment')}
                    style={{
                      borderRadius: 'var(--radius-base)',
                      fontWeight: 600,
                      fontSize: 11.5,
                      color: '#722ed1',
                      borderColor: '#722ed1',
                    }}
                  >
                    Attach Document
                  </Button>
                </div>
                <div style={{ width: '100%', overflow: 'hidden', borderRadius: 8, border: `1px solid ${isDarkMode ? '#333333' : '#f0f0f0'}` }}>
                  <Table
                    size="small"
                    pagination={false}
                    dataSource={empDocs}
                    columns={[
                      {
                        title: 'Document Type',
                        dataIndex: 'docType',
                        key: 'docType',
                        width: 150,
                        ellipsis: true,
                        render: (t) => <span style={{ fontWeight: 600 }}>{t}</span>,
                      },
                      {
                        title: 'Document Number',
                        dataIndex: 'docNum',
                        key: 'docNum',
                        width: 140,
                        ellipsis: true,
                        render: (n) => <span style={{ fontFamily: 'monospace' }}>{n || '—'}</span>,
                      },
                      {
                        title: 'File Name',
                        dataIndex: 'fileName',
                        key: 'fileName',
                        ellipsis: true,
                        render: (f, record) => (
                          <span
                            title={f}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              color: '#1677ff',
                              cursor: 'pointer',
                              maxWidth: '100%',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                            onClick={() => handleViewDocument(record)}
                          >
                            {renderDocIcon(f)}
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f}</span>
                          </span>
                        ),
                      },
                      {
                        title: 'Added On',
                        dataIndex: 'addedOn',
                        key: 'addedOn',
                        width: 105,
                      },
                      {
                        title: 'Action',
                        key: 'action',
                        width: 60,
                        align: 'center',
                        render: (_, rec) => (
                          <Button
                            type="text"
                            size="small"
                            danger
                            icon={<DeleteOutlined />}
                            onClick={() => setEmpDocs(empDocs.filter((d) => d.key !== rec.key))}
                          />
                        ),
                      },
                    ]}
                  />
                </div>
              </div>
            </div>

            {/* Family Details */}
            <div style={{ borderTop: `1px solid ${isDarkMode ? '#222222' : '#f1f5f9'}`, paddingTop: 14, marginTop: 14, marginBottom: 14 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#722ed1', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
                <TeamOutlined /> Family Details
              </div>

              <Row gutter={12}>
                <Col xs={24} sm={8}>
                  <Form.Item
                    label={<span style={{ fontWeight: 600, fontSize: 12 }}>Emergency Contact Name</span>}
                    name="emergencyName"
                    required
                    rules={[
                      {
                        validator: (_, value) => {
                          const res = validateName(value, { label: 'emergency contact name' });
                          return res.valid ? Promise.resolve() : Promise.reject(new Error(res.message));
                        },
                      },
                    ]}
                    style={{ marginBottom: 12 }}
                  >
                    <Input placeholder="Contact full name" style={{ height: 38, borderRadius: 'var(--radius-base)', backgroundColor: isDarkMode ? '#1e1e1e' : '#ffffff' }} />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={8}>
                  <Form.Item label={<span style={{ fontWeight: 600, fontSize: 12 }}>Relationship</span>} name="emergencyRel" rules={[{ required: true, message: 'Enter relationship' }]} style={{ marginBottom: 12 }}>
                    <Input placeholder="e.g. Spouse / Brother" style={{ height: 38, borderRadius: 'var(--radius-base)', backgroundColor: isDarkMode ? '#1e1e1e' : '#ffffff' }} />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={8}>
                  <Form.Item
                    label={<span style={{ fontWeight: 600, fontSize: 12 }}>Phone Number</span>}
                    name="emergencyPhone"
                    required
                    rules={[
                      {
                        validator: (_, value) => {
                          const res = validateMobile(value, '+91');
                          return res.valid ? Promise.resolve() : Promise.reject(new Error(res.message));
                        },
                      },
                    ]}
                    style={{ marginBottom: 12 }}
                  >
                    <Input placeholder="+91 98765 43210" style={{ height: 38, borderRadius: 'var(--radius-base)', backgroundColor: isDarkMode ? '#1e1e1e' : '#ffffff' }} />
                  </Form.Item>
                </Col>
              </Row>
            </div>

            {/* Documents Section */}
            <div style={{ borderTop: `1px solid ${isDarkMode ? '#222222' : '#f1f5f9'}`, paddingTop: 14, marginTop: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#722ed1', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <IdcardOutlined /> Documents ({personalDocs.length})
                </div>
                <Button
                  size="small"
                  type="primary"
                  ghost
                  icon={<PaperClipOutlined />}
                  onClick={() => openAttachDocModal('personal')}
                  style={{
                    borderRadius: 'var(--radius-base)',
                    fontWeight: 600,
                    fontSize: 12,
                    borderColor: '#722ed1',
                    color: '#722ed1',
                  }}
                >
                  Attach Document
                </Button>
              </div>

              <div style={{ width: '100%', overflow: 'hidden', borderRadius: 8, border: `1px solid ${isDarkMode ? '#333333' : '#f0f0f0'}` }}>
                <Table
                  size="small"
                  pagination={false}
                  dataSource={personalDocs}
                  columns={[
                    {
                      title: 'Document Type',
                      dataIndex: 'docType',
                      key: 'docType',
                      width: 150,
                      ellipsis: true,
                      render: (t) => <span style={{ fontWeight: 600 }}>{t}</span>,
                    },
                    {
                      title: 'Document Number',
                      dataIndex: 'docNum',
                      key: 'docNum',
                      width: 140,
                      ellipsis: true,
                      render: (n) => <span style={{ fontFamily: 'monospace' }}>{n || '—'}</span>,
                    },
                    {
                      title: 'File Name',
                      dataIndex: 'fileName',
                      key: 'fileName',
                      ellipsis: true,
                      render: (f, record) => (
                        <span
                          title={f}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            color: '#1677ff',
                            cursor: 'pointer',
                            maxWidth: '100%',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          onClick={() => handleViewDocument(record)}
                        >
                          {renderDocIcon(f)}
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f}</span>
                        </span>
                      ),
                    },
                    {
                      title: 'Added On',
                      dataIndex: 'addedOn',
                      key: 'addedOn',
                      width: 105,
                    },
                    {
                      title: 'Action',
                      key: 'action',
                      width: 60,
                      align: 'center',
                      render: (_, rec) => (
                        <Button
                          type="text"
                          size="small"
                          danger
                          icon={<DeleteOutlined />}
                          onClick={() => setPersonalDocs(personalDocs.filter((d) => d.key !== rec.key))}
                        />
                      ),
                    },
                  ]}
                />
              </div>
            </div>

            {/* Schedule & Compensation */}
            <div style={{ borderTop: `1px solid ${isDarkMode ? '#222222' : '#f1f5f9'}`, paddingTop: 14, marginTop: 14 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#722ed1', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
                <ClockCircleOutlined /> Schedule & Compensation
              </div>
              <Row gutter={12}>
                <Col xs={24} sm={12}>
                  <Form.Item
                    label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Shift Start Time</span>}
                    name="workingTimeStart"
                    initialValue="06:00 AM"
                    rules={[{ required: true, message: 'Select shift start time' }]}
                    style={{ marginBottom: 12 }}
                  >
                    <StringTimePicker placeholder="Select start time" style={{ height: 38 }} />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item
                    label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Shift End Time</span>}
                    name="workingTimeEnd"
                    initialValue="02:00 PM"
                    dependencies={['workingTimeStart']}
                    rules={[
                      { required: true, message: 'Select shift end time' },
                      ({ getFieldValue }) => ({
                        validator(_, value) {
                          const startMins = parseTimeStringToMinutes(getFieldValue('workingTimeStart'));
                          const endMins = parseTimeStringToMinutes(value);
                          if (!value || startMins < 0 || endMins > startMins) {
                            return Promise.resolve();
                          }
                          return Promise.reject(new Error('Shift End Time must be after Shift Start Time'));
                        },
                      }),
                    ]}
                    style={{ marginBottom: 12 }}
                  >
                    <StringTimePicker placeholder="Select end time" style={{ height: 38 }} />
                  </Form.Item>
                </Col>
              </Row>

              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: isDarkMode ? '#cccccc' : '#334155', marginBottom: 8 }}>
                  Assigned Working Days
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => {
                    const isSelected = addWorkingDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => {
                          if (isSelected) {
                            setAddWorkingDays(addWorkingDays.filter((d) => d !== day));
                          } else {
                            setAddWorkingDays([...addWorkingDays, day]);
                          }
                        }}
                        style={{
                          padding: '6px 14px',
                          borderRadius: 8,
                          fontSize: 12.5,
                          fontWeight: 600,
                          cursor: 'pointer',
                          border: `1px solid ${isSelected ? '#722ed1' : (isDarkMode ? '#333333' : '#d0d7de')}`,
                          backgroundColor: isSelected ? '#722ed1' : 'transparent',
                          color: isSelected ? '#ffffff' : (isDarkMode ? '#cbd5e1' : '#334155'),
                        }}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>

              <Row gutter={12}>
                <Col xs={24} sm={12}>
                  <Form.Item label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Compensation Model</span>} name="payType" initialValue="Monthly" style={{ marginBottom: 12 }}>
                    <Select style={{ height: 38 }}>
                      <Option value="Monthly">Monthly Salary</Option>
                      <Option value="Hourly">Hourly Rate</Option>
                      {isAddTrainer && <Option value="Session">Per Session / Personal Training</Option>}
                    </Select>
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Salary / Pay (₹)</span>} name="payAmount" initialValue={0} style={{ marginBottom: 12 }}>
                    <InputNumber min={0} prefix="₹" placeholder="e.g. 25000" style={{ width: '100%', height: 38, borderRadius: 'var(--radius-base)' }} />
                  </Form.Item>
                </Col>
              </Row>
            </div>

            {/* Membership Tier Rates (Only shown if Employee is a Trainer) */}
            {isAddTrainer && (
              <div style={{ borderTop: `1px solid ${isDarkMode ? '#222222' : '#f1f5f9'}`, paddingTop: 14, marginTop: 14 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#722ed1', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                  <DollarOutlined /> Membership Tier Rates (₹)
                </div>
                <div style={{ fontSize: 12, color: isDarkMode ? '#94a3b8' : '#64748b', marginBottom: 12 }}>
                  Personal training add-on rates shown to members in the user app.
                </div>
                <Row gutter={12}>
                  <Col xs={24} sm={12}>
                    <Form.Item label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Monthly Add-on (₹)</span>} name="trainerMonthly" initialValue={0} style={{ marginBottom: 12 }}>
                      <InputNumber prefix="₹" min={0} formatter={formatAmountWithCommas} parser={parseAmountWithoutCommas} style={{ width: '100%', height: 38, borderRadius: 'var(--radius-base)' }} />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12}>
                    <Form.Item label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Quarterly Add-on (₹)</span>} name="trainerQuarterly" initialValue={0} style={{ marginBottom: 12 }}>
                      <InputNumber prefix="₹" min={0} formatter={formatAmountWithCommas} parser={parseAmountWithoutCommas} style={{ width: '100%', height: 38, borderRadius: 'var(--radius-base)' }} />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12}>
                    <Form.Item label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Half Yearly Add-on (₹)</span>} name="trainerHalfYearly" initialValue={0} style={{ marginBottom: 12 }}>
                      <InputNumber prefix="₹" min={0} formatter={formatAmountWithCommas} parser={parseAmountWithoutCommas} style={{ width: '100%', height: 38, borderRadius: 'var(--radius-base)' }} />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12}>
                    <Form.Item label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Annual Add-on (₹)</span>} name="trainerAnnual" initialValue={0} style={{ marginBottom: 12 }}>
                      <InputNumber prefix="₹" min={0} formatter={formatAmountWithCommas} parser={parseAmountWithoutCommas} style={{ width: '100%', height: 38, borderRadius: 'var(--radius-base)' }} />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12}>
                    <Form.Item label={<span style={{ fontWeight: 600, fontSize: 12.5 }}>Single Session Rate (₹)</span>} name="trainerSingleSession" initialValue={0} style={{ marginBottom: 12 }}>
                      <InputNumber prefix="₹" min={0} formatter={formatAmountWithCommas} parser={parseAmountWithoutCommas} style={{ width: '100%', height: 38, borderRadius: 'var(--radius-base)' }} />
                    </Form.Item>
                  </Col>
                </Row>
              </div>
            )}

            {/* Trainer Certificate (Only shown if Employee is a Trainer) */}
            {isAddTrainer && (
              <div style={{ borderTop: `1px solid ${isDarkMode ? '#222222' : '#f1f5f9'}`, paddingTop: 14, marginTop: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#722ed1', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <CrownOutlined /> Trainer Certificate ({trainerCerts.length})
                  </div>
                  <Button
                    size="small"
                    type="primary"
                    ghost
                    icon={<PaperClipOutlined />}
                    onClick={() => openAttachDocModal('trainer')}
                    style={{
                      borderRadius: 'var(--radius-base)',
                      fontWeight: 600,
                      fontSize: 12,
                      borderColor: '#722ed1',
                      color: '#722ed1',
                    }}
                  >
                    Attach Certificate
                  </Button>
                </div>

                <div style={{ width: '100%', overflow: 'hidden', borderRadius: 8, border: `1px solid ${isDarkMode ? '#333333' : '#f0f0f0'}` }}>
                  <Table
                    size="small"
                    pagination={false}
                    dataSource={trainerCerts}
                    columns={[
                      {
                        title: 'Certificate Type',
                        dataIndex: 'certType',
                        key: 'certType',
                        width: 150,
                        ellipsis: true,
                        render: (t) => <span style={{ fontWeight: 600 }}>{t}</span>,
                      },
                      {
                        title: 'Document Number',
                        dataIndex: 'certNum',
                        key: 'certNum',
                        width: 140,
                        ellipsis: true,
                        render: (n) => <span style={{ fontFamily: 'monospace' }}>{n || '—'}</span>,
                      },
                      {
                        title: 'File Name',
                        dataIndex: 'fileName',
                        key: 'fileName',
                        ellipsis: true,
                        render: (f, record) => (
                          <span
                            title={f}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              color: '#1677ff',
                              cursor: 'pointer',
                              maxWidth: '100%',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                            onClick={() => handleViewDocument(record)}
                          >
                            {renderDocIcon(f)}
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f}</span>
                          </span>
                        ),
                      },
                      {
                        title: 'Added On',
                        dataIndex: 'addedOn',
                        key: 'addedOn',
                        width: 105,
                      },
                      {
                        title: 'Action',
                        key: 'action',
                        width: 60,
                        align: 'center',
                        render: (_, rec) => (
                          <Button
                            type="text"
                            size="small"
                            danger
                            icon={<DeleteOutlined />}
                            onClick={() => setTrainerCerts(trainerCerts.filter((c) => c.key !== rec.key))}
                          />
                        ),
                      },
                    ]}
                  />
                </div>
              </div>
            )}

            {/* Bottom Actions */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, alignItems: 'center', marginTop: 24, borderTop: `1px solid ${isDarkMode ? '#222222' : '#f1f5f9'}`, paddingTop: 16 }}>
              <Button onClick={() => setIsAddModalOpen(false)} style={{ borderRadius: 'var(--radius-base)', height: 42, padding: '0 24px' }}>
                Cancel
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={isSubmittingAdd}
                icon={<UserAddOutlined />}
                style={{
                  borderRadius: 'var(--radius-base)',
                  height: 42,
                  padding: '0 28px',
                  backgroundColor: 'var(--color-primary)',
                  borderColor: 'var(--color-primary)',
                  color: '#ffffff',
                  fontWeight: 600,
                }}
              >
                Add Employee
              </Button>
            </div>
          </div>
        </Form>
      </Modal>

      {/* ATTACH DOCUMENT MODAL */}
      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
            <PaperClipOutlined style={{ color: '#722ed1' }} />
            <span>
              {targetDocSection === 'personal'
                ? 'Attach Personal Document'
                : targetDocSection === 'employment'
                  ? 'Attach Employment Document'
                  : 'Attach Trainer Certificate'}
            </span>
          </div>
        }
        open={isAttachDocModalOpen}
        onCancel={() => {
          setIsAttachDocModalOpen(false);
          setDocFile(null);
          setDocFileError('');
          attachDocForm.resetFields();
        }}
        footer={null}
        width={500}
        centered
        destroyOnClose
      >
        <Form form={attachDocForm} layout="vertical" onFinish={handleAttachDocSubmit} style={{ marginTop: 16 }}>
          <Form.Item
            label={<span style={{ fontWeight: 600, fontSize: 13 }}>Document / Certificate Type</span>}
            name="docType"
            rules={[{ required: true, message: 'Please select or enter document type' }]}
          >
            {targetDocSection === 'personal' ? (
              <Select style={{ height: 40 }} placeholder="Select document type">
                <Option value="Aadhaar Card">Aadhaar Card</Option>
                <Option value="PAN Card">PAN Card</Option>
                <Option value="Driving License">Driving License</Option>
                <Option value="Passport">Passport</Option>
                <Option value="Address Proof">Address Proof</Option>
                <Option value="Voter ID Card">Voter ID Card</Option>
                <Option value="Bank Passbook">Bank Passbook</Option>
                <Option value="Other">Other</Option>
              </Select>
            ) : targetDocSection === 'employment' ? (
              <Select style={{ height: 40 }} placeholder="Select document type">
                <Option value="Experience Letter">Experience Letter</Option>
                <Option value="Relieving Letter">Relieving Letter</Option>
                <Option value="Salary Slip">Salary Slip</Option>
                <Option value="Appointment Letter">Appointment Letter</Option>
                <Option value="Other">Other</Option>
              </Select>
            ) : (
              <Select style={{ height: 40 }} placeholder="Select certificate type">
                <Option value="Personal Trainer Certificate">Personal Trainer Certificate</Option>
                <Option value="CPR / First Aid Certificate">CPR / First Aid Certificate</Option>
                <Option value="Certified Strength & Conditioning Specialist (CSCS)">Certified Strength & Conditioning Specialist (CSCS)</Option>
                <Option value="Yoga Teacher Training (YTT)">Yoga Teacher Training (YTT)</Option>
                <Option value="CrossFit Level 1 Coach">CrossFit Level 1 Coach</Option>
                <Option value="Sports Nutrition Certification">Sports Nutrition Certification</Option>
                <Option value="Other">Other</Option>
              </Select>
            )}
          </Form.Item>

          <Form.Item
            label={<span style={{ fontWeight: 600, fontSize: 13 }}>Document / ID Number</span>}
            name="docNum"
          >
            <Input placeholder="e.g. XXXX XXXX 1234 or PTC987654" style={{ height: 40, borderRadius: 'var(--radius-base)' }} />
          </Form.Item>

          {/* File Upload Trigger */}
          <Form.Item
            label={<span style={{ fontWeight: 600, fontSize: 13 }}>Upload File</span>}
            required
            validateStatus={docFileError ? 'error' : ''}
            help={docFileError || undefined}
            style={{ marginBottom: 24 }}
          >
            <div
              onClick={() => {
                const input = document.createElement('input');
                input.type = 'file';
                input.accept = '.pdf,.png,.jpg,.jpeg,.doc,.docx';
                input.onchange = (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (!/\.(pdf|png|jpe?g|docx?)$/i.test(file.name)) {
                    setDocFileError('Unsupported format. Only PDF, PNG, JPG, and DOCX files are allowed.');
                    message.error('Unsupported file format.');
                    return;
                  }
                  if (file.size > 2 * 1024 * 1024) {
                    setDocFileError('File size exceeds 2MB limit. Please select a smaller document.');
                    message.error('Document file size exceeds 2MB limit.');
                    return;
                  }
                  setDocFile(file);
                  setDocFileError('');
                  message.success(`Selected file: ${file.name}`);
                };
                input.click();
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (!file) return;
                if (!/\.(pdf|png|jpe?g|docx?)$/i.test(file.name)) {
                  setDocFileError('Unsupported format. Only PDF, PNG, JPG, and DOCX files are allowed.');
                  message.error('Unsupported file format.');
                  return;
                }
                if (file.size > 2 * 1024 * 1024) {
                  setDocFileError('File size exceeds 2MB limit. Please select a smaller document.');
                  message.error('Document file size exceeds 2MB limit.');
                  return;
                }
                setDocFile(file);
                setDocFileError('');
                message.success(`Selected file: ${file.name}`);
              }}
              style={{
                border: `2px dashed ${docFileError ? '#ef4444' : docFile ? '#52c41a' : isDarkMode ? '#333333' : '#d0d7de'}`,
                backgroundColor: isDarkMode ? '#141414' : docFileError ? 'rgba(239, 68, 68, 0.04)' : '#fafafa',
                borderRadius: 'var(--radius-base)',
                padding: '20px 16px',
                textAlign: 'center',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
              }}
            >
              {docFile ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                  {renderDocIcon(docFile.name)}
                  <div style={{ textAlign: 'left' }}>
                    <div style={{ fontWeight: 600, fontSize: 13, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                      {docFile.name}
                    </div>
                    <div style={{ fontSize: 11, color: isDarkMode ? '#888888' : '#64748b' }}>
                      {(docFile.size / 1024).toFixed(1)} KB • Click to change file
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <UploadOutlined style={{ fontSize: 26, color: docFileError ? '#ef4444' : '#722ed1', marginBottom: 8 }} />
                  <div style={{ fontWeight: 600, fontSize: 13, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                    Click to browse or drop file here
                  </div>
                  <div style={{ fontSize: 11, color: isDarkMode ? '#888888' : '#64748b', marginTop: 4 }}>
                    Supports PDF, PNG, JPG, DOCX (Max 2MB)
                  </div>
                </>
              )}
            </div>
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <Button
              onClick={() => {
                setIsAttachDocModalOpen(false);
                setDocFile(null);
                setDocFileError('');
                attachDocForm.resetFields();
              }}
              style={{ borderRadius: 'var(--radius-base)', height: 38 }}
            >
              Cancel
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={isAttachingDoc}
              icon={<PaperClipOutlined />}
              style={{
                borderRadius: 'var(--radius-base)',
                height: 38,
                backgroundColor: '#722ed1',
                borderColor: '#722ed1',
                color: '#ffffff',
                fontWeight: 600,
              }}
            >
              Attach Document
            </Button>
          </div>
        </Form>
      </Modal>

      {/* DOCUMENT PREVIEW MODAL */}
      <Modal
        open={Boolean(previewDoc)}
        title={
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingRight: 32 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
              <PaperClipOutlined style={{ color: '#722ed1' }} />
              <span style={{ maxWidth: 360, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {previewDoc?.name || 'Document Preview'}
              </span>
              <Tag color="purple" style={{ marginLeft: 6, fontWeight: 600 }}>
                {previewDoc?.docType || 'Document'}
              </Tag>
            </div>
            {previewDoc?.url && (
              <Button
                type="primary"
                size="small"
                icon={<DownloadOutlined />}
                href={previewDoc.url}
                download={previewDoc.name || 'document'}
                style={{ backgroundColor: '#722ed1', borderColor: '#722ed1', fontWeight: 600, borderRadius: 6 }}
              >
                Download
              </Button>
            )}
          </div>
        }
        onCancel={() => setPreviewDoc(null)}
        footer={null}
        centered
        width={760}
        destroyOnClose
        styles={{
          body: {
            padding: '16px',
            backgroundColor: isDarkMode ? '#141414' : '#fafafa',
            borderRadius: 8,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            minHeight: 320,
          },
        }}
      >
        {previewDoc?.noPreview || !previewDoc?.url ? (
          <div style={{ textAlign: 'center', padding: '40px 20px' }}>
            {previewDoc?.name && renderDocIcon(previewDoc.name)}
            <div style={{ fontSize: 16, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a', marginTop: 12, marginBottom: 6 }}>
              {previewDoc?.name}
            </div>
            <div style={{ fontSize: 13, color: isDarkMode ? '#94a3b8' : '#64748b' }}>
              Preview is not available for this sample document file.
            </div>
          </div>
        ) : previewDoc?.isPdf ? (
          <iframe
            src={previewDoc.url}
            title={previewDoc.name}
            style={{ width: '100%', height: '70vh', border: 'none', borderRadius: 6, backgroundColor: '#ffffff' }}
          />
        ) : (
          <img
            src={previewDoc?.url}
            alt={previewDoc?.name || 'Document preview'}
            style={{ maxWidth: '100%', maxHeight: '70vh', objectFit: 'contain', borderRadius: 6, boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
          />
        )}
      </Modal>

      {/* 3. ADD TEMPORARY / PART-TIME STAFF MODAL (SCREENSHOT 4) */}
      <Modal
        title={
          <div>
            <div style={{ fontSize: 18, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
              Add Temporary / Part-Time Staff
            </div>
            <div style={{ fontSize: 12, color: isDarkMode ? '#888888' : '#64748b', marginTop: 2 }}>
              Add trainer or coach who will work for a limited period or specific hours.
            </div>
          </div>
        }
        open={isTempStaffModalOpen}
        onCancel={() => {
          setIsTempStaffModalOpen(false);
          tempStaffForm.resetFields();
          setTempStaffPhoto(null);
        }}
        footer={null}
        width={1060}
        style={{ maxWidth: '94vw' }}
        centered
        destroyOnClose
        styles={{ body: { padding: '12px 16px 16px 4px', maxHeight: '78vh', overflowY: 'auto' } }}
      >
        <Form form={tempStaffForm} layout="vertical" onFinish={handleAddTempStaffSubmit}>
          <Row gutter={24}>
            {/* Left Column: Basic Details & Engagement Period */}
            <Col xs={24} sm={12}>
              <Row gutter={12} align="top" style={{ marginBottom: 12 }}>
                <Col span={9}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: isDarkMode ? '#cccccc' : '#334155', marginBottom: 4 }}>
                    Staff Photo
                  </div>
                  <div
                    onClick={() => {
                      const input = document.createElement('input');
                      input.type = 'file';
                      input.accept = 'image/*';
                      input.onchange = (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (!file.type.startsWith('image/')) {
                          message.error('Only image files (JPG, PNG) are supported.');
                          return;
                        }
                        if (file.size > 1024 * 1024) {
                          message.error('Staff photo exceeds 1MB limit. Please select an image under 1MB.');
                          return;
                        }
                        const reader = new FileReader();
                        reader.onload = (re) => setTempStaffPhoto(re.target?.result);
                        reader.readAsDataURL(file);
                        message.success('Photo uploaded');
                      };
                      input.click();
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const file = e.dataTransfer.files?.[0];
                      if (!file) return;
                      if (!file.type.startsWith('image/')) {
                        message.error('Please drop an image file (JPG, PNG).');
                        return;
                      }
                      if (file.size > 1024 * 1024) {
                        message.error('Staff photo exceeds 1MB limit. Please select an image under 1MB.');
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = (re) => setTempStaffPhoto(re.target?.result);
                      reader.readAsDataURL(file);
                      message.success('Photo uploaded');
                    }}
                    style={{
                      height: 110,
                      borderRadius: 'var(--radius-base)',
                      border: `2px dashed ${tempStaffPhoto ? '#722ed1' : isDarkMode ? '#333333' : '#d0d7de'}`,
                      backgroundColor: isDarkMode ? '#141414' : '#fafafa',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      padding: 6,
                      textAlign: 'center',
                    }}
                  >
                    {tempStaffPhoto ? (
                      <img src={tempStaffPhoto} alt="Staff" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 6 }} />
                    ) : (
                      <>
                        <CameraOutlined style={{ fontSize: 24, color: '#722ed1', marginBottom: 4 }} />
                        <div style={{ fontSize: 11.5, fontWeight: 700, color: '#722ed1' }}>Upload Photo</div>
                        <div style={{ fontSize: 9.5, color: isDarkMode ? '#888888' : '#64748b' }}>JPG, PNG (Max 1MB)</div>
                      </>
                    )}
                  </div>
                </Col>

                <Col span={15}>
                  <Form.Item
                    label={<span style={{ fontWeight: 600, fontSize: 12 }}>Full Name</span>}
                    name="name"
                    required
                    rules={[
                      {
                        validator: (_, value) => {
                          const res = validateName(value, { label: 'full name' });
                          return res.valid ? Promise.resolve() : Promise.reject(new Error(res.message));
                        },
                      },
                    ]}
                    style={{ marginBottom: 10 }}
                  >
                    <Input placeholder="Enter full name" style={{ height: 38, borderRadius: 'var(--radius-base)' }} />
                  </Form.Item>

                  <Form.Item label={<span style={{ fontWeight: 600, fontSize: 12 }}>Phone Number</span>} required style={{ marginBottom: 10 }}>
                    <Input.Group compact>
                      <Form.Item name="countryCode" initialValue="+91" noStyle>
                        <Select style={{ width: '38%', height: 38 }}>
                          <Option value="+91">+91</Option>
                          <Option value="+1">+1</Option>
                        </Select>
                      </Form.Item>
                      <Form.Item
                        name="phone"
                        noStyle
                        rules={[
                          {
                            validator: (_, value) => {
                              const code = tempStaffForm.getFieldValue('countryCode') || '+91';
                              const res = validateMobile(value, code);
                              return res.valid ? Promise.resolve() : Promise.reject(new Error(res.message));
                            },
                          },
                        ]}
                      >
                        <Input placeholder="Enter phone" style={{ width: '62%', height: 38, borderRadius: '0 8px 8px 0' }} />
                      </Form.Item>
                    </Input.Group>
                  </Form.Item>
                </Col>
              </Row>

              <Form.Item
                label={<span style={{ fontWeight: 600, fontSize: 12 }}>Email ID</span>}
                name="email"
                rules={[
                  {
                    validator: (_, value) => {
                      const res = validateEmail(value, { required: false });
                      return res.valid ? Promise.resolve() : Promise.reject(new Error(res.message));
                    },
                  },
                ]}
                style={{ marginBottom: 12 }}
              >
                <Input placeholder="Enter email address" style={{ height: 38, borderRadius: 'var(--radius-base)' }} />
              </Form.Item>

              <Form.Item label={<span style={{ fontWeight: 600, fontSize: 12 }}>Role / Designation</span>} name="role" initialValue="Trainer" rules={[{ required: true }]} style={{ marginBottom: 14 }}>
                <Select style={{ height: 38 }}>
                  <Option value="Trainer">Trainer</Option>
                </Select>
              </Form.Item>

              {/* Employment Type Selection */}
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: isDarkMode ? '#cccccc' : '#334155', marginBottom: 6 }}>
                  Employment Type <span style={{ color: '#ef4444' }}>*</span>
                </div>
                <Row gutter={10}>
                  <Col span={12}>
                    <div
                      onClick={() => setTempEmploymentType('Temporary')}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-base)',
                        border: `1.5px solid ${tempEmploymentType === 'Temporary' ? 'var(--color-primary)' : isDarkMode ? '#262626' : '#e2e8f0'}`,
                        backgroundColor: tempEmploymentType === 'Temporary' ? (isDarkMode ? 'rgba(0, 56, 130, 0.25)' : '#edf4fe') : isDarkMode ? '#141414' : '#ffffff',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                      }}
                    >
                      <CalendarOutlined style={{ fontSize: 18, color: tempEmploymentType === 'Temporary' ? 'var(--color-primary)' : '#888888' }} />
                      <div>
                        <div style={{ fontSize: 12.5, fontWeight: 700, color: tempEmploymentType === 'Temporary' ? 'var(--color-primary)' : isDarkMode ? '#ffffff' : '#0f172a' }}>
                          Temporary
                        </div>
                        <div style={{ fontSize: 10, color: isDarkMode ? '#888888' : '#64748b' }}>For a specific period</div>
                      </div>
                    </div>
                  </Col>
                  <Col span={12}>
                    <div
                      onClick={() => setTempEmploymentType('Part-Time')}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-base)',
                        border: `1.5px solid ${tempEmploymentType === 'Part-Time' ? 'var(--color-primary)' : isDarkMode ? '#262626' : '#e2e8f0'}`,
                        backgroundColor: tempEmploymentType === 'Part-Time' ? (isDarkMode ? 'rgba(0, 56, 130, 0.25)' : '#edf4fe') : isDarkMode ? '#141414' : '#ffffff',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                      }}
                    >
                      <ClockCircleOutlined style={{ fontSize: 18, color: tempEmploymentType === 'Part-Time' ? 'var(--color-primary)' : '#888888' }} />
                      <div>
                        <div style={{ fontSize: 12.5, fontWeight: 700, color: tempEmploymentType === 'Part-Time' ? 'var(--color-primary)' : isDarkMode ? '#ffffff' : '#0f172a' }}>
                          Part-Time
                        </div>
                        <div style={{ fontSize: 10, color: isDarkMode ? '#888888' : '#64748b' }}>Work specific days</div>
                      </div>
                    </div>
                  </Col>
                </Row>
              </div>

              {/* Engagement Period (For Temporary Staff) */}
              {tempEmploymentType === 'Temporary' && (
                <div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: isDarkMode ? '#cccccc' : '#334155', marginBottom: 6 }}>
                    Engagement Period (For Temporary Staff)
                  </div>
                  <Row gutter={10}>
                    <Col span={12}>
                      <Form.Item label={<span style={{ fontSize: 11 }}>Start Date</span>} name="startDate" rules={[{ required: true, message: 'Select start date' }]} style={{ marginBottom: 4 }}>
                        <DatePicker
                          format="DD-MM-YYYY"
                          disabledDate={(current) => current && current.valueOf() < new Date().setHours(0, 0, 0, 0)}
                          placeholder="DD-MM-YYYY"
                          style={{ width: '100%', height: 38, borderRadius: 'var(--radius-base)' }}
                        />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item label={<span style={{ fontSize: 11 }}>End Date</span>} name="endDate" rules={[{ required: true, message: 'Select end date' }]} style={{ marginBottom: 4 }}>
                        <DatePicker
                          format="DD-MM-YYYY"
                          disabledDate={(current) => current && current.valueOf() < new Date().setHours(0, 0, 0, 0)}
                          placeholder="DD-MM-YYYY"
                          style={{ width: '100%', height: 38, borderRadius: 'var(--radius-base)' }}
                        />
                      </Form.Item>
                    </Col>
                  </Row>
                  <div style={{ fontSize: 10.5, color: isDarkMode ? '#888888' : '#64748b', marginTop: 4 }}>
                    Staff will be active only between the selected dates.
                  </div>
                </div>
              )}
            </Col>

            {/* Right Column: Schedule & Pay */}
            <Col xs={24} sm={12}>
              {/* Schedule (For Part-Time Staff) */}
              {tempEmploymentType === 'Part-Time' && (
                <>
                  {/* Working Days */}
                  <div style={{ marginBottom: 14 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: isDarkMode ? '#cccccc' : '#334155', marginBottom: 6 }}>
                      Schedule (For Part-Time Staff)
                    </div>
                    <div style={{ fontSize: 11.5, color: isDarkMode ? '#888888' : '#64748b', marginBottom: 6 }}>
                      Working Days <span style={{ color: '#ef4444' }}>*</span>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => {
                        const isSelected = workingDays.includes(day);
                        return (
                          <div
                            key={day}
                            onClick={() => {
                              if (isSelected) setWorkingDays(workingDays.filter((d) => d !== day));
                              else setWorkingDays([...workingDays, day]);
                            }}
                            style={{
                              width: 44,
                              height: 38,
                              borderRadius: 'var(--radius-base)',
                              backgroundColor: isSelected ? 'var(--color-primary)' : isDarkMode ? '#1a1a1a' : '#f1f5f9',
                              color: isSelected ? '#ffffff' : isDarkMode ? '#cccccc' : '#334155',
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: 11,
                              fontWeight: 600,
                              cursor: 'pointer',
                              transition: 'all 0.2s ease',
                            }}
                          >
                            <span>{day}</span>
                            {isSelected && <CheckOutlined style={{ fontSize: 9, marginTop: 1 }} />}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Working Time */}
                  <div style={{ marginBottom: 14 }}>
                    <div style={{ fontSize: 11.5, fontWeight: 600, color: isDarkMode ? '#cccccc' : '#334155', marginBottom: 6 }}>
                      Working Time <span style={{ color: '#ef4444' }}>*</span>
                    </div>
                    {!isDifferentDays ? (
                      <Row gutter={8} align="top">
                        <Col span={11}>
                          <Form.Item
                            name="workingTimeStart"
                            rules={[{ required: !isDifferentDays, message: 'Select start time' }]}
                            style={{ marginBottom: 0 }}
                          >
                            <TimePicker use12Hours format="h:mm a" placeholder="09:00 AM" style={{ width: '100%', height: 38, borderRadius: 'var(--radius-base)' }} />
                          </Form.Item>
                        </Col>
                        <Col span={2} style={{ textAlign: 'center', color: '#888888', lineHeight: '38px' }}>to</Col>
                        <Col span={11}>
                          <Form.Item
                            name="workingTimeEnd"
                            dependencies={['workingTimeStart']}
                            rules={[
                              { required: !isDifferentDays, message: 'Select end time' },
                              ({ getFieldValue }) => ({
                                validator(_, value) {
                                  const start = getFieldValue('workingTimeStart');
                                  if (!value || !start) return Promise.resolve();
                                  if (value.format('HH:mm') <= start.format('HH:mm')) {
                                    return Promise.reject(new Error('End time must be after start time'));
                                  }
                                  return Promise.resolve();
                                },
                              }),
                            ]}
                            style={{ marginBottom: 0 }}
                          >
                            <TimePicker use12Hours format="h:mm a" placeholder="06:00 PM" style={{ width: '100%', height: 38, borderRadius: 'var(--radius-base)' }} />
                          </Form.Item>
                        </Col>
                      </Row>
                    ) : (
                      <div style={{ maxHeight: 160, overflowY: 'auto', paddingRight: 4 }}>
                        {workingDays.length === 0 ? (
                          <div style={{ fontSize: 11, color: '#fa8c16' }}>Please select working days first.</div>
                        ) : (
                          workingDays.map((day) => (
                            <div key={day} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                              <span style={{ width: 36, fontSize: 11, fontWeight: 700 }}>{day}</span>
                              <TimePicker
                                use12Hours
                                format="h:mm a"
                                placeholder="Start"
                                value={dayWiseHours[day]?.startTime}
                                onChange={(t) => setDayWiseHours((prev) => ({ ...prev, [day]: { ...prev[day], startTime: t } }))}
                                style={{ flex: 1, height: 32 }}
                              />
                              <span style={{ fontSize: 10, color: '#888888' }}>-</span>
                              <TimePicker
                                use12Hours
                                format="h:mm a"
                                placeholder="End"
                                value={dayWiseHours[day]?.endTime}
                                onChange={(t) => setDayWiseHours((prev) => ({ ...prev, [day]: { ...prev[day], endTime: t } }))}
                                style={{ flex: 1, height: 32 }}
                              />
                            </div>
                          ))
                        )}
                      </div>
                    )}
                    <Checkbox
                      checked={isDifferentDays}
                      onChange={(e) => setIsDifferentDays(e.target.checked)}
                      style={{ fontSize: 11, color: isDarkMode ? '#888888' : '#64748b', marginTop: 6 }}
                    >
                      Different time for different days
                    </Checkbox>
                  </div>
                </>
              )}

              {/* Pay / Compensation */}
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: isDarkMode ? '#cccccc' : '#334155', marginBottom: 6 }}>
                  Pay / Compensation
                </div>
                <Row gutter={10}>
                  <Col span={12}>
                    <Form.Item label={<span style={{ fontSize: 11 }}>Pay Type</span>} name="payType" initialValue="Hourly" rules={[{ required: true }]} style={{ marginBottom: 8 }}>
                      <Select style={{ height: 38 }}>
                        <Option value="Hourly">Per Hour</Option>
                        <Option value="Session">Per Session</Option>
                        <Option value="Daily">Daily</Option>
                        <Option value="Weekly">Weekly</Option>
                        <Option value="Monthly">Monthly</Option>
                      </Select>
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item
                      label={<span style={{ fontSize: 11 }}>Amount</span>}
                      name="payAmount"
                      initialValue="500"
                      rules={[
                        {
                          validator: (_, value) => {
                            const res = validatePositiveNumber(value, { label: 'pay amount', min: 1 });
                            return res.valid ? Promise.resolve() : Promise.reject(new Error(res.message));
                          },
                        },
                      ]}
                      style={{ marginBottom: 8 }}
                    >
                      <Input prefix="₹" style={{ height: 38, borderRadius: 'var(--radius-base)' }} />
                    </Form.Item>
                  </Col>
                </Row>

                <Form.Item label={<span style={{ fontSize: 11 }}>Payment Frequency</span>} name="payFreq" initialValue="Weekly" rules={[{ required: true }]} style={{ marginBottom: 4 }}>
                  <Select style={{ height: 38 }}>
                    <Option value="Daily">Daily</Option>
                    <Option value="Weekly">Weekly</Option>
                    <Option value="Monthly">Monthly</Option>
                    <Option value="Per Session">Per Session</Option>
                    <Option value="Per Hour">Per Hour</Option>
                  </Select>
                </Form.Item>
                <div style={{ fontSize: 10.5, color: isDarkMode ? '#888888' : '#64748b', marginBottom: 12 }}>
                  e.g., Per Hour, Per Session, Daily, Weekly
                </div>
              </div>

              {/* Additional Notes */}
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: isDarkMode ? '#cccccc' : '#334155', marginBottom: 6 }}>
                  Additional Notes (Optional)
                </div>
                <Form.Item name="notes" style={{ marginBottom: 0 }}>
                  <TextArea rows={2} placeholder="Enter any additional information..." maxLength={250} showCount style={{ borderRadius: 'var(--radius-base)' }} />
                </Form.Item>
              </div>
            </Col>
          </Row>

          {/* Bottom Deactivation Notice */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 14px',
              borderRadius: 'var(--radius-base)',
              backgroundColor: isDarkMode ? 'rgba(114, 46, 209, 0.12)' : '#f3effe',
              color: isDarkMode ? '#d3adf7' : '#531dab',
              fontSize: 12,
              fontWeight: 500,
              marginTop: 18,
              marginBottom: 18,
            }}
          >
            <InfoCircleOutlined style={{ color: '#722ed1', fontSize: 14 }} />
            <span>Temporary staff will be automatically deactivated after the end date.</span>
          </div>

          {isTrainerRole(tempRoleWatch) && (
            <div style={{ marginBottom: 16 }}>
              <div style={{
                fontSize: 13, fontWeight: 700, color: '#6930b9', textTransform: 'uppercase', letterSpacing: '0.06em',
                marginBottom: 12, paddingBottom: 6, borderBottom: '1.5px solid #f0ebff', display: 'flex', alignItems: 'center', gap: 6
              }}>
                <CrownOutlined style={{ color: '#6930b9' }} /> Trainer Profile & Showcase
              </div>
              <Form.Item
                label={(
                  <span>
                    About Me / Trainer Description{' '}
                    <span style={{ color: '#94a3b8', fontWeight: 400, fontSize: 12 }}>
                      ({countWords(tempDescWatch)} / 500 words)
                    </span>
                  </span>
                )}
                name="description"
                rules={[{
                  validator: (_, value) => (
                    countWords(value) <= 500
                      ? Promise.resolve()
                      : Promise.reject(new Error('Trainer description cannot exceed 500 words'))
                  )
                }]}
              >
                <Input.TextArea
                  rows={3}
                  placeholder="Highlight coaching background, specialties, and training philosophy..."
                />
              </Form.Item>
              <Row gutter={16}>
                <Col xs={24} md={8}>
                  <Form.Item label="Services Offered" name="servicesOffered">
                    <Select mode="tags" placeholder="Select or type services" tokenSeparators={[',']}>
                      <Option value="Weight Loss Program">Weight Loss Program</Option>
                      <Option value="Muscle Gain">Muscle Gain</Option>
                      <Option value="Strength Training">Strength Training</Option>
                      <Option value="Fat Loss">Fat Loss</Option>
                      <Option value="HIIT Workouts">HIIT Workouts</Option>
                      <Option value="Diet & Nutrition">Diet & Nutrition</Option>
                      <Option value="Body Transformation">Body Transformation</Option>
                    </Select>
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item label="Languages" name="languages">
                    <Select mode="tags" placeholder="e.g. English, Hindi, Tamil" tokenSeparators={[',']}>
                      <Option value="English">English</Option>
                      <Option value="Hindi">Hindi</Option>
                      <Option value="Tamil">Tamil</Option>
                      <Option value="Telugu">Telugu</Option>
                      <Option value="Kannada">Kannada</Option>
                    </Select>
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item label="Certifications" name="certifications">
                    <Select mode="tags" placeholder="e.g. ACE, NASM, CrossFit L1" tokenSeparators={[',']} notFoundContent={null}>
                      <Option value="ACE Certified Personal Trainer">ACE Certified Personal Trainer</Option>
                      <Option value="ISSA Certified Fitness Trainer">ISSA Certified Fitness Trainer</Option>
                      <Option value="ACSM Certified Personal Trainer">ACSM Certified Personal Trainer</Option>
                      <Option value="NASM Certified Personal Trainer">NASM Certified Personal Trainer</Option>
                      <Option value="CSCS (Strength & Conditioning)">CSCS (Strength & Conditioning)</Option>
                      <Option value="CPR / AED Certified">CPR / AED Certified</Option>
                    </Select>
                  </Form.Item>
                </Col>
              </Row>
            </div>
          )}

          {/* Modal Actions */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
            <Button
              onClick={() => setIsTempStaffModalOpen(false)}
              style={{ borderRadius: 'var(--radius-base)', height: 42, padding: '0 24px' }}
            >
              Cancel
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={isSubmittingTemp}
              icon={<UserAddOutlined />}
              style={{
                backgroundColor: 'var(--color-primary)',
                borderColor: 'var(--color-primary)',
                borderRadius: 'var(--radius-base)',
                fontWeight: 600,
                height: 42,
                padding: '0 28px',
                color: '#ffffff',
              }}
            >
              Add Staff
            </Button>
          </div>
        </Form>
      </Modal>

      {/* 4. EMPLOYEE ADDED SUCCESSFULLY CONFIRMATION MODAL (CANVAS CONFETTI POPPER) */}
      <Modal
        open={isSuccessModalOpen}
        onCancel={() => setIsSuccessModalOpen(false)}
        footer={null}
        width={460}
        centered
        destroyOnClose
        styles={{ body: { padding: '24px 20px 16px 20px' } }}
      >
        {addedEmployeeData && (
          <div>
            {/* Header: Success Icon Badge & Confetti Animation */}
            <div style={{ textAlign: 'center', marginBottom: 20 }}>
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
                Employee Added Successfully!
              </div>
              <div
                style={{
                  fontSize: 13,
                  color: isDarkMode ? '#888888' : '#64748b',
                  marginTop: 4,
                }}
              >
                The employee has been added to your team.
              </div>
            </div>

            {/* Profile Highlight Card */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                padding: '16px',
                borderRadius: 'var(--radius-base)',
                backgroundColor: isDarkMode ? '#141414' : '#f8fafc',
                border: `1px solid ${isDarkMode ? '#222222' : '#e2e8f0'}`,
                marginBottom: 18,
              }}
            >
              <Avatar
                src={hasValidProfilePic(addedEmployeeData.avatar) ? addedEmployeeData.avatar : undefined}
                icon={!hasValidProfilePic(addedEmployeeData.avatar) ? <UserOutlined style={{ fontSize: 26 }} /> : undefined}
                size={60}
                style={{
                  border: '2px solid #722ed1',
                  backgroundColor: isDarkMode ? '#1e1b4b' : '#ede9fe',
                  color: '#6366f1',
                  flexShrink: 0,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              />
              <div>
                <div style={{ fontSize: 18, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                  {addedEmployeeData.name}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                  <span style={{ fontSize: 13, fontWeight: 650, color: '#722ed1' }}>{addedEmployeeData.role}</span>
                  <Tag
                    style={{
                      backgroundColor: isDarkMode ? 'rgba(0, 191, 98, 0.15)' : '#eaf8ef',
                      color: '#00bf62',
                      border: 'none',
                      borderRadius: 'var(--radius-base)',
                      fontWeight: 600,
                      fontSize: 10.5,
                      padding: '1px 8px',
                      margin: 0,
                    }}
                  >
                    ● Active
                  </Tag>
                </div>
                <div style={{ fontSize: 12, color: isDarkMode ? '#888888' : '#64748b', marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <PhoneOutlined /> {addedEmployeeData.phone}
                </div>
                <div style={{ fontSize: 12, color: isDarkMode ? '#888888' : '#64748b', marginTop: 2, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <MailOutlined /> {addedEmployeeData.email}
                </div>
              </div>
            </div>

            {/* Details Specifications Rows */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
                padding: '14px 0',
                borderTop: `1px solid ${isDarkMode ? '#1e1e1e' : '#f1f5f9'}`,
                borderBottom: `1px solid ${isDarkMode ? '#1e1e1e' : '#f1f5f9'}`,
                marginBottom: 20,
              }}
            >
              {/* Row 1: Employee ID */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: isDarkMode ? '#cccccc' : '#475569', fontSize: 13.5, fontWeight: 500 }}>
                  <IdcardOutlined style={{ color: isDarkMode ? '#888888' : '#64748b' }} />
                  <span>Employee ID</span>
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                  {addedEmployeeData.employeeId}
                </div>
              </div>

              {/* Row 2: Start Date */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: isDarkMode ? '#cccccc' : '#475569', fontSize: 13.5, fontWeight: 500 }}>
                  <CalendarOutlined style={{ color: isDarkMode ? '#888888' : '#64748b' }} />
                  <span>Start Date</span>
                </div>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                  {addedEmployeeData.joinDate}
                </div>
              </div>

              {/* Row 3: Branch */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: isDarkMode ? '#cccccc' : '#475569', fontSize: 13.5, fontWeight: 500 }}>
                  <ShopOutlined style={{ color: isDarkMode ? '#888888' : '#64748b' }} />
                  <span>Branch</span>
                </div>
                <div style={{ fontSize: 13, fontWeight: 600, color: isDarkMode ? '#cccccc' : '#334155' }}>
                  {addedEmployeeData.branch}
                </div>
              </div>

              {/* Row 4: Designation */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: isDarkMode ? '#cccccc' : '#475569', fontSize: 13.5, fontWeight: 500 }}>
                  <TeamOutlined style={{ color: isDarkMode ? '#888888' : '#64748b' }} />
                  <span>Designation</span>
                </div>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: isDarkMode ? '#ffffff' : '#0f172a' }}>
                  {addedEmployeeData.role}
                </div>
              </div>

              {/* Row 5: Access Type */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: isDarkMode ? '#cccccc' : '#475569', fontSize: 13.5, fontWeight: 500 }}>
                  <CrownOutlined style={{ color: isDarkMode ? '#888888' : '#64748b' }} />
                  <span>Access Type</span>
                </div>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: '#722ed1' }}>
                  {addedEmployeeData.accessType}
                </div>
              </div>
            </div>

            {/* Bottom Full-Width Action */}
            <Button
              type="primary"
              block
              onClick={() => {
                setIsSuccessModalOpen(false);
                handleOpenDetails(addedEmployeeData);
              }}
              style={{
                height: 46,
                borderRadius: 'var(--radius-base)',
                fontWeight: 600,
                fontSize: 15,
                backgroundColor: 'var(--color-primary)',
                borderColor: 'var(--color-primary)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              View Employee <ArrowRightOutlined />
            </Button>
          </div>
        )}
      </Modal>

      {/* 5. CUSTOM DATE RANGE MODAL */}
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
            Pick start date and end date to filter employee attendance and records:
          </Paragraph>
          <DatePicker.RangePicker
            style={{ width: '100%', height: 42 }}
            disabledDate={(current) => current && current.isAfter(new Date(), 'day')}
            onChange={(dates) => setTempDateRange(dates)}
          />
        </div>
      </Modal>

      {/* REVIEW MANAGER CHANGES MODAL */}
      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <EyeOutlined style={{ color: '#6930b9' }} />
            <span>
              Manager Changes — {reviewChangesTarget?.name || 'Employee'} ({reviewChangesTarget?.employeeId || reviewChangesTarget?.id || ''})
            </span>
          </div>
        }
        open={Boolean(reviewChangesTarget)}
        onCancel={() => setReviewChangesTarget(null)}
        width={680}
        centered
        destroyOnClose
        footer={[
          <Button key="close" onClick={() => setReviewChangesTarget(null)}>
            Close
          </Button>,
          <Button
            key="reject"
            danger
            loading={reviewingEmpKey === `${reviewChangesTarget?.id || reviewChangesTarget?._id}:reject`}
            disabled={Boolean(reviewingEmpKey)}
            onClick={async () => {
              const targetId = reviewChangesTarget?.id || reviewChangesTarget?._id;
              await handleReviewApproval(targetId, 'reject', 'Rejected by Gym Admin');
              setReviewChangesTarget(null);
            }}
          >
            Reject Changes
          </Button>,
          <Button
            key="approve"
            type="primary"
            style={{ backgroundColor: '#10b981', borderColor: '#10b981' }}
            loading={reviewingEmpKey === `${reviewChangesTarget?.id || reviewChangesTarget?._id}:approve`}
            disabled={Boolean(reviewingEmpKey)}
            onClick={async () => {
              const targetId = reviewChangesTarget?.id || reviewChangesTarget?._id;
              await handleReviewApproval(targetId, 'approve');
              setReviewChangesTarget(null);
            }}
          >
            Approve Changes
          </Button>,
        ]}
      >
        {reviewChangesTarget && (
          <div style={{ paddingTop: 6 }}>
            <div style={{ fontSize: 12.5, color: isDarkMode ? '#94a3b8' : '#64748b', marginBottom: 12 }}>
              Submitted by{' '}
              <strong style={{ color: isDarkMode ? '#e2e8f0' : '#0f172a' }}>
                {reviewChangesTarget.submittedByManager?.managerName || 'Manager'}
              </strong>
              {reviewChangesTarget.submittedByManager?.submittedAt
                ? ` on ${new Date(reviewChangesTarget.submittedByManager.submittedAt).toLocaleString('en-IN')}`
                : ''}
            </div>
            {(() => {
              const diffs = getPendingEditDiffs(reviewChangesTarget);
              if (diffs.length === 0) {
                return (
                  <div style={{ padding: 16, textAlign: 'center', color: '#64748b' }}>
                    No field-level diff details recorded for this request.
                  </div>
                );
              }
              return (
                <div style={{ border: `1px solid ${isDarkMode ? '#262626' : '#e2e8f0'}`, borderRadius: 8, overflow: 'hidden' }}>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1.1fr 1.2fr 1.2fr',
                      padding: '8px 12px',
                      backgroundColor: isDarkMode ? '#1e1e1e' : '#f8fafc',
                      fontWeight: 700,
                      fontSize: 12,
                      color: isDarkMode ? '#cbd5e1' : '#334155',
                      borderBottom: `1px solid ${isDarkMode ? '#262626' : '#e2e8f0'}`,
                    }}
                  >
                    <span>Field</span>
                    <span>Previous Value</span>
                    <span>New Value</span>
                  </div>
                  {diffs.map((d) => (
                    <div
                      key={d.field}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1.1fr 1.2fr 1.2fr',
                        padding: '9px 12px',
                        fontSize: 12.5,
                        borderBottom: `1px solid ${isDarkMode ? '#1f1f1f' : '#f1f5f9'}`,
                        gap: 8,
                        alignItems: 'start',
                      }}
                    >
                      <span style={{ fontWeight: 600, color: isDarkMode ? '#e2e8f0' : '#0f172a' }}>{d.label}</span>
                      <span style={{ color: '#ef4444', wordBreak: 'break-word' }}>{d.oldValue}</span>
                      <span style={{ color: '#10b981', fontWeight: 600, wordBreak: 'break-word' }}>{d.newValue}</span>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        )}
      </Modal>
    </div>
  );
};

export default EmployeeManagement;
