// Sprig's glyphs: one drawing for the app on both platforms, the Android widget, and (through
// scripts/glyphs.mts) the iPhone widget and Live Activity. Never emoji, never a system
// icon font, so iPhone and Android show the same thing.
//
// The drawing spec, which every glyph follows (the rules SF Symbols, Material Symbols and Lucide share):
// - Grid: 24 × 24, drawn to a 20-point live area: round shapes fill the 20 circle, boxy ones the
//   18 square, centered.
// - Weight: a glyph's ink fills the area like its neighbours'. A tall, narrow object is drawn at
//   least 12 wide (a bottle, a thermometer), or it reads lighter than a round one at the same size.
// - Line: one weight per size (strokeFor), round caps and joins on every line.
// - Solids: a part marked fill 'always' (a dot, play, pause) is filled and stroked in the same color,
//   so its corners round like a line's. A part marked 'state' fills only in the solid version, which
//   means "this is on": the selected place in the menu, say.
// - Corners: radius 2 on boxes 8 or wider, 1 on smaller parts; points round by the join.
// - Dots: one size, radius 1.5. Arrows: open heads, 3.5 along each arm.
// - Gaps: at least 2 between separate parts. Where one shape passes behind another, its line stops
//   2 short of the front one's.
// - View: flat and front-on, one object. Inner detail is a line marked `detail`, left out at SMALL
//   sizes and under so nothing clogs.
// - Color: one, the color of what the glyph stands for. A glyph that stands for two things (pee and
//   poop) marks the second one's parts `second`, drawn in the second thing's color.
// - Size: set by how the glyph sits beside its text, never typed in points (GlyphRole in theme.tsx):
//   inline in a line of text, 1 × the text; leading a row or beside a title, 1.35 ×; alone in a
//   button, 1.5 ×. Both grow with the phone's text size.
// After changing anything here, run `node scripts/glyphs.mts` to regenerate the native assets.

/** Sizes at or under this are drawn small: a heavier line and no inner detail. */
export const SMALL = 14;

/**
 * The line width, in grid units, for a glyph drawn at `size` points: heavier when small and
 * lighter when large, so the line looks the same weight at every size. Light lines on a dark
 * ground read heavier, so dark mode draws them a little thinner.
 */
export function strokeFor(size: number, dark = false): number {
  const w = size <= SMALL ? 2.25 : size >= 28 ? 1.75 : 2;
  return dark ? w - 0.15 : w;
}

export type GlyphPart = { d: string; fill?: 'always' | 'state'; detail?: true; second?: true };

