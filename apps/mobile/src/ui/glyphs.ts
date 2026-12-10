// Sprig's glyphs: one drawing for the app on both platforms, the Android widget, and (through
// scripts/glyphs.mts) the iPhone widget and Live Activity. Never emoji, never a system
// icon font, so iPhone and Android show the same thing.
//
// Each glyph is drawn on a 24 × 24 grid (live area 20 × 20) as round-capped lines, STROKE wide.
// A part marked fill 'always' is a solid detail (a dot, the play triangle). A part marked 'state'
// fills in only in the solid version, which means "this is on": a selected tab, say.
// After changing anything here, run `node scripts/glyphs.mts` to regenerate the native assets.

export const STROKE = 1.75;

export type GlyphPart = { d: string; fill?: 'always' | 'state' };

export const GLYPH_PATHS = {
  pee: [
    { d: 'M12 3.5S6 10.2 6 14.5a6 6 0 0 0 12 0C18 10.2 12 3.5 12 3.5Z', fill: 'state' },
  ],
  poop: [
    { d: 'M12 7c3.7 0 6.5 2.5 6.5 5.7S15.7 18 12 18s-6.5-2.1-6.5-5.3S8.3 7 12 7Z', fill: 'state' },
  ],
  diaper: [
    { d: 'M8.5 5S4.5 9.6 4.5 12.8a4 4 0 0 0 8 0C12.5 9.6 8.5 5 8.5 5Z', fill: 'state' },
    { d: 'M17 11.2c2.2 0 3.8 1.4 3.8 3.3s-1.6 3.1-3.8 3.1-3.8-1.2-3.8-3.1 1.6-3.3 3.8-3.3Z', fill: 'state' },
  ],
  feed: [
    { d: 'M12 7.6C11 5.6 8.8 5 7.2 5C4.8 5 3.5 6.9 3.5 9.2C3.5 13.6 8.6 17 12 19.5Z', fill: 'state' },
    { d: 'M12 7.6C13 5.6 15.2 5 16.8 5C19.2 5 20.5 6.9 20.5 9.2C20.5 13.6 15.4 17 12 19.5Z', fill: 'state' },
  ],
  bottle: [
    { d: 'M10 6.5V5.2C10 3.7 10.9 2.5 12 2.5s2 1.2 2 2.7v1.3', fill: 'state' },
    { d: 'M7.5 7.7c0-.7.5-1.2 1.2-1.2h6.6c.7 0 1.2.5 1.2 1.2v.6c0 .7-.5 1.2-1.2 1.2H8.7c-.7 0-1.2-.5-1.2-1.2Z', fill: 'state' },
    { d: 'M8.6 9.5h6.8c.5 1.3.5 2.7-.2 4 .7 1.6.8 3.3.8 5.2a2.3 2.3 0 0 1-2.3 2.3h-3.4a2.3 2.3 0 0 1-2.3-2.3c0-1.9.1-3.6.8-5.2-.7-1.3-.7-2.7-.2-4Z', fill: 'state' },
    { d: 'M10 16.3h2M10 18.6h1.4' },
  ],
  pump: [
    { d: 'M4 3c1 0 1.8 2.2 1.8 5S5 13 4 13 2.2 10.8 2.2 8 3 3 4 3Z', fill: 'state' },
    { d: 'M4 3l7.5 4.1M4 13l7.5-4.1M11.5 7.1v1.8' },
    { d: 'M11.5 8h2.3a1.4 1.4 0 0 1 1.4 1.4V10' },
    { d: 'M11.5 11c0-.6.4-1 1-1h5.5c.6 0 1 .4 1 1v.5c0 .6-.4 1-1 1h-5.5c-.6 0-1-.4-1-1Z', fill: 'state' },
    { d: 'M12.3 12.5h5.9V19a2 2 0 0 1-2 2h-1.9a2 2 0 0 1-2-2Z', fill: 'state' },
    { d: 'M15.25 14.7s-1.2 1.4-1.2 2.3a1.2 1.2 0 0 0 2.4 0c0-.9-1.2-2.3-1.2-2.3Z', fill: 'always' },
  ],
  medicine: [
    { d: 'M10 3h4v5h-4z', fill: 'state' },
    { d: 'M8 8h8' },
    { d: 'M10.5 8v9.5l1.5 3.5 1.5-3.5V8' },
  ],
  temperature: [
    { d: 'M10 14.2V5.5a2 2 0 0 1 4 0v8.7a4 4 0 1 1-4 0Z', fill: 'state' },
    { d: 'M12 9.5V16' },
    { d: 'M12 15.4a1.9 1.9 0 1 1 0 3.8 1.9 1.9 0 0 1 0-3.8Z', fill: 'always' },
  ],
  growth: [
    { d: 'M8 3h8v18H8z', fill: 'state' },
    { d: 'M8 7h3M8 11h4.5M8 15h3M8 19h1' },
  ],
  tummyTime: [
    { d: 'M7.6 5a3.1 3.1 0 1 1 0 6.2 3.1 3.1 0 0 1 0-6.2Z', fill: 'state' },
    { d: 'M10.8 11.9c3.3.3 6.6 1.7 8.8 3.6 1 .9.5 2.5-.9 2.5H9.4c-1.6 0-2.4-1.4-2-2.8.4-1.6 1.6-3.4 3.4-3.3Z', fill: 'state' },
    { d: 'M3.5 20.5h17' },
  ],
  bath: [
    { d: 'M3.5 11.5h17v1.5a5.5 5.5 0 0 1-5.5 5.5H9A5.5 5.5 0 0 1 3.5 13Z', fill: 'state' },
    { d: 'M7 18.5 6 21M17 18.5l1 2.5' },
    { d: 'M9 5.5a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2ZM13.5 3.5a1 1 0 1 1 0 2 1 1 0 0 1 0-2ZM14.5 7a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6Z' },
  ],
  nap: [
    { d: 'M4 13h4.5L4 18.5h4.5M10.5 7.5h5l-5 6h5M17.5 3.5h3l-3 3.5h3' },
  ],
  sleep: [
    { d: 'M19 14.5A7.5 7.5 0 0 1 9.5 5a7.8 7.8 0 1 0 9.5 9.5Z', fill: 'state' },
  ],
  play: [
    { d: 'M8 5.2v13.6a.8.8 0 0 0 1.2.7l10.6-6.8a.8.8 0 0 0 0-1.4L9.2 4.5a.8.8 0 0 0-1.2.7Z', fill: 'always' },
  ],
  pause: [
    { d: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z', fill: 'always' },
  ],
  check: [
    { d: 'M5 12.5 9.5 17 19 7.5' },
  ],
  done: [
    { d: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Z', fill: 'state' },
    { d: 'M8 12.3l2.8 2.8L16 9.5' },
  ],
  plus: [
    { d: 'M12 5v14M5 12h14' },
  ],
  close: [
    { d: 'M6.5 6.5l11 11M17.5 6.5l-11 11' },
  ],
  edit: [
    { d: 'M4.5 19.5l1-4.2L15.8 5a2.1 2.1 0 0 1 3 3L8.7 18.5Z' },
    { d: 'M13.8 7l3 3' },
  ],
  trash: [
    { d: 'M4.5 6.5h15M9.5 6.5V4h5v2.5' },
    { d: 'M6.5 6.5l1 13.5h9l1-13.5' },
    { d: 'M10 10.5v6M14 10.5v6' },
  ],
  more: [
    { d: 'M6 10.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3ZM12 10.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3ZM18 10.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Z', fill: 'always' },
  ],
  chevron: [
    { d: 'M9.5 5.5 16 12l-6.5 6.5' },
  ],
  back: [
    { d: 'M14.5 5.5 8 12l6.5 6.5' },
  ],
  previous: [
    { d: 'M14.5 5.5 8 12l6.5 6.5' },
  ],
  share: [
    { d: 'M8.5 9.5H6.5V20h11V9.5h-2M12 3.5v11M8.5 7 12 3.5 15.5 7' },
  ],
  import: [
    { d: 'M12 3.5v11M8.5 11l3.5 3.5 3.5-3.5M5 14.5V20h14v-5.5' },
  ],
  sync: [
    { d: 'M19 12a7 7 0 0 1-12.4 4.5M5 12a7 7 0 0 1 12.4-4.5M17.8 3.5v4.2h-4.2M6.2 20.5v-4.2h4.2' },
  ],
  switchSides: [
    { d: 'M4 8.5h15M15.5 5 19 8.5 15.5 12M20 15.5H5M8.5 12 5 15.5 8.5 19' },
  ],
  gap: [
    { d: 'M4 5v14M20 5v14M7.5 12h9M10 9.5 7.5 12l2.5 2.5M14 9.5l2.5 2.5-2.5 2.5' },
  ],
  clock: [
    { d: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17Z' },
    { d: 'M12 7.5V12l3 2' },
  ],
  hourglass: [
    { d: 'M6.5 3.5h11M6.5 20.5h11M8 3.5c0 4.2 4 5.3 4 8.5s-4 4.3-4 8.5M16 3.5c0 4.2-4 5.3-4 8.5s4 4.3 4 8.5' },
    { d: 'M9.5 19.5h5L12 17Z', fill: 'always' },
  ],
  rhythm: [
    { d: 'M4.6 13.5A7.5 7.5 0 1 0 6.7 6.7L4.5 8.9M4.5 4.5v4.4h4.4' },
    { d: 'M12 8.5V12l2.5 1.5' },
  ],
  repeat: [
    { d: 'M4.5 11V9.5A2.5 2.5 0 0 1 7 7h12.5M16.5 4l3 3-3 3M19.5 13v1.5a2.5 2.5 0 0 1-2.5 2.5H4.5M7.5 20l-3-3 3-3' },
  ],
  number: [
    { d: 'M10 4 8.5 20M15.5 4 14 20M5 9h14.5M4.5 15H19' },
  ],
  list: [
    { d: 'M9 6.5h11M9 12h11M9 17.5h11' },
    { d: 'M4.8 5.3a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4ZM4.8 10.8a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4ZM4.8 16.3a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Z', fill: 'always' },
  ],
  warning: [
    { d: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17Z', fill: 'state' },
    { d: 'M12 7.5v5.5' },
    { d: 'M12 15.4a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2Z', fill: 'always' },
  ],
  today: [
    { d: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z', fill: 'state' },
    { d: 'M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5 6.9 6.9M17.1 17.1l1.4 1.4M5.5 18.5l1.4-1.4M17.1 6.9l1.4-1.4' },
  ],
  history: [
    { d: 'M6 4v16' },
    { d: 'M6 4.2a1.9 1.9 0 1 1 0 3.8 1.9 1.9 0 0 1 0-3.8ZM6 10.1a1.9 1.9 0 1 1 0 3.8 1.9 1.9 0 0 1 0-3.8ZM6 16a1.9 1.9 0 1 1 0 3.8 1.9 1.9 0 0 1 0-3.8Z', fill: 'state' },
    { d: 'M11 6h9M11 12h6M11 18h8' },
  ],
  insights: [
    { d: 'M4 20.5h16' },
    { d: 'M5.75 11h2.5v6.5h-2.5zM10.75 6h2.5v11.5h-2.5zM15.75 9h2.5v8.5h-2.5z', fill: 'state' },
  ],
  menu: [
    { d: 'M4 9h16M4 15h10' },
  ],
  gear: [
    { d: 'M10.59 3.52L13.41 3.52L13.59 5.59L15.4 6.35L17 5L19 7L17.65 8.6L18.41 10.41L20.48 10.59L20.48 13.41L18.41 13.59L17.65 15.4L19 17L17 19L15.4 17.65L13.59 18.41L13.41 20.48L10.59 20.48L10.41 18.41L8.6 17.65L7 19L5 17L6.35 15.4L5.59 13.59L3.52 13.41L3.52 10.59L5.59 10.41L6.35 8.6L5 7L7 5L8.6 6.35L10.41 5.59Z' },
    { d: 'M12 9.25a2.75 2.75 0 1 1 0 5.5 2.75 2.75 0 0 1 0-5.5Z', fill: 'state' },
  ],
  settings: [
    { d: 'M4 7h8M16.5 7H20M4 17h3.5M12 17h8' },
    { d: 'M14.2 4.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4ZM9.8 14.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4Z', fill: 'state' },
  ],
} satisfies Record<string, GlyphPart[]>;

export type Glyph = keyof typeof GLYPH_PATHS;
export const GLYPH_NAMES = Object.keys(GLYPH_PATHS) as Glyph[];

/** A glyph as a standalone SVG document, for widgets and native assets. */
export function glyphSvg(name: Glyph, color: string, opts: { size?: number; filled?: boolean } = {}): string {
  const size = opts.size ?? 24;
  const parts = (GLYPH_PATHS[name] as GlyphPart[]).map((p) => {
    if (p.fill === 'always') return `<path d="${p.d}" fill="${color}"/>`;
    const fill = p.fill === 'state' && opts.filled ? color : 'none';
    return `<path d="${p.d}" fill="${fill}" stroke="${color}" stroke-width="${STROKE}" stroke-linecap="round" stroke-linejoin="round"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24">${parts.join('')}</svg>`;
}
