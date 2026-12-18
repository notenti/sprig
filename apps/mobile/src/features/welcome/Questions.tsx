// Welcome's walk-through after Get started: one question a screen, each answer a big tap, and a quiet way past every
// one. First who the baby is (how many, their names with a face made as they're typed, the face itself, when they
// were born, how they're fed), then what's worth having from day one (their size at birth and sex, the pediatrician,
// what the parent does most days, a nudge to feed, what a diaper asks, a sleep routine), three things worth knowing,
// and last sharing with a partner. The baby's age decides some of it: diaper details only for a newborn, a sleep
// routine only from 4 months. Everything goes into the log and settings the usual way (`keep`), before sharing (a new
// household starts from what's on this phone) and at the end. The answers so far are kept in settings as they change
// (`welcomeDraft`), so a phone closed partway through comes back to the same question.
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { BackHandler, Keyboard, Platform, Switch, TextInput, View } from 'react-native';
import { currentBaby } from '../../data/babies';
import { doctorDetails, type DoctorDetails } from '../../data/doctor';
import { faceSalt, inFamily, makeFace, withPick, type Face, type FacePart } from '../../data/face';
import { forBaby } from '../../data/log';
import { type BabySex } from '../../data/schema';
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
import { useSharing } from '../../sync/session';
import { ButtonLabel, Choices, Hairline, LineButton, Segmented, useNow } from '../../ui/components';
import { haptic } from '../../ui/haptics';
import { badge, pressedSolid } from '../../ui/palette';
import { Press } from '../../ui/press';
import { Icon, kindColor, sideColor, solid, SPACE, switchColors, Text, usePalette } from '../../ui/theme';
import { type Glyph } from '../../ui/glyphs';
import { Answer, Question, useReveal } from './Question';

type Step =
  | 'count'
  | 'names'
  | 'face'
  | 'born'
  | 'feeding'
  | 'size'
  | 'doctor'
  | 'shortcuts'
  | 'reminder'
  | 'diapers'
  | 'sleep'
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

