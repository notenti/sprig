// Welcome's walk-through after Get started: one question a screen, each answer a big tap, and a quiet way past every
// one. First who the baby is (how many, their names with a face made as they're typed, the face itself, when they
// were born, how they're fed, their size and sex), then whether there's history to bring from another app, then where
// things stand right now (the last feed and side, the last diaper, asleep or awake: so Today opens with real times,
// not empty), the baby's night and a nudge to feed by day and night, anything taken every day, what the parent does
// most days, what a diaper asks, a sleep routine, what the parent goes by and who's up at night, the Lock Screen, and
// last sharing with a partner. Several answers show what they did straight away (the face; the age and next checkup;
// Today's Feed heading; the nudge as it will arrive; the Lock Screen with the baby in it). The baby's age decides
// some of it: diaper details only for a newborn, a sleep routine only from 4 months, Solids and Potty only once
// they're likely. The pediatrician waits on Today's To do. Everything goes into the log and settings the usual way
// (`keep`), before sharing (a new household starts from what's on this phone) and at the end, where what's happening
// now is logged (`seed`). The answers so far are kept in settings as they change (`welcomeDraft`), so a phone closed
// partway through comes back to the same question.
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { BackHandler, Keyboard, Platform, TextInput, View } from 'react-native';
import { currentBaby } from '../../data/babies';
import { faceSalt, inFamily, makeFace, withPick, type Face, type FacePart } from '../../data/face';
import { forBaby, useEntries } from '../../data/log';
import { publishMyName } from '../../data/members';
import { other, sideName, type DiaperKind } from '../../data/model';
import { DEFAULT_NIGHT, nightHours, nightText, type NightHours } from '../../data/night';
import { type BabySex, type BottleContents, type Side } from '../../data/schema';
import { nextWellVisit } from '../../data/wellVisits';
import { addShortcut, type ShortcutKind } from '../../data/shortcuts';
import { type ClockTime } from '../../data/sleep';
import { getSettings, updateSettings, type AskDetails, type Feeding } from '../../data/settings';
import * as Tracker from '../../data/tracker';
import * as Units from '../../data/units';
import { allowReminders } from '../../reminders/permission';
import { DateTimeField, NumberInput, parseNumber, Row, TextField } from '../editor/Form';
import { BabyFace } from '../babies/BabyFace';
import { FacePanel, PoppingFace } from '../babies/FaceStudio';
import { Sharing } from '../sharing/Sharing';
import { Turn } from '../../ui/arrive';
import { Unfold } from '../../ui/unfold';
import { ButtonLabel, Choices, Hairline, LineButton, Segmented, useNow, Toggle } from '../../ui/components';
import { haptic } from '../../ui/haptics';
import { over, pressedSolid } from '../../ui/palette';
import { Press } from '../../ui/press';
import { Icon, kindColor, sideColor, solid, SPACE, Text, usePalette, PILL, TILE } from '../../ui/theme';
import { type Glyph } from '../../ui/glyphs';
import { Answer, Question, useReveal } from './Question';
import { age as ageText, ago, correctedAge, duration, time } from '../../data/format';

type Step =
  | 'count'
  | 'names'
  | 'face'
  | 'born'
  | 'feeding'
  | 'size'
  | 'import'
  | 'lastFeed'
  | 'lastDiaper'
  | 'asleep'
  | 'night'
  | 'reminder'
  | 'medicine'
  | 'shortcuts'
  | 'diapers'
  | 'sleep'
  | 'you'
  | 'know'
  | 'share';

const DAY = 24 * 60 * 60 * 1000;
const MIN = 60 * 1000;
/** Under 8 weeks: their size is their birth size, and a diaper's details are worth asking. */
const NEWBORN_DAYS = 56;
/** From about 4 months a baby has a routine worth planning. */
const ROUTINE_DAYS = 120;
const ORDER = ['First born', 'Second born', 'Third born'];
const midnight = (t: number) => new Date(new Date(t).setHours(0, 0, 0, 0)).getTime();

/** Solids from about 4 months, the potty from about a year: offered once they're likely, never to a newborn. */
const SOLIDS_DAYS = 120;
const POTTY_DAYS = 365;
/** What the parent does most days, offered as Shortcuts on Today (Pumping is asked with feeding). */
const daily = (age: number | null): ShortcutKind[] => [
  'tummyTime',
  'bath',
  ...(age !== null && age >= SOLIDS_DAYS ? (['solids'] as const) : []),
  'medicine',
  'temperature',
  ...(age !== null && age >= POTTY_DAYS ? (['potty'] as const) : []),
];
const DAILY_TITLES: Partial<Record<ShortcutKind, string>> = {
  tummyTime: 'Tummy time',
  bath: 'Bath',
  solids: 'Solids',
  medicine: 'Medicine',
  temperature: 'Temperature',
  potty: 'Potty',
};

/** When something happened, as the parent puts it: minutes ago, or a time they pick ('other'). */
type When = { pick: number | 'other' | null; at: number | null };
const NO_WHEN: When = { pick: null, at: null };
type LastFeed = When & {
  kind: 'nursing' | 'bottle' | null;
  next: Side | null;
  minutes: number | null;
  amount: string;
  contents: BottleContents | null;
};
type LastDiaper = When & { type: DiaperKind | null };
type Asleep = When & { on: boolean | null };
type Nights = 'me' | 'turns' | 'partner';
type DailyMedicine = { name: string; time: ClockTime | null };

type Size = {
  lb: string;
  oz: string;
  kg: string;
  length: string;
  head: string;
};
const NO_SIZE: Size = { lb: '', oz: '', kg: '', length: '', head: '' };
type Sex = BabySex | 'none' | null;
const toSex = (s: Sex): BabySex | null => (s === 'none' ? null : s);

const sizeKG = (s: Size, metric: boolean) => {
  if (metric) return parseNumber(s.kg);
  const lb = parseNumber(s.lb);
  const oz = /[.,]/.test(s.lb) ? null : parseNumber(s.oz);
  return lb === null && oz === null ? null : Units.kgFromPounds((lb ?? 0) + (oz ?? 0) / 16);
};
const sizeCM = (t: string, metric: boolean) => {
  const v = parseNumber(t);
  return v === null ? null : metric ? v : Units.cmFromInches(v);
};

type Draft = {
  step: Step;
  count: 1 | 2 | 3;
  names: string[];
  sexes: Sex[];
  birth: number | null;
  due: number | null;
  early: boolean;
  feeding: Feeding | null;
  pumping: boolean;
  salts: string[];
  rolls: number[];
  kept: Partial<Face>[];
  heldName: (string | null)[];
  sizes: Size[];
  daily: ShortcutKind[];
  remind: { on: boolean | null; minutes: number; nightMinutes: number | null };
  lastFeed: LastFeed;
  lastDiaper: LastDiaper;
  asleep: Asleep;
  night: NightHours;
  medicine: DailyMedicine;
  myName: string;
  nights: Nights | null;
  ask: AskDetails;
  wakeUp: ClockTime | null;
  bedtime: ClockTime | null;
  naps: number | null;
  passed: Step[];
  added: string[];
  growthIds: (string | null)[];
  seeded: boolean;
};

