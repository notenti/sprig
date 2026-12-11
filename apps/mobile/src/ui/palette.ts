// Sprig's colors (the iPhone widgets' copy is targets/widget/Theme.swift). Each woodland color has exactly one meaning:
// pine left, amber right, rain pee, bark poop, heather bottle, clay pumping, berry running,
// moss actions. Care and health stay in ink.

export type Palette = {
  moss: string;
  pine: string;
  amber: string;
  berry: string;
  rain: string;
  bark: string;
  heather: string;
  clay: string;
  ink: string;
  /** Secondary text: ink at reduced strength, as SwiftUI's .secondary. */
  secondary: string;
  tertiary: string;
  stone: string;
  paper: string;
  wash: string;
  hairline: string;
  /** Dims the screen behind the menu drawer. */
  scrim: string;
  /** Midnight: no solid color blocks, so nothing lights a dark room (see `solid` in theme.tsx). */
  night: boolean;
};

export const light: Palette = {
  moss: '#4E6B43',
  pine: '#2F6B5D',
  amber: '#C07A2B',
  berry: '#A6402E',
  rain: '#3F7BAA',
  bark: '#7A5A3E',
  heather: '#7A6596',
  clay: '#A35D6A',
  ink: '#2F2D29',
  secondary: '#7C7972',
  tertiary: '#B2ADA3',
  stone: '#B2ADA3',
  paper: '#FFFFFF',
  wash: '#F1EFE8',
  hairline: '#E3E0D7',
  scrim: '#2F2D2959',
  night: false,
};

export const dark: Palette = {
  moss: '#93B285',
  pine: '#7DBDAB',
  amber: '#E2A45C',
  berry: '#D9705B',
  rain: '#82B2D8',
  bark: '#A88363',
  heather: '#B3A2D1',
  clay: '#D8939F',
  ink: '#ECE9E1',
  secondary: '#A19E97',
  tertiary: '#6F6B63',
  stone: '#6F6B63',
  paper: '#151515',
  wash: '#292826',
  hairline: '#3A3834',
  scrim: '#000000A6',
  night: false,
};

/**
 * For a dark room at night (Settings › Display › Appearance › Midnight, and 10 PM to 6 AM): a black
 * background, so OLED pixels are off; warm text at about half the light of white, with much less blue
 * (white on black glares and halos, and short wavelengths matter most at night); every woodland color
 * dimmed and warmed but still itself, so each keeps its one meaning. Only the app, not the widgets.
 */
export const midnight: Palette = {
  moss: '#8EA276',
  pine: '#6E9F8F',
  amber: '#D39A52',
  berry: '#CF6A50',
  rain: '#7391B0',
  bark: '#A88264',
  heather: '#9D8CB4',
  clay: '#C2848B',
  ink: '#CDB896',
  secondary: '#968670',
  tertiary: '#6B5F4D',
  stone: '#6B5F4D',
  paper: '#000000',
  wash: '#16130F',
  hairline: '#2A241C',
  scrim: '#000000B3',
  night: true,
};

/** A soft fill in a woodland color, for controls and selected states (Theme.tint). */
export const tint = (hex: string, pressed = false) => hex + (pressed ? '3D' : '21');

/**
 * A solid button or tile in a color: its fill, and the ink for what's on it. At Midnight a strong tint
 * with the color as ink, so no block of color lights a dark room.
 */
export const solid = (c: Palette, color: string) => (c.night ? { fill: tint(color, true), ink: color } : { fill: color, ink: c.paper });
