// The hero's drifting tiles: Today's buttons, scattered. Each is one of the colored families (or a
// wash tile), in the app's fill strengths, some with the thing's own glyph (apps/mobile/src/ui/glyphs.ts).
// Pure decoration: hidden from screen readers, still under prefers-reduced-motion (site.css).

const GLYPHS = {
  pee: 'M12 3c-.85 1.04-6.63 7.01-6.63 11.37a6.63 6.63 0 0 0 13.26 0c0-4.36-5.78-10.33-6.63-11.37Z',
  poop: 'M6.35 19.53h11.29a2.35 2.35 0 0 0 0-4.71h-1.41a2.12 2.12 0 0 0 0-4.24h-1.88C14.35 7.29 12.94 5.41 11.06 4.47c.56 1.69-1.41 3.39-1.41 6.12h-1.88a2.12 2.12 0 0 0 0 4.24H6.35a2.35 2.35 0 0 0 0 4.71Z',
  bottle:
    'M9.75 6.25C9.75 4 10.75 2.75 12 2.75S14.25 4 14.25 6.25M6.75 7.25a1 1 0 0 1 1-1h8.5a1 1 0 0 1 1 1v1.25a1 1 0 0 1-1 1h-8.5a1 1 0 0 1-1-1ZM7.75 9.5h8.5v2.25c0 1-1 1.5-1 2.5s1 1.5 1 2.5v1.5a2.75 2.75 0 0 1-2.75 2.75h-3a2.75 2.75 0 0 1-2.75-2.75v-1.5c0-1 1-1.5 1-2.5s-1-1.5-1-2.5Z',
  nursing:
    'M7.4 2.5C7.55 5.4 9.25 7.3 11.95 8.9C14.55 10.4 17.35 11.9 18 14.4C17.6 17.6 15.05 19.1 12.05 19.1C10.25 19.1 8.35 18.8 6.75 17.7M11.05 19.1C10.2 19.85 9.85 20.75 9.85 21.85',
  diaper: 'M5 5.75h14a2 2 0 0 1 2 2v1.5a9 9 0 0 1-18 0V7.75a2 2 0 0 1 2-2ZM3 10.25h3.5M21 10.25h-3.5',
  sleep: 'M21 14.14A8.79 8.79 0 0 1 9.86 3a9.15 9.15 0 1 0 11.14 11.14Z',
  play: 'M5.71 4v16l12.57-8Z',
};

// [color, glyph, strength]: the pairs the app draws.
const KINDS = [
  ['--iris', 'diaper', 'solid'],
  ['--rain', 'pee', 'solid'],
  ['--bark', 'poop', 'solid'],
  ['--amber', 'play', 'solid'],
  ['--pine', 'nursing', 'tinted'],
  ['--heather', 'bottle', 'tinted'],
  ['--rain', 'pee', 'tinted'],
  ['--bark', 'poop', 'tinted'],
  ['--pine', 'play', 'solid'],
  ['--dusk', 'sleep', 'tinted'],
  ['--amber', 'nursing', 'tinted'],
];

