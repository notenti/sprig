// Draws a baby's face (src/data/face.ts) as an SVG document, on a 100 × 100 circle: their background, a round head
// with ears, hair and maybe a hat, the face, and the top of their outfit. Flat shapes, no outlines (the Soft classic
// look). `BabyFace` renders it in three layers (`faceLayers`): everything behind the eyes, the eyes, and the hat in
// front, so the eyes can blink and look around on their own.
import { COVERING_HATS, FACE_PARTS, type Face } from '../../data/face';
import { dark, FACE_ART as A, faceTone, mixHex, type Palette } from '../../ui/palette';

const f = (n: number) => +n.toFixed(2);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const lum = (h: string) => {
  const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
};

/** WCAG contrast between two colors, from their relative luminance. */
const ratio = (a: string, b: string) => {
  const rel = (h: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const v = parseInt(h.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [rel(a), rel(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

let ids = 0;

/**
 * Every shape says where it goes, even when that's nowhere. A new face is drawn into the last one's native shapes, and
 * react-native-svg leaves a shape's old transform on it when the new drawing has none: after a tilted ponytail, the
 * next baby's head was drawn tilted off to where the ponytail had been.
 */
const placed = (svg: string) =>
  svg.replace(/<(?:path|circle|ellipse|rect|g)\b(?![^>]*\btransform=)/g, '$& transform="matrix(1 0 0 1 0 0)"');

/** Eyes that are closed, or half: they open while the face reads something. */
const SHUT_EYES: readonly string[] = ['happy', 'sleepy', 'wink'];

/** Where the eyes' line sits in the drawing, as a share of its height: blinks and squints close toward it. */
export const EYE_LINE = (62 + (55 - 62) * 1.12) / 100;

/** The face in layers. `smile` is the eyes as happy arcs, shown in place of `eyes` while the face smiles back. */
export type FaceLayers = { back: string; eyes: string; smile: string; front: string };

/**
 * The face as three SVG documents drawn on top of each other, in this palette's light, dark or
 * Midnight: `back` (the background, head, hair, brows, cheeks, nose
 * and mouth), `eyes` (and `smile`, the eyes smiling), and `front` (a hat, which covers the brows under its band). `asleep` closes the eyes,
 * and `reading` opens the ones that are happy arcs, sleepy or winking, so they can be seen to look.
 */
export function faceLayers(
  t: Face,
  c: Palette,
  { asleep = false, reading = false }: { asleep?: boolean; reading?: boolean } = {},
): FaceLayers {
  const tone = (h: string) => faceTone(c, h);
  const id = `face${++ids}`;
  const bgLight = A.bg.light[t.bg];
  const bg = tone(c.paper === dark.paper ? A.bg.dark[t.bg] : bgLight);
  const skinRaw = A.skin[t.skin];
  const skin = tone(skinRaw);
  const shade = tone(mixHex(skinRaw, A.shadow, 0.22));
  // Dark hair on the deepest skin would melt into it: such hair goes darker still, or lighter hair lighter still.
  let hairRaw: string = A.hair[t.hairColor];
  if (ratio(hairRaw, skinRaw) < 1.7) {
    hairRaw = lum(hairRaw) < lum(skinRaw) ? mixHex(hairRaw, A.black, 0.65) : mixHex(hairRaw, A.hair[4], 0.4);
  }
  const hair = tone(hairRaw);
  const ink = tone(A.feature);
  const white = tone(A.white);
  // An outfit as light (or dark) as the background would vanish into it: a few along the list instead.
  let outRaw: string = A.outfit[t.outfit];
  if (Math.abs(lum(outRaw) - lum(bgLight)) < 0.08) outRaw = A.outfit[(t.outfit + 3) % A.outfit.length];
  const out = tone(outRaw);
  const outDeep = tone(mixHex(outRaw, A.black, 0.13));
  const outPale = tone(mixHex(outRaw, A.white, 0.6));
  const trim = tone(outRaw === A.white ? A.outfit[0] : A.white);

  const cx = 50,
    cy = 52,
    ry = 28.5,
    rx = ry * lerp(0.95, 1.05, t.width),
    top = cy - ry;
  const hx = (dy: number) => rx * Math.sqrt(Math.max(0, 1 - (dy / ry) ** 2));

  const open = (fill = '') =>
    `<svg viewBox="0 0 100 100"><defs><clipPath id="${id}"><circle cx="50" cy="50" r="50"/></clipPath><clipPath id="${id}b"><ellipse cx="50" cy="104" rx="33" ry="20"/></clipPath></defs><g clip-path="url(#${id})">${fill}<g transform="translate(50 62) scale(1.12) translate(-50 -62)">`;
  const close = '</g></g></svg>';
  let s = open(`<rect width="100" height="100" fill="${bg}"/>`);

  // Outfit and neck.
  const neck = FACE_PARTS.neck[t.neck];
  s += `<ellipse cx="50" cy="104" rx="33" ry="20" fill="${out}"/>`;
  if (neck === 'stripes')
    s += `<g clip-path="url(#${id}b)"><rect x="0" y="88" width="100" height="3" fill="${outPale}"/><rect x="0" y="94" width="100" height="3" fill="${outPale}"/></g>`;
  s += `<rect x="44" y="76" width="12" height="10" rx="4" fill="${shade}"/>`;
  if (neck === 'collar')
    s += `<path d="M50 85C45 82 38 83 37.5 87C41 90.5 47 89.5 50 86C53 89.5 59 90.5 62.5 87C62 83 55 82 50 85Z" fill="${trim}"/>`;
  if (neck === 'bib') s += `<path d="M41 84Q50 80 59 84Q60 94 50 95Q40 94 41 84Z" fill="${trim}"/>`;
  if (neck === 'dots')
    s +=
      `<g clip-path="url(#${id}b)">` +
      [
        [35.5, 89.6],
        [43, 91.8],
        [50, 89.6],
        [57, 91.8],
        [64.5, 89.6],
      ]
        .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4" fill="${outPale}"/>`)
        .join('') +
      '</g>';
  if (neck === 'overalls')
    s += `<path d="M40 86L36 100M60 86L64 100" stroke="${outDeep}" stroke-width="3.4" stroke-linecap="round"/><rect x="41" y="89" width="18" height="12" rx="3" fill="${outDeep}"/><circle cx="43.5" cy="91.5" r="1.3" fill="${trim}"/><circle cx="56.5" cy="91.5" r="1.3" fill="${trim}"/>`;
  if (neck === 'vneck') s += `<path d="M44.5 84.5L50 91.5L55.5 84.5Z" fill="${shade}"/>`;

  // Head and ears. A head close in lightness to its background gets a soft rim, so it still reads.
  const er = lerp(5.6, 7.2, t.ears);
  const ears = (r: number, fill: string) =>
    `<circle cx="${f(cx - rx + 1)}" cy="54" r="${f(r)}" fill="${fill}"/><circle cx="${f(cx + rx - 1)}" cy="54" r="${f(r)}" fill="${fill}"/>`;
  if (Math.abs(lum(skin) - lum(bg)) < 0.14) {
    const rim = tone(lum(bg) < 0.3 ? mixHex(skinRaw, A.white, 0.4) : mixHex(skinRaw, A.black, 0.25));
    s += ears(er + 1.5, rim) + `<ellipse cx="50" cy="52" rx="${f(rx + 1.8)}" ry="${ry + 1.8}" fill="${rim}"/>`;
  }
  s += ears(er, skin) + `<ellipse cx="50" cy="52" rx="${f(rx)}" ry="${ry}" fill="${skin}"/>`;

  // Hair. A hat that covers the head hides what would stand above it.
  const style = FACE_PARTS.hair[t.hair];
  const hat = FACE_PARTS.hat[t.hat];
  const above = !COVERING_HATS.includes(t.hat);
  const strand = (d: string, w = 3.3) =>
    `<path d="${d}" fill="none" stroke="${hair}" stroke-width="${w}" stroke-linecap="round"/>`;
  const cap = (edge: number, ctl: number, side = 0, fill = hair) => {
    const x = hx(edge) + 0.5;
    return `<path d="M${f(cx - x)} ${f(cy - edge)}A${f(rx + 0.5)} ${ry + 0.5} 0 0 1 ${f(cx + x)} ${f(cy - edge)}C${f(cx + x * 0.6 + side)} ${f(cy - ctl)} ${f(cx - x * 0.6 + side)} ${f(cy - ctl)} ${f(cx - x)} ${f(cy - edge)}Z" fill="${fill}"/>`;
  };
  if (style === 'curl' && above)
    s += strand(`M50 ${f(top + 2)}C49 ${f(top - 6)} 60 ${f(top - 8.5)} 60.5 ${f(top - 2)}c.6 4.4-6 5.4-6.6 1.6`, 3.5);
  if (style === 'wisps' && above)
    s += [
      [-7, -1.5, -4],
      [0, 0, 5],
      [7, 2, 5],
    ]
      .map(([d, a, b]) => strand(`M${50 + d} ${f(top + 2)}Q${50 + d + a} ${f(top - 5)} ${50 + d + b} ${f(top - 8)}`, 3))
      .join('');
  if (style === 'fuzz') s += cap(ry * 0.2, ry * 0.58);
  if (style === 'tuft' && above)
    s += `<path d="M41.5 ${f(top + 3.5)}C41 ${f(top - 3)} 39 ${f(top - 6)} 36 ${f(top - 8.5)}C41.5 ${f(top - 9)} 45 ${f(top - 7)} 47 ${f(top - 4)}C46.5 ${f(top - 9)} 49 ${f(top - 13.5)} 53.5 ${f(top - 15)}C52.5 ${f(top - 11)} 53 ${f(top - 7)} 54.5 ${f(top - 4)}C57 ${f(top - 7)} 60 ${f(top - 8)} 64 ${f(top - 7)}C60.5 ${f(top - 4.5)} 59 ${f(top - 1)} 59 ${f(top + 3.5)}Q50 ${f(top - 0.5)} 41.5 ${f(top + 3.5)}Z" fill="${hair}"/>`;
  if (style === 'curls') {
    s += cap(ry * 0.1, ry * 0.52);
    if (above)
      for (let a = 198; a <= 342; a += 24) {
        const rad = (a * Math.PI) / 180;
        s += `<circle cx="${f(cx + (rx - 1) * Math.cos(rad))}" cy="${f(cy + (ry - 1) * Math.sin(rad))}" r="6.8" fill="${hair}"/>`;
      }
  }
  if (style === 'topknot')
    s +=
      cap(ry * 0.35, ry * 0.7) +
      (above
        ? `<circle cx="50" cy="${f(top - 4)}" r="7" fill="${hair}"/><rect x="45" y="${f(top + 0.5)}" width="10" height="3.6" rx="1.8" fill="${out}"/>`
        : '');
  if (style === 'fringe') {
    const x = hx(ry * 0.1) + 0.5;
    s += `<path d="M${f(cx - x)} ${f(cy - ry * 0.1)}A${f(rx + 0.5)} ${ry + 0.5} 0 0 1 ${f(cx + x)} ${f(cy - ry * 0.2)}C${f(cx + rx * 0.75)} ${f(cy - ry * 0.45)} ${f(cx + rx * 0.3)} ${f(cy - ry * 0.72)} ${f(cx - rx * 0.1)} ${f(cy - ry * 0.55)}C${f(cx - rx * 0.4)} ${f(cy - ry * 0.45)} ${f(cx - rx * 0.75)} ${f(cy - ry * 0.4)} ${f(cx - x)} ${f(cy - ry * 0.1)}Z" fill="${hair}"/>`;
  }
  if (style === 'swoop')
    s +=
      cap(ry * 0.25, ry * 0.6, 8) +
      `<path d="M54 ${f(cy - ry * 0.62)}Q42 ${f(cy - ry * 0.52)} 37 ${f(cy - ry * 0.66)}Q46 ${f(cy - ry * 0.86)} 54 ${f(cy - ry * 0.62)}Z" fill="${hair}"/>`;
  if (style === 'bowl') {
    const x = rx + 1;
    s += `<path d="M${f(cx - x)} 50.5A${f(x)} 28.5 0 0 1 ${f(cx + x)} 50.5Q${f(cx + rx * 0.84)} 50.5 ${f(cx + rx * 0.82)} 42.5Q50 38 ${f(cx - rx * 0.82)} 42.5Q${f(cx - rx * 0.84)} 50.5 ${f(cx - x)} 50.5Z" fill="${hair}"/>`;
  }
  if (style === 'puffs')
    s +=
      (above
        ? [-1, 1].map((k) => `<circle cx="${f(cx + k * rx * 0.6)}" cy="${f(top + 2)}" r="9" fill="${hair}"/>`).join('')
        : '') + cap(ry * 0.4, ry * 0.7);
  // A bunch of hair from (x, y), out to side `k` and hanging down to a point, with a tie where it starts.
  const bunch = (k: number, x: number, y: number) => {
    const p = (dx: number, dy: number) => `${f(x + k * dx)} ${f(y + dy)}`;
    return `<path d="M${p(-2, 1)}C${p(1, -9)} ${p(12, -10)} ${p(13.5, 0)}C${p(14.5, 8)} ${p(11, 14.5)} ${p(5.5, 17)}C${p(6.5, 10.5)} ${p(4, 5.5)} ${p(-2, 1)}Z" fill="${hair}"/><circle cx="${f(x)}" cy="${f(y)}" r="2.7" fill="${out}"/>`;
  };
  if (style === 'pigtails') {
    // Under a hat they hang from below its edge; a bonnet or ear flaps keep them in.
    const tucked = hat === 'bonnet' || hat === 'earflap';
    s += cap(ry * 0.3, ry * 0.66);
    if (!tucked) s += [-1, 1].map((k) => bunch(k, cx + k * (above ? rx - 2.5 : rx + 1), above ? 37 : 57)).join('');
  }
  if (style === 'sidepart') {
    const x = hx(ry * 0.15) + 0.5;
    s += `<path d="M${f(cx - x)} ${f(cy - ry * 0.15)}A${f(rx + 0.5)} ${ry + 0.5} 0 0 1 ${f(cx + x)} ${f(cy - ry * 0.15)}Q${f(cx + rx * 0.5)} ${f(cy - ry * 0.6)} ${f(cx - rx * 0.3)} ${f(cy - ry * 0.72)}Q${f(cx - rx * 0.7)} ${f(cy - ry * 0.55)} ${f(cx - x)} ${f(cy - ry * 0.15)}Z" fill="${hair}"/><path d="M${f(cx - rx * 0.3)} ${f(cy - ry * 0.72)}Q${f(cx - rx * 0.2)} ${f(cy - ry * 0.9)} ${f(cx - rx * 0.05)} ${f(cy - ry * 0.98)}" stroke="${tone(mixHex(hairRaw, A.white, 0.25))}" stroke-width="1.4" fill="none" stroke-linecap="round"/>`;
  }
  if (style === 'coils') {
    // Tight curls: a bumpy edge all round the crown and a bumpy hairline.
    s += cap(ry * 0.22, ry * 0.6);
    const ring = (from: number, count: number, dx: number, dy: number, r: number) => {
      for (let i = 0; i < count; i++) {
        const rad = ((from + (i * (540 - 2 * from)) / (count - 1)) * Math.PI) / 180;
        s += `<circle cx="${f(cx + (rx - dx) * Math.cos(rad))}" cy="${f(cy + (ry - dy) * Math.sin(rad))}" r="${r}" fill="${hair}"/>`;
      }
    };
    if (above) {
      ring(196, 11, 0.5, 0.5, 4.3);
      ring(212, 7, 5, 11, 4);
    }
  }

  if (style === 'spiky') {
    s += cap(ry * 0.3, ry * 0.62);
    if (above) {
      // Spikes fan out from the head, tallest in the middle.
      const at = (a: number, out: number) => {
        const rad = (a * Math.PI) / 180;
        return `${f(cx + (rx + out) * Math.cos(rad))} ${f(cy + (ry + out) * Math.sin(rad))}`;
      };
      let d = `M${at(205, -1)}`;
      for (let i = 0; i < 7; i++) {
        const a = 205 + (i * 130) / 7;
        const mid = a + 65 / 7;
        d += `Q${at(a + 3, 3)} ${at(mid, 9.5 - Math.abs(i - 3) * 1.6)}Q${at(mid + 5, 3)} ${at(a + 130 / 7, 1)}`;
      }
      s += `<path d="${d}L${at(335, -5)}A${f(rx - 5)} ${f(ry - 5)} 0 0 0 ${at(205, -5)}Z" fill="${hair}" stroke="${hair}" stroke-width="1.6" stroke-linejoin="round"/>`;
    }
  }
  if (style === 'waves')
    s +=
      cap(ry * 0.2, ry * 0.7) +
      [
        [-15, 37.3, 7.4],
        [-5.5, 35, 8.2],
        [6, 35, 8.2],
        [15.5, 37.3, 7.4],
      ]
        .map(([d, y, r]) => `<circle cx="${50 + d}" cy="${y}" r="${r}" fill="${hair}"/>`)
        .join('');
  if (style === 'bob' && hat !== 'bonnet') {
    const p = (k: number, dx: number, y: number) => `${f(cx + k * (rx + dx))} ${y}`;
    s += `<path d="M${p(-1, 4, 69)}C${p(-1, 7, 48)} ${p(-1, 3, 20.5)} 50 20.5C${p(1, 3, 20.5)} ${p(1, 7, 48)} ${p(1, 4, 69)}C${p(1, 3, 73)} ${p(1, -4, 73)} ${p(1, -4, 67)}C${p(1, -2, 54)} ${p(1, -5, 45)} ${p(1, -9, 41)}Q50 35.5 ${p(-1, -9, 41)}C${p(-1, -5, 45)} ${p(-1, -2, 54)} ${p(-1, -4, 67)}C${p(-1, -4, 73)} ${p(-1, 3, 73)} ${p(-1, 4, 69)}Z" fill="${hair}"/>`;
  }
  if (style === 'ponytail') s += cap(ry * 0.3, ry * 0.66) + (above ? bunch(1, cx + rx * 0.66, 29) : '');
  if (style === 'buzz') s += cap(ry * 0.05, ry * 0.5, 0, tone(mixHex(hairRaw, skinRaw, 0.42)));
  if (style === 'mohawk' && above)
    s += `<path d="M44 ${f(top + 10)}C43 ${f(top + 3)} 41.5 ${f(top - 2)} 42 ${f(top - 6.5)}Q45 ${f(top - 6)} 46 ${f(top - 8.5)}Q49 ${f(top - 8.5)} 51 ${f(top - 12)}Q52 ${f(top - 8.5)} 54.5 ${f(top - 8)}Q55.5 ${f(top - 6)} 58 ${f(top - 6)}C58.5 ${f(top - 2)} 57 ${f(top + 3)} 56 ${f(top + 10)}Q50 ${f(top + 18)} 44 ${f(top + 10)}Z" fill="${hair}" stroke="${hair}" stroke-width="1.6" stroke-linejoin="round"/>`;

  // Eyes, in their own layer.
  let back = s;
  s = '';
  const gap = lerp(9.6, 11.6, t.eyeGap),
    es = lerp(3.2, 4, t.eyeSize),
    ey = 55,
    L = 50 - gap,
    R = 50 + gap;
  const own = FACE_PARTS.eyes[t.eyes];
  const eyes = asleep ? 'sleepy' : reading && SHUT_EYES.includes(own) ? 'shine' : own;
  const dot = (x: number) => `<circle cx="${f(x)}" cy="${ey}" r="${f(es)}" fill="${ink}"/>`;
  const arc = (x: number, up: boolean) =>
    `<path d="M${f(x - es - 0.8)} ${ey + (up ? 1.4 : -1)}Q${f(x)} ${ey + (up ? -3.6 : 3.4)} ${f(x + es + 0.8)} ${ey + (up ? 1.4 : -1)}" fill="none" stroke="${ink}" stroke-width="2.7" stroke-linecap="round"/>`;
  const glint = (x: number) =>
    `<circle cx="${f(x + es * 0.33)}" cy="${f(ey - es * 0.35)}" r="${f(es * 0.35)}" fill="${white}"/>`;
  if (eyes === 'dots') s += dot(L) + dot(R);
  if (eyes === 'shine') s += dot(L) + dot(R) + glint(L) + glint(R);
  if (eyes === 'happy') s += arc(L, true) + arc(R, true);
  if (eyes === 'sleepy') s += arc(L, false) + arc(R, false);
  if (eyes === 'wink') s += dot(L) + glint(L) + arc(R, true);
  if (eyes === 'wide')
    s += [L, R]
      .map(
        (x) =>
          `<circle cx="${f(x)}" cy="${ey}" r="${f(es * 1.22)}" fill="${ink}"/><circle cx="${f(x + es * 0.4)}" cy="${f(ey - es * 0.45)}" r="${f(es * 0.42)}" fill="${white}"/><circle cx="${f(x - es * 0.35)}" cy="${f(ey + es * 0.4)}" r="${f(es * 0.18)}" fill="${white}"/>`,
      )
      .join('');
  if (eyes === 'lashes')
    s +=
      dot(L) +
      dot(R) +
      glint(L) +
      glint(R) +
      [-1, 1]
        .flatMap((k) =>
          [28, 62].map((a) => {
            const [dx, dy] = [Math.cos((a * Math.PI) / 180) * k, -Math.sin((a * Math.PI) / 180)];
            const x = (k < 0 ? L : R) + dx * (es - 0.4);
            const y = ey + dy * (es - 0.4);
            return `<path d="M${f(x)} ${f(y)}L${f(x + dx * 2.7)} ${f(y + dy * 2.7)}" stroke="${ink}" stroke-width="1.3" stroke-linecap="round"/>`;
          }),
        )
        .join('');
  if (eyes === 'lidded')
    s += [L, R]
      .map((x) => {
        const [a, b, y] = [f(x - es - 0.9), f(x + es + 0.9), ey - 1.5];
        return (
          dot(x) +
          `<circle cx="${f(x + es * 0.3)}" cy="${f(ey + es * 0.05)}" r="${f(es * 0.26)}" fill="${white}"/>` +
          `<path d="M${a} ${y}Q${f(x)} ${f(y - 3.4)} ${b} ${y}V${f(ey - es - 1)}H${a}Z" fill="${skin}"/><path d="M${a} ${y}Q${f(x)} ${f(y - 3.4)} ${b} ${y}" fill="none" stroke="${ink}" stroke-width="1.7" stroke-linecap="round"/>`
        );
      })
      .join('');
  const eyeLayer = s;
  const smileLayer = arc(L, true) + arc(R, true);
  s = '';
  const brows = FACE_PARTS.brows[t.brows],
    by = ey - es - 4.6,
    browInk = tone(mixHex(hairRaw, A.black, 0.1));
  const brow = (d: string) =>
    `<path d="${d}" fill="none" stroke="${browInk}" stroke-width="1.8" stroke-linecap="round" opacity=".85"/>`;
  if (brows === 'soft')
    s += [L, R]
      .map((x) => brow(`M${f(x - 3)} ${f(by + 0.6)}Q${f(x)} ${f(by - 1.4)} ${f(x + 3)} ${f(by + 0.6)}`))
      .join('');
  if (brows === 'flat') s += [L, R].map((x) => brow(`M${f(x - 2.8)} ${f(by)}H${f(x + 2.8)}`)).join('');
  if (brows === 'raised')
    s += [L, R]
      .map((x) => brow(`M${f(x - 2.8)} ${f(by - 1.2)}Q${f(x)} ${f(by - 3.4)} ${f(x + 2.8)} ${f(by - 1.2)}`))
      .join('');

  if (brows === 'thick')
    s += [L, R]
      .map(
        (x) =>
          `<path d="M${f(x - 3)} ${f(by + 0.4)}Q${f(x)} ${f(by - 1.2)} ${f(x + 3)} ${f(by + 0.4)}" fill="none" stroke="${browInk}" stroke-width="3" stroke-linecap="round" opacity=".85"/>`,
      )
      .join('');
  if (brows === 'arched')
    s += [-1, 1]
      .map((k) => {
        const x = k < 0 ? L : R;
        return brow(
          `M${f(x - 2.8 * k)} ${f(by - 0.6)}Q${f(x + 0.8 * k)} ${f(by - 2.8)} ${f(x + 3.2 * k)} ${f(by + 0.9)}`,
        );
      })
      .join('');

  // Cheeks, nose, mouth.
  const cheeks = FACE_PARTS.cheeks[t.cheeks];
  if (cheeks === 'rosy')
    s += [-1, 1]
      .map((k) => `<circle cx="${f(50 + k * (gap + 8.5))}" cy="63" r="4.2" fill="${tone(A.cheek)}" opacity=".45"/>`)
      .join('');
  if (cheeks === 'blush' || cheeks === 'blushFreckles')
    s += [-1, 1]
      .map(
        (k) =>
          `<ellipse cx="${f(50 + k * (gap + 8.5))}" cy="63" rx="4.8" ry="3.1" fill="${tone(A.cheek)}" opacity=".3"/>`,
      )
      .join('');
  if (cheeks === 'freckles' || cheeks === 'blushFreckles') {
    const freckle = tone(mixHex(skinRaw, A.freckle, 0.45));
    for (const k of [-1, 1])
      for (const [a, b] of [
        [0, 0],
        [2.6, 1.5],
        [-2.3, 1.8],
      ])
        s += `<circle cx="${f(50 + k * (gap + 8 + a))}" cy="${f(62 + b)}" r=".9" fill="${freckle}"/>`;
  }
  const nose = FACE_PARTS.nose[t.nose];
  if (nose === 'dot') s += `<ellipse cx="50" cy="61" rx="2.1" ry="1.5" fill="${shade}"/>`;
  if (nose === 'button') s += `<ellipse cx="50" cy="61" rx="3" ry="2" fill="${shade}"/>`;
  if (nose === 'nostrils')
    s += `<circle cx="48.4" cy="61.4" r="1" fill="${shade}"/><circle cx="51.6" cy="61.4" r="1" fill="${shade}"/>`;
  const mouth = FACE_PARTS.mouth[t.mouth],
    my = 67,
    inside = tone(A.mouth),
    tongue = tone(A.tongue);
  const line = (w: number, d: number) =>
    `<path d="M${50 - w} ${my}Q50 ${my + d} ${50 + w} ${my}" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>`;
  const gape = `<path d="M43.5 ${my - 1}Q50 ${my} 56.5 ${my - 1}Q55.5 ${my + 7} 50 ${my + 7}Q44.5 ${my + 7} 43.5 ${my - 1}Z" fill="${inside}"/>`;
  if (mouth === 'smile') s += line(5.5, 5.5);
  if (mouth === 'tiny') s += line(3.5, 2.6);
  if (mouth === 'oh') s += `<ellipse cx="50" cy="${my + 1.5}" rx="2.8" ry="3.3" fill="${inside}"/>`;
  if (mouth === 'grin')
    s +=
      gape +
      `<path d="M46.5 ${my + 5}Q50 ${my + 3.2} 53.5 ${my + 5}Q52 ${my + 7} 50 ${my + 7}Q48 ${my + 7} 46.5 ${my + 5}Z" fill="${tongue}"/>`;
  if (mouth === 'tooth') s += gape + `<rect x="48.3" y="${my - 1}" width="3.4" height="3" rx=".8" fill="${white}"/>`;
  if (mouth === 'tongue')
    s += line(5.5, 4.5) + `<path d="M47.8 ${my + 2.2}h4.4v2.2a2.2 2.2 0 0 1-4.4 0Z" fill="${tongue}"/>`;
  if (mouth === 'soother') {
    const shield = A.outfit[(t.outfit + 2) % A.outfit.length];
    const knob = tone(mixHex(shield, A.black, 0.28));
    s += `<ellipse cx="50" cy="${my + 0.5}" rx="8.8" ry="5.2" fill="${tone(shield)}"/><circle cx="50" cy="${my + 4.4}" r="3.6" fill="none" stroke="${knob}" stroke-width="1.7"/><circle cx="50" cy="${my + 0.6}" r="2.5" fill="${knob}"/>`;
  }
  if (mouth === 'lopsided')
    s += `<path d="M44.5 ${my}Q49.5 ${my + 5.5} 55.5 ${my - 1.6}" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>`;
  if (mouth === 'pout')
    s += `<ellipse cx="50" cy="${my + 1}" rx="3.3" ry="2.3" fill="${tone(mixHex(skinRaw, A.mouth, 0.5))}"/>`;
  if (mouth === 'laugh')
    s += `<path d="M42.5 ${my - 1.5}Q50 ${my - 0.5} 57.5 ${my - 1.5}Q56.5 ${my + 8.5} 50 ${my + 8.5}Q43.5 ${my + 8.5} 42.5 ${my - 1.5}Z" fill="${inside}"/><path d="M45.8 ${my + 6.2}Q50 ${my + 3.8} 54.2 ${my + 6.2}Q52.5 ${my + 8.5} 50 ${my + 8.5}Q47.5 ${my + 8.5} 45.8 ${my + 6.2}Z" fill="${tongue}"/>`;
  if (mouth === 'teeth')
    s +=
      gape +
      `<rect x="46.6" y="${my + 3.6}" width="2.9" height="3" rx=".8" fill="${white}"/><rect x="50.5" y="${my + 3.6}" width="2.9" height="3" rx=".8" fill="${white}"/>`;
  back += s;
  s = '';
  // Hats, in front: a hat's band covers the brows under it. Every hat is worn, not balanced on top: its edge is a curve
  // across the forehead that comes down at the temples, and leaves a soft shadow on the skin under it.
  const outSoft = tone(mixHex(outRaw, A.white, 0.32));
  const leaf = tone(A.leaf);
  /** A point on the curve from (cx - w, y) up over (cx, y - 2 × rise) and down to (cx + w, y), `t` of the way. */
  const on = (w: number, y: number, rise: number, t: number) => ({
    x: cx - w + 2 * w * t,
    y: y - 4 * rise * t * (1 - t),
  });
  const curve = (w: number, y: number, rise: number) =>
    `M${f(cx - w)} ${f(y)}Q50 ${f(y - 2 * rise)} ${f(cx + w)} ${f(y)}`;
  const strip = (w: number, y: number, rise: number, thick: number, fill: string, cap = 'round') =>
    `<path d="${curve(w, y, rise)}" fill="none" stroke="${fill}" stroke-width="${thick}" stroke-linecap="${cap}"/>`;
  const onHead = (by: number, body: string) =>
    `<defs><clipPath id="${id}o"><ellipse cx="${cx}" cy="${cy}" rx="${f(rx + by)}" ry="${f(ry + by)}"/></clipPath></defs><g clip-path="url(#${id}o)">${body}</g>`;
  const shadow = (y: number, rise: number) =>
    onHead(
      0,
      `<path d="${curve(rx + 3, y, rise)}" fill="none" stroke="${tone(A.black)}" stroke-width="3.4" opacity=".13"/>`,
    );
  /** A soft crown, from the temples at `y` up to `peak`. */
  const crown = (w: number, y: number, peak: number) =>
    `M${f(cx - w)} ${y}C${f(cx - w - 0.5)} ${f(peak + 9)} ${f(cx - w * 0.58)} ${peak} 50 ${peak}C${f(cx + w * 0.58)} ${peak} ${f(cx + w + 0.5)} ${f(peak + 9)} ${f(cx + w)} ${y}Z`;
  const shape = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`;
  /** A knitted band turned up over the edge, ribbed. */
  const ribbed = (y: number, fill: string, rib: string) =>
    strip(rx, y, 3.5, 9, fill) +
    [0.1, 0.23, 0.365, 0.5, 0.635, 0.77, 0.9]
      .map((t) => {
        const p = on(rx, y, 3.5, t);
        const lean = (0.5 - t) * 1.6;
        return `<path d="M${f(p.x + lean)} ${f(p.y - 2.6)}L${f(p.x - lean)} ${f(p.y + 2.6)}" stroke="${rib}" stroke-width="1.5" stroke-linecap="round"/>`;
      })
      .join('');
  const flower = (x: number, y: number, r: number, petals = trim) =>
    `<g transform="translate(${f(x)} ${f(y)})">` +
    [0, 72, 144, 216, 288]
      .map(
        (a) =>
          `<circle cx="${f(r * 1.15 * Math.cos(((a - 90) * Math.PI) / 180))}" cy="${f(r * 1.15 * Math.sin(((a - 90) * Math.PI) / 180))}" r="${r}" fill="${petals}"/>`,
      )
      .join('') +
    `<circle r="${f(r * 0.8)}" fill="${tone(A.flower)}"/></g>`;
  const leafAt = (x: number, y: number, turn: number, size = 1) =>
    `<path d="M0 0C1.5 -3 5 -3.4 7.5 -1C5 1.8 2 2 0 0Z" transform="translate(${f(x)} ${f(y)}) rotate(${turn}) scale(${size})" fill="${leaf}"/>`;
  /** A ribbon bow about 22 wide, its knot at (x, y). */
  const bow = (x: number, y: number, turn: number, size: number, fill = out, deep = outDeep) =>
    `<g transform="translate(${f(x)} ${f(y)}) rotate(${turn}) scale(${size})"><path d="M-1 1C-3 4 -5 7 -7.5 9L-3.5 9.6C-1.5 7 0 4 0 1ZM1 1C3 4 5 7 7.5 9L3.5 9.6C1.5 7 0 4 0 1Z" fill="${deep}"/><path d="M0 0C-3 -5.5 -8.5 -8 -10.8 -6C-12.6 -4 -12.6 3.4 -10.8 5C-8.5 7 -3 4.5 0 0C3 -5.5 8.5 -8 10.8 -6C12.6 -4 12.6 3.4 10.8 5C8.5 7 3 4.5 0 0Z" fill="${fill}"/><path d="M-3 -0.6L-7.4 -2M-3 0.8L-7 2.2M3 -0.6L7.4 -2M3 0.8L7 2.2" stroke="${deep}" stroke-width="1.1" stroke-linecap="round"/><rect x="-2.7" y="-3" width="5.4" height="6" rx="2.4" fill="${deep}"/></g>`;

  if (hat === 'beanie')
    s +=
      shadow(48.6, 3.5) +
      shape(crown(rx + 1.4, 44, 12.5), out) +
      [-0.52, 0, 0.52]
        .map(
          (k) =>
            `<path d="M${f(cx + k * rx * 1.15)} 38Q${f(cx + k * rx * 1.05)} 24 ${f(cx + k * 8)} 16.5" fill="none" stroke="${outDeep}" stroke-width="1.5" stroke-linecap="round" opacity=".7"/>`,
        )
        .join('') +
      ribbed(43.5, outDeep, out);
  if (hat === 'bobble') {
    const d = crown(rx + 1.4, 44, 15.5);
    s +=
      shadow(48.6, 3.5) +
      `<defs><clipPath id="${id}h"><path d="${d}"/></clipPath></defs>` +
      shape(d, out) +
      `<g clip-path="url(#${id}h)">${strip(rx + 4, 34.5, 3.5, 3.6, white, 'butt')}${strip(rx + 4, 26, 3.5, 3.6, white, 'butt')}</g>` +
      ribbed(43.5, outDeep, out) +
      `<circle cx="50" cy="15" r="6.4" fill="${trim}"/>` +
      [0, 60, 120, 180, 240, 300]
        .map((a) => {
          const rad = (a * Math.PI) / 180;
          return `<circle cx="${f(50 + 5 * Math.cos(rad))}" cy="${f(15 + 5 * Math.sin(rad))}" r="2.6" fill="${trim}"/>`;
        })
        .join('');
  }
  if (hat === 'sunhat')
    s +=
      shadow(48, 3.4) +
      shape(crown(rx * 0.9, 40, 13), out) +
      strip(rx * 0.9, 35, 2.4, 6, trim, 'butt') +
      `<path d="M${f(cx - rx - 11.5)} 46.5C${f(cx - rx - 4)} 33.5 ${f(cx - 14)} 34.5 50 34.5C${f(cx + 14)} 34.5 ${f(cx + rx + 4)} 33.5 ${f(cx + rx + 11.5)} 46.5C${f(cx + rx)} 42 ${f(cx + 14)} 42 50 42C${f(cx - 14)} 42 ${f(cx - rx)} 42 ${f(cx - rx - 11.5)} 46.5Z" fill="${out}" stroke="${out}" stroke-width="3" stroke-linejoin="round"/>` +
      `<path d="M${f(cx - rx - 6.5)} 43.2C${f(cx - rx + 2)} 38.6 ${f(cx - 14)} 38.6 50 38.6C${f(cx + 14)} 38.6 ${f(cx + rx - 2)} 38.6 ${f(cx + rx + 6.5)} 43.2" fill="none" stroke="${outDeep}" stroke-width="1.2" stroke-linecap="round"/>`;
  if (hat === 'bucket') {
    const [a, b] = [rx * 0.76, rx * 0.95];
    s +=
      shadow(49, 3.6) +
      `<path d="M${f(cx - b)} 40L${f(cx - a)} 19Q${f(cx - a + 1)} 14.5 ${f(cx - a + 7)} 14Q50 12.6 ${f(cx + a - 7)} 14Q${f(cx + a - 1)} 14.5 ${f(cx + a)} 19L${f(cx + b)} 40Z" fill="${out}"/>` +
      `<path d="${curve(b, 37.5, 3)}L${f(cx + rx + 7)} 47.5Q50 38 ${f(cx - rx - 7)} 47.5Z" fill="${outDeep}" stroke="${outDeep}" stroke-width="2.6" stroke-linejoin="round"/>` +
      [0.33, 0.7].map((k) => strip(b + (rx + 7 - b) * k, 37.5 + 10 * k, 3 + 1.6 * k, 0.9, out)).join('') +
      `<circle cx="${f(cx - a + 7)}" cy="27" r="1.1" fill="${outDeep}"/><circle cx="${f(cx - a + 11.5)}" cy="26.4" r="1.1" fill="${outDeep}"/>`;
  }
  if (hat === 'cap') {
    const w = rx * 0.94;
    s +=
      shadow(50.5, 1.4) +
      `<path d="${crown(rx, 42.5, 14)}" fill="${out}" stroke="${out}" stroke-width="2.4" stroke-linejoin="round"/>` +
      `<path d="M50 14V37M${f(cx - rx * 0.62)} 39Q${f(cx - rx * 0.62)} 22 ${f(cx - 5)} 14.5M${f(cx + rx * 0.62)} 39Q${f(cx + rx * 0.62)} 22 ${f(cx + 5)} 14.5" fill="none" stroke="${outDeep}" stroke-width="1.2"/>` +
      `<circle cx="50" cy="13.2" r="2.3" fill="${outDeep}"/>` +
      `<circle cx="50" cy="27" r="5" fill="${trim}"/>` +
      `<path d="M${f(cx - w)} 43Q50 32.5 ${f(cx + w)} 43Q${f(cx + w + 1.5)} 49.4 ${f(cx + w - 4)} 48.8Q50 44 ${f(cx - w + 4)} 48.8Q${f(cx - w - 1.5)} 49.4 ${f(cx - w)} 43Z" fill="${outDeep}" stroke="${outDeep}" stroke-width="1.6" stroke-linejoin="round"/>`;
  }
  // With too little hair to hold one, a bow or a clip sits on a thin band.
  const bare = ['none', 'curl', 'wisps', 'tuft', 'mohawk'].includes(style);
  if (bare && (hat === 'bow' || hat === 'clip'))
    s += onHead(0.6, strip(rx, 39.5, 4.2, 2.4, hat === 'bow' ? out : outSoft));
  if (hat === 'bow') s += bow(cx + rx * 0.5, top + 5.5, 20, 0.95);
  if (hat === 'headband') {
    const p = on(rx * 0.87, 38, 4.6, 0.2);
    s +=
      onHead(1.2, strip(rx, 40.5, 5.4, 4.8, out)) +
      leafAt(p.x - 2, p.y - 3, 205) +
      leafAt(p.x + 2, p.y - 3, -40) +
      flower(p.x, p.y - 0.5, 3.9);
  }
  if (hat === 'earflap')
    s +=
      shadow(49.4, 3.5) +
      [-1, 1]
        .map((k) => {
          const x = (d: number) => f(cx + k * (rx + d));
          return `<path d="M${x(-1)} 64V72" stroke="${outDeep}" stroke-width="1.6" stroke-linecap="round"/><circle cx="${x(-1)}" cy="73.5" r="2.5" fill="${trim}"/><path d="M${x(-7)} 42C${x(-6.5)} 53 ${x(-6)} 66 ${x(-1)} 66C${x(4.5)} 66 ${x(5.5)} 54 ${x(2.5)} 42Z" fill="${out}"/>`;
        })
        .join('') +
      shape(crown(rx + 2, 44, 12.5), out) +
      strip(rx - 0.5, 43.5, 3.5, 9.5, trim) +
      [0.02, 0.18, 0.34, 0.5, 0.66, 0.82, 0.98]
        .flatMap((t) => {
          const p = on(rx, 43.5, 3.5, t);
          return [-3, 3].map((d) => `<circle cx="${f(p.x)}" cy="${f(p.y + d)}" r="3" fill="${trim}"/>`);
        })
        .join('');
  if (hat === 'beret')
    s +=
      shadow(44.4, 5) +
      `<path d="M49 16Q48.5 12.5 51.5 10.5" fill="none" stroke="${outDeep}" stroke-width="2.6" stroke-linecap="round"/>` +
      `<path d="M${f(cx - rx + 1.5)} 41.5C${f(cx - rx - 13)} 39 ${f(cx - rx - 11)} 18.5 42 15.5C60 12 ${f(cx + rx + 7)} 20 ${f(cx + rx - 1.5)} 41.5Q50 31.5 ${f(cx - rx + 1.5)} 41.5Z" fill="${out}"/>` +
      `<path d="M${f(cx - rx - 2)} 34C${f(cx - rx - 2)} 27 ${f(cx - rx + 5)} 22.5 ${f(cx - rx + 12)} 21" fill="none" stroke="${outSoft}" stroke-width="2.2" stroke-linecap="round"/>` +
      strip(rx - 2, 41.2, 5, 4.4, outDeep);
  if (hat === 'bonnet') {
    const [ox, oy, w, h] = [50, 56, rx - 3.4, 25.2];
    const hole = `M${f(ox - w)} ${oy}A${f(w)} ${h} 0 0 0 ${f(ox + w)} ${oy}A${f(w)} ${h} 0 0 0 ${f(ox - w)} ${oy}Z`;
    s +=
      `<path fill-rule="evenodd" d="M${f(cx - rx - 8.5)} 50A${f(rx + 8.5)} 36 0 0 1 ${f(cx + rx + 8.5)} 50C${f(cx + rx + 8.5)} 72 ${f(cx + 16)} 86 50 86C${f(cx - 16)} 86 ${f(cx - rx - 8.5)} 72 ${f(cx - rx - 8.5)} 50Z${hole}" fill="${out}"/>` +
      `<path d="M${f(cx - rx + 1)} 33Q50 11 ${f(cx + rx - 1)} 33" fill="none" stroke="${outDeep}" stroke-width="1.4" stroke-linecap="round"/>` +
      `<path d="M${f(ox - w - 1)} ${oy}A${f(w + 1)} ${h + 1} 0 0 1 ${f(ox + w + 1)} ${oy}A${f(w + 1)} ${h + 1} 0 0 1 ${f(ox - w - 1)} ${oy}Z" fill="none" stroke="${trim}" stroke-width="4.6"/>` +
      Array.from({ length: 28 }, (_, i) => {
        const rad = ((i * 360) / 28) * (Math.PI / 180);
        return `<circle cx="${f(ox + (w + 2.6) * Math.cos(rad))}" cy="${f(oy + (h + 2.6) * Math.sin(rad))}" r="3.1" fill="${trim}"/>`;
      }).join('') +
      bow(50, 86, 0, 0.72, trim, tone(mixHex(outRaw === A.white ? A.outfit[0] : A.white, A.black, 0.14)));
  }
  if (hat === 'flowers') {
    const at = (t: number) => on(rx * 0.9, 37.5, 5.6, t);
    s +=
      onHead(1.2, strip(rx * 0.9, 37.5, 5.6, 1.8, leaf)) +
      [0.02, 0.2, 0.4, 0.6, 0.8, 0.98]
        .map((t, i) => leafAt(at(t).x, at(t).y, (i % 2 ? 35 : -70) + (t > 0.5 ? 0 : 180), 0.8))
        .join('') +
      [0.1, 0.3, 0.5, 0.7, 0.9]
        .map((t, i) => flower(at(t).x, at(t).y, i === 2 ? 3.2 : 2.7, i % 2 ? outSoft : white))
        .join('');
  }
  if (hat === 'clip')
    s += `<g transform="translate(${f(cx + rx * 0.52)} ${f(cy - ry * 0.6)}) rotate(20) scale(1.05)"><path d="M0 5.6C-3.6 2.8 -6.2 0.6 -6.2 -2.2C-6.2 -6 -1.6 -6.8 0 -3.4C1.6 -6.8 6.2 -6 6.2 -2.2C6.2 0.6 3.6 2.8 0 5.6Z" fill="${out}" stroke="${outDeep}" stroke-width="1.2" stroke-linejoin="round"/><path d="M-3.8 -2.4Q-3.6 -4 -2.4 -4.2" fill="none" stroke="${outPale}" stroke-width="1.3" stroke-linecap="round"/></g>`;

  return {
    back: placed(back + close),
    eyes: placed(open() + eyeLayer + close),
    smile: placed(open() + smileLayer + close),
    front: placed(open() + s + close),
  };
}
