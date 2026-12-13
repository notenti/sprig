import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Appearance, useColorScheme } from 'react-native';
import { useSettings } from '../data/settings';
import { moveLocalReminders } from '../data/reminders';
import { whenReady } from '../data/store';
import { DrawerProvider } from '../features/drawer/Drawer';
import { startSharing } from '../sync/session';
import { useMidnight, usePalette } from '../ui/theme';
import { startDrainingPending } from '../widgets/pending';
import { startPublishing } from '../widgets/publish';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const c = usePalette();
  const [ready, setReady] = useState(false);
  const { appearance } = useSettings();
  const isMidnight = useMidnight();
  const scheme = useColorScheme();

  // Settings › Display › Appearance: the whole app, its sheets and alerts follow it. Midnight is dark to the
  // system, so its menus, alerts and keyboard never flash white. The widgets follow the phone.
  useEffect(() => {
    Appearance.setColorScheme(isMidnight || appearance === 'midnight' ? 'dark' : appearance === 'system' ? 'auto' : appearance);
  }, [appearance, isMidnight]);

  useEffect(() => {
    whenReady().then(() => {
      moveLocalReminders();
      startPublishing();
      startDrainingPending();
      startSharing();
      setReady(true);
      SplashScreen.hideAsync().catch(() => undefined);
    });
  }, []);

  if (!ready) return null;

  // Named, not "auto": "auto" misses the Appearance override. On iOS each screen sets it.
  const bar = scheme === 'dark' ? 'light' : 'dark';
  const sheet = {
    presentation: 'formSheet' as const,
    sheetAllowedDetents: [1],
    sheetGrabberVisible: true,
    headerShown: false,
    contentStyle: { backgroundColor: c.paper },
  };

  return (
    <DrawerProvider>
      <StatusBar style={bar} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.paper }, statusBarStyle: bar }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="log" />
        <Stack.Screen name="trends" />
        <Stack.Screen name="pick-dates" options={sheet} />
        <Stack.Screen name="baby" />
        <Stack.Screen name="babies" />
        <Stack.Screen name="settings/index" />
        <Stack.Screen name="settings/sharing" />
        <Stack.Screen name="settings/display" />
        <Stack.Screen name="settings/export" />
        <Stack.Screen name="settings/about" />
        <Stack.Screen name="feed" options={sheet} />
        <Stack.Screen name="diaper" options={sheet} />
        <Stack.Screen name="event" options={sheet} />
        <Stack.Screen name="entry" options={sheet} />
        <Stack.Screen name="ended" options={sheet} />
        <Stack.Screen name="rhythm" />
        <Stack.Screen name="sleep" />
        <Stack.Screen name="reminders" />
        <Stack.Screen name="reminder" options={sheet} />
        <Stack.Screen name="report" />
      </Stack>
    </DrawerProvider>
  );
}
