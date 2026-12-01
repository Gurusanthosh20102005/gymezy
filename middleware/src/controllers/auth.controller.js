import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/apiError.js';
import { setAuthCookie, clearAuthCookie } from '../utils/cookieHelper.js';
import { sanitizeDocument } from '../utils/responseTransformer.js';
import { User, USER_ROLES, AUTH_PROVIDERS } from '../models/user.model.js';
import Gym from '../models/gym.model.js';
import Employee from '../models/employee.model.js';
import PasswordResetOtp from '../models/passwordResetOtp.model.js';
import { verifyGoogleIdToken } from '../services/firebase.service.js';
import { sendPasswordResetOtpEmail } from '../services/email.service.js';
import {
  OTP_TTL_MS,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  normalizeEmail,
  generateOtpCode,
  hashOtp,
  verifyOtpHash,
  validateNewPasswordPolicy,
} from '../services/passwordReset.service.js';

/**
 * Helper to determine expected role from body parameters
 */
const resolveExpectedRole = (body) => {
  if (body.expectedRole) return body.expectedRole;
  if (body.requiredRole) return body.requiredRole;
  if (body.portal === 'super-admin') return USER_ROLES.SUPER_ADMIN;
  if (body.portal === 'gym-owner') return USER_ROLES.GYM_OWNER;
  return null;
};

/**
 * Helper to retrieve gym associated with user
 */
const fetchUserGym = async (user) => {
  if (user.gymId) {
    const gym = await Gym.findById(user.gymId).select('-auditHistory -documents -galleryPhotos -images');
    if (gym) return gym;
  }
  if (user.role === USER_ROLES.GYM_OWNER) {
    return Gym.findOne({ ownerId: user._id }).select('-auditHistory -documents -galleryPhotos -images');
  }
  if (user.role === USER_ROLES.MANAGER || user.role === 'MANAGER') {
    const emp = await Employee.findOne({
      $or: [{ userId: user._id }, { email: user.email }, { phone: user.phone }],
    });
    if (emp?.gymId) {
      return Gym.findById(emp.gymId).select('-auditHistory -documents -galleryPhotos -images');
    }
  }
  if (user.role === USER_ROLES.SUPER_ADMIN) {
    return (
      (await Gym.findOne({ partnerId: 'GYM1' }).select('-auditHistory -documents -galleryPhotos -images')) ||
      (await Gym.findOne({}).select('-auditHistory -documents -galleryPhotos -images'))
    );
  }
  return null;
};

/**
 * Helper to validate gym partner active state
 */
const validateGymPartnerActiveState = (gym) => {
  if (!gym) return;

  if (gym.isActive === false) {
    throw ApiError.forbidden(
      'Your gym partner account is currently deactivated. Please contact GYMEZY support.'
    );
  }
};

/**
 * Unified Login Controller for all platform roles
 * Supports authentication via Email or Phone with Password
 * Sets secure HTTP-only JWT cookie
 */
export const login = asyncHandler(async (req, res) => {
  const { identifier, email, phone, password } = req.body;

  const loginIdentifier = (identifier || email || phone || '').trim();

  if (!loginIdentifier || !password) {
    throw ApiError.badRequest('Email/Phone and password are required.');
  }

  // Determine if identifier is email or phone
  const isEmail = loginIdentifier.includes('@');
  const query = isEmail
    ? { email: loginIdentifier.toLowerCase() }
    : { phone: loginIdentifier };

  // Fetch user including hidden password field
  const user = await User.findOne(query).select('+password');

  if (!user) {
    // Constant message to prevent account enumeration
    throw ApiError.unauthorized('Invalid credentials. Please verify your email/phone and password.');
  }

  // Check if account is active
  if (!user.isActive) {
    throw ApiError.forbidden('Your account is inactive or disabled. Please contact GYMEZY support.');
  }

  // Verify password using bcrypt comparison
  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    throw ApiError.unauthorized('Invalid credentials. Please verify your email/phone and password.');
  }

  // Enforce portal-level role authorization
  const requestedRole = resolveExpectedRole(req.body);
  if (requestedRole) {
    if (requestedRole === USER_ROLES.SUPER_ADMIN && user.role !== USER_ROLES.SUPER_ADMIN) {
      throw ApiError.forbidden('Access denied. Only Super Administrators are authorized to access the Super Admin Portal.');
    }
    if (
      requestedRole === USER_ROLES.GYM_OWNER &&
      user.role !== USER_ROLES.GYM_OWNER &&
      user.role !== USER_ROLES.SUPER_ADMIN &&
      user.role !== USER_ROLES.MANAGER &&
      user.role !== 'MANAGER'
    ) {
      throw ApiError.forbidden('Access denied. This portal is reserved for registered Gym Owners and Managers.');
    }
  }

  // Fetch gym profile if linked
  let gymDetails = null;
  const gym = await fetchUserGym(user);

  if (user.role !== USER_ROLES.SUPER_ADMIN) {
    validateGymPartnerActiveState(gym);
  }

  if (gym) {
    gymDetails = sanitizeDocument(gym.toJSON());
  }

  // Generate signed JWT token
  const token = user.generateAuthToken();

  // Set secure HTTP-only cookie
  setAuthCookie(res, token);

  // Return sanitized user object (strips _id, __v, password and outputs id)
  const sanitizedUser = sanitizeDocument(user.toJSON());

  return res.status(200).json(
    ApiResponse.success(
      {
        ...sanitizedUser,
        gym: gymDetails,
        token,
      },
      `Welcome back, ${user.fullName}! Login successful.`
    )
  );
});

