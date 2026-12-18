// One baby's page, headed like a card for them: their face, big and alive, with their name (typed straight onto the
// page) and age under it, and New face and Change face. Then their birth (date, due date, sex: shared by the household,
// used by the growth charts), then the household's babies as a row of faces to switch between, add to or remove from.
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { useBabies } from '../data/babies';
import { faceSalt, makeFace, withPick } from '../data/face';
import { age, correctedAge } from '../data/format';
import { type BabySex } from '../data/schema';
import { FaceStudio } from '../features/babies/FaceStudio';
import * as Tracker from '../data/tracker';
import { BabyList } from '../features/babies/BabyList';
import { DateTimeField, Row } from '../features/editor/Form';
import { SettingsPage } from '../features/settings/Page';
import { ButtonLabel, LineButton, Segmented, Section } from '../ui/components';
import { font, Icon, SIZES, Text, usePalette, SPACE } from '../ui/theme';

const WEEK_MS = 7 * 86_400_000;
/** The latest a due date may be: 20 weeks after the birth, a baby born at 20 weeks. */
const MAX_EARLY_MS = 20 * WEEK_MS;
/** The earliest: 6 weeks before the birth, a baby born late (no corrected age then, but the date is still theirs). */
const MAX_LATE_MS = 6 * WEEK_MS;

export default function Babies() {
  const { current, babies } = useBabies();
  const name = current.name.trim();
  const many = babies.length > 1;
  return (
    <SettingsPage title="">
      {/* Keyed by baby: switching below shows the other one's card, not this one's half-typed name. */}
      <Card key={current.id ?? 'first'} />
      <Birth key={`birth-${current.id ?? 'first'}`} />
      <Section
        title="Babies"
        sub={many ? `${name || 'This one'} on this phone` : `Just ${name || 'one'} for now`}
        footer={
          many
            ? 'Each baby’s feeds, diapers and sleep are kept apart. Today’s title switches between them, and twins born the same day show together.'
            : undefined
        }
      >
        <BabyList />
      </Section>
      <Text variant="footnote" tone="secondary" style={{ paddingTop: SPACE.group }}>
        {name ? `${name}’s face, name and birth are` : 'These are'} shared with everyone you share Sprig with.
      </Text>
    </SettingsPage>
  );
}

/** The face, with the name and age as its caption, and New face and Change face. */
function Card() {
  const c = usePalette();
  const { current } = useBabies();
  const { birth, due, id } = current;
  const [draft, setDraft] = useState(current.name);
  const years = birth != null ? age(birth) : null;
  const corrected = correctedAge(birth, due);
  const line = [years, corrected].filter(Boolean).join(' · ') || 'Add a birth date below to see their age';
  return (
    <View style={{ paddingTop: SPACE.near, paddingBottom: SPACE.inset }}>
      <FaceStudio
        size={152}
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
        caption={
          <View style={{ alignItems: 'center', gap: SPACE.part, alignSelf: 'stretch' }}>
            {/* The name is the page's title, and typing on it renames them; the pencil says it can be. */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.near }}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                onEndEditing={() => Tracker.setBaby({ name: draft.trim() }, id)}
                placeholder="Name"
                placeholderTextColor={c.tertiary}
                accessibilityLabel="Baby's name"
                accessibilityRole="header"
                autoCapitalize="words"
                returnKeyType="done"
                maxFontSizeMultiplier={1.4}
                style={[
                  font(SIZES.largeTitle, 700),
                  { color: c.ink, textAlign: 'center', flexShrink: 1, minWidth: 120 },
                ]}
              />
              <Icon name="edit" color={c.tertiary} />
            </View>
            <Text variant="subheadline" tone="secondary" figures style={{ textAlign: 'center' }}>
              {line}
            </Text>
          </View>
        }
      />
    </View>
  );
}

/** When they were born, against when they were due, and their sex: what places them on the growth charts. */
function Birth() {
  const { current } = useBabies();
  const { name, birth, due, sex, id } = current;
  const who = name.trim() || 'the baby';
  return (
    <Section
      title="Birth"
      sub={birth != null ? `Born on a ${new Date(birth).toLocaleDateString([], { weekday: 'long' })}` : 'Not set yet'}
      footer={`Birth date and sex place ${who} on the WHO growth curves. For a baby born early, the due date shows a corrected age.`}
    >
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
    </Section>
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
