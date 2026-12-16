// Sprig's spacing. Every gap, padding and margin in the app is one of these: multiples of 4, named for how
// closely the two things it separates belong together (Gestalt's proximity). Things that belong together sit
// closer than things that don't, so the space alone shows what goes with what. Nesting steps outwards: the
// space inside a group is always smaller than the space around it, so a group never reads as part of its
// neighbour. A filled shape (a tile, a button) has its own edge, so its padding may be more than its gap to the
// next one. `scripts/space.mts` (run by `npm test`) keeps every style on these tokens; the ui skill (§4) says
// which to reach for.

export const SPACE = {
  /** 4: pieces of one thing. A title and its sub line, a glyph and its word, a label and its field. */
  part: 4,
  /** 8: things that belong together. Tiles, chips and buttons side by side; a note under what it's about; a
   *  small pill's top and bottom. */
  near: 8,
  /** 12: inside a control or row. A button's or field's padding, a row's top and bottom, a badge to its row's
   *  words. */
  inset: 12,
  /** 16: between groups inside one section, a tile's or pill's sides, and a sheet header's top. */
  group: 16,
  /** 20: each side of a section's hairline (a section is 20, hairline, 20 from the next). */
  section: 20,
  /** 20: the screen's left and right margin. */
  screen: 20,
  /** 24: a new part of a page with no hairline to mark it, where the space alone has to split it off (so it is
   *  larger than anything inside a section). */
  apart: 24,
  /** 32: under the last thing on a page, so it clears the home indicator and reads as the end. */
  end: 32,
} as const;

export type Space = keyof typeof SPACE;