/**
 * Get currently authenticated user details
 */
export const getCurrentUser = asyncHandler(async (req, res) => {
  const userId = req.user?.userId;

  if (!userId) {
    throw ApiError.unauthorized('Authentication session is invalid.');
  }

  const user = await User.findById(userId);

  if (!user) {
    throw ApiError.notFound('User account not found.');
  }

  if (!user.isActive) {
    throw ApiError.forbidden('Account has been deactivated.');
  }

  let gymDetails = null;
  const gym = await fetchUserGym(user);

  if (user.role !== USER_ROLES.SUPER_ADMIN) {
    validateGymPartnerActiveState(gym);
  }

  if (gym) {
    gymDetails = sanitizeDocument(gym.toJSON());
  }

  const sanitizedUser = sanitizeDocument(user.toJSON());

  return res.status(200).json(
    ApiResponse.success(
      {
        ...sanitizedUser,
        gym: gymDetails,
      },
      'Current user profile retrieved successfully.'
    )
  );
});

/**
 * Log out user and clear HTTP-only auth cookie
 */
export const logoutUser = asyncHandler(async (_req, res) => {
  clearAuthCookie(res);
  return res.status(200).json(
    ApiResponse.success(null, 'User logged out successfully. Auth cookie cleared.')
  );
});

/**
 * GET / POST /api/v1/auth/check-email
 * Check if an email is already registered across User or Gym collections
 */
export const checkEmailAvailability = asyncHandler(async (req, res) => {
  const emailParam = req.query.email || req.body.email || '';
  const email = String(emailParam).trim().toLowerCase();

  if (!email) {
    throw ApiError.badRequest('Email parameter is required.');
  }

  if (!/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email)) {
    throw ApiError.badRequest('Invalid email address format.');
  }

  const [existingUser, existingGym] = await Promise.all([
    User.findOne({ email }),
    Gym.findOne({ email }),
  ]);

  const isTaken = Boolean(existingUser || existingGym);

  return res.status(200).json(
    ApiResponse.success(
      {
        email,
        isAvailable: !isTaken,
        isExisting: isTaken,
      },
      isTaken
        ? 'An account with this email address already exists.'
        : 'Email address is available.'
    )
  );
});

/**
 * Normalize phone number to 10 digits
 */
export const normalizePhoneNumber = (rawPhone) => {
  if (!rawPhone) return '';
  let digits = String(rawPhone).trim().replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return digits;
};

/**
 * GET / POST /api/v1/auth/check-phone
 * Check if a mobile phone number is already registered across User or Gym collections
 */
export const checkPhoneAvailability = asyncHandler(async (req, res) => {
  const phoneParam = req.query.phone || req.body.phone || '';
  const cleanPhone = normalizePhoneNumber(phoneParam);

  if (!cleanPhone) {
    throw ApiError.badRequest('Phone parameter is required.');
  }

  if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
    throw ApiError.badRequest('Invalid mobile number format. Expected a 10-digit number starting with 6–9.');
  }

  const phoneQuery = {
    $or: [
      { phone: cleanPhone },
      { phone: `+91${cleanPhone}` },
      { phone: `91${cleanPhone}` },
      { phone: new RegExp(`${cleanPhone}$`) },
    ],
  };

  const [existingUser, existingGym] = await Promise.all([
    User.findOne(phoneQuery),
    Gym.findOne(phoneQuery),
  ]);

  const isTaken = Boolean(existingUser || existingGym);

  return res.status(200).json(
    ApiResponse.success(
      {
        phone: cleanPhone,
        isAvailable: !isTaken,
        isExisting: isTaken,
      },
      isTaken
        ? 'An account with this mobile number already exists.'
        : 'Mobile number is available.'
    )
  );
});

