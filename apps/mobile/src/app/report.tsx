// The doctor report: pick how many days, then share a PDF of the shown baby's log (src/report/report.ts).
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Share from 'expo-sharing';
import { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { currentBaby, useBabies } from '../data/babies';
import { CDC_AGES } from '../data/cdcMilestones';
import { entries } from '../data/log';
import { tickedList, tickedMilestones } from '../data/milestones';
import { ScreenHeader, useHeaderDivider } from '../features/timeline/Clock';
import { reportHTML } from '../report/report';
import { ButtonLabel, Hairline, LineButton, Segmented } from '../ui/components';
import { solid, Text, usePalette } from '../ui/theme';

const PERIODS = [7, 14, 30, 90] as const;

/** The shown baby's ticked milestones, for the report. */
const reportMilestones = () =>
  tickedList(tickedMilestones()).map((m) => ({ text: m.text, age: CDC_AGES.find((a) => a.months === m.months)!.title, at: m.at }));

export default function ReportScreen() {
  const { divider, scrollProps } = useHeaderDivider();
  const c = usePalette();
  const { current } = useBabies();
  const [days, setDays] = useState<(typeof PERIODS)[number]>(14);
  const [busy, setBusy] = useState(false);

  async function share() {
    setBusy(true);
    try {
      const baby = currentBaby();
      const { uri } = await Print.printToFileAsync({ html: reportHTML(entries(), { ...baby, milestones: reportMilestones() }, days) });
      // A readable name for the file the doctor's office receives: "Sprig report Wren 2026-12-10.pdf".
      const day = new Date().toLocaleDateString('en-CA');
      const named = new File(Paths.cache, `Sprig report ${baby.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'baby'} ${day}.pdf`);
      if (named.exists) named.delete();
      new File(uri).move(named);
      await Share.shareAsync(named.uri, { mimeType: 'application/pdf', dialogTitle: 'Sprig report', UTI: 'com.adobe.pdf' });
    } catch (error) {
      Alert.alert("Couldn't make the report", String(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <ScreenHeader divider={divider} title="Doctor report" />
      <ScrollView {...scrollProps} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 16 }}>
        <Text variant="subheadline" tone="secondary" style={{ paddingTop: 4 }}>
          A PDF to share with your pediatrician: your questions to ask, then {current.name || 'the baby'}’s feeds, diapers, sleep, growth, the next checkup, vaccines,
          temperatures, medicine, milestones and notes, with a line for each day. Only what was logged, with units and periods on every figure.
        </Text>
        <Segmented<number>
          label="Days"
          value={days}
          onChange={(d) => setDays(d as (typeof PERIODS)[number])}
          options={PERIODS.map((d) => ({ value: d, title: `${d} days` }))}
        />
        <LineButton look={{ kind: 'solid', color: c.ink }} onPress={share} disabled={busy}>
          <ButtonLabel title={busy ? 'Making the report…' : 'Share PDF'} glyph="report" color={solid(c, c.ink).ink} center />
        </LineButton>
        <Hairline />
        <Text variant="footnote" tone="secondary">
          Averages are over the days that had that thing logged, and say how many. Days with nothing logged show a dash.
        </Text>
      </ScrollView>
    </View>
  );
}
