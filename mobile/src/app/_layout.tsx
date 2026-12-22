import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { DarkTheme, Stack, ThemeProvider, router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { openInApp } from '@/lib/open-url';
import { sitePath } from '@/lib/site';
import { colors } from '@/lib/theme';

SplashScreen.preventAutoHideAsync();
setTimeout(() => SplashScreen.hideAsync().catch(() => {}), 600);

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: colors.bg, card: colors.bg, primary: colors.red, text: colors.text, border: colors.line } };

function open(path: string | null | undefined) {
  if (!path || !path.startsWith('/')) return;
  router.navigate('/');
  openInApp(path);
}

export default function Root() {
  // A tapped phone alert opens its page.
  const last = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const url = last?.notification.request.content.data?.url;
    if (typeof url === 'string') open(url);
  }, [last]);

  // e-cinema.net links (universal links / app links) open inside the app.
  const url = Linking.useLinkingURL();
  useEffect(() => {
    if (url) open(sitePath(url));
  }, [url]);

  return (
    <ThemeProvider value={theme}>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="buy-on-web" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.5], sheetGrabberVisible: true }} />
      </Stack>
    </ThemeProvider>
  );
}
