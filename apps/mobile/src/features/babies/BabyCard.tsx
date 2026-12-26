// The parts of the Baby page that are about who the baby is: the card at its top (their face, big and alive, their
// name typed straight onto the page, their age and birthday, which unfold their birth details: date, due date and sex,
// shared by the household and used by the growth charts; then Shuffle and Customize), and at its foot the household's
// Babies, a row of faces to switch between, add to or remove from.
import { useRef, useState } from 'react';
import { Press } from '../../ui/press';
import { haptic } from '../../ui/haptics';
import { Unfold } from '../../ui/unfold';
import { TextInput, View } from 'react-native';
import { useBabies } from '../../data/babies';
import { faceSalt, makeFace, withPick } from '../../data/face';
import { age, correctedAge } from '../../data/format';
import { type BabySex } from '../../data/schema';
import { type BabyFaceHandle } from './BabyFace';
import { FaceStudio } from './FaceStudio';
import { useNameWatch } from './nameWatch';
import * as Tracker from '../../data/tracker';
import { BabyList } from './BabyList';
import { DateTimeField, Row } from '../editor/Form';
import { ButtonLabel, LineButton, Segmented, Section } from '../../ui/components';
import { font, Icon, SIZES, Text, usePalette, SPACE } from '../../ui/theme';

const WEEK_MS = 7 * 86_400_000;
/** The latest a due date may be: 20 weeks after the birth, a baby born at 20 weeks. */
const MAX_EARLY_MS = 20 * WEEK_MS;
/** The earliest: 6 weeks before the birth, a baby born late (no corrected age then, but the date is still theirs). */
const MAX_LATE_MS = 6 * WEEK_MS;

/** The household's babies. */
export function BabiesSection() {
  return (
    <Section title="Babies">
      <BabyList />
    </Section>
  );
}

/** The face, with the name and age as its caption, and Shuffle and Customize. Keyed by baby where it's used, so
 * switching shows the other one's name, not this one's half-typed one. */
export function BabyCard() {
  const c = usePalette();
  const { current } = useBabies();
  const { birth, due, id } = current;
  const [draft, setDraft] = useState(current.name);
  const face = useRef<BabyFaceHandle>(null);
  const watch = useNameWatch(face, draft, 'centered');
  // With no birth date yet, it starts open: that's the one thing to fill in.
  const [birthOpen, setBirthOpen] = useState(birth == null);
  const years = birth != null ? age(birth) : null;
  const corrected = correctedAge(birth, due);
  const born =
    birth != null
      ? `Born ${new Date(birth).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}`
      : 'Add birth date';
  const line = [years, corrected, born].filter(Boolean).join(', ');
  return (
    <View style={{ paddingTop: SPACE.near, paddingBottom: SPACE.inset }}>
      <FaceStudio
        faceRef={face}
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
                {...watch}
                value={draft}
                onChangeText={setDraft}
                onEndEditing={() => Tracker.setBaby({ name: draft.trim() }, id)}
                placeholder="Name"
                placeholderTextColor={c.tertiary}
                accessibilityLabel="Baby’s name"
                accessibilityRole="header"
                autoCapitalize="words"
                returnKeyType="done"
                maxFontSizeMultiplier={1.4}
                style={[
                  font(SIZES.largeTitle, 700),
                  { color: c.ink, textAlign: 'center', flexShrink: 1, minWidth: draft ? undefined : 120 },
                ]}
              />
              <Icon name="edit" color={c.tertiary} />
            </View>
            {/* Their age and birthday; a tap unfolds the birth details under it (ui skill §9). */}
            <Press
              give="fade"
              onPress={() => {
                haptic.act();
                setBirthOpen(!birthOpen);
              }}
              accessibilityRole="button"
              accessibilityLabel={line}
              accessibilityState={{ expanded: birthOpen }}
              accessibilityHint={birthOpen ? 'Folds the birth details away' : 'Shows birth date, due date and sex'}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: SPACE.part,
                minHeight: 44,
              }}
            >
              <Text variant="subheadline" tone="secondary" figures style={{ textAlign: 'center', flexShrink: 1 }}>
                {line}
              </Text>
              <View style={{ transform: [{ rotate: birthOpen ? '-90deg' : '90deg' }] }}>
                <Icon name="chevron" text="subheadline" color={c.secondary} />
              </View>
            </Press>
            <View style={{ alignSelf: 'stretch' }}>
              <Unfold open={birthOpen}>
                <BirthFields />
              </Unfold>
            </View>
          </View>
        }
      />
    </View>
  );
}

/** When they were born, against when they were due, and their sex: what places them on the growth charts. */
function BirthFields() {
  const { current } = useBabies();
  const { name, birth, due, sex, id } = current;
  const who = name.trim() || 'the baby';
  const footer = [
    `Birth date and sex place ${who} on the WHO growth curves.`,
    birth != null && 'For a baby born early, the due date shows a corrected age.',
    'Shared with everyone you share Sprig with.',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <View style={{ paddingTop: SPACE.near, paddingBottom: SPACE.near }}>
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
      <Text variant="footnote" tone="secondary" style={{ marginTop: SPACE.near }}>
        {footer}
      </Text>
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
