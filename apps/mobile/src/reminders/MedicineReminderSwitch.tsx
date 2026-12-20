// The medicine reminder's switch: one per phone, for every medicine (`reminders.medicine` in settings). It's in
// Settings › Notifications, on the Medicines page and in a medicine's sheet, so a parent turns it on where they set the medicine up;
// flipping any of them flips them all. Turning it on asks for notifications first, as Notifications does.
import { updateSettings, useSettings } from '../data/settings';
import { allowReminders } from './permission';
import { Toggle } from '../ui/components';

/** Whether medicine reminders are on on this phone, and a setter that asks for notifications before turning them on. */
export function useMedicineReminder(): [boolean, (on: boolean) => Promise<void>] {
  const { reminders } = useSettings();
  const set = async (on: boolean) => {
    if (on && !(await allowReminders())) return;
    updateSettings({ reminders: { ...reminders, medicine: { on } } });
  };
  return [reminders.medicine.on, set];
}

export function MedicineReminderSwitch({ label = 'Medicine reminder' }: { label?: string }) {
  const [on, set] = useMedicineReminder();
  return <Toggle accessibilityLabel={label} value={on} onValueChange={set} />;
}