function svg(name, filled) {
  const d = GLYPHS[name];
  const fill = filled ? 'currentColor' : 'none';
  return `<svg viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
}

// A seeded random, so the layout is the same on every visit and reload.
function random(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

// Where the header, the words and the phone are, in % of the hero: tiles stay out of these.
const CLEAR_WIDE = [
  [0, 0, 100, 14],
  [0, 20, 48, 88],
  [57, 4, 82, 100],
];
const CLEAR_NARROW = [[0, 0, 100, 62]];

const still = matchMedia('(prefers-reduced-motion: reduce)');

function scatter(field) {
  const rnd = random(7);
  const wide = field.clientWidth > 860;
  // A jittered grid: one tile per free cell, so they spread out instead of piling up.
  const cols = wide ? 8 : 3;
  const rows = wide ? 5 : 6;
  const clear = wide ? CLEAR_WIDE : CLEAR_NARROW;
  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = (c + 0.1 + rnd() * 0.35) * (100 / cols);
      const y = (r + 0.1 + rnd() * 0.35) * (100 / rows);
      const blocked = clear.some(([x0, y0, x1, y1]) => x + 6 > x0 && x < x1 && y + 8 > y0 && y < y1);
      if (!blocked) cells.push([x, y]);
    }
  }
  const tiles = [];
  const placed = [];
  const W = field.clientWidth;
  const H = field.clientHeight;
  for (let i = 0; i < cells.length; i++) {
    const [x, y] = cells[i];
    const [color, glyph, strength] = KINDS[tiles.length % KINDS.length];
    // Sizes from Today's tiles, about twice as large: squares and the wide Diaper buttons.
    const base = (wide ? 96 : 72) + rnd() * (wide ? 56 : 32);
    const w = rnd() < 0.3 ? base * 1.8 : base;
    // Skip a spot that would sit on a tile already placed (with room for both to wander).
    const box = [(x / 100) * W, (y / 100) * H, w, base];
    const gap = 16;
    if (
      placed.some(
        ([px, py, pw, ph]) =>
          box[0] < px + pw + gap && px < box[0] + w + gap && box[1] < py + ph + gap && py < box[1] + base + gap,
      )
    )
      continue;
    placed.push(box);
    const el = document.createElement('div');
    el.className = 'tile';
    el.style.cssText = `--x:${x.toFixed(1)}%;--y:${y.toFixed(1)}%;--w:${w.toFixed(0)}px;--h:${base.toFixed(0)}px;--delay:${tiles.length * 70}ms`;
    const face = document.createElement('div');
    face.className = `face ${strength}`;
    face.style.cssText = `--s:${(base / 110).toFixed(2)};--c:var(${color});--o:${strength === 'solid' ? 0.9 : 1}`;
    face.innerHTML = svg(glyph, glyph === 'play');
    el.append(face);
    // Each tile wanders on its own slow loop (two sine waves a side), sways a little, and sits at a
    // depth that sets how far it follows the pointer and the page's scroll.
    tiles.push({
      el,
      face,
      glyph: face.firstElementChild,
      ax: 18 + rnd() * 26,
      ay: 14 + rnd() * 24,
      fx: 0.05 + rnd() * 0.07,
      fy: 0.04 + rnd() * 0.07,
      px: rnd() * 6.28,
      py: rnd() * 6.28,
      rot: rnd() * 14 - 7,
      sway: 3 + rnd() * 5,
      fr: 0.03 + rnd() * 0.05,
      depth: 0.35 + rnd() * 0.65,
    });
  }
  field.replaceChildren(...tiles.map((t) => t.el));
  return tiles;
}

// The pointer, eased, as -1…1 across the window.
const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener(
  'pointermove',
  (e) => {
    pointer.tx = (e.clientX / innerWidth) * 2 - 1;
    pointer.ty = (e.clientY / innerHeight) * 2 - 1;
  },
  { passive: true },
);

function frame(tiles, now) {
  const t = now / 1000;
  pointer.x += (pointer.tx - pointer.x) * 0.06;
  pointer.y += (pointer.ty - pointer.y) * 0.06;
  const scroll = scrollY;
  for (const k of tiles) {
    const x =
      Math.sin(t * k.fx * 6.28 + k.px) * k.ax +
      Math.sin(t * k.fx * 2.7 + k.py) * k.ax * 0.35 -
      pointer.x * 40 * k.depth;
    const y = Math.cos(t * k.fy * 6.28 + k.py) * k.ay - pointer.y * 30 * k.depth - scroll * 0.25 * k.depth;
    const r = k.rot + Math.sin(t * k.fr * 6.28 + k.px) * k.sway;
    k.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${r.toFixed(2)}deg)`;
  }
}

// Now and then one tile is tapped, as in the app: it presses in, springs back, and its glyph hops.
function tap(tiles) {
  const k = tiles[Math.floor(Math.random() * tiles.length)];
  if (!k) return;
  k.face.animate(
    [
      { transform: 'scale(1)' },
      { transform: 'scale(.88)', offset: 0.25 },
      { transform: 'scale(1.06)', offset: 0.6 },
      { transform: 'scale(1)' },
    ],
    { duration: 650, easing: 'cubic-bezier(.3,.7,.4,1)' },
  );
  k.glyph?.animate(
    [
      { transform: 'translateY(0)' },
      { transform: 'translateY(0)', offset: 0.25 },
      { transform: 'translateY(-14%) scale(1.12)', offset: 0.55 },
      { transform: 'translateY(0)' },
    ],
    { duration: 650, easing: 'ease-out' },
  );
}

const field = document.querySelector('.field');
if (field) {
  let tiles = scatter(field);
  let wasWide = field.clientWidth > 860;
  addEventListener('resize', () => {
    const wide = field.clientWidth > 860;
    if (wide !== wasWide) {
      wasWide = wide;
      tiles = scatter(field);
    }
  });
  const loop = (now) => {
    if (!still.matches) frame(tiles, now);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  setInterval(() => {
    if (!still.matches && !document.hidden) tap(tiles);
  }, 1100);
}
