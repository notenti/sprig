// Every "are you sure?" in Sprig has one shape, so a tired thumb always finds the same buttons in the same places:
// the question ("Delete this feed?"), an optional line on what it means, then Cancel and the action named in full
// ("Delete feed", never a bare "OK" or "Yes"). Cancel comes first: Android draws an alert's buttons in the order
// given and makes the last one the main one, so the action has to be last; iOS places Cancel itself.
import { Alert } from 'react-native';

export function confirm({
  title,
  message,
  action,
  destructive = true,
  onConfirm,
  other,
}: {
  /** The question, ending in "?". */
  title: string;
  message?: string;
  /** The button that does it, named in full: "Delete feed", "Discard sleep", "Leave". */
  action: string;
  /** Red on iOS: it removes or throws something away. */
  destructive?: boolean;
  onConfirm: () => void;
  /** A second way forward, between Cancel and the action ("Start left" beside "Start right"). */
  other?: { text: string; onPress: () => void };
}) {
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    ...(other ? [{ text: other.text, onPress: other.onPress }] : []),
    { text: action, style: destructive ? 'destructive' : 'default', onPress: onConfirm },
  ]);
}