/** What the parent does most days, offered as Shortcuts on Today. */
const DAILY: ShortcutKind[] = ['tummyTime', 'bath', 'pump', 'solids', 'medicine', 'temperature', 'potty'];
const DAILY_TITLES: Partial<Record<ShortcutKind, string>> = {
  tummyTime: 'Tummy time',
  bath: 'Bath',
  pump: 'Pumping',
  solids: 'Solids',
  medicine: 'Medicine',
  temperature: 'Temperature',
  potty: 'Potty',
};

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
  doctor: DoctorDetails;
  daily: ShortcutKind[];
  remind: { on: boolean; minutes: number };
  ask: AskDetails;
  wakeUp: ClockTime | null;
  bedtime: ClockTime | null;
  naps: number | null;
  passed: Step[];
  added: string[];
  growthIds: (string | null)[];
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
  // a new face, Backspace the last one, and no two Olives look alike. New face rolls again; parts picked by hand stay,
  // and once one is picked the face stops following the name (it's theirs now).
  const [salts] = useState(() => saved.salts ?? [faceSalt(), faceSalt(), faceSalt()]);
  const [rolls, setRolls] = useState(saved.rolls ?? [0, 0, 0]);
  const [kept, setKept] = useState<Partial<Face>[]>(saved.kept ?? [{}, {}, {}]);
  const [heldName, setHeldName] = useState<(string | null)[]>(saved.heldName ?? [null, null, null]);
  const [faceOf, setFaceOf] = useState(0);
  // Worth having from day one.
  const [sizes, setSizes] = useState<Size[]>(saved.sizes ?? [NO_SIZE, NO_SIZE, NO_SIZE]);
  const [doctor, setDoctor] = useState<DoctorDetails>(() => saved.doctor ?? doctorDetails());
  const [daily, setDaily] = useState<ShortcutKind[]>(saved.daily ?? []);
  const [remind, setRemind] = useState(saved.remind ?? { on: false, minutes: 180 });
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
  const { household } = useSharing();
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

  const steps: Step[] = [
    'count',
    'names',
    'face',
    'born',
    'feeding',
    'size',
    'doctor',
    'shortcuts',
    'reminder',
    ...(newborn ? (['diapers'] as Step[]) : []),
    ...(age !== null && age >= ROUTINE_DAYS ? (['sleep'] as Step[]) : []),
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
    doctor,
    daily,
    remind,
    ask,
    wakeUp,
    bedtime,
    naps,
    passed: [...passed],
  } satisfies Omit<Draft, 'added' | 'growthIds'>);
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

    if (!passed.has('doctor')) Tracker.setDoctor(doctor);
    const s = getSettings();
    updateSettings({
      together: true,
      feeding: feeding ?? s.feeding,
      ...(!passed.has('reminder') && {
        reminders: { ...s.reminders, feed: { ...s.reminders.feed, ...remind } },
      }),
      ...(newborn && !passed.has('diapers') && { askDetails: ask }),
    });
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
  function finish() {
    keep();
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
          sub="Change anything, or tap New face."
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
          sprout="idle"
          title={count === 1 ? `When was ${who} born?` : 'When were they born?'}
          main={{ title: 'Next', onPress: next }}
          quiet={skip}
        >
          <Born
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
          sprout="idle"
          title={`How are you feeding ${who}?`}
          sub="Today shows what you use. You can change it anytime in Settings."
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
          sprout="idle"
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
    case 'doctor':
      page = (
        <Question
          {...q}
          sprout="idle"
          title={count === 1 ? `Who’s ${who}’s pediatrician?` : 'Who’s their pediatrician?'}
          sub="For a one-tap call and directions from Doctor. The rest can wait."
          main={{ title: 'Next', onPress: next }}
          quiet={notNow}
        >
          <DoctorFields doctor={doctor} onDoctor={setDoctor} />
        </Question>
      );
      break;
    case 'shortcuts':
      page = (
        <Question
          {...q}
          sprout="happy"
          title="What else do you do most days?"
          sub="These go on Today for one tap. Everything else stays in +."
          main={{ title: 'Next', onPress: next }}
          quiet={notNow}
        >
          <Daily
            picked={daily}
            onToggle={(k) => setDaily(daily.includes(k) ? daily.filter((x) => x !== k) : [...daily, k])}
          />
        </Question>
      );
      break;
    case 'reminder':
      page = (
        <Question
          {...q}
          sprout="idle"
          title="Want a nudge to feed?"
          main={{ title: 'Next', onPress: next }}
          quiet={notNow}
        >
          <Reminder
            remind={remind}
            onRemind={(r) => {
              if (r.on && !remind.on) void allowReminders().then((ok) => ok && setRemind({ ...remind, on: true }));
              else setRemind(r);
            }}
          />
        </Question>
      );
      break;
    case 'diapers':
      page = (
        <Question
          {...q}
          sprout="idle"
          title="What should a diaper ask?"
          sub="After you log one, Today offers these for a few seconds. Off, one tap logs it."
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
          sprout="sleepy"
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
        <Question {...q} sprout="idle" title="Three things worth knowing" main={{ title: 'Next', onPress: next }}>
          <Know
            feeding={feeding ?? 'both'}
            onBring={() => {
              keep();
              onBring();
            }}
          />
        </Question>
      );
      break;
    case 'share':
      page = (
        <Question
          {...q}
          sprout="waiting"
          title={`Share ${who} with your partner?`}
          sub="You both log on your own phones and see each other’s feeds and diapers right away."
          // Signing in is this screen's main tap; once sharing, Start tracking is.
          main={household ? { title: 'Start tracking', onPress: finish } : undefined}
          quiet={
            household
              ? undefined
              : {
                  title: 'Not now',
                  onPress: finish,
                  hint: 'You can share later in Settings',
                }
          }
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
          <BabyFace face={inFamily(makeFace(`${seed}|${n}|${i}`), i, seed)} size={48} />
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
                <BabyFace face={faces[i]} size={52} />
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
          <ButtonLabel title="New face" glyph="repeat" />
        </LineButton>
      </View>
      <FacePanel face={faces[at]} onPick={onPick} />
    </View>
  );
}

function Born({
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
        backgroundColor: color ? badge(c, color) : c.paper,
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
      <View style={{ paddingTop: SPACE.group, gap: SPACE.near }}>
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
    </View>
  );
}

const DOCTOR_KEYS = ['name', 'practice', 'phone', 'afterHours', 'address'] as const;

