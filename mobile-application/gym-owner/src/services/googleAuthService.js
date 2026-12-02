import { Alert, NativeModules, Platform, TurboModuleRegistry } from 'react-native';

// Google OAuth Web Client ID matching Firebase Project (gymezy-1fb31 / 1090454074390)
export const GOOGLE_WEB_CLIENT_ID =
  '1090454074390-i0unlvauvvkntq6kt01vf5ljaaql35pj.apps.googleusercontent.com';

let isConfigured = false;
let GoogleSigninModule = null;

/**
 * Safely check if the native Android/iOS module for GoogleSignin is registered
 * in the currently running binary (without throwing TurboModule invariant errors).
 */
export const isGoogleNativeModuleAvailable = () => {
  try {
    const turboModule =
      typeof TurboModuleRegistry?.get === 'function'
        ? TurboModuleRegistry.get('RNGoogleSignin')
        : null;
    const legacyModule = NativeModules?.RNGoogleSignin;
    return !!(turboModule || legacyModule);
  } catch {
    return false;
  }
};

/**
 * Lazy-load the native @react-native-google-signin/google-signin package only
 * if the native module exists in the running binary.
 */
const getGoogleSignin = () => {
  if (GoogleSigninModule) return GoogleSigninModule;

  if (!isGoogleNativeModuleAvailable()) {
    return null;
  }

  try {
    const mod = require('@react-native-google-signin/google-signin');
    GoogleSigninModule = {
      GoogleSignin: mod.GoogleSignin,
      statusCodes: mod.statusCodes,
    };
    return GoogleSigninModule;
  } catch (err) {
    console.warn('⚠️ Could not load @react-native-google-signin/google-signin:', err.message);
    return null;
  }
};

/**
 * Configure Google Sign-In SDK
 */
export const configureGoogleSignIn = () => {
  if (isConfigured) return;

  const sdk = getGoogleSignin();
  if (sdk?.GoogleSignin) {
    try {
      sdk.GoogleSignin.configure({
        webClientId: GOOGLE_WEB_CLIENT_ID,
        offlineAccess: false,
        scopes: ['profile', 'email'],
      });
      isConfigured = true;
    } catch (err) {
      console.warn('⚠️ GoogleSignin.configure error:', err.message);
    }
  }
};

/**
 * Initiates the Google Sign-In native flow
 * @returns {Promise<{ idToken: string, user: { email: string, name: string, photo: string, id: string } }>}
 */
export const signInWithGoogle = async () => {
  const sdk = getGoogleSignin();

  // If the currently running APK has not been recompiled since adding the native library
  if (!sdk || !sdk.GoogleSignin) {
    throw new Error(
      'Google Sign-In native module is not registered in this binary. Please rebuild and reinstall the app.'
    );
  }

  configureGoogleSignIn();

  try {
    await sdk.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await sdk.GoogleSignin.signIn();

    // Support both modern { data: { idToken, user } } and legacy { idToken, user } response structures
    const idToken = response?.data?.idToken || response?.idToken;
    const user = response?.data?.user || response?.user;

    if (!idToken) {
      const tokens = await sdk.GoogleSignin.getTokens();
      if (tokens?.idToken) {
        return {
          idToken: tokens.idToken,
          user: user || {},
        };
      }
      throw new Error('Google Sign-In did not return an ID token.');
    }

    return {
      idToken,
      user: {
        id: user?.id || '',
        email: user?.email || '',
        name: user?.name || '',
        photo: user?.photo || '',
      },
    };
  } catch (error) {
    const statusCodes = sdk.statusCodes;
    if (statusCodes && error.code === statusCodes.SIGN_IN_CANCELLED) {
      throw new Error('Google Sign-In was cancelled.');
    } else if (statusCodes && error.code === statusCodes.IN_PROGRESS) {
      throw new Error('Google Sign-In is already in progress.');
    } else if (statusCodes && error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      throw new Error('Google Play Services is not available or needs an update.');
    }

    throw error;
  }
};

/**
 * Sign out of Google session
 */
export const signOutGoogle = async () => {
  const sdk = getGoogleSignin();
  if (sdk?.GoogleSignin) {
    try {
      configureGoogleSignIn();
      await sdk.GoogleSignin.signOut();
    } catch {
      // Ignore error
    }
  }
};