export function Questions({
  onBack,
  onDone,
  onBring,
}: {
  onBack: () => void;
  onDone: () => void;
  onBring: () => void;
}) {
  const metric = Units.usesMetric();
  // A relaunch partway through: the answers from before.
  const [saved] = useState(() => (getSettings().welcomeDraft ?? {}) as Partial<Draft>);
  // Who the baby is.
  const [count, setCount] = useState<1 | 2 | 3>(saved.count ?? 1);
  const [names, setNames] = useState(saved.names ?? ['', '', '']);
  const [sexes, setSexes] = useState<Sex[]>(saved.sexes ?? [null, null, null]);
  const [birth, setBirth] = useState<number | null>(saved.birth ?? null);
  const [due, setDue] = useState<number | null>(saved.due ?? null);
  const [early, setEarly] = useState(saved.early ?? false);
  const [feeding, setFeeding] = useState<Feeding | null>(saved.feeding ?? null);
  const [pumping, setPumping] = useState(saved.pumping ?? false);
  // Each baby's face: made from a random number picked once for them here and the name as typed, so every letter gives
  // a new face, Backspace the last one, and no two Olives look alike. Shuffle rolls again; parts picked by hand stay,
  // and once one is picked the face stops following the name (it's theirs now).
  const [salts] = useState(() => saved.salts ?? [faceSalt(), faceSalt(), faceSalt()]);
  const [rolls, setRolls] = useState(saved.rolls ?? [0, 0, 0]);
  const [kept, setKept] = useState<Partial<Face>[]>(saved.kept ?? [{}, {}, {}]);
  const [heldName, setHeldName] = useState<(string | null)[]>(saved.heldName ?? [null, null, null]);
  const [faceOf, setFaceOf] = useState(0);
  // Worth having from day one.
  const [sizes, setSizes] = useState<Size[]>(saved.sizes ?? [NO_SIZE, NO_SIZE, NO_SIZE]);
  const [daily, setDaily] = useState<ShortcutKind[]>(saved.daily ?? []);
  const [remind, setRemind] = useState<Draft['remind']>({
    on: null,
    minutes: 180,
    nightMinutes: null,
    ...saved.remind,
  });
  // Where things stand right now, so Today opens with real times.
  const [lastFeed, setLastFeed] = useState<LastFeed>(
    saved.lastFeed ?? { ...NO_WHEN, kind: null, next: null, minutes: null, amount: '', contents: null },
  );
  const [lastDiaper, setLastDiaper] = useState<LastDiaper>(saved.lastDiaper ?? { ...NO_WHEN, type: null });
  const [asleep, setAsleep] = useState<Asleep>(saved.asleep ?? { ...NO_WHEN, on: null });
  const [night, setNight] = useState<NightHours>(saved.night ?? nightHours());
  const [medicine, setMedicine] = useState<DailyMedicine>(saved.medicine ?? { name: '', time: null });
  // The parent.
  const [myName, setMyName] = useState(saved.myName ?? '');
  const [nights, setNights] = useState<Nights | null>(saved.nights ?? null);
  const [ask, setAsk] = useState<AskDetails>(saved.ask ?? { peeAmount: false, poopAmount: false, poopColor: false });
  const [wakeUp, setWakeUp] = useState<ClockTime | null>(saved.wakeUp ?? null);
  const [bedtime, setBedtime] = useState<ClockTime | null>(saved.bedtime ?? null);
  const [naps, setNaps] = useState<number | null>(saved.naps ?? null);
  // Questions passed with Not now: what was typed there isn't kept.
  const [passed, setPassed] = useState<Set<Step>>(() => new Set(saved.passed ?? []));

  const faces = [0, 1, 2].map((i) => {
    const face = makeFace(`${salts[i]}|${(heldName[i] ?? names[i]).trim()}#${rolls[i]}`, kept[i]);
    return count === 1 ? face : inFamily(face, i, salts[0], kept[i]);
  });
  const roll = (i: number) => setRolls(rolls.map((r, j) => (j === i ? r + 1 : r)));
  const pickPart = (i: number) => (part: FacePart, value: number) => {
    setKept(kept.map((k, j) => (j === i ? withPick(faces[i], k, part, value) : k)));
    if (heldName[i] === null) setHeldName(heldName.map((h, j) => (j === i ? names[i] : h)));
  };
  const setAt = <T,>(list: T[], i: number, v: T) => list.map((x, j) => (j === i ? v : x));

  const now = useNow(60_000);
  const age = birth === null ? null : Math.floor((now - birth) / DAY);
  const newborn = age === null || age < NEWBORN_DAYS;
  const babies = Array.from({ length: count }, (_, i) => i);
  const shown = babies.map((i) => names[i].trim());
  const who =
    count === 1
      ? shown[0] || 'your baby'
      : shown.every(Boolean)
        ? `${shown.slice(0, -1).join(', ')} and ${shown[count - 1]}`
        : 'your babies';

  // History brought over from another app already says when they last ate; so do twins' own rows, asked on Today.
  // Welcome's own writes (the size, as a growth entry) don't count.
  const logged = useEntries().some((e) => e.kind !== 'growth');
  const fresh = count === 1 && !logged;
  const steps: Step[] = [
    'count',
    'names',
    'face',
    'born',
    'feeding',
    'size',
    'import',
    ...(fresh ? (['lastFeed', 'lastDiaper', 'asleep'] as Step[]) : []),
    'night',
    'reminder',
    'medicine',
    'shortcuts',
    ...(newborn ? (['diapers'] as Step[]) : []),
    ...(age !== null && age >= ROUTINE_DAYS ? (['sleep'] as Step[]) : []),
    'you',
    'know',
    'share',
  ];
  const [step, setStep] = useState<Step>(saved.step ?? 'count');
  const at = Math.max(0, steps.indexOf(step));

  // The further babies already added (keep runs more than once: before sharing, Bring, and at the end).
  const added = useRef<string[]>(saved.added ?? []);
  // The growth entry each baby's size became, so keeping again changes it rather than adding another.
  const growthIds = useRef<(string | null)[]>(saved.growthIds ?? [null, null, null]);

  // Every answer, kept as it changes (keep() adds what it has written: `added`, `growthIds`).
  const draft = JSON.stringify({
    step,
    count,
    names,
    sexes,
    birth,
    due,
    early,
    feeding,
    pumping,
    salts,
    rolls,
    kept,
    heldName,
    sizes,
    daily,
    remind,
    lastFeed,
    lastDiaper,
    asleep,
    night,
    medicine,
    myName,
    nights,
    ask,
    wakeUp,
    bedtime,
    naps,
    passed: [...passed],
  } satisfies Omit<Draft, 'added' | 'growthIds' | 'seeded'>);
  useEffect(() => {
    if (getSettings().welcomed) return;
    updateSettings({
      welcomeDraft: { ...getSettings().welcomeDraft, ...JSON.parse(draft) },
    });
  }, [draft]);

  function keep() {
    Tracker.setBaby(
      {
        face: faces[0],
        ...(shown[0] && { name: shown[0] }),
        ...(birth != null && { birthDate: birth }),
        ...(due != null && { dueDate: due }),
        ...(sexes[0] && { sex: toSex(sexes[0]) }),
      },
      currentBaby().id,
    );
    for (let i = 1; i < count; i++) {
      const id = added.current[i - 1];
      const sex = toSex(sexes[i]);
      if (id)
        Tracker.setBaby(
          {
            name: shown[i],
            birthDate: birth,
            dueDate: due,
            sex,
            face: faces[i],
          },
          id,
        );
      // In birth order: the household lists babies by when they were added.
      else
        added.current.push(
          Tracker.addBaby(names[i], birth, {
            dueDate: due,
            sex,
            createdAt: Date.now() + i,
            face: faces[i],
          }),
        );
    }
    for (const id of added.current.slice(count - 1)) Tracker.removeBaby(id);
    added.current = added.current.slice(0, count - 1);
    const ids = babies.map((i) => (i === 0 ? currentBaby().id : added.current[i - 1]));

    // Their size, as a growth entry: at birth for a newborn, today for an older baby.
    babies.forEach((i) => {
      const s = passed.has('size') ? NO_SIZE : sizes[i];
      const weightKG = sizeKG(s, metric);
      const lengthCM = sizeCM(s.length, metric);
      const headCM = sizeCM(s.head, metric);
      const id = growthIds.current[i];
      const none = weightKG === null && lengthCM === null && headCM === null;
      forBaby(ids[i], () => {
        if (none) {
          if (id) Tracker.remove(id);
          growthIds.current[i] = null;
          return;
        }
        const base = Tracker.blankEvent('growth', newborn && birth !== null ? birth : Date.now());
        Tracker.saveEvent({
          ...base,
          ...(id && { id }),
          weightKG,
          lengthCM,
          headCM,
        });
        growthIds.current[i] = id ?? base.id;
      });
    });

    if (!passed.has('night')) Tracker.setNightHours(night);
    const s = getSettings();
    const sharesNights = !passed.has('you') && (nights === 'turns' || nights === 'partner');
    updateSettings({
      together: true,
      feeding: feeding ?? s.feeding,
      reminders: {
        ...s.reminders,
        ...(!passed.has('reminder') &&
          remind.on !== null && {
            feed: {
              ...s.reminders.feed,
              on: remind.on,
              minutes: remind.minutes,
              nightMinutes: remind.nightMinutes,
            },
          }),
        // Up at night in turns, or the partner is: hear when they feed.
        ...(sharesNights && { partner: { ...s.reminders.partner, on: true } }),
      },
      ...(newborn && !passed.has('diapers') && { askDetails: ask }),
      ...(!passed.has('you') && {
        myName: myName.trim() || null,
        ...(nights === 'turns' && { whoDidWhat: true }),
      }),
    });
    publishMyName();
    if (!passed.has('shortcuts')) for (const kind of daily) addShortcut(kind);
    if (steps.includes('sleep') && !passed.has('sleep')) {
      const targets = { wakeUp, bedtime, naps };
      const extra = Object.fromEntries(added.current.map((id) => [id, targets]));
      updateSettings({
        sleepTargets: targets,
        babySleepTargets: { ...getSettings().babySleepTargets, ...extra },
      });
    }
    const was = getSettings().welcomeDraft;
    if (was)
      updateSettings({
        welcomeDraft: {
          ...was,
          added: added.current,
          growthIds: growthIds.current,
        },
      });
  }

  const go = (to: Step | undefined) => {
    Keyboard.dismiss();
    if (!to) return finish();
    // A new household starts from what's on this phone: the baby goes in first.
    if (to === 'share') keep();
    setStep(to);
  };
  const next = () => {
    setPassed((p) => (p.has(step) ? new Set([...p].filter((s) => s !== step)) : p));
    go(steps[at + 1]);
  };
  const pass = () => {
    setPassed((p) => new Set([...p, step]));
    go(steps[at + 1]);
  };
  const back = () => (at === 0 ? onBack() : go(steps[at - 1]));
  // Where things stand right now, logged once at the end (after any history brought over), so Today opens with it.
  function seed() {
    const was = getSettings().welcomeDraft;
    if (was && (was as Partial<Draft>).seeded) return;
    if (was) updateSettings({ welcomeDraft: { ...was, seeded: true } });
    const f = lastFeed;
    if (fresh && !passed.has('lastFeed') && f.at !== null) {
      if (f.kind === 'bottle') {
        const mL = parseNumber(f.amount);
        if (mL !== null) Tracker.logBottle(Units.usesMillilitres() ? mL : Units.ml(mL), f.contents, f.at);
      } else if (f.next && f.minutes) {
        // One side, the one before the side that's next: Sprig's rule then starts the next feed on it.
        const fed = other(f.next);
        const secs = f.minutes * 60;
        Tracker.saveFeed(null, f.at, fed, fed === 'left' ? secs : 0, fed === 'right' ? secs : 0, '');
      }
    }
    const d = lastDiaper;
    if (fresh && !passed.has('lastDiaper') && d.at !== null && d.type) Tracker.logDiaper(d.type, d.at);
    if (fresh && !passed.has('asleep') && asleep.on && asleep.at !== null) Tracker.startSleep(asleep.at);
    if (!passed.has('medicine') && medicine.name.trim() && medicine.time !== null)
      Tracker.addMedicine({
        name: medicine.name,
        dose: '',
        gapHours: null,
        schedule: { times: [medicine.time], startDay: midnight(Date.now()), days: null },
      });
  }

  function finish() {
    keep();
    seed();
    updateSettings({ setupUntil: Date.now() + 7 * DAY });
    onDone();
  }

  // Android's Back goes to the question before.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (back(), true));
    return () => sub.remove();
  });

  const q = { at, of: steps.length, onBack: back };
  const notNow = { title: 'Not now', onPress: pass };
  const skip = { title: 'Skip', onPress: pass };
  let page: ReactNode;
  switch (step) {
    case 'count':
      page = (
        <Question {...q} title="Who are we keeping track of?">
          {([1, 2, 3] as const).map((n) => (
            <Answer
              key={n}
              title={n === 1 ? 'One baby' : n === 2 ? 'Twins' : 'Triplets'}
              lead={<Faces n={n} />}
              onPress={() => {
                haptic.select();
                setCount(n);
                setFaceOf(0);
                go('names');
              }}
            />
          ))}
        </Question>
      );
      break;
    case 'names':
      page = (
        <Question
          {...q}
          title={count === 1 ? 'What’s your baby’s name?' : 'What are their names?'}
          sub={count === 1 ? 'A new face with every letter. You can change it next.' : undefined}
          main={{ title: 'Next', onPress: next }}
          quiet={skip}
        >
          <Names count={count} names={names} faces={faces} onName={(i, t) => setNames(setAt(names, i, t))} />
        </Question>
      );
      break;
    case 'face':
      page = (
        <Question
          {...q}
          title={`Meet ${who}`}
          sub="Customize anything, or tap Shuffle."
          main={{ title: 'Looks good', onPress: next }}
        >
          <FaceStep
            count={count}
            names={shown}
            faces={faces}
            at={faceOf}
            onAt={setFaceOf}
            onRoll={() => roll(faceOf)}
            onPick={pickPart(faceOf)}
          />
        </Question>
      );
      break;
    case 'born':
      page = (
        <Question
          {...q}
          title={count === 1 ? `When was ${who} born?` : 'When were they born?'}
          main={{ title: 'Next', onPress: next }}
          quiet={skip}
        >
          <Born
            who={who}
            birth={birth}
            onBirth={setBirth}
            due={due}
            onDue={setDue}
            early={early}
            onEarly={() => {
              setEarly(true);
              setDue(birth ?? midnight(now));
            }}
          />
        </Question>
      );
      break;
    case 'feeding':
      page = (
        <Question
          {...q}
          title={`How are you feeding ${who}?`}
          sub="Today starts with what you use, then follows what you log."
          main={{ title: 'Next', onPress: next, disabled: feeding === null }}
          quiet={skip}
        >
          <FeedingStep
            feeding={feeding}
            onFeeding={setFeeding}
            pumping={pumping}
            onPumping={(on) => {
              setPumping(on);
              setDaily(on ? [...new Set([...daily, 'pump' as const])] : daily.filter((k) => k !== 'pump'));
            }}
          />
        </Question>
      );
      break;
    case 'size':
      page = (
        <Question
          {...q}
          title={
            newborn
              ? `How big ${count > 1 ? 'were' : 'was'} ${who} at birth?`
              : `How big ${count > 1 ? 'are' : 'is'} ${who} now?`
          }
          sub="The first point on the growth charts. Fill in whatever you know."
          main={{ title: 'Next', onPress: next }}
          quiet={notNow}
        >
          {babies.map((i) => (
            <View key={i} style={{ paddingBottom: SPACE.section }}>
              {count > 1 && (
                <Text variant="footnote" weight={600} tone="secondary">
                  {shown[i] || ORDER[i]}
                </Text>
              )}
              <SizeFields
                metric={metric}
                size={sizes[i]}
                onSize={(s) => setSizes(setAt(sizes, i, s))}
                sex={sexes[i]}
                onSex={(s) => setSexes(setAt(sexes, i, s))}
              />
            </View>
          ))}
        </Question>
      );
      break;
    case 'import':
      page = (
        <Question
          {...q}
          title="Coming from another baby app?"
          sub="Sprig can bring your history over, so nothing you’ve logged is lost."
        >
          <Answer
            title="Yes, bring it over"
            sub="Huckleberry, or a CSV file"
            lead={<Badge glyph="import" color={null} />}
            onPress={() => {
              keep();
              // Back from bringing it over, on to what history can't say.
              setStep('night');
              onBring();
            }}
          />
          <Answer
            title="No, we’re starting here"
            lead={<Badge glyph="feed" color={null} />}
            onPress={() => {
              haptic.select();
              next();
            }}
          />
        </Question>
      );
      break;
    case 'lastFeed':
      page = (
        <Question
          {...q}
          title={`When did ${who} last eat?`}
          sub="So Today starts with how long it’s been."
          main={{ title: 'Next', onPress: next, disabled: !feedAnswered(lastFeed) }}
          quiet={notNow}
        >
          <LastFeedStep feeding={feeding} feed={lastFeed} onFeed={setLastFeed} />
        </Question>
      );
      break;
    case 'lastDiaper':
      page = (
        <Question
          {...q}
          title="And the last diaper?"
          main={{ title: 'Next', onPress: next, disabled: lastDiaper.at === null || lastDiaper.type === null }}
          quiet={notNow}
        >
          <LastDiaperStep diaper={lastDiaper} onDiaper={setLastDiaper} />
        </Question>
      );
      break;
    case 'asleep':
      page = (
        <Question
          {...q}
          title={`Is ${who} asleep right now?`}
          main={asleep.on ? { title: 'Next', onPress: next, disabled: asleep.at === null } : undefined}
          quiet={notNow}
        >
          <AsleepStep
            asleep={asleep}
            onAsleep={(a) => {
              setAsleep(a);
              // Awake needs nothing more.
              if (a.on === false) next();
            }}
          />
        </Question>
      );
      break;
    case 'night':
      page = (
        <Question
          {...q}
          title={count === 1 ? `When is ${who}’s night?` : 'When is their night?'}
          sub="A sleep that starts in it counts as the night, and Sprig turns dim and warm for it."
          main={{ title: 'Next', onPress: next }}
          quiet={notNow}
        >
          <NightStep night={night} onNight={setNight} />
        </Question>
      );
      break;
    case 'medicine':
      page = (
        <Question
          {...q}
          title={count === 1 ? `Anything ${who} takes every day?` : 'Anything they take every day?'}
          sub="Vitamin drops, say. To do shows it each day from a little before its time until it’s given."
          main={{
            title: 'Next',
            onPress: next,
            disabled: medicine.name.trim() !== '' && medicine.time === null,
          }}
          quiet={{ title: 'Nothing', onPress: pass }}
        >
          <MedicineStep medicine={medicine} onMedicine={setMedicine} />
        </Question>
      );
      break;
    case 'you':
      page = (
        <Question
          {...q}
          title={`What does ${who} call you?`}
          sub="Your partner sees it: “Mama gave a bottle”, not “Your partner”."
          main={{ title: 'Next', onPress: next }}
          quiet={notNow}
        >
          <YouStep name={myName} onName={setMyName} nights={nights} onNights={setNights} />
        </Question>
      );
      break;
    case 'shortcuts':
      page = (
        <Question
          {...q}
          title="What else do you do most days?"
          sub="These go on Today for one tap. Everything else stays in +."
          main={{ title: 'Next', onPress: next }}
          quiet={notNow}
        >
          <Daily
            age={age}
            picked={daily}
            onToggle={(k) => setDaily(daily.includes(k) ? daily.filter((x) => x !== k) : [...daily, k])}
          />
        </Question>
      );
      break;
    case 'reminder':
      page = (
        <Question {...q} title="Want a nudge to feed?" main={remind.on ? { title: 'Next', onPress: next } : undefined}>
          <Reminder
            who={who}
            lastFed={fresh && !passed.has('lastFeed') ? lastFeed.at : null}
            night={night}
            remind={remind}
            onRemind={setRemind}
            onNo={() => {
              setRemind({ ...remind, on: false });
              next();
            }}
          />
        </Question>
      );
      break;
    case 'diapers':
      page = (
        <Question
          {...q}
          title="What should a diaper ask?"
          sub="After a diaper, Today offers these for a few seconds. Leave them off and one tap logs it."
          main={{ title: 'Next', onPress: next }}
          quiet={notNow}
        >
          <Diapers ask={ask} onAsk={setAsk} />
        </Question>
      );
      break;
    case 'sleep':
      page = (
        <Question
          {...q}
          title={count === 1 ? `Does ${who} have a routine yet?` : 'Do they have a routine yet?'}
          sub="Sleep shows each day against it. Leave any open to follow their own sleep."
          main={{ title: 'Next', onPress: next }}
          quiet={notNow}
        >
          <Routine
            wakeUp={wakeUp}
            bedtime={bedtime}
            naps={naps}
            onWakeUp={setWakeUp}
            onBedtime={setBedtime}
            onNaps={setNaps}
          />
        </Question>
      );
      break;
    case 'know':
      page = (
        <Question {...q} title="Made for the middle of the night" main={{ title: 'Next', onPress: next }}>
          <Know feeding={feeding ?? 'both'} who={who} next={lastFeed.next} night={night} />
        </Question>
      );
      break;
    case 'share':
      page = (
        <Question
          {...q}
          title={`Share ${who} with your partner?`}
          sub="You both log on your own phones and see each other’s feeds and diapers right away."
          // Signing in is in the answers; Start tracking ends Welcome either way, and sharing can wait for Settings.
          main={{ title: 'Start tracking', onPress: finish }}
        >
          <Sharing />
        </Question>
      );
      break;
  }
  return (
    <Turn at={at} style={{ flex: 1 }}>
      {page}
    </Turn>
  );
}