function DoctorFields({ doctor, onDoctor }: { doctor: DoctorDetails; onDoctor: (d: DoctorDetails) => void }) {
  const reveal = useReveal();
  const fields = useRef<Partial<Record<keyof DoctorDetails, ComponentRef<typeof TextInput> | null>>>({});
  const field = (key: (typeof DOCTOR_KEYS)[number], placeholder: string, phone = false) => {
    const then = DOCTOR_KEYS[DOCTOR_KEYS.indexOf(key) + 1];
    return (
      <TextField
        ref={(r) => {
          fields.current[key] = r;
        }}
        onFocus={reveal}
        returnKeyType={then ? 'next' : 'done'}
        submitBehavior={then ? 'submit' : 'blurAndSubmit'}
        onSubmitEditing={() => then && fields.current[then]?.focus()}
        value={doctor[key]}
        onChangeText={(t) => onDoctor({ ...doctor, [key]: t })}
        placeholder={placeholder}
        accessibilityLabel={placeholder}
        keyboardType={phone ? 'phone-pad' : 'default'}
        autoCapitalize={phone ? 'none' : 'words'}
        textContentType={phone ? 'telephoneNumber' : key === 'address' ? 'fullStreetAddress' : 'none'}
      />
    );
  };
  return (
    <View>
      {field('name', 'Name')}
      {field('practice', 'Practice name')}
      {field('phone', 'Phone number', true)}
      {field('afterHours', 'After-hours phone number', true)}
      {field('address', 'Street, city')}
    </View>
  );
}

function Daily({ picked: chosen, onToggle }: { picked: ShortcutKind[]; onToggle: (k: ShortcutKind) => void }) {
  const c = usePalette();
  // Picked is solid in ink, as a picked chip is (`Choices`).
  const picked = solid(c, c.ink);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.near }}>
      {DAILY.map((k) => {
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
              borderRadius: 24,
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

function Reminder({
  remind,
  onRemind,
}: {
  remind: { on: boolean; minutes: number };
  onRemind: (r: { on: boolean; minutes: number }) => void;
}) {
  return (
    <View>
      <SwitchRow
        title="Remind me to feed"
        sub="A notification when the next feed is due"
        on={remind.on}
        onChange={(on) => onRemind({ ...remind, on })}
      />
      <Unfold open={remind.on}>
        <View style={{ gap: SPACE.near, paddingTop: SPACE.group }}>
          <Text variant="subheadline" tone="secondary">
            This long after a feed starts
          </Text>
          <Choices<number>
            label="Feed every"
            value={remind.minutes}
            onChange={(minutes) => minutes !== null && onRemind({ ...remind, minutes })}
            options={[120, 150, 180, 210, 240].map((m) => ({
              value: m,
              title: m % 60 ? `${Math.floor(m / 60)}½ hr` : `${m / 60} hr`,
            }))}
          />
          <Text variant="footnote" tone="secondary">
            3 hours is Sprig’s suggestion. Go with what your pediatrician says.
          </Text>
        </View>
      </Unfold>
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

function Know({ feeding, onBring }: { feeding: Feeding; onBring: () => void }) {
  const c = usePalette();
  const ios = Platform.OS === 'ios';
  // Bottles only: nothing runs for long, so what helps is the time since the last feed at a glance.
  const glance =
    feeding === 'bottles'
      ? {
          glyph: 'bottle' as Glyph,
          color: c.heather,
          title: ios ? 'From the Lock Screen' : 'From the Home Screen',
          sub: ios
            ? 'Add Sprig’s widget to see how long since the last feed without unlocking.'
            : 'Add Sprig’s widget to see how long since the last feed without opening Sprig.',
        }
      : {
          glyph: 'nursing' as Glyph,
          color: sideColor(c, 'left'),
          title: 'From the Lock Screen',
          sub: ios
            ? 'A running feed shows there: switch sides, pause or finish without unlocking.'
            : 'A running feed stays in your notifications: switch sides or finish without opening Sprig.',
        };
  const rows: {
    glyph: Glyph;
    color: string | null;
    title: string;
    sub: string;
  }[] = [
    glance,
    {
      glyph: 'appearanceMidnight',
      color: null,
      title: 'Midnight',
      sub: 'From 10 PM to 6 AM Sprig turns dim and warm, easy on eyes in the dark.',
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
      <View style={{ gap: SPACE.near }}>
        <Hairline />
        <Text variant="subheadline" tone="secondary" style={{ paddingTop: SPACE.near }}>
          Coming from another baby app? Sprig can bring its history over.
        </Text>
        <LineButton compact onPress={onBring} style={{ alignSelf: 'flex-start' }}>
          <ButtonLabel title="Bring your history" glyph="import" />
        </LineButton>
      </View>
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
  const c = usePalette();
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
      <Switch value={on} onValueChange={onChange} {...switchColors(c, on)} />
    </Press>
  );
}
