// Medicines, from the menu: the household's medicines for the shown baby, the ones in use and the finished ones, to add,
// change or finish, and this phone's medicine reminder (the same switch as Reminders' Medicine). Giving one is in the + sheet's Medicine and Today's To do.
import { router } from 'expo-router';
import { View } from 'react-native';
import { Press } from '../ui/press';
import { useBabies } from '../data/babies';
import { isInUse, medicineSummary, useMedicines, type Medicine } from '../data/medicines';
import { SettingsPage } from '../features/settings/Page';
import { MedicineReminderSwitch } from '../reminders/MedicineReminderSwitch';
import { ButtonLabel, Hairline, LineButton, Section, SectionHead } from '../ui/components';
import { Icon, Text, usePalette, SPACE, GLYPH_ROW_TEXT } from '../ui/theme';

export default function Medicines() {
  const all = useMedicines();
  const { babies, current } = useBabies();
  // A course that has run its days is done too, though nobody tapped Finished.
  const inUse = all.filter((m) => isInUse(m));
  const finished = all.filter((m) => !isInUse(m));
  const whose = babies.length > 1 && current.name ? `${current.name}'s medicines` : 'Your medicines';

  return (
    <SettingsPage
      title="Medicines"
      intro="Set a medicine up once and it's one tap to give, on both phones when you share."
    >
      <View style={{ paddingTop: SPACE.section }}>
        <SectionHead title={whose} />
        {inUse.length === 0 && (
          <Text variant="subheadline" tone="secondary" style={{ paddingBottom: SPACE.inset }}>
            None yet.
          </Text>
        )}
        {inUse.map((m, i) => (
          <MedicineRow key={m.id} m={m} first={i === 0} />
        ))}
        <LineButton style={{ marginTop: SPACE.inset }} onPress={() => router.push('/medicine')}>
          <ButtonLabel title="Add a medicine" glyph="plus" center />
        </LineButton>
      </View>

      {inUse.length > 0 && (
        <Section
          title="Remind me"
          sub="On this phone, when a dose is due"
          action={<MedicineReminderSwitch label="Remind me when a dose is due" />}
          top={SPACE.apart}
        />
      )}

      {finished.length > 0 && (
        <View style={{ paddingTop: SPACE.apart }}>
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
      {!first && <Hairline inset={GLYPH_ROW_TEXT} />}
      <Press
        give="fade"
        onPress={() => router.push({ pathname: '/medicine', params: { id: m.id } })}
        accessibilityRole="button"
        accessibilityLabel={summary ? `${m.name}, ${summary}` : m.name}
        accessibilityHint="Opens the medicine to change or finish it"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: SPACE.inset,
          minHeight: 56,
          paddingVertical: SPACE.near,
        }}
      >
        <Icon name="medicine" role="lead" color={done ? c.tertiary : c.ink} />
        <View style={{ flex: 1, gap: SPACE.part }}>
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
      </Press>
    </>
  );
}
