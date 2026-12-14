// Settings › Medicines: the household's medicines for the shown baby, the ones in use and the finished ones, to add,
// change or finish. Giving one is in the + sheet's Medicine and Today's To do.
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useBabies } from '../data/babies';
import { isInUse, medicineSummary, useMedicines, type Medicine } from '../data/medicines';
import { SettingsPage } from '../features/settings/Page';
import { ButtonLabel, Hairline, LineButton, SectionHead } from '../ui/components';
import { Icon, Text, usePalette } from '../ui/theme';

export default function Medicines() {
  const all = useMedicines();
  const { babies, current } = useBabies();
  // A course that has run its days is done too, though nobody tapped Finished.
  const inUse = all.filter((m) => isInUse(m));
  const finished = all.filter((m) => !isInUse(m));
  const whose = babies.length > 1 && current.name ? `${current.name}'s medicines` : 'Your medicines';

  return (
    <SettingsPage title="Medicines" intro="Set a medicine up once and it's one tap to give, on both phones when you share.">
      <View style={{ paddingTop: 20 }}>
        <SectionHead title={whose} />
        {inUse.length === 0 && (
          <Text variant="subheadline" tone="secondary" style={{ paddingBottom: 12 }}>
            None yet.
          </Text>
        )}
        {inUse.map((m, i) => (
          <MedicineRow key={m.id} m={m} first={i === 0} />
        ))}
        <LineButton style={{ marginTop: 12 }} onPress={() => router.push('/medicine')}>
          <ButtonLabel title="Add a medicine" glyph="plus" center />
        </LineButton>
      </View>

      {finished.length > 0 && (
        <View style={{ paddingTop: 28 }}>
          <SectionHead title="Finished" sub="Off the list. Their doses are still in History." />
          {finished.map((m, i) => (
            <MedicineRow key={m.id} m={m} first={i === 0} />
          ))}
        </View>
      )}
    </SettingsPage>
  );
}

function MedicineRow({ m, first }: { m: Medicine; first: boolean }) {
  const c = usePalette();
  const summary = medicineSummary(m);
  const done = !isInUse(m);
  return (
    <>
      {!first && <Hairline inset={38} />}
      <Pressable
        onPress={() => router.push({ pathname: '/medicine', params: { id: m.id } })}
        accessibilityRole="button"
        accessibilityLabel={summary ? `${m.name}, ${summary}` : m.name}
        accessibilityHint="Opens the medicine to change or finish it"
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 14,
          minHeight: 56,
          paddingVertical: 8,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Icon name="medicine" role="lead" color={done ? c.tertiary : c.ink} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="body" weight={500} color={done ? c.secondary : c.ink} numberOfLines={1}>
            {m.name}
          </Text>
          {summary !== '' && (
            <Text variant="footnote" tone="secondary" numberOfLines={1}>
              {summary}
            </Text>
          )}
        </View>
        <Icon name="chevron" color={c.tertiary} />
      </Pressable>
    </>
  );
}