// MARK: The answers

/** A few sample faces for How many: one, two or three, overlapping. */
function Faces({ n }: { n: number }) {
  const c = usePalette();
  const [seed] = useState(faceSalt);
  return (
    <View style={{ flexDirection: 'row' }}>
      {Array.from({ length: n }, (_, i) => (
        <View
          key={i}
          style={{
            marginLeft: i ? -SPACE.inset : 0,
            borderRadius: 26,
            borderWidth: 2,
            borderColor: c.wash,
          }}
        >
          <BabyFace face={inFamily(makeFace(`${seed}|${n}|${i}`), i, seed)} size={48} live />
        </View>
      ))}
    </View>
  );
}

function Names({
  count,
  names,
  faces,
  onName,
}: {
  count: number;
  names: string[];
  faces: Face[];
  onName: (i: number, t: string) => void;
}) {
  const fields = useRef<(ComponentRef<typeof TextInput> | null)[]>([]);
  const reveal = useReveal();
  if (count === 1)
    return (
      <View style={{ gap: SPACE.group }}>
        <View style={{ alignItems: 'center' }}>
          <PoppingFace face={faces[0]} size={104} />
        </View>
        <TextField
          onFocus={reveal}
          autoFocus
          value={names[0]}
          onChangeText={(t) => onName(0, t)}
          placeholder="Name"
          accessibilityLabel="Baby’s name"
          autoCapitalize="words"
          returnKeyType="done"
        />
      </View>
    );
  return (
    <View style={{ gap: SPACE.inset }}>
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: SPACE.inset,
          }}
        >
          <PoppingFace face={faces[i]} size={56} />
          <View style={{ flex: 1 }}>
            <TextField
              ref={(r) => {
                fields.current[i] = r;
              }}
              autoFocus={i === 0}
              onFocus={reveal}
              value={names[i]}
              onChangeText={(t) => onName(i, t)}
              placeholder={`${ORDER[i]}’s name`}
              accessibilityLabel={`${ORDER[i]} baby’s name`}
              autoCapitalize="words"
              returnKeyType={i < count - 1 ? 'next' : 'done'}
              submitBehavior={i < count - 1 ? 'submit' : 'blurAndSubmit'}
              onSubmitEditing={() => fields.current[i + 1]?.focus()}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