export const GLYPH_PATHS = {
  pee: [
    {
      d: 'M12 3c-.85 1.04-6.63 7.01-6.63 11.37a6.63 6.63 0 0 0 13.26 0c0-4.36-5.78-10.33-6.63-11.37Z',
      fill: 'state',
    },
  ],
  poop: [
    {
      d: 'M6.35 19.53h11.29a2.35 2.35 0 0 0 0-4.71h-1.41a2.12 2.12 0 0 0 0-4.24h-1.88C14.35 7.29 12.94 5.41 11.06 4.47c.56 1.69-1.41 3.39-1.41 6.12h-1.88a2.12 2.12 0 0 0 0 4.24H6.35a2.35 2.35 0 0 0 0 4.71Z',
      fill: 'state',
    },
  ],
  // A diaper with both: the drop behind, the poop in front. Two colors, pee's and poop's.
  peeAndPoop: [
    {
      d: 'M10.11 5.73C9.18 4.52 8.3 3.53 8 3C7.29 4.28 3.25 8.1 3.25 11.5A4.75 4.75 0 0 0 5.52 15.55',
    },
    {
      d: 'M11.63 21H18.38a2.63 2.63 0 0 0 0-5.25H17.38a2.38 2.38 0 0 0 0-4.75H16.95C16.95 8.03 16 6.35 14.35 5.5c.5 1.52-1.1 3.05-1.1 5.5H12.88a2.38 2.38 0 0 0 0 4.75H11.63a2.63 2.63 0 0 0 0 5.25Z',
      second: true,
    },
  ],
  diaper: [
    { d: 'M5 5.75h14a2 2 0 0 1 2 2v1.5a9 9 0 0 1-18 0V7.75a2 2 0 0 1 2-2Z', fill: 'state' },
    { d: 'M3 10.25h3.5M21 10.25h-3.5' },
  ],
  // Any feed, nursing or bottle (a bib): what the Feed section and feed counts show.
  feed: [
    {
      d: 'M7.5 4A4.5 4.5 0 0 0 16.5 4L18.5 4.7C20.2 5.3 21 6.9 21 8.7V12A9 8 0 0 1 3 12V8.7C3 6.9 3.8 5.3 5.5 4.7Z',
      fill: 'state',
    },
  ],
  // Breastfeeding: a breast in side profile, facing right. The chest, a full slope to the nipple (the
  // soft point), the round curve beneath, which tucks back past the fold, and a short line of torso
  // below it, so it reads as part of a body. One color; which side is in the words and the side
  // colors around it.
  nursing: [
    {
      d: 'M7.4 2.5C7.55 5.4 9.25 7.3 11.95 8.9C14.55 10.4 17.35 11.9 18 14.4C17.6 17.6 15.05 19.1 12.05 19.1C10.25 19.1 8.35 18.8 6.75 17.7',
    },
    { d: 'M11.05 19.1C10.2 19.85 9.85 20.75 9.85 21.85' },
  ],
  // A baby bottle: a rounded teat, the collar, and a body pinched at the waist, so it never reads as the trash can.
  bottle: [
    { d: 'M9.75 6.25C9.75 4 10.75 2.75 12 2.75S14.25 4 14.25 6.25', fill: 'state' },
    {
      d: 'M6.75 7.25a1 1 0 0 1 1-1h8.5a1 1 0 0 1 1 1v1.25a1 1 0 0 1-1 1h-8.5a1 1 0 0 1-1-1Z',
      fill: 'state',
    },
    {
      d: 'M7.75 9.5h8.5v2.25c0 1-1 1.5-1 2.5s1 1.5 1 2.5v1.5a2.75 2.75 0 0 1-2.75 2.75h-3a2.75 2.75 0 0 1-2.75-2.75v-1.5c0-1 1-1.5 1-2.5s-1-1.5-1-2.5Z',
      fill: 'state',
    },
  ],
  pump: [
    {
      d: 'M4.3 3.13 11.61 6v1.57L4.3 10.43c-.83-1.04-1.3-2.3-1.3-3.65S3.47 4.17 4.3 3.13Z',
      fill: 'state',
    },
    {
      d: 'M11.61 4.7h7.83a1.57 1.57 0 0 1 1.57 1.57v1.04a1.57 1.57 0 0 1-1.57 1.57H11.61Z',
      fill: 'state',
    },
    { d: 'M13.7 8.87h5.22v9.39a2.61 2.61 0 0 1-5.22 0Z', fill: 'state' },
    { d: 'M13.7 13.04h2.09', detail: true },
  ],
  // The freezer stash (bags of pumped milk): a snowflake, three lines and a chevron on each arm.
  freezer: [
    { d: 'M12 3L12 21M4.21 7.5L19.79 16.5M4.21 16.5L19.79 7.5' },
    {
      d: 'M10.23 4.23L12 6L13.77 4.23M4.39 9.65L6.8 9L6.16 6.59M6.16 17.41L6.8 15L4.39 14.35M13.77 19.77L12 18L10.23 19.77M19.61 14.35L17.2 15L17.84 17.41M17.84 6.59L17.2 9L19.61 9.65',
      detail: true,
    },
  ],
  medicine: [
    {
      d: 'M4.25 13.75 13.75 4.25a4.24 4.24 0 0 1 6 6L10.25 19.75a4.24 4.24 0 0 1-6-6Z',
      fill: 'state',
    },
    { d: 'M9 9l6 6' },
  ],
  temperature: [
    { d: 'M9.75 11.53V5.25a2.25 2.25 0 0 1 4.5 0v6.28a5 5 0 1 1-4.5 0Z', fill: 'state' },
    { d: 'M12 8v5.5', detail: true },
    { d: 'M12 14.1a1.9 1.9 0 1 1 0 3.8 1.9 1.9 0 0 1 0-3.8Z', fill: 'always' },
  ],
  growth: [
    {
      d: 'M8.5 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z',
      fill: 'state',
    },
    { d: 'M6.5 7.25H9.5M6.5 12H11.5M6.5 16.75H9.5' },
  ],
  tummyTime: [
    { d: 'M7.24 3.53a3.18 3.18 0 1 1 0 6.35 3.18 3.18 0 0 1 0-6.35Z', fill: 'state' },
    {
      d: 'M10.73 10.94c3.49 .32 6.99 1.8 9.32 3.81 1.06 .95 .53 2.54-.95 2.54H9.25c-1.69 0-2.54-1.48-2.12-2.96 .42-1.69 1.69-3.49 3.6-3.39Z',
      fill: 'state',
    },
    { d: 'M3 20.47h18' },
  ],
  bath: [
    { d: 'M3 11.25h18v1.5a5.5 5.5 0 0 1-5.5 5.5h-7A5.5 5.5 0 0 1 3 12.75Z', fill: 'state' },
    { d: 'M7 18.25l-1 2.5M17 18.25l1 2.5' },
    { d: 'M6.5 11.25V5.75a2.5 2.5 0 0 1 5 0' },
  ],
  // Solid food: a bowl with a spoon standing in it.
  solids: [{ d: 'M3 11.5h18a9 7.5 0 0 1-18 0Z', fill: 'state' }, { d: 'M12.5 9.5l5.5-5.5' }],
  // On the potty: a toilet from the side, the tank behind, the bowl and its pedestal, as on a restroom sign. (A potty
  // chair's tall back read as a bath's tap.)
  potty: [
    { d: 'M4 11.5h16a6 6 0 0 1-6 6H6.5A2.5 2.5 0 0 1 4 15Z', fill: 'state' },
    { d: 'M5 3h4a1 1 0 0 1 1 1v7.5H4V4a1 1 0 0 1 1-1Z', fill: 'state' },
    { d: 'M8.5 17.5 7.75 21h7.5l-.75-3.5' },
  ],
  // An accident while potty training: a wet floor sign with a drop on it. Not a drop alone, which would read as
  // Pee beside it. Ink, like the potty: it's an act, and the pee or poop it was gets its own color.
  accident: [
    {
      d: 'M10.5 3.5h3a1.5 1.5 0 0 1 1.45 1.1L19.2 18.1a1.5 1.5 0 0 1-1.45 1.9H6.25a1.5 1.5 0 0 1-1.45-1.9L9.05 4.6A1.5 1.5 0 0 1 10.5 3.5Z',
      fill: 'state',
    },
    { d: 'M12 9c-.5.6-2.5 2.9-2.5 4.5a2.5 2.5 0 0 0 5 0c0-1.6-2-3.9-2.5-4.5Z' },
  ],
  // A reminder: a bell and its clapper.
  bell: [
    { d: 'M6 16v-5a6 6 0 0 1 12 0v5l1.5 1.5h-15Z', fill: 'state' },
    { d: 'M10.25 19.75a1.75 1.75 0 0 0 3.5 0' },
    { d: 'M12 2.75V5' },
  ],
  // Something to ask the doctor: a speech bubble with a question mark.
  question: [
    {
      d: 'M12 3c5 0 9 3.58 9 8s-4 8-9 8c-1.13 0-2.2-.18-3.2-.5L4 20.5l1.15-4.1C3.8 15 3 13.1 3 11c0-4.42 4-8 9-8Z',
      fill: 'state',
    },
    { d: 'M9.9 8.6a2.1 2.1 0 0 1 4.2 0c0 1.4-2.1 1.5-2.1 2.9', detail: true },
    { d: 'M12 13.55a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Z', fill: 'always', detail: true },
  ],
  // The doctor (the Doctor page, in the menu): a stethoscope, its earpieces up and its chest piece on the right.
  doctor: [
    { d: 'M4.5 3.5v5a5 5 0 0 0 10 0v-5M3.5 3.5h2M13.5 3.5h2' },
    { d: 'M9.5 13.5v2.5a4.25 4.25 0 0 0 8.5 0v-.75' },
    { d: 'M18 10.75a2.25 2.25 0 1 1 0 4.5 2.25 2.25 0 0 1 0-4.5Z', fill: 'state' },
  ],
  // A phone handset, earpiece up left (Lucide's phone, ISC, scaled to the 18 square): calling the pediatrician.
  phone: [
    {
      d: 'M21 16.43v2.7a1.8 1.8 0 0 1-1.96 1.8 17.81 17.81 0 0 1-7.77-2.76 17.55 17.55 0 0 1-5.4-5.4 17.81 17.81 0 0 1-2.76-7.8A1.8 1.8 0 0 1 4.9 3h2.7a1.8 1.8 0 0 1 1.8 1.55 11.56 11.56 0 0 0 .63 2.53 1.8 1.8 0 0 1-.41 1.9L8.48 10.12a14.4 14.4 0 0 0 5.4 5.4l1.14-1.14a1.8 1.8 0 0 1 1.9-.41 11.56 11.56 0 0 0 2.53.63A1.8 1.8 0 0 1 21 16.43Z',
      fill: 'state',
    },
  ],
  // A map pin with a hole (Lucide's map-pin, ISC): an address, and directions to it.
  pin: [
    {
      d: 'M20 10c0 4.99-5.54 10.19-7.4 11.8a1 1 0 0 1-1.2 0C9.54 20.19 4 14.99 4 10a8 8 0 0 1 16 0Z',
      fill: 'state',
    },
    { d: 'M12 7a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z' },
  ],
  // A globe (Lucide's globe, ISC, at the 18 circle): a website.
  globe: [{ d: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Z' }, { d: 'M12 3a13 13 0 0 0 0 18 13 13 0 0 0 0-18M3 12h18' }],
  // A vaccine: a syringe on the diagonal, its plunger up and to the right.
  vaccine: [
    {
      d: 'M11.82 6.52L6.52 11.82A2 2 0 0 0 6.52 14.65L9.35 17.48A2 2 0 0 0 12.18 17.48L17.48 12.18Z',
      fill: 'state',
    },
    { d: 'M10.76 5.46L18.54 13.24M14.65 9.35L17.48 6.52M15.71 4.75L19.25 8.29' },
    { d: 'M7.93 16.07L4.75 19.25' },
    { d: 'M15.36 14.3L12.88 11.82M12.88 16.77L10.41 14.3', detail: true },
  ],
  // A symptom (spit-up, a cough, a rash, teething): a face under the weather, frowning (after Lucide's frown, ISC).
  symptom: [
    { d: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Z', fill: 'state' },
    { d: 'M8.5 16.5a4.5 4.5 0 0 1 7 0' },
    { d: 'M9 8.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Z', fill: 'always' },
    { d: 'M15 8.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Z', fill: 'always' },
  ],
  // Something else the parent named: a tag with its hole (Lucide's tag, ISC, at the 18 square).
  other: [
    {
      d: 'M12.53 3.33A2 2 0 0 0 11.25 3H4.8a1.8 1.8 0 0 0-1.8 1.8v6.45a1.8 1.8 0 0 0 .53 1.27l7.83 7.83a2.18 2.18 0 0 0 3.08 0l5.92-5.92a2.18 2.18 0 0 0 0-3.08Z',
      fill: 'state',
    },
    { d: 'M7.95 6.45a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Z', fill: 'always' },
  ],
  // A report to hand over: a page with a folded corner and lines of text.
  report: [
    { d: 'M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z', fill: 'state' },
    { d: 'M14 3v5h5' },
    { d: 'M8.5 12.5h7M8.5 16h5', detail: true },
  ],
  nap: [{ d: 'M3 13.13h5.63l-5.63 6.75h5.63M13.13 4.13h7.88l-7.88 9.56h7.88' }],
  sleep: [{ d: 'M21 14.14A8.79 8.79 0 0 1 9.86 3a9.15 9.15 0 1 0 11.14 11.14Z', fill: 'state' }],
  play: [{ d: 'M5.71 4v16l12.57-8Z', fill: 'always' }],
  pause: [
    {
      d: 'M8 4.5h1.5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1ZM14.5 4.5H16a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-1.5a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1Z',
      fill: 'always',
    },
  ],
  check: [{ d: 'M3.5 12.5l6 6L20.5 5.5' }],
  done: [{ d: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Z', fill: 'state' }, { d: 'M8 12.25l2.75 2.75L16 9.5' }],
  plus: [{ d: 'M12 5v14M5 12h14' }],
  minus: [{ d: 'M5 12h14' }],
  close: [{ d: 'M6 6l12 12M18 6 6 18' }],
  edit: [
    { d: 'M16.69 3.74a2.52 2.52 0 0 1 3.57 3.57L7.76 19.81l-4.76 1.19 1.19-4.76Z' },
    { d: 'M14.31 6.12l3.57 3.57' },
  ],
  trash: [
    {
      d: 'M4.69 6.74h14.63M9.26 6.74v-1.83a.91 .91 0 0 1 .91-.91h3.66a.91 .91 0 0 1 .91 .91v1.83',
    },
    {
      d: 'M6.51 6.74l.82 11.52a1.83 1.83 0 0 0 1.83 1.74h5.67a1.83 1.83 0 0 0 1.83-1.74L17.49 6.74',
    },
    { d: 'M10.17 10.4v5.49M13.83 10.4v5.49', detail: true },
  ],
  more: [
    {
      d: 'M5.41 10.59a1.41 1.41 0 1 1 0 2.82 1.41 1.41 0 0 1 0-2.82ZM12 10.59a1.41 1.41 0 1 1 0 2.82 1.41 1.41 0 0 1 0-2.82ZM18.59 10.59a1.41 1.41 0 1 1 0 2.82 1.41 1.41 0 0 1 0-2.82Z',
      fill: 'always',
    },
  ],
  chevron: [{ d: 'M8.75 5.5 15.25 12l-6.5 6.5' }],
  back: [{ d: 'M15.25 5.5 8.75 12l6.5 6.5' }],
  previous: [{ d: 'M15.25 5.5 8.75 12l6.5 6.5' }],
  share: [
    { d: 'M8 9.5H7a2 2 0 0 0-2 2V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7.5a2 2 0 0 0-2-2h-1' },
    { d: 'M12 3v11M8.5 6.5 12 3l3.5 3.5' },
  ],
  import: [
    { d: 'M12 3v11.65M8.29 10.94 12 14.65l3.71-3.71' },
    { d: 'M3.53 15.18V18.88a2.12 2.12 0 0 0 2.12 2.12h12.71a2.12 2.12 0 0 0 2.12-2.12v-3.71' },
  ],
  sync: [
    { d: 'M3.89 12a8.11 8.11 0 0 1 14.33-5.21M20.11 12a8.11 8.11 0 0 1-14.33 5.21' },
    { d: 'M18.22 3v3.79h-3.79M5.78 21v-3.79h3.79' },
  ],
  switchSides: [
    {
      d: 'M3 7.5h17.44M16.5 3.56 20.44 7.5 16.5 11.44M21 16.5H3.56M7.5 12.56 3.56 16.5 7.5 20.44',
    },
  ],
  gap: [
    {
      d: 'M3 4.59v14.82M21 4.59v14.82M6.71 12h10.59M10.41 8.29 6.71 12l3.71 3.71M13.59 8.29 17.29 12l-3.71 3.71',
    },
  ],
  clock: [{ d: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Z', fill: 'state' }, { d: 'M12 7v5l3.5 2' }],
  hourglass: [
    {
      d: 'M6 3h12M6 21h12M7.5 3c0 4.5 4.5 5.5 4.5 9s-4.5 4.5-4.5 9M16.5 3c0 4.5-4.5 5.5-4.5 9s4.5 4.5 4.5 9',
    },
    { d: 'M10 19h4l-2-2Z', fill: 'always' },
  ],
  rhythm: [
    {
      d: 'M3.5 6.33h6.61M13.89 6.33h6.61M3.5 12h3.31M10.11 12h10.39M3.5 17.67h8.5M15.78 17.67h4.72',
    },
  ],
  repeat: [
    {
      d: 'M4 11.5V10a3 3 0 0 1 3-3h13M16.5 3.5 20 7l-3.5 3.5M20 12.5V14a3 3 0 0 1-3 3H4M7.5 20.5 4 17l3.5-3.5',
    },
  ],
  number: [{ d: 'M10.35 4 8.94 20M15.53 4 14.12 20M5.18 9.18h14.12M4.71 14.82h14.12' }],
  list: [
    { d: 'M9.82 6.67H20M9.82 12H20M9.82 17.33H20' },
    {
      d: 'M5.45 5.21a1.45 1.45 0 1 1 0 2.91 1.45 1.45 0 0 1 0-2.91ZM5.45 10.55a1.45 1.45 0 1 1 0 2.91 1.45 1.45 0 0 1 0-2.91ZM5.45 15.88a1.45 1.45 0 1 1 0 2.91 1.45 1.45 0 0 1 0-2.91Z',
      fill: 'always',
    },
  ],
  warning: [
    {
      d: 'M10.34 4.8 3.26 17.28a1.92 1.92 0 0 0 1.66 2.88h14.16a1.92 1.92 0 0 0 1.66-2.88L13.66 4.8a1.92 1.92 0 0 0-3.32 0Z',
      fill: 'state',
    },
    { d: 'M12 9.12v3.36' },
    { d: 'M12 14.88a1.44 1.44 0 1 1 0 2.88 1.44 1.44 0 0 1 0-2.88Z', fill: 'always' },
  ],
  today: [
    { d: 'M12 8.21a3.79 3.79 0 1 1 0 7.58 3.79 3.79 0 0 1 0-7.58Z', fill: 'state' },
    {
      d: 'M12 3v1.89M12 19.11v1.89M3 12h1.89M19.11 12h1.89M5.65 5.65l1.33 1.33M17.02 17.02l1.33 1.33M5.65 18.35l1.33-1.33M17.02 6.98l1.33-1.33',
    },
  ],
  calendar: [
    { d: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z' },
    { d: 'M8 3v4M16 3v4M3 10.5h18' },
    { d: 'M8 15.5h.01', fill: 'always', detail: true },
  ],
  history: [
    { d: 'M3.17 13.76A8.97 8.97 0 1 0 5.69 5.63L3.05 8.26M3.05 3v5.26h5.26' },
    { d: 'M12.02 7.78V11.97l2.99 1.79' },
  ],
  insights: [{ d: 'M4 18.5h16' }, { d: 'M7 14.5v-4M12 14.5v-9M17 14.5V8' }],
  menu: [{ d: 'M4 7h16M4 12h16M4 17h16' }],
  gear: [
    {
      d: 'M10.5 3L13.5 3L13.69 5.2L15.61 6L17.31 4.57L19.43 6.69L18 8.39L18.8 10.31L21 10.5L21 13.5L18.8 13.69L18 15.61L19.43 17.31L17.31 19.43L15.61 18L13.69 18.8L13.5 21L10.5 21L10.31 18.8L8.39 18L6.69 19.43L4.57 17.31L6 15.61L5.2 13.69L3 13.5L3 10.5L5.2 10.31L6 8.39L4.57 6.69L6.69 4.57L8.39 6L10.31 5.2Z',
    },
    { d: 'M12 9.08a2.92 2.92 0 1 1 0 5.84 2.92 2.92 0 0 1 0-5.84Z', fill: 'state' },
  ],
  settings: [
    { d: 'M4 7h8M16.5 7H20M4 17h3.5M12 17h8' },
    {
      d: 'M14.25 4.75a2.25 2.25 0 1 1 0 4.5 2.25 2.25 0 0 1 0-4.5ZM9.75 14.75a2.25 2.25 0 1 1 0 4.5 2.25 2.25 0 0 1 0-4.5Z',
      fill: 'state',
    },
  ],
  // Today's greeting in the morning (features/today/Sky.tsx): the top half of the sun on the horizon, three rays over
  // it, and a shorter line of ground under it. The evening's sunset is the same drawing, the sun sinking.
  sunrise: [
    { d: 'M7 15a5 5 0 0 1 10 0' },
    { d: 'M2.5 15h19M7 18.5h10' },
    { d: 'M12 5.5v2M5.28 8.28l1.42 1.42M18.72 8.28l-1.42 1.42' },
  ],
  // Settings › Display › Appearance. System is a half-filled circle (light and dark both); Dark is a moon facing
  // the other way from sleep's, so the two don't read as one; Midnight is that moon with a star in its hollow.
  appearanceSystem: [{ d: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Z' }, { d: 'M12 3a9 9 0 0 0 0 18Z', fill: 'always' }],
  appearanceLight: [
    { d: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z', fill: 'state' },
    {
      d: 'M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.28 5.28l1.42 1.42M17.3 17.3l1.42 1.42M5.28 18.72l1.42-1.42M17.3 6.7l1.42-1.42',
    },
  ],
  appearanceDark: [{ d: 'M3 14.14A8.79 8.79 0 0 0 14.14 3a9.15 9.15 0 1 1-11.14 11.14Z', fill: 'state' }],
  appearanceMidnight: [
    { d: 'M5.7 15.17A7.47 7.47 0 0 0 15.17 5.7a7.78 7.78 0 1 1-9.47 9.47Z', fill: 'state' },
    { d: 'M6 3v5.5M3.25 5.75h5.5' },
  ],
} satisfies Record<string, GlyphPart[]>;

export type Glyph = keyof typeof GLYPH_PATHS;

export const GLYPH_NAMES = Object.keys(GLYPH_PATHS) as Glyph[];

/** A glyph's parts as drawn at `size`: inner detail left out when small. */
export const glyphParts = (name: Glyph, size: number): GlyphPart[] =>
  (GLYPH_PATHS[name] as GlyphPart[]).filter((p) => !(p.detail && size <= SMALL));

/**
 * A glyph as a standalone SVG document, for widgets and native assets. `second` colors the parts
 * marked `second` (the first color otherwise); `only` draws just the first or second color's parts,
 * for a one-color template image.
 */
export function glyphSvg(
  name: Glyph,
  color: string,
  opts: {
    size?: number;
    filled?: boolean;
    dark?: boolean;
    second?: string;
    only?: 'first' | 'second';
  } = {},
): string {
  const size = opts.size ?? 24;
  const w = strokeFor(size, opts.dark);
  const parts = glyphParts(name, size)
    .filter((p) => !opts.only || (opts.only === 'second') === !!p.second)
    .map((p) => {
      const ink = p.second ? (opts.second ?? color) : color;
      const fill = p.fill === 'always' || (p.fill === 'state' && opts.filled) ? ink : 'none';
      return `<path d="${p.d}" fill="${fill}" stroke="${ink}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
    });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24">${parts.join('')}</svg>`;
}

/** Whether a glyph has parts in a second color. */
export const hasSecond = (name: Glyph) => (GLYPH_PATHS[name] as GlyphPart[]).some((p) => p.second);
