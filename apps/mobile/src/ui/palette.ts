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
};

/** A soft fill in a woodland color, for controls and selected states (Theme.tint). */
export const tint = (hex: string, pressed = false) => hex + (pressed ? '3D' : '21');
