// Add or edit a finished nursing feed as clock times: started, switched sides, ended. Each side's
// time is the span between them, so the sides always add up to the feed. Port of FeedEditor.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { duration } from '../../data/format';
import { entry } from '../../data/log';
import { firstSide as feedFirstSide, other, sideName, sideSeconds } from '../../data/model';
import type { FeedEntry, Side } from '../../data/schema';
import { otherZone } from '../../data/zone';
import * as Tracker from '../../data/tracker';
import * as Tips from '../../data/tips';
import * as Units from '../../data/units';
import {
  DeleteButton,
  DateTimeField,
  MissingEntry,
  NoteField,
  NumberInput,
  numberText,
  parseNumber,
  Row,
  Section,
  Sheet,
  useAutosave,
  useInline,
} from './Form';
import { ButtonLabel, LineButton, Segmented, useNow } from '../../ui/components';
import { haptic } from '../../ui/haptics';
import { sideColor, usePalette, SPACE } from '../../ui/theme';

const MIN = 60_000;
const wholeMinute = (t: number) => Math.floor(t / MIN) * MIN;

export function FeedEditor() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  // Which feed this sheet edits is settled when it opens, so a change elsewhere can't turn it into a new one.
  const [opened] = useState(() => {
    if (!id) return { existing: null };
    const e = entry(id);
    return e?.kind === 'feed' ? { existing: e } : null;
  });
  if (!opened) return <MissingEntry />;
  return <FeedForm existing={opened.existing} />;
}

