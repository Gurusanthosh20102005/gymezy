/**
 * @format
 */

import { AppRegistry } from 'react-native';
import App from './App';
import { name as appName } from './app.json';

try {
  const messaging = require('@react-native-firebase/messaging').default;
  messaging().setBackgroundMessageHandler(async (remoteMessage) => {
    console.log('🔔 Gym Owner Background Push:', remoteMessage?.notification?.title);
  });
} catch {
  // Native module not yet linked
}

AppRegistry.registerComponent(appName, () => App);
