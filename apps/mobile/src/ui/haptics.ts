// What Sprig says through the hand (docs/motion.md › Haptics). Every buzz in the app is one of these words, so the
// same thing always feels the same: a parent learns that a firm thump means it opened, a bright double tap means it's
// saved, and a little click means one step along. Nothing else imports expo-haptics (scripts/motion.mts checks).
import * as Haptics from 'expo-haptics';

const quiet = () => undefined;
const impact = (style: Haptics.ImpactFeedbackStyle) => () => void Haptics.impactAsync(style).catch(quiet);

export const haptic = {
  /** One step along: a minute on the ruler, a choice picked, a slot opening under a carried item. */
  select: () => void Haptics.selectionAsync().catch(quiet),
  /** A bigger step: every 5 minutes on the ruler. */
  notch: impact(Haptics.ImpactFeedbackStyle.Light),
  /** Something starts, stops or turns now: a side started or paused, a row of choices opening. */
  act: impact(Haptics.ImpactFeedbackStyle.Medium),
  /** Saved to the baby's record: a diaper, a dose, a finished feed or sleep, a form's Save. */
  logged: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(quiet),
  /** Taken back: Undo, a detail cleared. Softer than what it undoes. */
  undo: impact(Haptics.ImpactFeedbackStyle.Soft),
  /** A hold has landed and the thing opens. */
  hold: impact(Haptics.ImpactFeedbackStyle.Heavy),
  /** Building up under a held finger, before the hold lands. */
  build: impact(Haptics.ImpactFeedbackStyle.Soft),
  /** As far as it goes: the ruler's end, a drag at its limit. */
  edge: impact(Haptics.ImpactFeedbackStyle.Rigid),
};
