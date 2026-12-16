// The baby's name, birth date and sex (shared by the household, used by the growth charts), and the household's
// other babies: set once, so they live on a settings page of their own, off the Baby page.
import { useState } from 'react';
import { View } from 'react-native';
import { useBabies } from '../data/babies';
import { type BabySex } from '../data/schema';
import * as Tracker from '../data/tracker';
import { BabyList } from '../features/babies/BabyList';
import { DateTimeField, Row, TextField } from '../features/editor/Form';
import { SettingsPage } from '../features/settings/Page';
import { ButtonLabel, LineButton, Segmented, Section } from '../ui/components';
import { SPACE } from '../ui/space';

const WEEK_MS = 7 * 86_400_000;
/** The latest a due date may be: 20 weeks after the birth, a baby born at 20 weeks. */
const MAX_EARLY_MS = 20 * WEEK_MS;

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
        <Row label="Due date">
          {due != null ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near }}>
              <DateTimeField
                dateOnly
                value={due}
                min={birth}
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
