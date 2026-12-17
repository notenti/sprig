// The baby's face, name, birth date and sex (shared by the household, used by the growth charts), and the household's
// other babies: set once, so they live on a settings page of their own, off the Baby page.
import { useState } from 'react';
import { View } from 'react-native';
import { useBabies } from '../data/babies';
import { faceSalt, makeFace, withPick } from '../data/face';
import { type BabySex } from '../data/schema';
import { FaceStudio } from '../features/babies/FaceStudio';
import * as Tracker from '../data/tracker';
import { BabyList } from '../features/babies/BabyList';
import { DateTimeField, Row, TextField } from '../features/editor/Form';
import { SettingsPage } from '../features/settings/Page';
import { ButtonLabel, LineButton, Segmented, Section } from '../ui/components';
import { SPACE } from '../ui/space';

const WEEK_MS = 7 * 86_400_000;
/** The latest a due date may be: 20 weeks after the birth, a baby born at 20 weeks. */
const MAX_EARLY_MS = 20 * WEEK_MS;
/** The earliest: 6 weeks before the birth, a baby born late (no corrected age then, but the date is still theirs). */
const MAX_LATE_MS = 6 * WEEK_MS;

export default function Babies() {
  const { current } = useBabies();
  return (
    <SettingsPage title="Details" intro="Shared with everyone you share Sprig with.">
      <Section
        title={current.name || 'This baby'}
        footer="Birth date and sex place the growth charts on the WHO curves. For a baby born early, the due date shows a corrected age on Baby."
      >
        <Details key={current.id ?? 'first'} />
      </Section>
      <Section title="Babies">
        <BabyList />
      </Section>
    </SettingsPage>
  );
}

function Details() {
  const { current } = useBabies();
  const { name, birth, due, sex, id } = current;
  const [draft, setDraft] = useState(name);
  return (
    <View>
      <View style={{ paddingBottom: SPACE.group }}>
        <FaceStudio
          face={current.face}
          onRoll={() =>
            // Another face, keeping what makes it theirs: skin and hair color.
            Tracker.setBaby(
              { face: makeFace(faceSalt(), { skin: current.face.skin, hairColor: current.face.hairColor }) },
              id,
            )
          }
          onPick={(part, value) =>
            Tracker.setBaby({ face: { ...current.face, ...withPick(current.face, {}, part, value) } }, id)
          }
        />
      </View>
      <TextField
        value={draft}
        onChangeText={setDraft}
        onEndEditing={() => Tracker.setBaby({ name: draft.trim() }, id)}
        placeholder="Name"
        accessibilityLabel="Baby's name"
        autoCapitalize="words"
      />
      <Row label="Born">
        {birth != null ? (
          <DateTimeField value={birth} onChange={(t) => Tracker.setBaby({ birthDate: t }, id)} />
        ) : (
          <LineButton
            compact
            onPress={() => Tracker.setBaby({ birthDate: new Date(new Date().setHours(0, 0, 0, 0)).getTime() }, id)}
          >
            <ButtonLabel title="Set birth date" />
          </LineButton>
        )}
      </Row>
      {birth != null && (
        <Row label="Due date" sub={due != null ? earlyOrLate(birth, due) : undefined}>
          {due != null ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near }}>
              <DateTimeField
                dateOnly
                value={due}
                min={birth - MAX_LATE_MS}
                max={birth + MAX_EARLY_MS}
                onChange={(t) => Tracker.setBaby({ dueDate: t }, id)}
              />
              <LineButton
                compact
                onPress={() => Tracker.setBaby({ dueDate: null }, id)}
                accessibilityLabel="Clear the due date"
              >
                <ButtonLabel title="Clear" />
              </LineButton>
            </View>
          ) : (
            <LineButton compact onPress={() => Tracker.setBaby({ dueDate: birth + 4 * WEEK_MS }, id)}>
              <ButtonLabel title="Set due date" />
            </LineButton>
          )}
        </Row>
      )}
      <View style={{ paddingTop: SPACE.inset }}>
        <Segmented<BabySex>
          label="Sex, for the growth charts"
          value={sex ?? null}
          onChange={(s) => Tracker.setBaby({ sex: s }, id)}
          options={[
            { value: 'girl', title: 'Girl' },
            { value: 'boy', title: 'Boy' },
          ]}
        />
      </View>
    </View>
  );
}

/** How the birth fell against the due date, counted in calendar days: "1 week early", "6 days late", "On the due date". */
export function earlyOrLate(birth: number, due: number): string {
  const day = (t: number) => {
    const d = new Date(t);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
  };
  const days = day(due) - day(birth);
  if (days === 0) return 'On the due date';
  const n = Math.abs(days);
  const weeks = Math.floor(n / 7),
    rest = n % 7;
  const parts = [
    weeks ? (weeks === 1 ? '1 week' : `${weeks} weeks`) : '',
    rest ? (rest === 1 ? '1 day' : `${rest} days`) : '',
  ].filter(Boolean);
  return `${parts.join(' ')} ${days > 0 ? 'early' : 'late'}`;
}
