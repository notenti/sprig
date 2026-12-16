// The household's babies on the Baby page: which one this phone shows, adding one, and removing one. The first
// baby can't be removed: its log is the one every phone, old builds included, reads.
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { Press } from '../../ui/press';
import { useBabies } from '../../data/babies';
import { switchBaby } from './switchBaby';
import { age } from '../../data/format';
import * as Tracker from '../../data/tracker';
import { TextField } from '../editor/Form';
import { ButtonLabel, Hairline, LineButton } from '../../ui/components';
import { Icon, solid, Text, useGlyphSize, usePalette, SPACE } from '../../ui/theme';
import { babyTitle } from './BabySwitcher';

export function BabyList() {
  const c = usePalette();
  const checkSize = useGlyphSize({ role: 'lead' });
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

  return (
    <View>
      {babies.length > 1 && (
        <Text variant="subheadline" tone="secondary" style={{ paddingBottom: SPACE.part }}>
          Each baby’s feeds, diapers and sleep are kept apart. This phone shows the one with the check; Today’s title
          switches between them, and twins born the same day show together.
        </Text>
      )}
      {babies.map((b, i) => {
        const shown = b.id === current.id;
        const title = babyTitle(b, i);
        return (
          <View key={b.id ?? 'first'}>
            {i > 0 && <Hairline />}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near }}>
              <Press
                give="fade"
                onPress={() => switchBaby(b.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: shown }}
                accessibilityHint="Shows this baby on this phone"
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: SPACE.near,
                  paddingVertical: SPACE.inset,
                }}
              >
                <View style={{ width: checkSize }}>{shown && <Icon name="check" role="lead" color={c.ink} />}</View>
                <View style={{ flex: 1, gap: SPACE.part }}>
                  <Text variant="body" weight={shown ? 600 : 400}>
                    {title}
                  </Text>
                  {b.birth != null && (
                    <Text variant="footnote" tone="secondary">
                      {age(b.birth) ?? ''}
                    </Text>
                  )}
                </View>
              </Press>
              {b.id !== null && babies.length > 1 && (
                <Press
                  give="fade"
                  onPress={() => remove(b.id!, title)}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${title}`}
                  style={{
                    width: 44,
                    height: 44,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="trash" role="solo" text="subheadline" color={c.secondary} />
                </Press>
              )}
            </View>
          </View>
        );
      })}
      <View style={{ paddingTop: SPACE.inset }}>
        {adding ? (
          <View style={{ gap: SPACE.near }}>
            <TextField
              value={name}
              onChangeText={setName}
              placeholder="Name"
              autoCapitalize="words"
              autoFocus
              accessibilityLabel="New baby's name"
              onSubmitEditing={add}
            />
            <View style={{ flexDirection: 'row', gap: SPACE.near }}>
              <LineButton style={{ flex: 1 }} onPress={() => setAdding(false)}>
                <ButtonLabel title="Cancel" center />
              </LineButton>
              <LineButton style={{ flex: 1 }} look={{ kind: 'solid', color: c.ink }} onPress={add}>
                <ButtonLabel title="Add baby" glyph="plus" color={solid(c, c.ink).ink} center />
              </LineButton>
            </View>
            <Text variant="footnote" tone="secondary">
              Every phone you share with needs this version of Sprig to see a second baby. An older version only shows
              the first.
            </Text>
          </View>
        ) : (
          <LineButton onPress={() => setAdding(true)}>
            <ButtonLabel title="Add a baby" glyph="plus" center />
          </LineButton>
        )}
      </View>
    </View>
  );
}
