import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState as RNAppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  feedNow as feedNowExpo,
  listenToWidgetEvents,
  logEvent,
  readApp,
  startNursing,
  syncSinceLast,
  type AppState,
} from './src/expoWidgets';
import { startOfDay, swiftDate, writeSnapshot } from './src/iosWidget';

export default function App() {
  // SPIKE: "Feed now" logs a finished feed that started now, on the side up next and ending on the
  // other, and redraws both widgets: the SwiftUI copy (apple-targets) and the TS one (expo-widgets).
  const [app, setApp] = useState<AppState>(() => readApp());

  useEffect(() => {
    setApp(logEvent(`launched, AppState ${RNAppState.currentState}`));
    syncSinceLast().then(setApp);
    const events = listenToWidgetEvents(setApp);
    const foreground = RNAppState.addEventListener('change', (state) => {
      if (state === 'active') syncSinceLast().then(setApp);
    });
    return () => {
      events.remove();
      foreground.remove();
    };
  }, []);

  async function feedNow() {
    const state = await feedNowExpo();
    writeSnapshot({
      day: swiftDate(startOfDay(new Date())),
      lastFeedStart: swiftDate(new Date(state.lastFeedStart ?? Date.now())),
      lastFeedSide: state.lastFeedRuns.at(-1)?.side,
      nextSide: state.nextSide,
      lastFeedRuns: state.lastFeedRuns,
      todayFeeds: 1,
      todayPee: 0,
      todayPoop: 0,
    });
    setApp(state);
  }

  const today = startOfDay(new Date()).getTime();
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Pressable style={styles.button} onPress={feedNow} accessibilityRole="button">
        <Text style={styles.buttonText}>Feed now</Text>
      </Pressable>
      <Pressable style={styles.button} onPress={() => setApp(startNursing())} accessibilityRole="button">
        <Text style={styles.buttonText}>Start nursing</Text>
      </Pressable>
      <View style={styles.box}>
        <Text style={styles.label}>Pees the app knows about today: {app.pees.filter((t) => t >= today).length}</Text>
        {app.pees.slice(-5).map((t) => (
          <Text key={t} style={styles.mono}>
            {new Date(t).toLocaleTimeString()}
          </Text>
        ))}
        <Text style={styles.label}>Next side: {app.nextSide}. Nursing: {app.nursingSide ?? 'no'}</Text>
        <Text style={styles.label}>Events</Text>
        {app.events.map((line, i) => (
          <Text key={i} style={styles.mono}>
            {line}
          </Text>
        ))}
      </View>
      <StatusBar style="auto" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    paddingTop: 80,
    gap: 16,
  },
  button: {
    backgroundColor: '#4E6B43',
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 10,
  },
  buttonText: { color: '#fff', fontSize: 17, fontWeight: '600' },
  box: { alignSelf: 'stretch', gap: 4 },
  label: { fontSize: 15, color: '#2F2D29', fontWeight: '600', marginTop: 8 },
  mono: { fontSize: 12, color: '#2F2D29', fontFamily: 'Menlo' },
});
