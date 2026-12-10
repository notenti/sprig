import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, Button, Platform, StyleSheet, Text, View } from 'react-native';
import { requestPinWidget, requestWidgetUpdate } from 'react-native-android-widget';
import { renderSinceLastFeed, WIDGET_NAME } from './widgets/android/SinceLastFeedWidget';
import { logFeed, nextSide, readState, type FeedState } from './widgets/android/state';
import { startOfDay, swiftDate, writeSnapshot } from './src/iosWidget';

// SPIKE: one store (expo-sqlite kv) feeds both widgets. On iOS the Swift widget reads a
// WidgetSnapshot from the App Group; on Android the TSX widget renders from the same state.
function publishIOSSnapshot(state: FeedState) {
  if (Platform.OS !== 'ios' || !state.lastFeedAt || !state.lastSide) return;
  const fed = new Date(state.lastFeedAt);
  const first = state.lastSide === 'left' ? 'right' : 'left';
  writeSnapshot({
    day: swiftDate(startOfDay(new Date())),
    lastFeedStart: swiftDate(fed),
    lastFeedSide: state.lastSide,
    nextSide: nextSide(state),
    lastFeedRuns: [
      { side: first, seconds: 11 * 60 },
      { side: state.lastSide, seconds: 7 * 60 },
    ],
    todayFeeds: 1,
    todayPee: 0,
    todayPoop: 0,
  });
}

export default function App() {
  const [state, setState] = useState<FeedState | null>(null);

  useEffect(() => {
    const refresh = () => readState().then(setState);
    refresh();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => sub.remove();
  }, []);

  async function feedNow() {
    const next = await logFeed();
    setState(next);
    publishIOSSnapshot(next);
    if (Platform.OS === 'android') {
      await requestWidgetUpdate({ widgetName: WIDGET_NAME, renderWidget: () => renderSinceLastFeed(next) });
    }
  }

  return (
    <View style={styles.container}>
      <Text>Last feed: {state?.lastFeedAt ? new Date(state.lastFeedAt).toLocaleTimeString() : 'none'}</Text>
      <Text>Last diaper: {state?.lastDiaperAt ? new Date(state.lastDiaperAt).toLocaleTimeString() : 'none'}</Text>
      {state && <Button title={`Feed now (${nextSide(state)})`} onPress={feedNow} />}
      {Platform.OS === 'android' && (
        <Button title="Add widget to home screen" onPress={() => requestPinWidget({ widgetName: WIDGET_NAME })} />
      )}
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', gap: 12 },
});
