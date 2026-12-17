// A baby's face: one pick from each group of parts, and four small proportions. Sprig makes one when a baby is named
// (a random number picked once for that baby, plus the name, so each letter typed gives a new face and Backspace
// gives back the last one, but two babies called Olive never share a face). The parent can roll again or change any
// part. What's saved is the parts themselves (`babies.face`, the first baby's `babyFace`), never the seed, so a later
// build that draws more hair styles never redraws a baby. The drawing is src/features/babies/faceArt.ts.

/** The groups of parts, in the order they're stored. Only ever add to the end of a list: indexes are saved. */
export const FACE_PARTS = {
  skin: ['porcelain', 'fair', 'light', 'tan', 'brown', 'deep', 'darkest', 'olive', 'umber'],
  hair: [
    'none',
    'curl',
    'wisps',
    'fuzz',
    'tuft',
    'curls',
    'topknot',
    'fringe',
    'swoop',
    'bowl',
    'puffs',
    'pigtails',
    'sidepart',
    'coils',
    'spiky',
    'waves',
    'bob',
    'ponytail',
    'buzz',
    'mohawk',
  ],
  hairColor: ['black', 'darkBrown', 'brown', 'auburn', 'blond', 'lightBlond', 'strawberry', 'ash', 'platinum'],
  eyes: ['dots', 'shine', 'happy', 'sleepy', 'wink', 'wide', 'lashes', 'lidded'],
  brows: ['none', 'soft', 'flat', 'raised', 'thick', 'arched'],
  nose: ['dot', 'button', 'none', 'nostrils'],
  mouth: ['smile', 'tiny', 'oh', 'grin', 'tooth', 'tongue', 'soother', 'lopsided', 'pout', 'laugh', 'teeth'],
  cheeks: ['blush', 'none', 'freckles', 'rosy', 'blushFreckles'],
  hat: [
    'none',
    'beanie',
    'bobble',
    'sunhat',
    'bucket',
    'bow',
    'headband',
    'cap',
    'earflap',
    'beret',
    'bonnet',
    'flowers',
    'clip',
  ],
  neck: ['plain', 'collar', 'stripes', 'bib', 'dots', 'overalls', 'vneck'],
  outfit: [
    'pink',
    'mint',
    'butter',
    'sky',
    'peach',
    'lavender',
    'white',
    'tomato',
    'denim',
    'sage',
    'mustard',
    'berry',
    'navy',
    'oat',
  ],
  bg: [
    'lilac',
    'rose',
    'slate',
    'sand',
    'sage',
    'clay',
    'denim',
    'plum',
    'ochre',
    'mist',
    'peach',
    'stone',
    'teal',
    'berry',
    'indigo',
    'olive',
  ],
} as const;

export type FacePart = keyof typeof FACE_PARTS;
/** Proportions, 0 to 1: how wide the head is, how big the ears, how far apart and how big the eyes. */
export const FACE_SHAPES = ['width', 'ears', 'eyeGap', 'eyeSize'] as const;
export type FaceShape = (typeof FACE_SHAPES)[number];
export type Face = Record<FacePart, number> & Record<FaceShape, number>;

/** Hats that cover the top of the head, so the hair above it doesn't show. */
export const COVERING_HATS: readonly number[] = [1, 2, 3, 4, 7, 8, 9, 10];

/**
 * The order choices are shown and flipped through, where it isn't the stored order: skin from light to dark and hair colors from dark
 * to light, wherever a later build added one.
 */
export const FACE_ORDER: Partial<Record<FacePart, readonly number[]>> = {
  skin: [0, 1, 2, 7, 3, 4, 8, 5, 6],
  hairColor: [0, 1, 2, 7, 3, 6, 4, 5, 8],
};

/** A group's choices in the order they're shown. */
export const faceOrder = (part: FacePart): readonly number[] => FACE_ORDER[part] ?? FACE_PARTS[part].map((_, i) => i);

/** How likely each choice is when Sprig makes a face: calm faces most, a hat or a soother now and then. */
const ODDS: Partial<Record<FacePart, number[]>> = {
  hair: [1.2, 1, 1, 1.1, 0.9, 1, 0.9, 0.9, 0.9, 0.7, 0.8, 0.8, 0.8, 1, 0.8, 0.9, 0.8, 0.8, 0.7, 0.4],
  hairColor: [1.3, 1.3, 1, 0.7, 0.8, 0.6, 0.6, 0.5, 0.4],
  eyes: [1.2, 1.6, 0.9, 0.7, 0.35, 0.8, 0.6, 0.6],
  brows: [2, 1, 0.8, 0.6, 0.4, 0.4],
  nose: [1.5, 0.8, 0.7, 0.6],
  mouth: [1.6, 1, 0.8, 1, 0.7, 0.6, 0.4, 0.7, 0.6, 0.7, 0.6],
  cheeks: [1.2, 0.9, 0.45, 0.5, 0.35],
  hat: [8.5, 0.8, 0.7, 0.6, 0.5, 0.8, 0.6, 0.4, 0.5, 0.5, 0.6, 0.5, 0.5],
};

