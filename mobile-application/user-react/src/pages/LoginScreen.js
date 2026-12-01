import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Dimensions,
  Image,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
  Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialIcons, FontAwesome } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { AppColors } from '../theme/appTheme';
import { useToast } from '../widgets/CustomScaffoldMessage';
import { useAuth } from '../context/AuthContext';
import { signInWithGoogle } from '../services/googleAuthService';
import ForgotPasswordModal from '../widgets/ForgotPasswordModal';
import {
  EMOJI_REGEX,
  normalizePhone,
  validateEmail,
  validateFullName,
  validateIdentifier,
  validatePassword,
  validatePhone,
  validateSignInForm,
  validateSignUpForm,
} from '../utils/authValidation';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

const FITNESS_GOALS = [
  { id: 'GENERAL_FITNESS', label: 'General Fitness' },
  { id: 'WEIGHT_LOSS', label: 'Weight Loss' },
  { id: 'HYPERTROPHY', label: 'Muscle Building' },
  { id: 'STRENGTH', label: 'Strength Training' },
];

export const LoginScreen = ({ navigation }) => {
  const { isDark, colors } = useTheme();
  const { showToast } = useToast();
  const {
    login,
    loginWithGoogle,
    register,
    savedIdentifier,
    isLoading,
    sessionExpiredMessage,
    clearSessionExpiredMessage,
  } = useAuth();

  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);

  const scrollViewRef = useRef(null);
  const formTopYRef = useRef(0);
  const fieldPositionsRef = useRef({});
  const focusedFieldRef = useRef(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  const scrollToField = (fieldKey) => {
    const fieldY = fieldPositionsRef.current[fieldKey];
    if (fieldY === undefined || !scrollViewRef.current) return;
    const targetY = Math.max(0, formTopYRef.current + fieldY - 120);
    scrollViewRef.current.scrollTo({ y: targetY, animated: true });
  };

  const handleFieldFocus = (fieldKey) => {
    focusedFieldRef.current = fieldKey;
    setTimeout(() => scrollToField(fieldKey), 120);
  };

  const recordFieldPosition = (fieldKey) => (e) => {
    fieldPositionsRef.current[fieldKey] = e.nativeEvent.layout.y;
  };

  // Track keyboard height to dynamically expand ScrollView bottom padding
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates.height);
      if (focusedFieldRef.current) {
        setTimeout(() => scrollToField(focusedFieldRef.current), 60);
      }
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
      focusedFieldRef.current = null;
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Tab State: 'SIGN_IN' or 'SIGN_UP'
  const [authMode, setAuthMode] = useState('SIGN_IN');

  // Sign In State
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [obscurePassword, setObscurePassword] = useState(true);
  const [rememberMe, setRememberMe] = useState(true);
  const [errors, setErrors] = useState({});

  // Sign Up State
  const [signupName, setSignupName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPhone, setSignupPhone] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupObscurePassword, setSignupObscurePassword] = useState(true);
  const [selectedGoal, setSelectedGoal] = useState('GENERAL_FITNESS');
  const [showGoalDropdown, setShowGoalDropdown] = useState(false);
  const [googleSignupProfile, setGoogleSignupProfile] = useState(null);

  // Display session expired notification if auto-logged out
  useEffect(() => {
    if (sessionExpiredMessage) {
      showToast({
        message: sessionExpiredMessage,
        isError: true,
      });
      clearSessionExpiredMessage();
    }
  }, [sessionExpiredMessage, clearSessionExpiredMessage, showToast]);

  // Load saved remember me identifier on mount
  useEffect(() => {
    if (savedIdentifier) {
      setIdentifier(savedIdentifier);
    }
  }, [savedIdentifier]);

  const handleGoogleSignIn = async () => {
    setIsGoogleLoading(true);
    try {
      const { idToken } = await signInWithGoogle();
      const result = await loginWithGoogle({ idToken });

      if (result.success) {
        if (result.exists === false) {
          setGoogleSignupProfile(result.profile || {});
          setAuthMode('SIGN_UP');
          setSignupName(result.profile?.fullName || '');
          setSignupEmail(result.profile?.email || '');
          setSignupPhone('');
          setSignupPassword('');
          setErrors({});
          showToast({
            message: `Welcome, ${result.profile?.fullName || 'Member'}! Please enter your phone number to finish creating your account.`,
            isSuccess: true,
          });
          return;
        }

        const displayName = result.data?.user?.fullName || result.data?.user?.name || 'Member';
        showToast({
          message: `Welcome back, ${displayName}!`,
          isSuccess: true,
        });
        navigation.replace('HomeTabs');
      } else {
        showToast({
          message: result.message || 'Google Sign-In failed. Please try again.',
          isError: true,
        });
      }
    } catch (err) {
      if (err?.message && !err.message.toLowerCase().includes('cancel')) {
        showToast({
          message: err.message || 'Google Sign-In failed.',
          isError: true,
        });
      }
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const setFieldError = (field, errorMessage) => {
    setErrors((prev) => ({ ...prev, [field]: errorMessage || null }));
  };

  const validateSignIn = () => {
    const newErrors = validateSignInForm({ identifier, password });
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const validateSignUp = () => {
    const newErrors = validateSignUpForm({
      fullName: signupName,
      email: signupEmail,
      phone: signupPhone,
      password: signupPassword,
    });
    if (googleSignupProfile) {
      delete newErrors.signupPassword;
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSignIn = async () => {
    if (!validateSignIn()) return;

    const trimmedIdentifier = identifier.trim();
    const normalizedIdentifier = trimmedIdentifier.includes('@')
      ? trimmedIdentifier
      : normalizePhone(trimmedIdentifier);

    const result = await login({
      identifier: normalizedIdentifier,
      password,
      rememberMe,
    });

    if (result.success) {
      showToast({
        message: result.data?.message || 'Login successful! Welcome back.',
        isSuccess: true,
      });
      navigation.replace('HomeTabs');
    } else {
      showToast({
        message: result.message || 'Login failed. Please check your credentials.',
        isError: true,
      });
    }
  };

  const handleSignUp = async () => {
    if (!validateSignUp()) return;

    const payload = {
      fullName: signupName.trim(),
      email: signupEmail.trim().toLowerCase(),
      phone: normalizePhone(signupPhone),
      fitnessGoal: selectedGoal,
    };

    if (googleSignupProfile) {
      payload.authProvider = 'GOOGLE';
      payload.googleId = googleSignupProfile.googleUid || '';
      payload.avatar = googleSignupProfile.avatar || '';
    } else {
      payload.password = signupPassword;
    }

    const result = await register(payload);

    if (result.success) {
      showToast({
        message: result.data?.message || 'Account created successfully! Welcome to GYMEZY.',
        isSuccess: true,
      });
      navigation.replace('HomeTabs');
    } else {
      showToast({
        message: result.message || 'Registration failed. Please try again.',
        isError: true,
      });
    }
  };



  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        ref={scrollViewRef}
        showsVerticalScrollIndicator={false}
        automaticallyAdjustKeyboardInsets={true}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(keyboardHeight + 80, 160) },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        scrollEnabled={true}
        nestedScrollEnabled={true}
        bounces={true}
        alwaysBounceVertical={true}
        overScrollMode="always"
      >
        {/* ==================== 1. TOP HERO BANNER ==================== */}
        <View style={styles.topHeroContainer}>
          <Image
            source={require('../../assets/pages/onboarding/onboarding_1.jpg')}
            style={styles.heroImage}
            resizeMode="cover"
          />

          <LinearGradient
            colors={
              isDark
                ? [
                    'rgba(0,0,0,0.65)',
                    'rgba(0,0,0,0.3)',
                    'rgba(18,18,18,0.85)',
                    AppColors.darkBackground,
                  ]
                : [
                    'rgba(0,0,0,0.5)',
                    'rgba(0,0,0,0.2)',
                    'rgba(0,0,0,0.3)',
                    'rgba(0,0,0,0.65)',
                  ]
            }
            stops={[0, 0.35, 0.75, 1]}
            style={styles.gradientOverlay}
          />

          {/* Centered Brand Identity */}
          <SafeAreaView style={styles.heroCenterContent}>
            <Image
              source={require('../../assets/logo/gymezy.png')}
              style={styles.heroLogo}
              resizeMode="contain"
            />
            <Text style={styles.heroSubtitle}>ELEVATE YOUR FITNESS</Text>
          </SafeAreaView>
        </View>

        {/* ==================== 2. SEGMENTED TAB SWITCHER ==================== */}
        <View
          style={styles.formContainer}
          onLayout={(e) => {
            formTopYRef.current = e.nativeEvent.layout.y;
          }}
        >
          <View
            style={[
              styles.tabSwitcherCard,
              {
                backgroundColor: isDark ? AppColors.darkSurface : '#F1F5F9',
                borderColor: isDark ? AppColors.darkBorder : '#E2E8F0',
              },
            ]}
          >
            <TouchableOpacity
              style={[
                styles.tabSwitchBtn,
                authMode === 'SIGN_IN' && [
                  styles.tabSwitchBtnActive,
                  { backgroundColor: isDark ? AppColors.darkCard : '#FFFFFF' },
                ],
              ]}
              onPress={() => {
                setAuthMode('SIGN_IN');
                setGoogleSignupProfile(null);
                setErrors({});
              }}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.tabSwitchText,
                  {
                    color:
                      authMode === 'SIGN_IN'
                        ? AppColors.primaryColor
                        : isDark
                        ? '#94A3B8'
                        : '#64748B',
                    fontWeight: authMode === 'SIGN_IN' ? '800' : '600',
                  },
                ]}
              >
                Sign In
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.tabSwitchBtn,
                authMode === 'SIGN_UP' && [
                  styles.tabSwitchBtnActive,
                  { backgroundColor: isDark ? AppColors.darkCard : '#FFFFFF' },
                ],
              ]}
              onPress={() => {
                setAuthMode('SIGN_UP');
                setErrors({});
              }}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.tabSwitchText,
                  {
                    color:
                      authMode === 'SIGN_UP'
                        ? AppColors.primaryColor
                        : isDark
                        ? '#94A3B8'
                        : '#64748B',
                    fontWeight: authMode === 'SIGN_UP' ? '800' : '600',
                  },
                ]}
              >
                Create Account
              </Text>
            </TouchableOpacity>
          </View>

          {/* ==================== 3. SIGN IN MODE ==================== */}
          {authMode === 'SIGN_IN' && (
            <View>
              <Text style={[styles.welcomeTitle, { color: colors.text }]}>Welcome Back</Text>
              <Text style={[styles.welcomeSubtitle, { color: colors.subtitle }]}>
                Log in to access your workouts, passes, and gym memberships
              </Text>

              {/* Email / Phone Field */}
              <Text style={[styles.fieldLabel, { color: colors.text }]}>Email or Phone Number</Text>
              <View
                onLayout={recordFieldPosition('identifier')}
                style={[
                  styles.inputWrapper,
                  {
                    backgroundColor: colors.card,
                    borderColor: errors.identifier ? '#EF4444' : colors.border,
                  },
                ]}
              >
                <MaterialIcons
                  name="person-outline"
                  size={20}
                  color={isDark ? 'rgba(255,255,255,0.6)' : AppColors.primaryColor}
                  style={styles.inputPrefixIcon}
                />
                <TextInput
                  style={[styles.inputField, { color: colors.text }]}
                  placeholder="e.g. sam@gmail.com or 9876543210"
                  placeholderTextColor={isDark ? 'rgba(255,255,255,0.4)' : '#94A3B8'}
                  value={identifier}
                  onChangeText={(text) => {
                    setIdentifier(text);
                    if (errors.identifier) {
                      setFieldError('identifier', validateIdentifier(text));
                    }
                  }}
                  onFocus={() => handleFieldFocus('identifier')}
                  onBlur={() => setFieldError('identifier', validateIdentifier(identifier))}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
              </View>
              {errors.identifier && <Text style={styles.errorText}>{errors.identifier}</Text>}

              {/* Password Field */}
              <Text style={[styles.fieldLabel, { color: colors.text, marginTop: 16 }]}>Password</Text>
              <View
                onLayout={recordFieldPosition('password')}
                style={[
                  styles.inputWrapper,
                  {
                    backgroundColor: colors.card,
                    borderColor: errors.password ? '#EF4444' : colors.border,
                  },
                ]}
              >
                <MaterialIcons
                  name="lock-outline"
                  size={20}
                  color={isDark ? 'rgba(255,255,255,0.6)' : AppColors.primaryColor}
                  style={styles.inputPrefixIcon}
                />
                <TextInput
                  style={[styles.inputField, { color: colors.text }]}
                  placeholder="Enter your password"
                  placeholderTextColor={isDark ? 'rgba(255,255,255,0.4)' : '#94A3B8'}
                  value={password}
                  onChangeText={(text) => {
                    setPassword(text);
                    if (errors.password) {
                      setFieldError('password', validatePassword(text, { isSignUp: false }));
                    }
                  }}
                  onFocus={() => handleFieldFocus('password')}
                  onBlur={() =>
                    setFieldError('password', validatePassword(password, { isSignUp: false }))
                  }
                  secureTextEntry={obscurePassword}
                />
                <TouchableOpacity
                  onPress={() => setObscurePassword(!obscurePassword)}
                  style={styles.inputSuffixBtn}
                >
                  <MaterialIcons
                    name={obscurePassword ? 'visibility-off' : 'visibility'}
                    size={20}
                    color={colors.subtitle}
                  />
                </TouchableOpacity>
              </View>
              {errors.password && <Text style={styles.errorText}>{errors.password}</Text>}

              {/* Remember Me & Forgot Password */}
              <View style={styles.rememberForgotRow}>
                <TouchableOpacity
                  onPress={() => setRememberMe(!rememberMe)}
                  style={styles.rememberRow}
                  activeOpacity={0.7}
                >
                  <View
                    style={[
                      styles.checkbox,
                      {
                        backgroundColor: rememberMe ? AppColors.secondaryColor : 'transparent',
                        borderColor: rememberMe ? AppColors.secondaryColor : colors.border,
                      },
                    ]}
                  >
                    {rememberMe && <MaterialIcons name="check" size={14} color="#FFFFFF" />}
                  </View>
                  <Text style={[styles.rememberText, { color: colors.subtitle }]}>Remember me</Text>
                </TouchableOpacity>

                <TouchableOpacity onPress={() => setShowForgotModal(true)}>
                  <Text
                    style={[
                      styles.forgotText,
                      { color: isDark ? AppColors.darkAccentColor : AppColors.primaryColor },
                    ]}
                  >
                    Forgot Password?
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Log In Button */}
              <TouchableOpacity
                onPress={handleSignIn}
                disabled={isLoading}
                style={[styles.loginBtn, { backgroundColor: AppColors.secondaryColor }]}
                activeOpacity={0.85}
              >
                {isLoading ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <View style={styles.loginBtnContent}>
                    <Text style={styles.loginBtnText}>Log In</Text>
                    <MaterialIcons
                      name="arrow-forward"
                      size={18}
                      color="#FFFFFF"
                      style={{ marginLeft: 8 }}
                    />
                  </View>
                )}
              </TouchableOpacity>
            </View>
          )}

          {/* ==================== 4. SIGN UP MODE ==================== */}
          {authMode === 'SIGN_UP' && (
            <View>
              <Text style={[styles.welcomeTitle, { color: colors.text }]}>Join GYMEZY</Text>
              <Text style={[styles.welcomeSubtitle, { color: colors.subtitle }]}>
                Start your fitness journey and explore top gyms near you
              </Text>

              {/* Full Name */}
              <Text style={[styles.fieldLabel, { color: colors.text }]}>Full Name *</Text>
              <View
                onLayout={recordFieldPosition('signupName')}
                style={[
                  styles.inputWrapper,
                  {
                    backgroundColor: colors.card,
                    borderColor: errors.signupName ? '#EF4444' : colors.border,
                  },
                ]}
              >
                <MaterialIcons
                  name="badge"
                  size={20}
                  color={isDark ? 'rgba(255,255,255,0.6)' : AppColors.primaryColor}
                  style={styles.inputPrefixIcon}
                />
                <TextInput
                  style={[styles.inputField, { color: colors.text }]}
                  placeholder="e.g. Rahul Sharma"
                  placeholderTextColor={isDark ? 'rgba(255,255,255,0.4)' : '#94A3B8'}
                  value={signupName}
                  onChangeText={(text) => {
                    setSignupName(text);
                    if (EMOJI_REGEX.test(text) || errors.signupName) {
                      setFieldError('signupName', validateFullName(text));
                    }
                  }}
                  onFocus={() => handleFieldFocus('signupName')}
                  onBlur={() => setFieldError('signupName', validateFullName(signupName))}
                />
              </View>
              {errors.signupName && <Text style={styles.errorText}>{errors.signupName}</Text>}

              {/* Email Address */}
              <Text style={[styles.fieldLabel, { color: colors.text, marginTop: 14 }]}>
                Email Address *
              </Text>
              <View
                onLayout={recordFieldPosition('signupEmail')}
                style={[
                  styles.inputWrapper,
                  {
                    backgroundColor: googleSignupProfile
                      ? isDark
                        ? 'rgba(255,255,255,0.04)'
                        : '#F1F5F9'
                      : colors.card,
                    borderColor: errors.signupEmail ? '#EF4444' : colors.border,
                  },
                ]}
              >
                <MaterialIcons
                  name="mail-outline"
                  size={20}
                  color={isDark ? 'rgba(255,255,255,0.6)' : AppColors.primaryColor}
                  style={styles.inputPrefixIcon}
                />
                <TextInput
                  style={[
                    styles.inputField,
                    { color: googleSignupProfile ? colors.subtitle : colors.text },
                  ]}
                  placeholder="e.g. rahul@domain.com"
                  placeholderTextColor={isDark ? 'rgba(255,255,255,0.4)' : '#94A3B8'}
                  value={signupEmail}
                  editable={!googleSignupProfile}
                  onChangeText={(text) => {
                    if (googleSignupProfile) return;
                    setSignupEmail(text);
                    if (errors.signupEmail) {
                      setFieldError('signupEmail', validateEmail(text));
                    }
                  }}
                  onFocus={() => handleFieldFocus('signupEmail')}
                  onBlur={() => {
                    if (!googleSignupProfile) {
                      setFieldError('signupEmail', validateEmail(signupEmail));
                    }
                  }}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
              </View>
              {errors.signupEmail && <Text style={styles.errorText}>{errors.signupEmail}</Text>}

              {/* Phone Number */}
              <Text style={[styles.fieldLabel, { color: colors.text, marginTop: 14 }]}>
                Phone Number *
              </Text>
              <View
                onLayout={recordFieldPosition('signupPhone')}
                style={[
                  styles.inputWrapper,
                  {
                    backgroundColor: colors.card,
                    borderColor: errors.signupPhone ? '#EF4444' : colors.border,
                  },
                ]}
              >
                <MaterialIcons
                  name="phone-iphone"
                  size={20}
                  color={isDark ? 'rgba(255,255,255,0.6)' : AppColors.primaryColor}
                  style={styles.inputPrefixIcon}
                />
                <TextInput
                  style={[styles.inputField, { color: colors.text }]}
                  placeholder="9876543210"
                  placeholderTextColor={isDark ? 'rgba(255,255,255,0.4)' : '#94A3B8'}
                  value={signupPhone}
                  onChangeText={(text) => {
                    setSignupPhone(text);
                    if (errors.signupPhone) {
                      setFieldError('signupPhone', validatePhone(text));
                    }
                  }}
                  onFocus={() => handleFieldFocus('signupPhone')}
                  onBlur={() => setFieldError('signupPhone', validatePhone(signupPhone))}
                  keyboardType="phone-pad"
                  maxLength={15}
                />
              </View>
              {errors.signupPhone && <Text style={styles.errorText}>{errors.signupPhone}</Text>}

              {/* Password (hidden for Google Sign-In) */}
              {!googleSignupProfile && (
                <>
                  <Text style={[styles.fieldLabel, { color: colors.text, marginTop: 14 }]}>
                    Password *
                  </Text>
                  <View
                    onLayout={recordFieldPosition('signupPassword')}
                    style={[
                      styles.inputWrapper,
                      {
                        backgroundColor: colors.card,
                        borderColor: errors.signupPassword ? '#EF4444' : colors.border,
                      },
                    ]}
                  >
                    <MaterialIcons
                      name="lock-outline"
                      size={20}
                      color={isDark ? 'rgba(255,255,255,0.6)' : AppColors.primaryColor}
                      style={styles.inputPrefixIcon}
                    />
                    <TextInput
                      style={[styles.inputField, { color: colors.text }]}
                      placeholder="Min 8 chars (A-Z, a-z, 0-9)"
                      placeholderTextColor={isDark ? 'rgba(255,255,255,0.4)' : '#94A3B8'}
                      value={signupPassword}
                      onChangeText={(text) => {
                        setSignupPassword(text);
                        if (errors.signupPassword) {
                          setFieldError('signupPassword', validatePassword(text, { isSignUp: true }));
                        }
                      }}
                      onFocus={() => handleFieldFocus('signupPassword')}
                      onBlur={() =>
                        setFieldError('signupPassword', validatePassword(signupPassword, { isSignUp: true }))
                      }
                      secureTextEntry={signupObscurePassword}
                    />
                    <TouchableOpacity
                      onPress={() => setSignupObscurePassword(!signupObscurePassword)}
                      style={styles.inputSuffixBtn}
                    >
                      <MaterialIcons
                        name={signupObscurePassword ? 'visibility-off' : 'visibility'}
                        size={20}
                        color={colors.subtitle}
                      />
                    </TouchableOpacity>
                  </View>
                  {errors.signupPassword && (
                    <Text style={styles.errorText}>{errors.signupPassword}</Text>
                  )}
                </>
              )}

              {/* Fitness Goal Dropdown */}
              <Text style={[styles.fieldLabel, { color: colors.text, marginTop: 14 }]}>
                Primary Fitness Goal
              </Text>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setShowGoalDropdown((prev) => !prev)}
                style={[
                  styles.inputWrapper,
                  {
                    backgroundColor: colors.card,
                    borderColor: showGoalDropdown ? AppColors.primaryColor : colors.border,
                    justifyContent: 'space-between',
                  },
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                  <MaterialIcons
                    name="fitness-center"
                    size={20}
                    color={isDark ? 'rgba(255,255,255,0.6)' : AppColors.primaryColor}
                    style={styles.inputPrefixIcon}
                  />
                  <Text style={{ fontSize: 14, color: colors.text, fontWeight: '500' }}>
                    {FITNESS_GOALS.find((g) => g.id === selectedGoal)?.label || 'General Fitness'}
                  </Text>
                </View>
                <MaterialIcons
                  name={showGoalDropdown ? 'keyboard-arrow-up' : 'keyboard-arrow-down'}
                  size={22}
                  color={colors.subtitle}
                />
              </TouchableOpacity>
              {showGoalDropdown && (
                <View
                  style={{
                    marginTop: 6,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.card,
                    overflow: 'hidden',
                  }}
                >
                  {FITNESS_GOALS.map((goal, idx) => {
                    const isSelected = selectedGoal === goal.id;
                    return (
                      <TouchableOpacity
                        key={goal.id}
                        activeOpacity={0.75}
                        onPress={() => {
                          setSelectedGoal(goal.id);
                          setShowGoalDropdown(false);
                        }}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          paddingHorizontal: 14,
                          paddingVertical: 12,
                          backgroundColor: isSelected
                            ? isDark
                              ? 'rgba(59, 130, 246, 0.16)'
                              : '#EFF6FF'
                            : 'transparent',
                          borderTopWidth: idx > 0 ? 1 : 0,
                          borderTopColor: colors.border,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 13.5,
                            fontWeight: isSelected ? '700' : '500',
                            color: isSelected ? AppColors.primaryColor : colors.text,
                          }}
                        >
                          {goal.label}
                        </Text>
                        {isSelected && (
                          <MaterialIcons name="check" size={18} color={AppColors.primaryColor} />
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              {/* Register Button */}
              <TouchableOpacity
                onPress={handleSignUp}
                disabled={isLoading}
                style={[
                  styles.loginBtn,
                  { backgroundColor: AppColors.primaryColor, marginTop: 20 },
                ]}
                activeOpacity={0.85}
              >
                {isLoading ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <View style={styles.loginBtnContent}>
                    <Text style={styles.loginBtnText}>Create My Account</Text>
                    <MaterialIcons
                      name="check-circle"
                      size={18}
                      color="#FFFFFF"
                      style={{ marginLeft: 8 }}
                    />
                  </View>
                )}
              </TouchableOpacity>
            </View>
          )}

          {/* Social Sign-In Divider & Google Button */}
          <View style={styles.dividerRow}>
            <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
            <Text style={[styles.dividerText, { color: colors.subtitle }]}>or</Text>
            <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
          </View>

          <TouchableOpacity
            onPress={handleGoogleSignIn}
            disabled={isLoading || isGoogleLoading}
            accessibilityRole="button"
            accessibilityLabel="Continue with Google"
            style={[
              styles.googleBtn,
              {
                backgroundColor: isDark ? AppColors.darkSurface : '#FFFFFF',
                borderColor: colors.border,
              },
            ]}
            activeOpacity={0.85}
          >
            {isGoogleLoading ? (
              <ActivityIndicator color={AppColors.primaryColor} size="small" />
            ) : (
              <View style={styles.googleBtnContent}>
                <View style={styles.googleIconBadge}>
                  <FontAwesome name="google" size={17} color="#EA4335" />
                </View>
                <Text style={[styles.googleBtnText, { color: colors.text }]}>
                  Continue with Google
                </Text>
              </View>
            )}
          </TouchableOpacity>

          {/* Footer Toggle */}
          <View style={styles.footerRow}>
            <Text style={[styles.footerText, { color: colors.subtitle }]}>
              {authMode === 'SIGN_IN'
                ? "Don't have an account? "
                : 'Already have an account? '}
            </Text>
            <TouchableOpacity
              onPress={() => {
                const nextMode = authMode === 'SIGN_IN' ? 'SIGN_UP' : 'SIGN_IN';
                setAuthMode(nextMode);
                if (nextMode === 'SIGN_IN') {
                  setGoogleSignupProfile(null);
                }
                setErrors({});
              }}
            >
              <Text style={styles.signUpLink}>
                {authMode === 'SIGN_IN' ? 'Sign Up' : 'Log In'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
      <ForgotPasswordModal
        visible={showForgotModal}
        onClose={() => setShowForgotModal(false)}
        isDark={isDark}
        showToast={showToast}
      />
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 36,
  },
  topHeroContainer: {
    height: SCREEN_HEIGHT * 0.32,
    position: 'relative',
    overflow: 'hidden',
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  gradientOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  heroCenterContent: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroLogo: {
    height: 48,
    width: 140,
    tintColor: '#FFFFFF',
  },
  heroSubtitle: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 2.5,
    marginTop: 8,
  },
  formContainer: {
    paddingHorizontal: 22,
    paddingTop: 16,
  },
  tabSwitcherCard: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    marginBottom: 20,
  },
  tabSwitchBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  tabSwitchBtnActive: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  tabSwitchText: {
    fontSize: 13,
  },
  welcomeTitle: {
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  welcomeSubtitle: {
    fontSize: 13,
    letterSpacing: 0.1,
    marginTop: 4,
    marginBottom: 18,
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    marginBottom: 8,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  inputPrefixIcon: {
    marginRight: 10,
  },
  inputField: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '500',
  },
  inputSuffixBtn: {
    padding: 4,
  },
  errorText: {
    color: '#EF4444',
    fontSize: 11,
    marginTop: 4,
  },
  rememberForgotRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 20,
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rememberText: {
    fontSize: 12.5,
    marginLeft: 8,
  },
  forgotText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  loginBtn: {
    height: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginBtnContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  loginBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  goalChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  goalChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  goalChipText: {
    fontSize: 12,
  },

  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 22,
  },
  footerText: {
    fontSize: 13,
  },
  signUpLink: {
    fontSize: 13,
    color: AppColors.secondaryColor,
    fontWeight: '700',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 18,
    marginBottom: 14,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerText: {
    fontSize: 12,
    fontWeight: '600',
    marginHorizontal: 12,
  },
  googleBtn: {
    height: 50,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleBtnContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  googleIconBadge: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  googleBtnText: {
    fontSize: 14.5,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
});

export default LoginScreen;