export function FaceStep({
  count,
  names,
  faces,
  at,
  onAt,
  onRoll,
  onPick,
}: {
  count: number;
  names: string[];
  faces: Face[];
  at: number;
  onAt: (i: number) => void;
  onRoll: () => void;
  onPick: (part: FacePart, value: number) => void;
}) {
  const c = usePalette();
  return (
    <View>
      {count > 1 && (
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'center',
            gap: SPACE.group,
            paddingBottom: SPACE.group,
          }}
        >
          {Array.from({ length: count }, (_, i) => (
            <Press
              key={i}
              onPress={() => {
                haptic.select();
                onAt(i);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: i === at }}
              accessibilityLabel={`${names[i] || ORDER[i]}’s face`}
              style={{ alignItems: 'center', gap: SPACE.part }}
            >
              <View
                style={{
                  borderRadius: 32,
                  borderWidth: 2,
                  borderColor: i === at ? c.ink : 'transparent',
                }}
              >
                <BabyFace face={faces[i]} size={52} live />
              </View>
              <Text variant="footnote" weight={i === at ? 600 : 400} tone={i === at ? 'ink' : 'secondary'}>
                {names[i] || ORDER[i]}
              </Text>
            </Press>
          ))}
        </View>
      )}
      <View style={{ alignItems: 'center', gap: SPACE.inset }}>
        <PoppingFace face={faces[at]} size={count > 1 ? 112 : 140} />
        <LineButton
          compact
          onPress={() => {
            haptic.select();
            onRoll();
          }}
          accessibilityHint="Makes another face"
        >
          <ButtonLabel title="Shuffle" glyph="repeat" />
        </LineButton>
      </View>
      <FacePanel face={faces[at]} onPick={onPick} />
    </View>
  );
}

