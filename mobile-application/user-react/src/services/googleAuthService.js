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
    return Boolean(turboModule || legacyModule);
  } catch {
    return false;
  }
};

const getGoogleSignin = () => {
  if (GoogleSigninModule) return GoogleSigninModule;
  if (!isGoogleNativeModuleAvailable()) return null;

  try {
    const mod = require('@react-native-google-signin/google-signin');
    GoogleSigninModule = {
      GoogleSignin: mod.GoogleSignin,
      statusCodes: mod.statusCodes,
    };
    return GoogleSigninModule;
  } catch (err) {
    console.warn('[GOOGLE AUTH] Could not load @react-native-google-signin/google-signin:', err.message);
    return null;
  }
};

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
      console.warn('[GOOGLE AUTH] configure error:', err.message);
    }
  }
};

export const signInWithGoogle = async () => {
  const sdk = getGoogleSignin();

  if (!sdk || !sdk.GoogleSignin) {
    throw new Error(
      'Google Sign-In is unavailable in this build. Please use a native build or sign in with email/phone.'
    );
  }

  configureGoogleSignIn();

  try {
    await sdk.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await sdk.GoogleSignin.signIn();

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
    }
    if (statusCodes && error.code === statusCodes.IN_PROGRESS) {
      throw new Error('Google Sign-In is already in progress.');
    }
    if (statusCodes && error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      throw new Error('Google Play Services is not available or needs an update.');
    }

    throw error;
  }
};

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
