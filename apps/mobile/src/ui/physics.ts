// Every spring and duration Sprig moves on, by name, with what each one should feel like (docs/motion.md). Pure
// numbers and math, no imports, so `scripts/motion.mts --check` (npm test) can measure each spring and fail when one
// no longer feels as it says: how far past its target it goes, and how long it takes to come to rest.
//
// A spring is chosen by what it does, never tuned on the spot: a screen that wants something new adds a token here,
// with its intent, and the check holds it to it.

export type Spring = { stiffness: number; damping: number; mass: number; energyThreshold?: number };
/** What a spring should feel like: overshoot as a share of the travel, and the time to rest within half a point in 100. */
export type Intent = { overshoot: number; settleMs: number; why: string };

const spring = (stiffness: number, damping: number, mass = 1): Spring => ({
  stiffness,
  damping,
  mass,
  energyThreshold: 2e-6,
});

/**
 * The springs. Each comes with its intent: `scripts/motion.mts --check` fails if the physics drifts more than a
 * point of overshoot or 15 % of settle time from it.
 */
export const SPRINGS = {
  /** Tiles arriving on the belt, a half unfolding, a word rolling: a little over and back, so it feels alive. */
  tile: spring(800, 38),
  /** Leaving: as quick as `tile`, critically damped, so nothing bounces back into view. */
  fold: spring(800, 57),
  /** A finger landing on something: it gives at once and doesn't wobble. */
  press: spring(3000, 110),
  /** Letting go: it springs back up, a hair past where it rests. */
  release: spring(700, 34),
  /** A figure rolling to its new value: crisp, a touch of give at the end. */
  digit: spring(700, 44),
  /** A choice's thumb sliding to the one picked. */
  thumb: spring(900, 52),
  /** Something sliding over the page (the menu), carried on from the finger's speed. */
  slide: spring(520, 44),
  /** The + sheet rising, and settling back when let go mid-drag. */
  sheet: spring(260, 26, 0.9),
  /** Today's parts settling in as it opens, and a note arriving. */
  arrive: spring(200, 22, 0.9),
  /** Today's greeting: the sun coming up or going down, the moon turning in. Slow, like the real thing, and once. */
  dawn: spring(38, 9.6, 0.9),
  /** A new row in Today so far growing into place, and the rows below making room. */
  row: spring(620, 42),
  /** Something carried easing after the finger, and gliding into its place when let go. */
  carry: spring(1800, 85),
  /** Sprout landing from a hop: squashed flat, it springs back up tall, over and back, like something soft and alive. */
  squash: spring(900, 26),
  /** Sprout's leaves and arms moving to a new mood (perked up, drooping, raised): springy, as leaves are. */
  leaf: spring(350, 18),
} as const satisfies Record<string, Spring>;

export type SpringName = keyof typeof SPRINGS;

export const INTENT: Record<SpringName, Intent> = {
  tile: {
    overshoot: 0.055,
    settleMs: 240,
    why: 'The belt and unfolds: the user chose about 6 % over and back, so it feels alive.',
  },
  fold: { overshoot: 0, settleMs: 270, why: 'Going away never comes back.' },
  press: { overshoot: 0, settleMs: 140, why: 'A press lands in the first frames and holds still.' },
  release: { overshoot: 0.069, settleMs: 250, why: 'Coming back up has a little life in it.' },
  digit: { overshoot: 0.008, settleMs: 260, why: 'Figures change often: quick, nearly no bounce.' },
  thumb: { overshoot: 0.003, settleMs: 165, why: 'Lands on the choice, no further.' },
  slide: { overshoot: 0, settleMs: 300, why: 'A big surface: no wobble, carried on from the finger.' },
  sheet: { overshoot: 0.005, settleMs: 385, why: 'A whole surface rising: firm, almost no bounce.' },
  arrive: { overshoot: 0.01, settleMs: 475, why: 'Opening Today: soft, once.' },
  dawn: { overshoot: 0.01, settleMs: 1090, why: "The greeting's sky: unhurried, a sun rising, once." },
  row: { overshoot: 0.006, settleMs: 265, why: 'A row arriving pushes the rest down without bouncing them.' },
  carry: { overshoot: 0, settleMs: 180, why: 'Close behind the finger, smoothing its jitter, never past it.' },
  squash: {
    overshoot: 0.218,
    settleMs: 388,
    why: 'A soft body landing: a clear wobble back to its shape, gone in half a second.',
  },
  leaf: {
    overshoot: 0.177,
    settleMs: 597,
    why: 'Leaves swing to a new pose and wave a little before they rest.',
  },
};

/** Durations, for what is a fade or a wait rather than a movement. */
export const MS = {
  /** A pressed thing's highlight fading back. */
  unpress: 220,
  /** A word or glyph crossfading where it can't roll. */
  fade: 160,
  /** How long a touch is held before the thing opens (ui skill §9). */
  hold: 450,
  /** The charts' tween. */
  chart: 600,
  /** How long something just added says so (its check, its row's wash) before it rests. */
  added: 1600,
  /** A just-added row's wash fading back to the page. */
  unmark: 500,
  /** Today's greeting at Midnight: its sky and words fade in where they are, slowly, as nothing travels then. */
  quiet: 600,
  /** Sprout breathing in (and as long out): slow, like someone at rest. Midnight and Reduce Motion stop it. */
  breath: 1600,
  /** Sprout's leaves swaying one way (and back): slower than its breath, so the two never line up. */
  sway: 2300,
  /** Sprout's eyes closing in a blink; they open in twice the time. */
  sproutBlink: 70,
  /** Sprout going up in a hop, slowing as it rises, and the same coming down, speeding up: a thrown ball's arc. */
  hop: 190,
  /** Sprout's hand going one way in a wave, or a foot tapping. */
  wave: 170,
  /** Sprout nodding off: its head sinking to one side, slowly, before it jerks back up. */
  nod: 1800,
  /** A sleeping Sprout's z drifting up from its head and fading. */
  snore: 2700,
} as const;

/** How far something pressed gives: big tiles barely, small buttons a little more. */
export const PRESS_SCALE = { tile: 0.97, button: 0.95 } as const;

/**
 * A spring from 0 to 1, stepped at 1 ms: the most it goes past 1, and when it is last more than `within` from 1
 * (half a point on a 100-point move, about what can be seen). Reanimated integrates the same equation.
 */
export function measure(s: Spring, { within = 0.005, velocity = 0 } = {}) {
  const dt = 1 / 1000;
  let x = 0;
  let v = velocity;
  let peak = 0;
  let settled = 0;
  for (let i = 1; i <= 4000; i++) {
    const a = (-s.stiffness * (x - 1) - s.damping * v) / s.mass;
    v += a * dt;
    x += v * dt;
    peak = Math.max(peak, x);
    if (Math.abs(x - 1) > within) settled = i;
  }
  return {
    overshoot: Math.max(0, peak - 1),
    settleMs: settled,
    ratio: s.damping / (2 * Math.sqrt(s.stiffness * s.mass)),
  };
}

/** The curve of a spring from 0 to 1 over `ms`, one value per `step` ms (the motion lab draws it). */
export function curve(s: Spring, ms = 700, step = 4) {
  const dt = 1 / 1000;
  let x = 0;
  let v = 0;
  const out: number[] = [0];
  for (let i = 1; i <= ms; i++) {
    const a = (-s.stiffness * (x - 1) - s.damping * v) / s.mass;
    v += a * dt;
    x += v * dt;
    if (i % step === 0) out.push(x);
  }
  return out;
}