function Born({
  who,
  birth,
  onBirth,
  due,
  onDue,
  early,
  onEarly,
}: {
  birth: number | null;
  onBirth: (t: number) => void;
  due: number | null;
  onDue: (t: number) => void;
  early: boolean;
  onEarly: () => void;
  who: string;
}) {
  const now = useNow(60_000);
  const today = midnight(now);
  const yesterday = midnight(today - DAY / 2);
  const [other, setOther] = useState(birth !== null && birth !== today && birth !== yesterday);
  const pick =
    birth === today && !other ? 'today' : birth === yesterday && !other ? 'yesterday' : other ? 'other' : null;
  return (
    <View style={{ gap: SPACE.group }}>
      <Choices<'today' | 'yesterday' | 'other'>
        label="Born"
        value={pick}
        onChange={(v) => {
          haptic.select();
          setOther(v === 'other');
          if (v === 'today') onBirth(today);
          if (v === 'yesterday') onBirth(yesterday);
          if (v === 'other') onBirth(birth ?? midnight(today - 7 * DAY));
        }}
        options={[
          { value: 'today', title: 'Today' },
          { value: 'yesterday', title: 'Yesterday' },
          { value: 'other', title: 'Another day' },
        ]}
      />
      {!other && birth !== null && (
        <Text variant="subheadline" tone="secondary">
          {new Date(birth).toLocaleDateString([], {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
          })}
        </Text>
      )}
      {birth !== null && <AgeNote who={who} birth={birth} due={early ? due : null} now={now} />}
      {other && birth !== null && (
        <Row label="Born on" last={!early}>
          <DateTimeField dateOnly value={birth} max={now} onChange={(t) => onBirth(midnight(t))} />
        </Row>
      )}
      {early ? (
        <Row label="Due date" sub="For their corrected age" last>
          <DateTimeField dateOnly value={due ?? today} onChange={(t) => onDue(midnight(t))} />
        </Row>
      ) : (
        <LineButton compact onPress={onEarly} style={{ alignSelf: 'flex-start' }}>
          <ButtonLabel title="Born early? Add the due date" />
        </LineButton>
      )}
    </View>
  );
}

/** A glyph on its family's badge, as everywhere else in Sprig. */
function Badge({ glyph, color, size = 44 }: { glyph: Glyph; color: string | null; size?: number }) {
  const c = usePalette();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        // Opaque, so it holds on a picked answer's ink as well as on the wash.
        backgroundColor: color ? over(color, parseInt(c.badgeAlpha, 16) / 255, c.paper) : c.hairline,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={glyph} role="lead" color={c.ink} />
    </View>
  );
}

export function FeedingStep({
  feeding,
  onFeeding,
  pumping,
  onPumping,
}: {
  feeding: Feeding | null;
  onFeeding: (f: Feeding) => void;
  pumping: boolean;
  onPumping: (on: boolean) => void;
}) {
  const c = usePalette();
  const options: {
    value: Feeding;
    title: string;
    sub: string;
    lead: ReactNode;
  }[] = [
    {
      value: 'nursing',
      title: 'Nursing',
      sub: 'Left and right, each timed',
      lead: <Badge glyph="nursing" color={sideColor(c, 'left')} />,
    },
    {
      value: 'bottles',
      title: 'Bottles',
      sub: 'Breast milk or formula',
      lead: <Badge glyph="bottle" color={c.heather} />,
    },
    {
      value: 'both',
      title: 'Both',
      sub: 'Nursing and bottles',
      lead: <Badge glyph="feed" color={null} />,
    },
  ];
  return (
    <View>
      {options.map((o) => (
        <Answer
          key={o.value}
          title={o.title}
          sub={o.sub}
          lead={o.lead}
          on={feeding === o.value}
          onPress={() => {
            haptic.select();
            onFeeding(o.value);
          }}
        />
      ))}
      <SwitchRow
        title="Pumping too"
        sub="Pumping goes on Today, and Freezer keeps the stash"
        on={pumping}
        onChange={onPumping}
      />
    </View>
  );
}

function SizeFields({
  metric,
  size,
  onSize,
  sex,
  onSex,
}: {
  metric: boolean;
  size: Size;
  onSize: (s: Size) => void;
  sex: Sex;
  onSex: (s: Sex) => void;
}) {
  const decimal = /[.,]/.test(size.lb);
  const reveal = useReveal();
  return (
    <View>
      <View style={{ paddingBottom: SPACE.group, gap: SPACE.near }}>
        <Text variant="subheadline" tone="secondary">
          Sex, for the growth charts’ curves
        </Text>
        <Segmented<'girl' | 'boy' | 'none'>
          label="Sex, for the growth charts"
          value={sex}
          onChange={(v) => {
            haptic.select();
            onSex(v);
          }}
          options={[
            { value: 'girl', title: 'Girl' },
            { value: 'boy', title: 'Boy' },
            { value: 'none', title: 'Prefer not to say' },
          ]}
        />
      </View>
      <Row label="Weight">
        {metric ? (
          <NumberInput
            value={size.kg}
            onChangeText={(kg) => onSize({ ...size, kg })}
            unit="kg"
            accessibilityLabel="Weight in kilograms"
            onFocus={reveal}
          />
        ) : (
          <View style={{ flexDirection: 'row', gap: SPACE.near }}>
            <NumberInput
              width={56}
              value={size.lb}
              onChangeText={(lb) => onSize({ ...size, lb })}
              unit="lb"
              accessibilityLabel="Pounds"
              onFocus={reveal}
            />
            {!decimal && (
              <NumberInput
                width={56}
                value={size.oz}
                onChangeText={(oz) => onSize({ ...size, oz })}
                unit="oz"
                accessibilityLabel="Ounces"
                onFocus={reveal}
              />
            )}
          </View>
        )}
      </Row>
      <Row label="Length">
        <NumberInput
          value={size.length}
          onChangeText={(length) => onSize({ ...size, length })}
          unit={Units.lengthUnit()}
          accessibilityLabel="Length"
          onFocus={reveal}
        />
      </Row>
      <Row label="Head">
        <NumberInput
          value={size.head}
          onChangeText={(head) => onSize({ ...size, head })}
          unit={Units.lengthUnit()}
          accessibilityLabel="Head"
          onFocus={reveal}
        />
      </Row>
    </View>
  );
}

