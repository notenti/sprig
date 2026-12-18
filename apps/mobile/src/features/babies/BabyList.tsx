// The household's babies on their Details page, as a row of faces: the one this phone shows is ringed, a tap on
// another shows that one (the page above becomes theirs), and the last face is Add, which unfolds a name field in
// place. A baby can be removed from their own page. The first baby can't be removed: its log is the one every phone,
// old builds included, reads.
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { Press } from '../../ui/press';
import { useBabies } from '../../data/babies';
import { switchBaby } from './switchBaby';
import * as Tracker from '../../data/tracker';
import { TextField } from '../editor/Form';
import { ButtonLabel, LineButton } from '../../ui/components';
import { Unfold } from '../../ui/unfold';
import { haptic } from '../../ui/haptics';
import { Icon, solid, Text, usePalette, SPACE } from '../../ui/theme';
import { babyTitle } from './BabySwitcher';
import { BabyMark } from './BabyMark';

/* drawn: a face, and the ring around the one shown (2 pt, 2 pt clear of the face). */
const FACE = 56;
const RING = FACE + 8;

export function BabyList() {
  const c = usePalette();
  const { babies, current } = useBabies();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');

  const add = () => {
    const id = Tracker.addBaby(name);
    setName('');
    setAdding(false);
    switchBaby(id);
  };

  const remove = (id: string, title: string) =>
    Alert.alert(
      `Remove ${title}?`,
      `Everything logged for ${title} stays saved but is hidden on every phone in the household.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            if (current.id === id && !switchBaby(null)) return;
            Tracker.removeBaby(id);
          },
        },
      ],
    );

  const index = babies.findIndex((b) => b.id === current.id);
  const currentTitle = babyTitle(current, index);

  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.group, rowGap: SPACE.inset }}>
        {babies.map((b, i) => {
          const shown = b.id === current.id;
          const title = babyTitle(b, i);
          return (
            <Press
              key={b.id ?? 'first'}
              give="fade"
              onPress={() => switchBaby(b.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: shown }}
              accessibilityLabel={title}
              accessibilityHint="Shows this baby on this phone"
              style={{ alignItems: 'center', gap: SPACE.part, width: RING }}
            >
              <View
                style={{
                  width: RING,
                  height: RING,
                  borderRadius: RING / 2,
                  borderWidth: 2,
                  borderColor: shown ? c.ink : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <BabyMark baby={b} size={FACE} />
              </View>
              <Text variant="footnote" weight={shown ? 600 : 400} tone={shown ? 'ink' : 'secondary'} numberOfLines={1}>
                {title}
              </Text>
            </Press>
          );
        })}
        <Press
          give="fade"
          onPress={() => {
            haptic.act();
            setAdding(!adding);
          }}
          accessibilityRole="button"
          accessibilityLabel={adding ? 'Cancel adding a baby' : 'Add a baby'}
          style={{ alignItems: 'center', gap: SPACE.part, width: RING }}
        >
          <View style={{ width: RING, height: RING, alignItems: 'center', justifyContent: 'center' }}>
            <View
              style={{
                width: FACE,
                height: FACE,
                borderRadius: FACE / 2,
                backgroundColor: c.wash,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name={adding ? 'close' : 'plus'} role="solo" color={c.ink} />
            </View>
          </View>
          <Text variant="footnote" tone="secondary" numberOfLines={1}>
            {adding ? 'Cancel' : 'Add'}
          </Text>
        </Press>
      </View>
      <Unfold open={adding}>
        <View style={{ gap: SPACE.near, paddingTop: SPACE.group }}>
          <TextField
            value={name}
            onChangeText={setName}
            placeholder="Their name"
            autoCapitalize="words"
            accessibilityLabel="New baby's name"
            onSubmitEditing={add}
          />
          <LineButton look={{ kind: 'solid', color: c.ink }} onPress={add}>
            <ButtonLabel title="Add baby" glyph="plus" color={solid(c, c.ink).ink} center />
          </LineButton>
          <Text variant="footnote" tone="secondary">
            Every phone you share with needs this version of Sprig to see a second baby. An older version only shows the
            first.
          </Text>
        </View>
      </Unfold>
      {babies.length > 1 && !adding && (
        <View style={{ gap: SPACE.group, paddingTop: SPACE.group }}>
          <Text variant="footnote" tone="secondary">
            Each baby’s feeds, diapers and sleep are kept apart. Today’s title switches between them, and twins born the
            same day show together.
          </Text>
          {current.id !== null && (
            <LineButton
              compact
              style={{ alignSelf: 'flex-start' }}
              onPress={() => remove(current.id!, currentTitle)}
              accessibilityHint="Hides this baby on every phone; what was logged stays saved"
            >
              <ButtonLabel title={`Remove ${currentTitle}`} glyph="trash" />
            </LineButton>
          )}
        </View>
      )}
    </View>
  );
}
