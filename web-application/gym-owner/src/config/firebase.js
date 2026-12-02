import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

const isConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.authDomain &&
  firebaseConfig.projectId
);

let initializedApp = null;
let initializedAuth = null;
let googleProvider = null;

if (isConfigured) {
  try {
    initializedApp = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
    initializedAuth = getAuth(initializedApp);
    googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });
  } catch (err) {
    console.warn('⚠️ Error initializing Firebase client:', err.message);
  }
}

export const getFirebaseApp = () => initializedApp;
export const getFirebaseAuth = () => initializedAuth;

/**
 * Triggers Google Sign-In popup
 * @returns {Promise<{ idToken: string, user: { email: string, displayName: string, photoURL: string, uid: string } }>}
 */
export const signInWithGoogle = async () => {
  if (isConfigured && initializedAuth && googleProvider) {
    const result = await signInWithPopup(initializedAuth, googleProvider);
    const idToken = await result.user.getIdToken();
    return {
      idToken,
      user: {
        uid: result.user.uid,
        email: result.user.email,
        displayName: result.user.displayName,
        photoURL: result.user.photoURL,
      },
    };
  }

  throw new Error('Google Sign-In is not configured. Please set VITE_FIREBASE_* environment variables.');
};

export { isConfigured };