function Daily({
  age,
  picked: chosen,
  onToggle,
}: {
  age: number | null;
  picked: ShortcutKind[];
  onToggle: (k: ShortcutKind) => void;
}) {
  const c = usePalette();
  // Picked is solid in ink, as a picked chip is (`Choices`).
  const picked = solid(c, c.ink);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.near }}>
      {daily(age).map((k) => {
        const on = chosen.includes(k);
        const color = kindColor(c, k as Exclude<ShortcutKind, `other:${string}`>);
        return (
          <Press
            key={k}
            onPress={() => {
              haptic.select();
              onToggle(k);
            }}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={DAILY_TITLES[k]}
            fill={{
              rest: on ? picked.fill : c.wash,
              pressed: on ? pressedSolid(c, c.ink) : c.hairline,
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: SPACE.near,
              minHeight: 48,
              paddingLeft: SPACE.near,
              paddingRight: SPACE.group,
              borderRadius: PILL,
            }}
          >
            <Badge glyph={k as Glyph} color={color} size={32} />
            <Text variant="subheadline" weight={600} color={on ? picked.ink : undefined}>
              {DAILY_TITLES[k]}
            </Text>
          </Press>
        );
      })}
    </View>
  );
}

/** A notification as it will arrive, drawn here so the parent sees what they're turning on before saying yes. */
function SampleNote({ title, body }: { title: string; body: string }) {
  const c = usePalette();
  return (
    <View
      accessible
      accessibilityLabel={`For example: ${title}. ${body}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.inset,
        padding: SPACE.inset,
        borderRadius: TILE,
        backgroundColor: c.wash,
      }}
    >
      <Badge glyph="bell" color={null} size={36} />
      <View style={{ flex: 1, gap: SPACE.part }}>
        <Text variant="subheadline" weight={600}>
          {title}
        </Text>
        <Text variant="footnote" tone="secondary">
          {body}
        </Text>
      </View>
    </View>
  );
}

function Reminder({
  who,
  lastFed,
  night,
  remind,
  onRemind,
  onNo,
}: {
  who: string;
  /** The last feed's start, when the parent said; the sample counts from it. */
  lastFed: number | null;
  night: NightHours;
  remind: Draft['remind'];
  onRemind: (r: Draft['remind']) => void;
  onNo: () => void;
}) {
  const now = useNow(60_000);
  // Asked for only once the parent says yes, and said plainly if the phone won't allow it.
  const [blocked, setBlocked] = useState(false);
  const yes = () => {
    haptic.select();
    void allowReminders().then((ok) => {
      setBlocked(!ok);
      if (ok) onRemind({ ...remind, on: true });
    });
  };
  const fed = lastFed ?? now - remind.minutes * MIN;
  return (
    <View>
      <Text variant="subheadline" tone="secondary" style={{ paddingBottom: SPACE.near }}>
        It looks like this
      </Text>
      <SampleNote
        title="Feed"
        body={`${duration(remind.minutes * 60)} since ${who}’s last feed started, at ${time(fed)}.`}
      />
      <View style={{ height: SPACE.section }} />
      {remind.on ? (
        <View style={{ gap: SPACE.group }}>
          <View style={{ gap: SPACE.near }}>
            <Text variant="subheadline" tone="secondary">
              This long after a feed starts
            </Text>
            <Choices<number>
              label="Feed every"
              value={remind.minutes}
              onChange={(minutes) => minutes !== null && onRemind({ ...remind, minutes })}
              options={[120, 150, 180, 210, 240].map((m) => ({ value: m, title: duration(m * 60) }))}
            />
          </View>
          <View style={{ gap: SPACE.near }}>
            <Text variant="subheadline" tone="secondary">
              {`At night, ${nightText(night)}`}
            </Text>
            <Choices<number>
              label="At night"
              value={remind.nightMinutes ?? 0}
              onChange={(m) => m !== null && onRemind({ ...remind, nightMinutes: m === 0 ? null : m })}
              options={[0, 180, 240, 300].map((m) => ({
                value: m,
                title: m === 0 ? 'The same' : duration(m * 60),
              }))}
            />
          </View>
          <Text variant="footnote" tone="secondary">
            3 hours is Sprig’s suggestion. Go with what your pediatrician says.
          </Text>
        </View>
      ) : (
        <View>
          <Answer
            title="Yes, remind me"
            sub="Your phone asks to allow Sprig’s notifications"
            lead={<Badge glyph="bell" color={null} />}
            onPress={yes}
          />
          <Answer title="No thanks" lead={<Badge glyph="feed" color={null} />} onPress={onNo} />
          {blocked && (
            <Text variant="footnote" tone="secondary">
              Notifications are off for Sprig. Turn them on in the phone’s Settings, then try again.
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

function Diapers({ ask, onAsk }: { ask: AskDetails; onAsk: (a: AskDetails) => void }) {
  const c = usePalette();
  const rows: {
    key: keyof AskDetails;
    title: string;
    sub: string;
    glyph: Glyph;
  }[] = [
    {
      key: 'peeAmount',
      title: 'Pee amount',
      sub: 'Small, medium or large',
      glyph: 'pee',
    },
    {
      key: 'poopAmount',
      title: 'Poop amount',
      sub: 'Small, medium or large',
      glyph: 'poop',
    },
    {
      key: 'poopColor',
      title: 'Poop color',
      sub: 'Yellow, green, brown, black, red or white',
      glyph: 'poop',
    },
  ];
  return (
    <View>
      {rows.map((r, i) => (
        <View key={r.key}>
          {i > 0 && <Hairline />}
          <SwitchRow
            lead={<Badge glyph={r.glyph} color={r.glyph === 'pee' ? c.rain : c.bark} size={36} />}
            title={r.title}
            sub={r.sub}
            say={`Ask for ${r.title.toLowerCase()}`}
            on={ask[r.key]}
            onChange={(on) => onAsk({ ...ask, [r.key]: on })}
          />
        </View>
      ))}
    </View>
  );
}

function Routine({
  wakeUp,
  bedtime,
  naps,
  onWakeUp,
  onBedtime,
  onNaps,
}: {
  wakeUp: ClockTime | null;
  bedtime: ClockTime | null;
  naps: number | null;
  onWakeUp: (m: ClockTime | null) => void;
  onBedtime: (m: ClockTime | null) => void;
  onNaps: (n: number | null) => void;
}) {
  const day = midnight(useNow(60_000));
  const time = (label: string, value: ClockTime | null, fallback: ClockTime, set: (m: ClockTime | null) => void) => (
    <Row label={label}>
      {value === null ? (
        <LineButton compact onPress={() => set(fallback)}>
          <ButtonLabel title="Set" />
        </LineButton>
      ) : (
        <DateTimeField
          timeOnly
          value={day + value * MIN}
          max={day + 24 * 60 * MIN - 1}
          onChange={(t) => set(Math.round((t - day) / MIN))}
        />
      )}
    </Row>
  );
  return (
    <View>
      {time('Wakes up', wakeUp, 7 * 60, onWakeUp)}
      {time('Bedtime', bedtime, 19 * 60 + 30, onBedtime)}
      <View style={{ paddingTop: SPACE.inset, gap: SPACE.near }}>
        <Text variant="body">Naps a day</Text>
        <Choices<number>
          label="Naps a day"
          optional
          value={naps}
          onChange={onNaps}
          options={[0, 1, 2, 3, 4, 5].map((n) => ({
            value: n,
            title: String(n),
          }))}
        />
      </View>
    </View>
  );
}

function Know({ feeding, who, next, night }: { feeding: Feeding; who: string; next: Side | null; night: NightHours }) {
  const c = usePalette();
  const ios = Platform.OS === 'ios';
  const name = who === 'your baby' || who === 'your babies' ? 'Feeding' : who;
  const side = next ?? 'left';
  // Bottles only: nothing runs for long, so what helps is the time since the last feed at a glance.
  const bottles = feeding === 'bottles';
  const rows: { glyph: Glyph; color: string | null; title: string; sub: string }[] = [
    {
      glyph: 'appearanceMidnight',
      color: null,
      title: 'Midnight',
      sub: `${nightText(night)}, Sprig turns dim and warm, easy on eyes in the dark.`,
    },
    {
      glyph: 'sleep',
      color: c.dusk,
      title: 'Bedside',
      sub: 'A dark screen with big buttons for night feeds, in the menu.',
    },
  ];
  return (
    <View style={{ gap: SPACE.section }}>
      {/* The Lock Screen as it will look, with this baby in it. */}
      <View style={{ gap: SPACE.near }}>
        <View
          accessible
          accessibilityLabel={
            bottles
              ? `For example: ${name}, last bottle 2 hours 10 minutes ago`
              : `For example: ${name}, ${sideName(side)} side, 12 minutes so far`
          }
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: SPACE.inset,
            padding: SPACE.group,
            borderRadius: TILE,
            backgroundColor: c.wash,
          }}
        >
          <Badge glyph={bottles ? 'bottle' : 'nursing'} color={bottles ? c.heather : sideColor(c, side)} />
          <View style={{ flex: 1, gap: SPACE.part }}>
            <Text variant="subheadline" weight={600}>
              {name}
            </Text>
            <Text variant="footnote">{bottles ? 'Last bottle' : `${sideName(side)} side`}</Text>
          </View>
          <Text variant="title2" weight={700} figures>
            {bottles ? '2h 10m' : '12:04'}
          </Text>
        </View>
        <Text variant="subheadline" tone="secondary">
          {bottles
            ? ios
              ? 'Add Sprig’s widget to your Lock Screen: touch and hold it, tap Customize, then Lock Screen.'
              : 'Add Sprig’s widget: touch and hold the Home Screen, tap Widgets, then Sprig.'
            : ios
              ? 'A feed you start shows on the Lock Screen like this: switch sides, pause or finish without unlocking.'
              : 'A feed you start stays in your notifications like this: switch sides or finish without opening Sprig.'}
        </Text>
      </View>
      {rows.map((r) => (
        <View key={r.title} style={{ flexDirection: 'row', gap: SPACE.group }}>
          <Badge glyph={r.glyph} color={r.color} />
          <View style={{ flex: 1, gap: SPACE.part }}>
            <Text variant="body" weight={600}>
              {r.title}
            </Text>
            <Text variant="subheadline" tone="secondary">
              {r.sub}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

// MARK: Right now, the night, the parent

const MINUTES_AGO = [0, 60, 120, 180];

/** How long ago, as the parent picked it ("2h ago", not "1h 59m ago" a minute later). */
const agoText = (w: When, now: number) =>
  w.pick === null || w.pick === 'other' ? ago(w.at, now) : w.pick === 0 ? 'just now' : `${w.pick / 60}h ago`;

/** When something happened: Just now, an hour or a few ago, or another time. */
function WhenChips({ when, onWhen, label }: { when: When; onWhen: (w: When) => void; label: string }) {
  const now = useNow(60_000);
  return (
    <View style={{ gap: SPACE.near }}>
      <Choices<number | 'other'>
        label={label}
        value={when.pick}
        onChange={(pick) => {
          if (pick === null) return;
          haptic.select();
          onWhen({ pick, at: pick === 'other' ? (when.at ?? now - 4 * 60 * MIN) : now - pick * MIN });
        }}
        options={[
          ...MINUTES_AGO.map((m) => ({ value: m, title: m === 0 ? 'Just now' : `${m / 60}h ago` })),
          { value: 'other' as const, title: 'Earlier' },
        ]}
      />
      {when.pick === 'other' && when.at !== null && (
        <Row label="At" last>
          <DateTimeField value={when.at} max={now} onChange={(at) => onWhen({ pick: 'other', at })} />
        </Row>
      )}
    </View>
  );
}

const feedAnswered = (f: LastFeed) =>
  f.at !== null && (f.kind === 'bottle' ? parseNumber(f.amount) !== null : f.next !== null && f.minutes !== null);

function LastFeedStep({
  feeding,
  feed,
  onFeed,
}: {
  feeding: Feeding | null;
  feed: LastFeed;
  onFeed: (f: LastFeed) => void;
}) {
  const c = usePalette();
  const now = useNow(60_000);
  const reveal = useReveal();
  // Nursing only, or bottles only, already says which.
  const kind = feeding === 'nursing' ? 'nursing' : feeding === 'bottles' ? 'bottle' : feed.kind;
  const set = (f: Partial<LastFeed>) => onFeed({ ...feed, kind, ...f });
  return (
    <View style={{ gap: SPACE.section }}>
      <WhenChips label="Last feed" when={feed} onWhen={(w) => set(w)} />
      {(feeding === 'both' || feeding === null) && (
        <Segmented<'nursing' | 'bottle'>
          label="Nursing or a bottle"
          value={kind}
          onChange={(k) => {
            haptic.select();
            set({ kind: k });
          }}
          options={[
            { value: 'nursing', title: 'Nursing' },
            { value: 'bottle', title: 'Bottle' },
          ]}
        />
      )}
      {kind === 'nursing' && (
        <View style={{ gap: SPACE.group }}>
          <View style={{ gap: SPACE.near }}>
            <Text variant="subheadline" tone="secondary">
              Which side is next?
            </Text>
            <View style={{ flexDirection: 'row', gap: SPACE.near }}>
              {(['left', 'right'] as const).map((side) => {
                const on = feed.next === side;
                const look = solid(c, sideColor(c, side));
                return (
                  <Press
                    key={side}
                    onPress={() => {
                      haptic.select();
                      set({ next: side });
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${sideName(side)} next`}
                    fill={{ rest: on ? look.fill : c.wash, pressed: on ? look.fill : c.hairline }}
                    style={{
                      flex: 1,
                      minHeight: 64,
                      borderRadius: TILE,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text variant="body" weight={600} color={on ? look.ink : undefined}>
                      {sideName(side)}
                    </Text>
                  </Press>
                );
              })}
            </View>
          </View>
          <View style={{ gap: SPACE.near }}>
            <Text variant="subheadline" tone="secondary">
              About how long was it?
            </Text>
            <Choices<number>
              label="How long"
              value={feed.minutes}
              onChange={(minutes) => {
                haptic.select();
                set({ minutes });
              }}
              options={[5, 10, 15, 20, 30, 45].map((m) => ({ value: m, title: `${m}m` }))}
            />
          </View>
        </View>
      )}
      {kind === 'bottle' && (
        <View style={{ gap: SPACE.group }}>
          <Choices<BottleContents>
            label="In the bottle"
            value={feed.contents}
            onChange={(contents) => {
              haptic.select();
              set({ contents });
            }}
            options={[
              { value: 'breastMilk', title: 'Breast milk' },
              { value: 'formula', title: 'Formula' },
              { value: 'mixed', title: 'Both' },
            ]}
          />
          <Row label="How much" last>
            <NumberInput
              value={feed.amount}
              onChangeText={(amount) => set({ amount })}
              unit={Units.volumeUnit()}
              accessibilityLabel={`How much, in ${Units.volumeUnit()}`}
              onFocus={reveal}
            />
          </Row>
        </View>
      )}
      {/* What Today will open with, once this is in. */}
      {feedAnswered({ ...feed, kind }) && feed.at !== null && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.inset }}>
          <Badge
            glyph={kind === 'bottle' ? 'bottle' : 'nursing'}
            color={kind === 'bottle' ? c.heather : sideColor(c, feed.next ?? 'left')}
            size={36}
          />
          <Text variant="subheadline" style={{ flex: 1 }}>
            {`On Today: fed ${agoText(feed, now)}`}
            {kind === 'nursing' && feed.next ? `, ${sideName(feed.next)} side next.` : '.'}
          </Text>
        </View>
      )}
    </View>
  );
}