/**
 * POST /api/v1/auth/register
 * Customer Self-Registration Endpoint
 */
export const registerCustomer = asyncHandler(async (req, res) => {
  const { fullName, email, phone, password, gender, fitnessGoal, authProvider, googleId, avatar } = req.body;

  const isGoogleSignup = authProvider === AUTH_PROVIDERS.GOOGLE || Boolean(googleId);
  const cleanName = (fullName || '').trim();
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanPhone = normalizePhoneNumber(phone);
  const cleanPassword = password || '';

  if (!cleanName || cleanName.length < 2) {
    throw ApiError.badRequest('Full name is required and must be at least 2 characters.');
  }

  if (!cleanEmail || !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(cleanEmail)) {
    throw ApiError.badRequest('A valid email address is required.');
  }

  if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
    throw ApiError.badRequest('Please enter a valid 10-digit mobile number starting with 6–9.');
  }

  if (!isGoogleSignup && (!cleanPassword || cleanPassword.length < 6)) {
    throw ApiError.badRequest('Password must be at least 6 characters long.');
  }

  // Check if user with same email or phone already exists
  const existingUser = await User.findOne({
    $or: [{ email: cleanEmail }, { phone: cleanPhone }],
  });

  if (existingUser) {
    const field = existingUser.email === cleanEmail ? 'Email address' : 'Phone number';
    throw ApiError.conflict(`${field} is already registered. Please sign in or use a different one.`);
  }

  // Create new customer user
  const userPayload = {
    fullName: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    authProvider: isGoogleSignup ? AUTH_PROVIDERS.GOOGLE : AUTH_PROVIDERS.LOCAL,
    googleId: googleId || null,
    avatar: avatar || '',
    profilePicture: avatar || '',
    role: USER_ROLES.CUSTOMER,
    gender: gender || 'PREFER_NOT_TO_SAY',
    isActive: true,
    isVerified: true,
    customerProfile: {
      fitnessGoal: fitnessGoal || 'GENERAL_FITNESS',
    },
  };
  if (!isGoogleSignup) {
    userPayload.password = cleanPassword;
  }

  const newUser = await User.create(userPayload);

  // Generate signed JWT auth token
  const token = newUser.generateAuthToken();

  // Set secure HTTP-only cookie
  setAuthCookie(res, token);

  const sanitizedUser = sanitizeDocument(newUser.toJSON());

  return res.status(201).json(
    ApiResponse.created(
      {
        ...sanitizedUser,
        token,
      },
      `Welcome to GYMEZY, ${newUser.fullName}! Account created successfully.`
    )
  );
});

/**
 * PATCH /api/v1/auth/profile
 * Update user profile details (avatar, name, phone, emergency contact, etc.)
 */