function hash(s: string) {
  let h = 2166136261;
  for (const ch of s) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 16777619);
  }
  // Seeds that differ only in their last letter (Oli, Oliv) must still land far apart: mix the bits (murmur's fmix32).
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** mulberry32: small, fast and good enough to pick a nose. */
function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A new random number to make a baby's faces from (`makeFace`). */
export const faceSalt = () => Math.random().toString(36).slice(2, 10);

/**
 * The face for this seed (a baby's salt and the name as typed so far, and how many times New face was tapped). The
 * same seed always gives the same face. `keep` is what the parent picked by hand: it stays.
 */
export function makeFace(seed: string, keep: Partial<Face> = {}): Face {
  const r = random(hash(seed));
  const choose = (part: FacePart) => {
    const n = FACE_PARTS[part].length;
    const odds = ODDS[part];
    if (!odds) return Math.floor(r() * n);
    let x = r() * odds.reduce((a, b) => a + b, 0);
    for (let i = 0; i < n; i++) if ((x -= odds[i]) < 0) return i;
    return 0;
  };
  const face = {} as Face;
  for (const part of Object.keys(FACE_PARTS) as FacePart[]) face[part] = choose(part);
  for (const shape of FACE_SHAPES) face[shape] = Math.round(r() * 100) / 100;
  return { ...face, ...keep };
}

/** Backgrounds that look alike side by side, by index into `FACE_PARTS.bg`: violets and blues, pinks, greys and greens, sands. */
const BG_FAMILY = [0, 1, 2, 3, 2, 1, 0, 0, 3, 2, 1, 3, 2, 1, 0, 3];

/** Twins and triplets never share a background, or one that looks like it: a made face that would moves along. */
export function apartFrom(face: Face, others: readonly Face[], kept: Partial<Face> = {}): Face {
  if (kept.bg !== undefined || others.length === 0) return face;
  const n = FACE_PARTS.bg.length;
  const taken = new Set(others.map((o) => BG_FAMILY[o.bg]));
  for (let i = 0; i < n; i++) {
    const bg = (face.bg + i * 5) % n;
    if (!taken.has(BG_FAMILY[bg])) return { ...face, bg };
  }
  // Four or more: different, if not unlike.
  let bg = face.bg;
  for (let i = 0; i < n && others.some((o) => o.bg === bg); i++) bg = (bg + 5) % n;
  return { ...face, bg };
}

/**
 * Twins and triplets being named: each baby's background stays in a color family of its own, chosen by the
 * household's first salt, so typing one baby's name only changes that baby's shade and never moves a sibling's.
 */
export function inFamily(face: Face, slot: number, salt: string, kept: Partial<Face> = {}): Face {
  if (kept.bg !== undefined) return face;
  const order = [0, 1, 2, 3];
  const r = random(hash(`family:${salt}`));
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const members = BG_FAMILY.flatMap((f, bg) => (f === order[slot % order.length] ? [bg] : []));
  return { ...face, bg: members[face.bg % members.length] };
}

export const faceToCell = (face: Face): string => JSON.stringify({ v: 1, ...face });

/**
 * A stored face, or null when there's none or it can't be read. A part a newer build added (an index past this
 * build's list) shows as that group's first choice; a missing proportion is the middle.
 */
export function faceFromCell(cell: unknown): Face | null {
  if (typeof cell !== 'string' || cell === '') return null;
  let raw: unknown;
  try {
    raw = JSON.parse(cell);
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null) return null;
  const o = raw as Record<string, unknown>;
  const face = {} as Face;
  for (const part of Object.keys(FACE_PARTS) as FacePart[]) {
    const v = o[part];
    face[part] =
      Number.isInteger(v) && (v as number) >= 0 && (v as number) < FACE_PARTS[part].length ? (v as number) : 0;
  }
  for (const shape of FACE_SHAPES) {
    const v = o[shape];
    face[shape] = typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5;
  }
  return face;
}

/** What the parent has picked by hand after picking `part`: a hair style takes off a hat that would cover it. */
export function withPick(face: Face, keep: Partial<Face>, part: FacePart, value: number): Partial<Face> {
  const next = { ...keep, [part]: value };
  if ((part === 'hair' || part === 'hairColor') && COVERING_HATS.includes(face.hat)) next.hat = 0;
  return next;
}
