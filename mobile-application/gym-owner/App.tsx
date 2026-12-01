import React, { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from './src/theme/ThemeContext';
import { ToastProvider } from './src/widgets/CustomScaffoldMessage';
import { AlertProvider } from './src/widgets/CustomAlertModal';
import { AppNavigator } from './src/navigation/AppNavigator';

import { AuthProvider } from './src/context/AuthContext';
import { notificationService } from './src/services/notificationService';

function App() {
  useEffect(() => {
    notificationService.requestNotificationPermission({ promptRationale: false });
  }, []);

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <ToastProvider>
            <AlertProvider>
              <AppNavigator />
            </AlertProvider>
          </ToastProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

export default App;