export const updateProfile = asyncHandler(async (req, res) => {
  const userId = req.user?.userId;

  if (!userId) {
    throw ApiError.unauthorized('Authentication session is invalid.');
  }

  const { fullName, email, phone, avatar, profilePicture, gender, emergencyContact, address } = req.body;
  const updates = {};
  if (fullName !== undefined) updates.fullName = String(fullName).trim();
  if (email !== undefined) updates.email = String(email).trim().toLowerCase();
  if (phone !== undefined) updates.phone = String(phone).trim();
  if (avatar !== undefined) {
    updates.avatar = String(avatar).trim();
    updates.profilePicture = String(avatar).trim();
  } else if (profilePicture !== undefined) {
    updates.avatar = String(profilePicture).trim();
    updates.profilePicture = String(profilePicture).trim();
  }
  if (gender !== undefined) updates.gender = String(gender).trim().toUpperCase();
  if (emergencyContact !== undefined) updates.emergencyContact = String(emergencyContact).trim();
  if (address !== undefined) updates.address = String(address).trim();
  if (req.body.biometricEnabled !== undefined) {
    updates.biometricEnabled = Boolean(req.body.biometricEnabled);
  }
  if (req.body.preferences && typeof req.body.preferences === 'object') {
    updates.preferences = req.body.preferences;
    if (req.body.preferences.biometricLogin !== undefined) {
      updates.biometricEnabled = Boolean(req.body.preferences.biometricLogin);
    }
  }

  // Handle customerProfile body metrics & target (SSOT)
  const incomingProfile = (req.body.customerProfile && typeof req.body.customerProfile === 'object')
    ? req.body.customerProfile
    : {};
  const heightVal = req.body.heightCm !== undefined ? req.body.heightCm : incomingProfile.heightCm;
  const weightVal = req.body.weightKg !== undefined ? req.body.weightKg : incomingProfile.weightKg;
  const targetWeightVal = req.body.targetWeightKg !== undefined ? req.body.targetWeightKg : incomingProfile.targetWeightKg;
  const goalVal = req.body.fitnessGoal !== undefined ? req.body.fitnessGoal : incomingProfile.fitnessGoal;

  const profileUpdates = {};
  if (heightVal !== undefined && heightVal !== null && heightVal !== '') {
    profileUpdates.heightCm = Math.max(0, Number(heightVal) || 0);
  }
  if (weightVal !== undefined && weightVal !== null && weightVal !== '') {
    profileUpdates.weightKg = Math.max(0, Number(weightVal) || 0);
  }
  if (targetWeightVal !== undefined && targetWeightVal !== null && targetWeightVal !== '') {
    profileUpdates.targetWeightKg = Math.max(0, Number(targetWeightVal) || 0);
  }
  if (goalVal !== undefined && goalVal !== null && String(goalVal).trim() !== '') {
    profileUpdates.fitnessGoal = String(goalVal).trim();
  }

  // Lookup existing user to calculate BMI accurately and retain missing values
  const existingUser = await User.findById(userId);
  if (!existingUser) {
    throw ApiError.notFound('User account not found.');
  }

  const effectiveHeight = profileUpdates.heightCm !== undefined
    ? profileUpdates.heightCm
    : existingUser.customerProfile?.heightCm;
  const effectiveWeight = profileUpdates.weightKg !== undefined
    ? profileUpdates.weightKg
    : existingUser.customerProfile?.weightKg;

  if (effectiveHeight && effectiveWeight && effectiveHeight > 0) {
    const hM = effectiveHeight / 100;
    profileUpdates.bmi = Number((effectiveWeight / (hM * hM)).toFixed(1));
  }

  for (const [k, v] of Object.entries(profileUpdates)) {
    updates[`customerProfile.${k}`] = v;
  }

  const user = await User.findByIdAndUpdate(userId, { $set: updates }, { new: true, runValidators: true });
  if (!user) {
    throw ApiError.notFound('User account not found.');
  }

  const sanitizedUser = sanitizeDocument(user.toJSON());
  return res.status(200).json(
    ApiResponse.success(sanitizedUser, 'Profile updated successfully.')
  );
});

/**
 * POST /api/v1/auth/google-login
 * Authenticates user using Firebase Google ID Token
 * If user exists: checks SSO status & portal role, logs them in with JWT.
 * If user does NOT exist: returns { exists: false, isNewUser: true, profile: { ... } } WITHOUT saving to DB.
 */
