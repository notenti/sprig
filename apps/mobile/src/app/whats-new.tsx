// Once, after the update that brought them, for a phone that had Sprig before: what a fresh install meets in Welcome
// and this phone hasn't. Each baby's face (made from their id until now), how they're fed (which shapes Today's Feed
// row) and, if not sharing yet, sharing by QR code. Each is a tap past; Today sends a phone here only while nothing runs
// and not at Midnight (app/index.tsx), and `whatsNew` keeps it from coming back.
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBabies } from '../data/babies';
import { faceSalt, makeFace, withPick } from '../data/face';
import { getSettings, updateSettings, WHATS_NEW, type Feeding } from '../data/settings';
import { addShortcut, removeShortcut } from '../data/shortcuts';
import * as Tracker from '../data/tracker';
import { Sharing } from '../features/sharing/Sharing';
import { Question } from '../features/welcome/Question';
import { FaceStep, FeedingStep } from '../features/welcome/Questions';
import { useSharing } from '../sync/session';
import { Turn } from '../ui/arrive';
import { SPACE, usePalette } from '../ui/theme';

type Step = 'face' | 'feeding' | 'share';

const done = () => {
  updateSettings({ whatsNew: WHATS_NEW });
  router.replace('/');
};

export default function WhatsNew() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { babies } = useBabies();
  const { household } = useSharing();
  // Asked once, as it was when this opened: sharing set up on the last screen doesn't take that screen away.
  const [steps] = useState<Step[]>(() => ['face', 'feeding', ...(household ? [] : (['share'] as Step[]))]);
  const [step, setStep] = useState<Step>('face');
  const at = steps.indexOf(step);
  const [faceOf, setFaceOf] = useState(0);
  const [feeding, setFeeding] = useState<Feeding>(() => getSettings().feeding);
  const [pumping, setPumping] = useState(() => getSettings().shortcuts.includes('pump'));

  const names = babies.map((b) => b.name.trim());
  const who =
    babies.length === 1
      ? names[0] || 'your baby'
      : names.every(Boolean)
        ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
        : 'your babies';
  const baby = babies[Math.min(faceOf, babies.length - 1)];

  const go = (to: Step | undefined) => (to ? setStep(to) : done());
  const next = () => go(steps[at + 1]);
  const q = { at, of: steps.length, onBack: () => (at === 0 ? done() : go(steps[at - 1])) };
  const skip = { title: 'Skip', onPress: next };

  let page: ReactNode;
  switch (step) {
    case 'face':
      page = (
        <Question
          {...q}
          title={babies.length === 1 ? `Meet ${who}’s face` : 'Meet their faces'}
          sub="New in Sprig: a face for each baby, beside their name. Customize anything, or tap Shuffle."
          main={{ title: 'Looks good', onPress: next }}
        >
          <FaceStep
            count={babies.length}
            names={names}
            faces={babies.map((b) => b.face)}
            at={faceOf}
            onAt={setFaceOf}
            onRoll={() =>
              // Another face, keeping what makes it theirs: skin and hair color (as Details does).
              Tracker.setBaby(
                { face: makeFace(faceSalt(), { skin: baby.face.skin, hairColor: baby.face.hairColor }) },
                baby.id,
              )
            }
            onPick={(part, value) =>
              Tracker.setBaby({ face: { ...baby.face, ...withPick(baby.face, {}, part, value) } }, baby.id)
            }
          />
        </Question>
      );
      break;
    case 'feeding':
      page = (
        <Question
          {...q}
          title={`How are you feeding ${who}?`}
          sub="New: Today shows what you use. You can change it anytime in Settings."
          main={{
            title: 'Next',
            onPress: () => {
              updateSettings({ feeding });
              if (pumping) addShortcut('pump');
              else if (getSettings().shortcuts.includes('pump')) removeShortcut('pump');
              next();
            },
          }}
          quiet={skip}
        >
          <FeedingStep feeding={feeding} onFeeding={setFeeding} pumping={pumping} onPumping={setPumping} />
        </Question>
      );
      break;
    case 'share':
      page = (
        <Question
          {...q}
          title={`Share ${who} with your partner?`}
          sub="New: your partner can scan a QR code to join. You both log on your own phones and see each other’s feeds and diapers right away."
          main={household ? { title: 'Done', onPress: done } : undefined}
          quiet={household ? undefined : { title: 'Not now', onPress: done, hint: 'You can share later in Settings' }}
        >
          <Sharing />
        </Question>
      );
      break;
  }

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: c.paper,
        paddingTop: insets.top + SPACE.near,
        paddingBottom: insets.bottom + SPACE.group,
        paddingHorizontal: SPACE.screen,
      }}
    >
      <Turn at={at} style={{ flex: 1 }}>
        {page}
      </Turn>
    </View>
  );
}
