// Doctor, from the menu: what a checkup needs in one place. The pediatrician, with Call (src/data/doctor.ts); the
// next well-child checkup by age (src/data/wellVisits.ts)
// with Log the visit; the questions still to ask, each with Asked, and the last few asked (Add opens Ask the doctor);
// and the doctor report, a PDF of the shown baby's log for the days picked (src/report/report.ts).
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import { router } from 'expo-router';
import * as Share from 'expo-sharing';
import { useState } from 'react';
import { Alert, Linking, ScrollView, View } from 'react-native';
import { currentBaby, useBabies } from '../data/babies';
import { CDC_AGES } from '../data/cdcMilestones';
import { telURL, useDoctor } from '../data/doctor';
import { entries, useEntries } from '../data/log';
import { tickedList, tickedMilestones } from '../data/milestones';
import { startOfDay } from '../data/queries';
import { asked, toAsk } from '../data/questions';
import { nextWellVisit } from '../data/wellVisits';
import { QuestionRow } from '../features/doctor/QuestionRow';
import { ScreenHeader, useHeaderDivider } from '../features/timeline/Clock';
import { reportHTML } from '../report/report';
import { ButtonLabel, LineButton, PillButton, Section, Segmented, useNow } from '../ui/components';
import { solid, Text, usePalette } from '../ui/theme';

const PERIODS = [7, 14, 30, 90] as const;

/** How many asked questions stay listed; the rest are in History. */
const ASKED_SHOWN = 3;

/** The shown baby's ticked milestones, for the report. */
const reportMilestones = () =>
  tickedList(tickedMilestones()).map((m) => ({
    text: m.text,
    age: CDC_AGES.find((a) => a.months === m.months)!.title,
    at: m.at,
  }));

export default function Doctor() {
  const { divider, scrollProps } = useHeaderDivider();
  const c = usePalette();
  const log = useEntries();
  const { current } = useBabies();
  const now = useNow(60_000);
  const doctor = useDoctor();
  const tel = telURL(doctor.phone);
  const [days, setDays] = useState<(typeof PERIODS)[number]>(14);
  const [busy, setBusy] = useState(false);

  const visit = nextWellVisit(log, current.birth, now);
  const open = toAsk(log);
  const done = asked(log).slice(0, ASKED_SHOWN);

  async function share() {
    setBusy(true);
    try {
      const baby = currentBaby();
      const { uri } = await Print.printToFileAsync({
        html: reportHTML(entries(), { ...baby, milestones: reportMilestones() }, days),
      });
      // A readable name for the file the doctor's office receives: "Sprig report Wren 2026-12-10.pdf".
      const day = new Date().toLocaleDateString('en-CA');
      const named = new File(
        Paths.cache,
        `Sprig report ${baby.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'baby'} ${day}.pdf`,
      );
      if (named.exists) named.delete();
      await new File(uri).move(named);
      await Share.shareAsync(named.uri, {
        mimeType: 'application/pdf',
        dialogTitle: 'Sprig report',
        UTI: 'com.adobe.pdf',
      });
    } catch (error) {
      Alert.alert("Couldn't make the report", String(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <ScreenHeader divider={divider} title="Doctor" />
      <ScrollView {...scrollProps} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
        <Section
          title="Pediatrician"
          sub={doctor.name || (doctor.phone ? undefined : 'Their number, to call in a tap')}
          top={4}
          action={
            <PillButton
              title={doctor.name || doctor.phone ? 'Edit' : 'Add'}
              onPress={() => router.push('/pediatrician')}
              hint="Opens the pediatrician’s name and phone number"
            />
          }
        >
          {tel && (
            <LineButton
              onPress={() => Linking.openURL(tel).catch(() => undefined)}
              accessibilityHint="Phones the pediatrician"
            >
              <ButtonLabel title={`Call ${doctor.phone}`} center />
            </LineButton>
          )}
        </Section>

        <Section title="Next checkup" sub={checkupLine(visit, current.birth, now)}>
          {visit && (
            <LineButton
              onPress={() =>
                router.push({
                  pathname: '/event',
                  params: { kind: 'growth', visit: '1' },
                })
              }
              accessibilityHint="Opens growth, marked as a well visit, for what was measured"
            >
              <ButtonLabel title="Log the visit" glyph="doctor" center />
            </LineButton>
          )}
        </Section>

        <Section
          title="To ask"
          sub={
            open.length === 0
              ? done.length
                ? 'All asked'
                : 'Nothing yet'
              : open.length === 1
                ? '1 to ask'
                : `${open.length} to ask`
          }
          action={
            <PillButton
              title="Add"
              onPress={() => router.push('/question')}
              hint="Opens Ask the doctor to note a question"
            />
          }
          footer={
            open.length === 0 && done.length === 0
              ? 'Note it when you think of it: it’s listed here, and on the doctor report, for the next visit.'
              : undefined
          }
        >
          {open.map((q, i) => (
            <QuestionRow key={q.id} q={q} first={i === 0} />
          ))}
          {done.length > 0 && (
            <View style={{ paddingTop: open.length ? 16 : 0 }}>
              <Text variant="subheadline" weight={600} tone="secondary" style={{ paddingBottom: 2 }}>
                Asked
              </Text>
              {done.map((q, i) => (
                <QuestionRow key={q.id} q={q} first={i === 0} />
              ))}
            </View>
          )}
        </Section>

        <Section
          title="Report"
          sub={`${current.name || 'The baby'}’s days, as a PDF for the pediatrician`}
          footer="Your questions to ask come first, then feeds, diapers, sleep, growth, vaccines, medicine, milestones and notes, with a line for each day. Only what was logged; averages are over the days that had it, and say how many."
        >
          <View style={{ gap: 16 }}>
            <Segmented<number>
              label="Days"
              value={days}
              onChange={(d) => setDays(d as (typeof PERIODS)[number])}
              options={PERIODS.map((d) => ({ value: d, title: `${d} days` }))}
            />
            <LineButton look={{ kind: 'solid', color: c.ink }} onPress={share} disabled={busy}>
              <ButtonLabel
                title={busy ? 'Making the report…' : 'Share PDF'}
                glyph="report"
                color={solid(c, c.ink).ink}
                center
              />
            </LineButton>
          </View>
        </Section>
      </ScrollView>
    </View>
  );
}

/** "4-month checkup, around Jan 18", or why there's none to show. */
function checkupLine(visit: ReturnType<typeof nextWellVisit>, birth: number | null, now: number) {
  if (birth === null) return 'Add a birth date on Baby to see checkups';
  if (!visit) return 'None coming up';
  const day = new Date(visit.at).toLocaleDateString([], { month: 'short', day: 'numeric' });
  return `${visit.name}, ${visit.at >= startOfDay(now) ? 'around' : 'was around'} ${day}`;
}
