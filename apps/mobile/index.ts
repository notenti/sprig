import 'expo-router/entry';
import { AppRegistry } from 'react-native';
import { registerWidgetTaskHandler } from 'react-native-android-widget';
import { feedActionTask } from './src/notifications/task';
import { registerWakeTask } from './src/sync/wake';
import { widgetTaskHandler } from './src/widgets/android/taskHandler';

// The Android widget's buttons and redraws, and the feed notification's buttons, run here, with or
// without the app on screen.
registerWidgetTaskHandler(widgetTaskHandler);
AppRegistry.registerHeadlessTask('SprigFeedAction', () => feedActionTask);
// A silent push when the other parent logs something (src/sync/wake.ts).
registerWakeTask();