function LastDiaperStep({ diaper, onDiaper }: { diaper: LastDiaper; onDiaper: (d: LastDiaper) => void }) {
  const c = usePalette();
  const now = useNow(60_000);
  const types: { value: DiaperKind; title: string; color: string; glyph: Glyph }[] = [
    { value: 'pee', title: 'Pee', color: c.rain, glyph: 'pee' },
    { value: 'poop', title: 'Poop', color: c.bark, glyph: 'poop' },
    { value: 'both', title: 'Both', color: c.bark, glyph: 'peeAndPoop' },
    { value: 'dry', title: 'Dry', color: c.iris, glyph: 'diaper' },
  ];
  return (
    <View style={{ gap: SPACE.section }}>
      <WhenChips label="Last diaper" when={diaper} onWhen={(w) => onDiaper({ ...diaper, ...w })} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.near }}>
        {types.map((t) => {
          const on = diaper.type === t.value;
          const look = solid(c, c.ink);
          return (
            <Press
              key={t.value}
              onPress={() => {
                haptic.select();
                onDiaper({ ...diaper, type: t.value });
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={t.title}
              fill={{ rest: on ? look.fill : c.wash, pressed: on ? pressedSolid(c, c.ink) : c.hairline }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: SPACE.near,
                minHeight: 48,
                paddingLeft: SPACE.near,
                paddingRight: SPACE.group,
                borderRadius: PILL,
              }}
            >
              <Badge glyph={t.glyph} color={t.color} size={32} />
              <Text variant="subheadline" weight={600} color={on ? look.ink : undefined}>
                {t.title}
              </Text>
            </Press>
          );
        })}
      </View>
      {diaper.at !== null && diaper.type !== null && (
        <Text variant="subheadline">{`On Today: changed ${agoText(diaper, now)}.`}</Text>
      )}
    </View>
  );
}