export function FeedForm({ existing }: { existing: FeedEntry | null }) {
  const c = usePalette();
  const inline = useInline();

  const [first, setFirst] = useState<Side>(() => (existing && feedFirstSide(existing)) || Tracker.suggested());
  const [start, setStart] = useState(() => existing?.at ?? wholeMinute(Date.now()) - 24 * MIN);
  const [firstSeconds, setFirstSeconds] = useState(() => (existing ? sideSeconds(existing, first) : 12 * 60));
  const [secondSeconds, setSecondSeconds] = useState(() => (existing ? sideSeconds(existing, other(first)) : 12 * 60));
  const [bothSides, setBothSides] = useState(() => (existing ? sideSeconds(existing, other(first)) > 0 : true));
  const [note, setNote] = useState(existing?.note ?? '');
  // A feed logged with when alone (Welcome's last feed) has no sides or length: none is shown until one is added.
  const [untimed, setUntimed] = useState(() => !!existing && existing.segments.length === 0);
  // It came without sides: Add how long can be taken back.
  const [cameUntimed] = useState(untimed);
  const now = useNow(30_000);
  const [timesEdited, setTimesEdited] = useState(false);
  // What a weighed feed took, typed in the phone's volume unit. Untouched, the stored amount stays exact.
  const [shownAmount] = useState(() =>
    existing?.amountML
      ? numberText(Units.usesMillilitres() ? Math.round(existing.amountML) : Units.ounces(existing.amountML))
      : '',
  );
  const [amount, setAmount] = useState(shownAmount);
  const amountML = (() => {
    if (amount === shownAmount) return existing?.amountML ?? null;
    const v = parseNumber(amount);
    return v === null ? null : Units.usesMillilitres() ? v : Units.ml(v);
  })();

  const switched = start + firstSeconds * 1000;
  const ended = switched + (bothSides ? secondSeconds * 1000 : 0);
  const total = firstSeconds + (bothSides ? secondSeconds : 0);

  /** The pickers set whole minutes, so an edit snaps every time to the minute; untouched feeds
   * keep their exact seconds. */
  function snapped() {
    const s = wholeMinute(start);
    const keepSwitch = wholeMinute(switched);
    return {
      s,
      first: Math.max(0, (keepSwitch - s) / 1000),
      second: Math.round(secondSeconds / 60) * 60,
    };
  }

  /** Moving the start keeps the later times where they were, unless that would leave the first
   * side empty or the feed over 6 hours; then the lengths move with it. */
  function setStartTime(picked: number) {
    const next = wholeMinute(picked);
    const keepSwitch = wholeMinute(switched);
    const keepEnd = wholeMinute(ended);
    setStart(next);
    setTimesEdited(true);
    const firstLen = (keepSwitch - next) / 1000;
    if (firstLen >= 60 && keepEnd - next <= 6 * 3600 * 1000) {
      setFirstSeconds(firstLen);
      if (bothSides) setSecondSeconds((keepEnd - keepSwitch) / 1000);
    }
  }

  /** Moving the switch keeps the end where it was. */
  function setSwitched(picked: number) {
    const keepEnd = wholeMinute(ended);
    const { s } = snapped();
    const firstLen = Math.max(0, (wholeMinute(picked) - s) / 1000);
    setStart(s);
    setFirstSeconds(firstLen);
    setSecondSeconds(Math.max(0, (keepEnd - (s + firstLen * 1000)) / 1000));
    setTimesEdited(true);
  }

  function setEnded(picked: number) {
    const { s, first: f } = snapped();
    const next = wholeMinute(picked);
    setStart(s);
    setFirstSeconds(f);
    if (bothSides) setSecondSeconds(Math.max(0, (next - (s + f * 1000)) / 1000));
    else setFirstSeconds(Math.max(0, (next - s) / 1000));
    setTimesEdited(true);
  }

  function save() {
    if (existing && untimed) {
      // Still no sides: its start, note and amount, and nothing made up.
      if (timesEdited) Tracker.saveFeed(existing.id, start, first, 0, 0, note, amountML);
      else {
        Tracker.setNote(existing.id, note);
        Tracker.setFeedAmount(existing.id, amountML);
      }
    }
    // Only the note changed: leave the recorded sides (with any pauses or extra switches) alone.
    else if (existing && !timesEdited && first === feedFirstSide(existing)) {
      Tracker.setNote(existing.id, note);
      Tracker.setFeedAmount(existing.id, amountML);
    } else {
      const second = bothSides ? secondSeconds : 0;
      Tracker.saveFeed(
        existing?.id ?? null,
        start,
        first,
        first === 'left' ? firstSeconds : second,
        first === 'right' ? firstSeconds : second,
        note,
        amountML,
      );
      // A feed from the last hour, moved to start earlier: holding its side on Today does that as it starts.
      if (existing && Tips.longWay(start, existing.at)) Tips.due('feed');
    }
    // Inline, each change is kept as it's made, with nothing to close.
    if (inline) return;
    haptic.logged();
    router.back();
  }
  const canSave = untimed || total >= 60;
  useAutosave({ first, start, firstSeconds, secondSeconds, bothSides, note, amount, untimed }, save, canSave);

  return (
    <Sheet
      zone={existing ? otherZone(existing) : null}
      title={existing ? 'Edit feed' : 'Add feed'}
      onSave={save}
      canSave={canSave}
    >
      <Section>
        <Row label="Started">
          <DateTimeField value={start} onChange={setStartTime} />
        </Row>
        {!untimed && (
          <View style={{ paddingVertical: SPACE.inset }}>
            <Segmented
              label="First side"
              value={first}
              onChange={(s) => {
                setFirst(s);
                setTimesEdited(true);
              }}
              options={(['left', 'right'] as Side[]).map((s) => ({
                value: s,
                title: `${sideName(s)} first`,
                color: sideColor(c, s),
              }))}
            />
          </View>
        )}
      </Section>

      {untimed ? (
        <Section footer="How long and which sides weren’t logged.">
          <LineButton
            style={{ marginTop: SPACE.inset, alignSelf: 'flex-start' }}
            compact
            onPress={() => {
              setFirstSeconds(12 * 60);
              setSecondSeconds(0);
              setBothSides(false);
              setUntimed(false);
              setTimesEdited(true);
            }}
          >
            <ButtonLabel title="Add how long" glyph="plus" />
          </LineButton>
        </Section>
      ) : (
        <Section footer={`${duration(total)} in all`}>
          {bothSides ? (
            <>
              <Row
                label={`Switched to ${sideName(other(first))}`}
                sub={`${sideName(first)} ${duration(firstSeconds)}`}
                subColor={sideColor(c, first)}
              >
                <DateTimeField
                  timeOnly
                  value={switched}
                  min={start}
                  max={Math.max(start, now)}
                  onChange={setSwitched}
                />
              </Row>
              <Row
                label="Ended"
                sub={`${sideName(other(first))} ${duration(secondSeconds)}`}
                subColor={sideColor(c, other(first))}
                last
              >
                <DateTimeField
                  timeOnly
                  value={ended}
                  min={switched}
                  max={Math.max(switched, now)}
                  onChange={setEnded}
                />
              </Row>
              <LineButton
                style={{ marginTop: SPACE.inset, alignSelf: 'flex-start' }}
                compact
                onPress={() => {
                  // Keep the feed's start and end; the first side gets all of it.
                  setFirstSeconds(firstSeconds + secondSeconds);
                  setSecondSeconds(0);
                  setBothSides(false);
                  setTimesEdited(true);
                }}
              >
                <ButtonLabel title="One side only" glyph="close" />
              </LineButton>
            </>
          ) : (
            <>
              <Row
                label="Ended"
                sub={`${sideName(first)} ${duration(firstSeconds)}`}
                subColor={sideColor(c, first)}
                last
              >
                <DateTimeField timeOnly value={ended} min={start} max={Math.max(start, now)} onChange={setEnded} />
              </Row>
              <LineButton
                style={{ marginTop: SPACE.inset, alignSelf: 'flex-start' }}
                compact
                onPress={() => {
                  // Splits a one-sided feed at its middle minute.
                  const half = Math.round(firstSeconds / 2 / 60) * 60;
                  setSecondSeconds(firstSeconds - half);
                  setFirstSeconds(half);
                  setBothSides(true);
                  setTimesEdited(true);
                }}
              >
                <ButtonLabel title={`Add switch to ${sideName(other(first))}`} glyph="switchSides" />
              </LineButton>
              {cameUntimed && (
                <LineButton
                  style={{ marginTop: SPACE.near, alignSelf: 'flex-start' }}
                  compact
                  onPress={() => {
                    setUntimed(true);
                    setTimesEdited(true);
                  }}
                >
                  <ButtonLabel title="Not logged after all" glyph="close" />
                </LineButton>
              )}
            </>
          )}
        </Section>
      )}

      <Section footer="For a weighed feed: the difference between before and after. Leave it empty otherwise.">
        <Row label="Amount taken" last>
          <NumberInput
            value={amount}
            onChangeText={setAmount}
            unit={Units.volumeUnit()}
            accessibilityLabel="Amount taken"
          />
        </Row>
      </Section>

      <NoteField value={note} onChange={setNote} />
      {existing && <DeleteButton what="feed" onDelete={() => Tracker.remove(existing.id)} />}
    </Sheet>
  );
}