export const googleLogin = asyncHandler(async (req, res) => {
  const { idToken, portal, expectedRole } = req.body;

  if (!idToken) {
    throw ApiError.badRequest('Google ID token is required.');
  }

  // 1. Verify Google ID token securely via Firebase Admin
  const googleProfile = await verifyGoogleIdToken(idToken);
  const { uid, email, name, picture } = googleProfile;

  if (!email) {
    throw ApiError.badRequest('Google account must have an associated email address.');
  }

  // 2. Query DB to check if user already exists (by email or googleId)
  const user = await User.findOne({
    $or: [{ email: email.toLowerCase() }, { googleId: uid }],
  }).select('+password');

  const resolvedRole = resolveExpectedRole({ portal, expectedRole });

  // 3. Case A: User does NOT exist in DB
  if (!user) {
    // CRITICAL: DO NOT save user to DB here. Customer or gym owner must complete onboarding/phone first!
    return res.status(200).json(
      ApiResponse.success(
        {
          exists: false,
          isNewUser: true,
          profile: {
            email: email.toLowerCase(),
            fullName: name || '',
            avatar: picture || '',
            googleUid: uid,
          },
        },
        'Google token verified. User does not exist in the database yet.'
      )
    );
  }

  // 4. Case B: User exists in DB
  if (!user.isActive) {
    throw ApiError.forbidden('Your account is inactive or disabled. Please contact GYMEZY support.');
  }

  // Validate SSO permission toggle
  if (user.isSsoEnabled === false) {
    throw ApiError.forbidden(
      'Google Single Sign-On (SSO) is currently disabled for your account. Please log in with your password or enable SSO in your security settings.'
    );
  }

  // Role validation
  if (resolvedRole && user.role !== resolvedRole) {
    throw ApiError.forbidden(`Unauthorized. Access is restricted for ${resolvedRole} role.`);
  }

  // Link googleId if not yet linked
  let isModified = false;
  if (!user.googleId) {
    user.googleId = uid;
    isModified = true;
  }
  if (!user.avatar && picture) {
    user.avatar = picture;
    user.profilePicture = picture;
    isModified = true;
  }
  if (isModified) {
    await user.save();
  }

  // Fetch gym details if gym owner
  const gym = await fetchUserGym(user);
  validateGymPartnerActiveState(gym);

  const token = user.generateAuthToken();
  setAuthCookie(res, token);

  const sanitizedUser = sanitizeDocument(user.toJSON());
  let sanitizedGym = null;
  if (gym) {
    const rawGym = typeof gym.toJSON === 'function' ? gym.toJSON() : gym;
    sanitizedGym = sanitizeDocument(rawGym);
  }

  return res.status(200).json(
    ApiResponse.success(
      {
        exists: true,
        isNewUser: false,
        token,
        user: {
          ...sanitizedUser,
          role: user.role,
          gym: sanitizedGym,
        },
        gym: sanitizedGym,
      },
      `Welcome back, ${user.fullName}!`
    )
  );
});

/**
 * PATCH /api/v1/auth/toggle-sso
 * Enables or disables Google SSO login for the authenticated user
 */
export const toggleSso = asyncHandler(async (req, res) => {
  const userId = req.user?.userId;
  const { enabled } = req.body;

  if (typeof enabled !== 'boolean') {
    throw ApiError.badRequest('The "enabled" boolean field is required.');
  }

  const user = await User.findById(userId).select('+password');
  if (!user) {
    throw ApiError.notFound('User account not found.');
  }

  // If disabling SSO, verify user has a password so they don't get locked out
  if (!enabled && !user.password) {
    throw ApiError.badRequest(
      'You must set a password for your account before disabling Google SSO to prevent lockout.'
    );
  }

  user.isSsoEnabled = enabled;
  await user.save();

  return res.status(200).json(
    ApiResponse.success(
      { isSsoEnabled: user.isSsoEnabled },
      `Google SSO has been ${enabled ? 'enabled' : 'disabled'} successfully.`
    )
  );
});

/**
 * POST /api/v1/auth/link-google
 * Links a Google account to an existing authenticated user
 */
export const linkGoogleAccount = asyncHandler(async (req, res) => {
  const userId = req.user?.userId;
  const { idToken } = req.body;

  if (!idToken) {
    throw ApiError.badRequest('Google ID token is required.');
  }

  const googleProfile = await verifyGoogleIdToken(idToken);
  const { uid, email, picture } = googleProfile;

  // Check if this googleId is already linked to another account
  const existingLinked = await User.findOne({ googleId: uid, _id: { $ne: userId } });
  if (existingLinked) {
    throw ApiError.conflict('This Google account is already linked to another user.');
  }

  const user = await User.findById(userId);
  if (!user) {
    throw ApiError.notFound('User account not found.');
  }

  user.googleId = uid;
  user.isSsoEnabled = true;
  if (!user.avatar && picture) {
    user.avatar = picture;
    user.profilePicture = picture;
  }
  await user.save();

  return res.status(200).json(
    ApiResponse.success(
      {
        googleId: user.googleId,
        isSsoEnabled: user.isSsoEnabled,
        email: user.email,
        googleEmail: email,
      },
      'Google account linked successfully.'
    )
  );
});

const GENERIC_FORGOT_PASSWORD_MSG =
  'If an account exists for that email, a 6-digit verification code has been sent.';

/**
 * POST /api/v1/auth/forgot-password
 * Public endpoint for all roles. Generates a 10-min hashed 6-digit OTP via Resend.
 */
