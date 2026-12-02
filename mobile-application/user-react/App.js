import { useEffect, useMemo } from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer, DefaultTheme, DarkTheme } from '@react-navigation/native';
import {
  useFonts,
  Outfit_400Regular,
  Outfit_500Medium,
  Outfit_600SemiBold,
  Outfit_700Bold,
  Outfit_800ExtraBold,
  Outfit_900Black,
} from '@expo-google-fonts/outfit';

import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { AuthProvider } from './src/context/AuthContext';
import { BookingProvider } from './src/data/BookingContext';
import { ToastProvider } from './src/widgets/CustomScaffoldMessage';
import { AppNavigator } from './src/navigation/AppNavigator';
import notificationService from './src/services/notificationService';

const linking = {
  prefixes: [
    'gymezy://',
    'com.gymezy.user://',
    'https://api.gymezy.com/api/v1/share',
    'https://dev.api.gymezy.com/api/v1/share',
  ],
  config: {
    initialRouteName: 'HomeTabs',
    screens: {
      HomeTabs: 'home',
      GymDetails: 'gym/:gymId',
    },
  },
};

const MainApp = () => {
  const { isDark, colors } = useTheme();

  const navigationTheme = useMemo(() => {
    const base = isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.primary,
        background: colors.background,
        card: colors.card,
        text: colors.text,
        border: colors.border,
      },
    };
  }, [isDark, colors]);

  useEffect(() => {
    notificationService.requestNotificationPermission();
  }, []);

  return (
    <>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor="transparent"
        translucent
      />
      <NavigationContainer theme={navigationTheme} linking={linking}>
        <AppNavigator />
      </NavigationContainer>
    </>
  );
};

export default function App() {
  useFonts({
    Outfit_400Regular,
    Outfit_500Medium,
    Outfit_600SemiBold,
    Outfit_700Bold,
    Outfit_800ExtraBold,
    Outfit_900Black,
  });

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <BookingProvider>
            <ToastProvider>
              <MainApp />
            </ToastProvider>
          </BookingProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