function AsleepStep({ asleep, onAsleep }: { asleep: Asleep; onAsleep: (a: Asleep) => void }) {
  const c = usePalette();
  return (
    <View>
      <Answer
        title="Asleep"
        lead={<Badge glyph="sleep" color={c.dusk} />}
        on={asleep.on === true}
        onPress={() => {
          haptic.select();
          onAsleep({ ...asleep, on: true });
        }}
      />
      <Unfold open={asleep.on === true}>
        <View style={{ gap: SPACE.near, paddingBottom: SPACE.group }}>
          <Text variant="subheadline" tone="secondary">
            Since when? Today shows the sleep running.
          </Text>
          <WhenChips label="Asleep since" when={asleep} onWhen={(w) => onAsleep({ ...asleep, ...w, on: true })} />
        </View>
      </Unfold>
      <Answer
        title="Awake"
        lead={<Badge glyph="sunrise" color={c.dusk} />}
        on={asleep.on === false}
        onPress={() => {
          haptic.select();
          onAsleep({ ...NO_WHEN, on: false });
        }}
      />
    </View>
  );
}

function NightStep({ night, onNight }: { night: NightHours; onNight: (n: NightHours) => void }) {
  const day = midnight(useNow(60_000));
  const field = (label: string, key: keyof NightHours, last?: boolean) => (
    <Row label={label} last={last}>
      <DateTimeField
        timeOnly
        value={day + night[key] * MIN}
        max={day + 24 * 60 * MIN - 1}
        onChange={(t) => onNight({ ...night, [key]: Math.round((t - day) / MIN) })}
      />
    </Row>
  );
  const usual = night.from === DEFAULT_NIGHT.from && night.until === DEFAULT_NIGHT.until;
  return (
    <View style={{ gap: SPACE.near }}>
      {field('Starts', 'from')}
      {field('Ends', 'until', true)}
      <Text variant="footnote" tone="secondary">
        {usual ? '7 PM to 6 AM suits most babies. Change it any time in Settings.' : 'Change it any time in Settings.'}
      </Text>
    </View>
  );
}

function MedicineStep({ medicine, onMedicine }: { medicine: DailyMedicine; onMedicine: (m: DailyMedicine) => void }) {
  const day = midnight(useNow(60_000));
  const reveal = useReveal();
  return (
    <View style={{ gap: SPACE.group }}>
      <TextField
        onFocus={reveal}
        value={medicine.name}
        onChangeText={(name) => onMedicine({ ...medicine, name, time: medicine.time ?? (name.trim() ? 9 * 60 : null) })}
        placeholder="What it is"
        accessibilityLabel="What they take every day"
        autoCapitalize="words"
        returnKeyType="done"
      />
      {medicine.name.trim() !== '' && medicine.time !== null && (
        <Row label="Usually at" last>
          <DateTimeField
            timeOnly
            value={day + medicine.time * MIN}
            max={day + 24 * 60 * MIN - 1}
            onChange={(t) => onMedicine({ ...medicine, time: Math.round((t - day) / MIN) })}
          />
        </Row>
      )}
    </View>
  );
}

const CALLED = ['Mama', 'Mom', 'Dada', 'Dad', 'Papa'];

function YouStep({
  name,
  onName,
  nights,
  onNights,
}: {
  name: string;
  onName: (n: string) => void;
  nights: Nights | null;
  onNights: (n: Nights | null) => void;
}) {
  const reveal = useReveal();
  return (
    <View style={{ gap: SPACE.section }}>
      <View style={{ gap: SPACE.near }}>
        <Choices<string>
          label="What they call you"
          value={CALLED.includes(name) ? name : null}
          onChange={(v) => {
            haptic.select();
            onName(v ?? '');
          }}
          options={CALLED.map((v) => ({ value: v, title: v }))}
        />
        <TextField
          onFocus={reveal}
          value={CALLED.includes(name) ? '' : name}
          onChangeText={onName}
          placeholder="Or your name"
          accessibilityLabel="Your name"
          autoCapitalize="words"
          returnKeyType="done"
        />
      </View>
      <View style={{ gap: SPACE.near }}>
        <Text variant="subheadline" tone="secondary">
          Who’s up at night?
        </Text>
        <Choices<Nights>
          label="Who’s up at night"
          optional
          value={nights}
          onChange={(v) => {
            haptic.select();
            onNights(v);
          }}
          options={[
            { value: 'me', title: 'Mostly me' },
            { value: 'turns', title: 'We take turns' },
            { value: 'partner', title: 'Mostly my partner' },
          ]}
        />
        <Text variant="footnote" tone="secondary">
          {nights === 'turns'
            ? 'Once you share, you’ll hear when your partner feeds, and History shows who did which.'
            : nights === 'partner'
              ? 'Once you share, you’ll hear when your partner feeds.'
              : ' '}
        </Text>
      </View>
    </View>
  );
}

/** Under the birth date: the age it makes, and the next checkup by age. Only their own facts, no norms. */
function AgeNote({ who, birth, due, now }: { who: string; birth: number; due: number | null; now: number }) {
  const old = ageText(birth, now) ?? '';
  const corrected = correctedAge(birth, due, now);
  const visit = nextWellVisit([], birth, now);
  const name = who === 'your baby' || who === 'your babies' ? null : who;
  const line = [
    name ? `${name} is ${old || 'brand new'}` : old ? `${old[0].toUpperCase()}${old.slice(1)}` : null,
    corrected,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <View style={{ gap: SPACE.part }}>
      {line !== '' && (
        <Text variant="body" weight={600}>
          {line}.
        </Text>
      )}
      {visit && (
        <Text variant="subheadline" tone="secondary">
          {`Next checkup by age: ${visit.name}, around ${new Date(visit.at).toLocaleDateString([], {
            month: 'short',
            day: 'numeric',
          })}. To do reminds you.`}
        </Text>
      )}
    </View>
  );
}

/**
 * A switch with its words, read by VoiceOver and TalkBack as one switch (a Row's label and its Switch are otherwise
 * read twice). A tap on the switch flips it; the row's words are only its label.
 */
function SwitchRow({
  lead,
  title,
  sub,
  say,
  on,
  onChange,
}: {
  lead?: ReactNode;
  title: string;
  sub?: string;
  say?: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    // The words flip it too, not only the switch.
    <Press
      onPress={() => onChange(!on)}
      accessibilityRole="switch"
      accessibilityLabel={say ?? title}
      accessibilityHint={sub}
      accessibilityState={{ checked: on }}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={() => onChange(!on)}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.inset,
        minHeight: 52,
        paddingVertical: SPACE.inset,
      }}
    >
      {lead}
      <View style={{ flex: 1, gap: SPACE.part }}>
        <Text variant="body" weight={lead ? 500 : 400}>
          {title}
        </Text>
        {sub && (
          <Text variant="footnote" tone="secondary">
            {sub}
          </Text>
        )}
      </View>
      <Toggle value={on} onValueChange={onChange} />
    </Press>
  );
}
