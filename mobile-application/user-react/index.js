import { registerRootComponent } from 'expo';

import App from './App';

try {
  const messaging = require('@react-native-firebase/messaging').default;
  messaging().setBackgroundMessageHandler(async (remoteMessage) => {
    console.log('🔔 User App Background Push:', remoteMessage?.notification?.title);
  });
} catch {
  // Native module not yet linked
}

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