export const forgotPassword = asyncHandler(async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw ApiError.badRequest('Please enter a valid email address.');
  }

  // Enforce cooldown per email to prevent spam
  const recentOtp = await PasswordResetOtp.findOne({ email, used: false }).sort({ createdAt: -1 }).lean();
  if (recentOtp && Date.now() - new Date(recentOtp.createdAt).getTime() < OTP_RESEND_COOLDOWN_MS) {
    return res.status(200).json(ApiResponse.success({ sent: true }, GENERIC_FORGOT_PASSWORD_MSG));
  }

  const [user, employee] = await Promise.all([
    User.findOne({ email }).select('fullName email isActive').lean(),
    Employee.findOne({ email }).select('name email status').lean(),
  ]);

  if (!user && !employee) {
    return res.status(200).json(ApiResponse.success({ sent: true }, GENERIC_FORGOT_PASSWORD_MSG));
  }

  const otp = generateOtpCode();
  const otpHash = hashOtp(email, otp);

  // Invalidate prior unused OTPs for this email
  await PasswordResetOtp.updateMany({ email, used: false }, { $set: { used: true } });

  await PasswordResetOtp.create({
    email,
    otpHash,
    attempts: 0,
    maxAttempts: OTP_MAX_ATTEMPTS,
    used: false,
    expiresAt: new Date(Date.now() + OTP_TTL_MS),
  });

  await sendPasswordResetOtpEmail({
    to: email,
    otp,
    recipientName: user?.fullName || employee?.name || 'there',
  });

  return res.status(200).json(ApiResponse.success({ sent: true }, GENERIC_FORGOT_PASSWORD_MSG));
});

/**
 * Validate an OTP record without consuming it (or consume on reset).
 */
async function validateOtpSubmission(email, otp) {
  const cleanEmail = normalizeEmail(email);
  const cleanOtp = String(otp || '').trim();
  if (!cleanEmail || !/^\d{6}$/.test(cleanOtp)) {
    throw ApiError.badRequest('A valid email and 6-digit verification code are required.');
  }

  const record = await PasswordResetOtp.findOne({
    email: cleanEmail,
    used: false,
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 });

  if (!record) {
    throw ApiError.badRequest('Invalid or expired verification code.');
  }

  if (record.attempts >= (record.maxAttempts || OTP_MAX_ATTEMPTS)) {
    record.used = true;
    await record.save();
    throw ApiError.tooManyRequests('Too many failed attempts. Please request a new verification code.');
  }

  const isMatch = verifyOtpHash(cleanEmail, cleanOtp, record.otpHash);
  if (!isMatch) {
    record.attempts += 1;
    if (record.attempts >= (record.maxAttempts || OTP_MAX_ATTEMPTS)) {
      record.used = true;
    }
    await record.save();
    throw ApiError.badRequest('Invalid or expired verification code.');
  }

  return record;
}

/**
 * POST /api/v1/auth/verify-reset-otp
 * Verifies a 6-digit OTP before showing/submitting the new password.
 */
export const verifyResetOtp = asyncHandler(async (req, res) => {
  await validateOtpSubmission(req.body?.email, req.body?.otp);
  return res.status(200).json(ApiResponse.success({ verified: true }, 'Verification code confirmed.'));
});

/**
 * POST /api/v1/auth/reset-password
 * Verifies OTP, enforces >=12-char NIST password policy, updates password, and revokes sessions.
 */
export const resetPassword = asyncHandler(async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const { otp, newPassword } = req.body || {};

  const policy = validateNewPasswordPolicy(newPassword);
  if (!policy.valid) {
    throw ApiError.badRequest(policy.message);
  }

  const otpRecord = await validateOtpSubmission(email, otp);

  const user = await User.findOne({ email }).select('+password');
  const employee = await Employee.findOne({ email });

  if (!user && !employee) {
    throw ApiError.badRequest('Invalid or expired verification code.');
  }

  if (user) {
    user.password = newPassword;
    user.tokenVersion = Number(user.tokenVersion || 0) + 1;
    await user.save();
  }

  if (employee) {
    employee.password = newPassword;
    await employee.save();
  }

  otpRecord.used = true;
  await otpRecord.save();

  return res.status(200).json(
    ApiResponse.success({ reset: true }, 'Password reset successfully. Please sign in with your new password.')
  );
});


