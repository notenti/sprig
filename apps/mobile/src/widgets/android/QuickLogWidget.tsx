import React from 'react';
import { FlexWidget, type WidgetRepresentation } from 'react-native-android-widget';
import { ago, time } from '../../data/format';
import { feedingTitle, other, sideName } from '../../data/model';
import type { Palette } from '../../ui/palette';
import { widgetPalettes } from './palettes';
import { FINISH, LOG_BOTH, LOG_PEE, LOG_POOP, PAUSE, POTTY_BOTH, POTTY_PEE, POTTY_POOP, startAction } from '../actions';
import { lastFedAt, type WidgetState } from '../snapshot';
import {
  G,
  GAP,
  TILE_GLYPH,
  Label,
  Row,
  sideColor,
  sideLook,
  solidLook,
  Space,
  Frame,
  Tile,
  TILE_RADIUS,
  tintedLook,
  washLook,
  hex,
  type Look,
} from './parts';
import type { Glyph } from '../../ui/glyphs';
import { SPACE } from '../../ui/space';

// Today's Feed and Diaper blocks in a 2 × 2, like the iPhone's small Quick Log. Idle: start the side
// up next, then pee, poop and both. During a feed: the side in use (tap to pause or resume), then
// the other side (play, as Today's other-side tile: starting it switches to it), and Done.

export const QUICK_LOG_NAME = 'QuickLog';

function QuickLog({ s, c }: { s: WidgetState; c: Palette }) {
  const n = s.nursing;
  if (n) {
    const side = n.runningSide ?? n.lastSide ?? s.nextSide;
    const running = n.runningSide !== null;
    const started = s.nursingStart !== null ? `Started ${time(s.nursingStart)}` : ' ';
    return (
      <Frame c={c}>
        <Big
          action={running ? PAUSE : startAction(side)}
          a11y={running ? `Pause ${sideName(side).toLowerCase()} side` : `Resume ${sideName(side).toLowerCase()} side`}
          look={running ? sideLook(c, sideColor(c, side)) : tintedLook(sideColor(c, side))}
          lead="nursing"
          title={running ? feedingTitle(n.runningSide) : 'Paused'}
          caption={started}
          trail={running ? 'pause' : 'play'}
          c={c}
        />
        <Space h={GAP} />
        <Row flex={4}>
          {[
            <Tile
              key="other"
              action={startAction(other(side))}
              a11y={`Switch to the ${sideName(other(side)).toLowerCase()} side`}
              look={tintedLook(sideColor(c, other(side)))}
              glyph="play"
              label={sideName(other(side))}
              c={c}
            />,
            <Tile
              key="done"
              action={FINISH}
              a11y="Finish the feed"
              look={solidLook(c, c.ink)}
              glyph="check"
              label="Done"
              c={c}
            />,
          ]}
        </Row>
      </Frame>
    );
  }
  const fed = lastFedAt(s);
  return (
    <Frame c={c}>
      <Big
        action={startAction(s.nextSide)}
        a11y={`Start ${sideName(s.nextSide).toLowerCase()} side`}
        look={sideLook(c, sideColor(c, s.nextSide))}
        lead="play"
        title={`Start ${sideName(s.nextSide)}`}
        caption={fed === null ? 'First feed' : `Fed ${ago(fed)}`}
        c={c}
      />
      <Space h={GAP} />
      <Row flex={4}>
        {[
          <Tile
            key="pee"
            action={s.potty ? POTTY_PEE : LOG_PEE}
            a11y={s.potty ? 'Log pee in the potty' : 'Log pee'}
            look={solidLook(c, c.rain)}
            glyph="pee"
            label="Pee"
            c={c}
          />,
          <Tile
            key="poop"
            action={s.potty ? POTTY_POOP : LOG_POOP}
            a11y={s.potty ? 'Log poop in the potty' : 'Log poop'}
            look={solidLook(c, c.bark)}
            glyph="poop"
            label="Poop"
            c={c}
          />,
          <Tile
            key="both"
            action={s.potty ? POTTY_BOTH : LOG_BOTH}
            a11y={s.potty ? 'Log pee and poop in the potty' : 'Log pee and poop'}
            look={washLook(c)}
            glyphColor={c.rain}
            second={c.bark}
            glyph="peeAndPoop"
            label="Both"
            c={c}
          />,
        ]}
      </Row>
    </Frame>
  );
}

/** The big tile, as Today's: its glyph leading the title (play to start, nursing while feeding), the
 * action's glyph at the right while a feed runs (pause, or play to resume), and a line under it. */
function Big({
  action,
  a11y,
  look,
  lead,
  title,
  caption,
  trail,
  c,
}: {
  action: string;
  a11y: string;
  look: Look;
  lead: Glyph;
  title: string;
  caption: string;
  trail?: Glyph;
  c: Palette;
}) {
  return (
    <FlexWidget
      clickAction={action}
      accessibilityLabel={a11y}
      style={{
        flex: 5,
        height: 0,
        width: 'match_parent',
        backgroundColor: hex(look.fill),
        borderRadius: TILE_RADIUS,
        ...(look.border ? { borderWidth: 1.5, borderColor: hex(look.border) } : {}),
        paddingHorizontal: SPACE.group,
        flexDirection: 'column',
        justifyContent: 'center',
      }}
    >
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center' }}>
        <G name={lead} color={look.ink} size={TILE_GLYPH} c={c} />
        <Space w={SPACE.part} />
        <FlexWidget style={{ flex: 1, width: 0 }}>
          <Label text={title} color={look.ink} size={16} weight="600" fit />
        </FlexWidget>
        {trail ? <G name={trail} color={look.ink} size={TILE_GLYPH} c={c} /> : null}
      </FlexWidget>
      <Label text={caption} color={look.ink} size={12} weight="500" />
    </FlexWidget>
  );
}

export function renderQuickLog(s: WidgetState): WidgetRepresentation {
  const c = widgetPalettes();
  return { light: <QuickLog s={s} c={c.light} />, dark: <QuickLog s={s} c={c.dark} /> };
}
