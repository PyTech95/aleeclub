import React from 'react';
import { View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { onPushTap } from '../src/utils/push';
import { StatusBar } from 'expo-status-bar';
import { useFonts, PlayfairDisplay_600SemiBold, PlayfairDisplay_700Bold, PlayfairDisplay_700Bold_Italic } from '@expo-google-fonts/playfair-display';
import { AuthProvider } from '../src/context/AuthContext';
import { ThemeProvider, useThemeMode } from '../src/context/ThemeContext';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { theme } from '../src/theme';

function Root() {
  const { ready, version } = useThemeMode();
  const router = useRouter();
  // Tapping a push notification opens the screen it is about (call letter, result, voting...).
  React.useEffect(() => onPushTap((link) => router.push(link as any)), [router]);
  const [fontsLoaded, fontError] = useFonts({ PlayfairDisplay_600SemiBold, PlayfairDisplay_700Bold, PlayfairDisplay_700Bold_Italic });

  // Wait briefly for the display font and the saved theme so nothing jumps. If the font fails, carry on with the system font.
  if ((!fontsLoaded && !fontError) || !ready) return <View style={{ flex: 1, backgroundColor: theme.bg }} />;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style={theme.statusBar} />
      {/* key: when the theme changes, re-draw all screens with the new colours */}
      <Stack
        key={`theme-${version}`}
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.bg },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="index" options={{ animation: 'fade' }} />
        {/* No swipe-back from the tabs to the welcome screen */}
        <Stack.Screen name="(tabs)" options={{ animation: 'fade', gestureEnabled: false }} />
      </Stack>
    </GestureHandlerRootView>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <Root />
      </AuthProvider>
    </ThemeProvider>
  );
}
