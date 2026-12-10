import 'expo-router/entry';
import { registerWidgetTaskHandler } from 'react-native-android-widget';
import { widgetTaskHandler } from './src/widgets/android/taskHandler';

// The Android widget's buttons and redraws run here, with or without the app on screen.
registerWidgetTaskHandler(widgetTaskHandler);
