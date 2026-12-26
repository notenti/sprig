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

/** Where the eyes' line sits in the drawing, as a share of its height: blinks and squints close toward it. */
export const EYE_LINE = (62 + (55 - 62) * 1.12) / 100;

/** The face in layers. `smile` is the eyes as happy arcs, shown in place of `eyes` while the face smiles back. */
export type FaceLayers = { back: string; eyes: string; smile: string; front: string };

/**
 * The face as three SVG documents drawn on top of each other, in this palette's light, dark or
 * Midnight: `back` (the background, head, hair, brows, cheeks, nose
 * and mouth), `eyes` (and `smile`, the eyes smiling), and `front` (a hat, which covers the brows under its band). `asleep` closes the eyes.
 */
export function faceLayers(t: Face, c: Palette, { asleep = false }: { asleep?: boolean } = {}): FaceLayers {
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
        [30, 92],
        [40, 97],
        [60, 97],
        [70, 92],
        [50, 99],
        [36, 88],
        [64, 88],
      ]
        .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.7" fill="${outPale}"/>`)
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
  const cap = (edge: number, ctl: number, side = 0) => {
    const x = hx(edge) + 0.5;
    return `<path d="M${f(cx - x)} ${f(cy - edge)}A${f(rx + 0.5)} ${ry + 0.5} 0 0 1 ${f(cx + x)} ${f(cy - edge)}C${f(cx + x * 0.6 + side)} ${f(cy - ctl)} ${f(cx - x * 0.6 + side)} ${f(cy - ctl)} ${f(cx - x)} ${f(cy - edge)}Z" fill="${hair}"/>`;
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
    s += `<path d="M41 ${f(top + 3)}L44.5 ${f(top - 8)}L49 ${f(top + 1)}L52 ${f(top - 12)}L55.5 ${f(top + 1)}L60 ${f(top - 7)}L61 ${f(top + 4)}Q50 ${f(top - 1)} 41 ${f(top + 3)}Z" fill="${hair}" stroke="${hair}" stroke-width="2" stroke-linejoin="round"/>`;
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
  if (style === 'bowl')
    s += `<path d="M${f(cx - rx - 0.6)} ${cy + 1}A${f(rx + 0.6)} ${ry + 0.6} 0 0 1 ${f(cx + rx + 0.6)} ${cy + 1}L${f(cx + rx * 0.72)} ${f(cy - ry * 0.3)}Q50 ${f(cy - ry * 0.26)} ${f(cx - rx * 0.72)} ${f(cy - ry * 0.3)}Z" fill="${hair}"/>`;
  if (style === 'puffs')
    s +=
      (above
        ? [-1, 1].map((k) => `<circle cx="${f(cx + k * rx * 0.6)}" cy="${f(top + 2)}" r="9" fill="${hair}"/>`).join('')
        : '') + cap(ry * 0.4, ry * 0.7);
  if (style === 'pigtails')
    s +=
      cap(ry * 0.3, ry * 0.66) +
      [-1, 1]
        .map((k) => {
          const x = f(cx + k * (rx + 3));
          return `<ellipse cx="${x}" cy="${cy - 10}" rx="5" ry="7" transform="rotate(${k * 25} ${x} ${cy - 10})" fill="${hair}"/><circle cx="${f(cx + k * (rx - 1))}" cy="${cy - 13}" r="2.4" fill="${out}"/>`;
        })
        .join('');
  if (style === 'sidepart') {
    const x = hx(ry * 0.15) + 0.5;
    s += `<path d="M${f(cx - x)} ${f(cy - ry * 0.15)}A${f(rx + 0.5)} ${ry + 0.5} 0 0 1 ${f(cx + x)} ${f(cy - ry * 0.15)}Q${f(cx + rx * 0.5)} ${f(cy - ry * 0.6)} ${f(cx - rx * 0.3)} ${f(cy - ry * 0.72)}Q${f(cx - rx * 0.7)} ${f(cy - ry * 0.55)} ${f(cx - x)} ${f(cy - ry * 0.15)}Z" fill="${hair}"/><path d="M${f(cx - rx * 0.3)} ${f(cy - ry * 0.72)}Q${f(cx - rx * 0.2)} ${f(cy - ry * 0.9)} ${f(cx - rx * 0.05)} ${f(cy - ry * 0.98)}" stroke="${tone(mixHex(hairRaw, A.white, 0.25))}" stroke-width="1.4" fill="none" stroke-linecap="round"/>`;
  }
  if (style === 'coils') {
    s += cap(ry * 0.3, ry * 0.66);
    const coil = tone(mixHex(hairRaw, A.black, 0.25));
    for (const [a, d] of [
      [200, 2],
      [222, 4],
      [244, 5],
      [270, 5.5],
      [296, 5],
      [318, 4],
      [340, 2],
      [235, 10],
      [270, 11],
      [305, 10],
    ]) {
      const rad = (a * Math.PI) / 180;
      s += `<circle cx="${f(cx + (rx - d) * Math.cos(rad))}" cy="${f(cy + (ry - d) * Math.sin(rad))}" r="2.6" fill="${coil}"/>`;
    }
  }

  if (style === 'spiky') {
    s += cap(ry * 0.3, ry * 0.62);
    if (above) {
      let d = `M${f(cx - rx * 0.72)} ${f(top + 7)}`;
      for (let k = -3; k <= 3; k++) {
        const x = 50 + k * 6;
        d += `L${f(x - 1)} ${f(top - 6 + Math.abs(k) * 1.6)}L${f(x + 3)} ${f(top + 3)}`;
      }
      s += `<path d="${d}L${f(cx + rx * 0.72)} ${f(top + 7)}Z" fill="${hair}" stroke="${hair}" stroke-width="1.6" stroke-linejoin="round"/>`;
    }
  }
  if (style === 'waves')
    s +=
      cap(ry * 0.15, ry * 0.55) +
      [
        [-12, 40.5],
        [0, 41.5],
        [12, 40.5],
      ]
        .map(([d, y]) => `<circle cx="${50 + d}" cy="${y}" r="5.6" fill="${hair}"/>`)
        .join('');
  if (style === 'bob')
    s +=
      [-1, 1]
        .map(
          (k) =>
            `<rect x="${f(cx + k * (rx - 1) - 4.5)}" y="${cy - 12}" width="9" height="22" rx="4.5" fill="${hair}"/>`,
        )
        .join('') + cap(ry * 0.1, ry * 0.42);
  if (style === 'ponytail')
    s +=
      (above
        ? `<ellipse cx="${f(cx + rx + 1)}" cy="${cy - 17}" rx="5.5" ry="9" transform="rotate(38 ${f(cx + rx + 1)} ${cy - 17})" fill="${hair}"/>`
        : '') +
      cap(ry * 0.3, ry * 0.66) +
      (above ? `<circle cx="${f(cx + rx * 0.72)}" cy="${cy - 20}" r="2.6" fill="${out}"/>` : '');
  if (style === 'buzz') s += `<g opacity=".55">${cap(ry * 0.05, ry * 0.5)}</g>`;
  if (style === 'mohawk' && above)
    s += `<path d="M45 ${f(top + 9)}Q45.5 ${f(top - 8)} 50 ${f(top - 10)}Q54.5 ${f(top - 8)} 55 ${f(top + 9)}Z" fill="${hair}"/>`;

  // Eyes, in their own layer.
  let back = s;
  s = '';
  const gap = lerp(9.6, 11.6, t.eyeGap),
    es = lerp(3.2, 4, t.eyeSize),
    ey = 55,
    L = 50 - gap,
    R = 50 + gap;
  const eyes = asleep ? 'sleepy' : FACE_PARTS.eyes[t.eyes];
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
        .map((k) => {
          const x = k < 0 ? L - es * 0.7 : R + es * 0.7;
          return `<path d="M${f(x)} ${f(ey - es * 0.7)}l${f(k * 2)} ${f(-1.8)}" stroke="${ink}" stroke-width="1.4" stroke-linecap="round"/>`;
        })
        .join('');
  if (eyes === 'lidded')
    s += [L, R]
      .map(
        (x) =>
          dot(x) +
          `<path d="M${f(x - es - 0.6)} ${ey}A${f(es + 0.6)} ${f(es + 0.6)} 0 0 1 ${f(x + es + 0.6)} ${ey}Z" fill="${skin}"/><path d="M${f(x - es - 0.6)} ${ey}H${f(x + es + 0.6)}" stroke="${ink}" stroke-width="1.6" stroke-linecap="round"/>`,
      )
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
        return brow(`M${f(x - 3 * k)} ${f(by + 0.8)}Q${f(x - 0.6 * k)} ${f(by - 2.6)} ${f(x + 3 * k)} ${f(by - 0.2)}`);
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
    s += `<ellipse cx="50" cy="${my + 1}" rx="8.5" ry="5" fill="${tone(shield)}"/><circle cx="50" cy="${my + 1.4}" r="3.3" fill="none" stroke="${tone(mixHex(shield, A.black, 0.3))}" stroke-width="1.9"/>`;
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
  // Hats, in front: a hat's band covers the brows under it.
  const band = (y: number) =>
    `<rect x="${f(cx - rx - 3)}" y="${y}" width="${f(2 * rx + 6)}" height="9" rx="4.5" fill="${outDeep}"/>`;
  const dome = `<path d="M${f(cx - rx - 2)} 45A${f(rx + 2)} 31 0 0 1 ${f(cx + rx + 2)} 45Z" fill="${out}"/>`;
  if (hat === 'beanie')
    s +=
      dome +
      band(40) +
      [-15, -5, 5, 15]
        .map((d) => `<rect x="${50 + d - 0.7}" y="41.5" width="1.4" height="6" rx=".7" fill="${out}" opacity=".6"/>`)
        .join('');
  if (hat === 'bobble')
    s +=
      dome +
      `<path d="M${f(cx - rx + 1)} 33H${f(cx + rx - 1)}M${f(cx - rx + 6)} 25H${f(cx + rx - 6)}" stroke="${white}" stroke-width="3.4"/>` +
      band(40) +
      `<circle cx="50" cy="${f(top - 4)}" r="6" fill="${white}"/>`;
  if (hat === 'sunhat')
    s += `<path d="M${f(cx - rx * 0.8)} 39A${f(rx * 0.8)} 22 0 0 1 ${f(cx + rx * 0.8)} 39Z" fill="${out}"/><ellipse cx="50" cy="39" rx="${f(rx + 12)}" ry="6.5" fill="${out}"/><rect x="${f(cx - rx * 0.8)}" y="33.5" width="${f(rx * 1.6)}" height="4" fill="${outDeep}"/>`;
  if (hat === 'bucket')
    s += `<path d="M${f(cx - rx * 0.78)} 41L${f(cx - rx * 0.64)} 22Q50 18 ${f(cx + rx * 0.64)} 22L${f(cx + rx * 0.78)} 41Z" fill="${out}"/><path d="M${f(cx - rx - 6)} 46L${f(cx - rx * 0.8)} 39H${f(cx + rx * 0.8)}L${f(cx + rx + 6)} 46Q50 41 ${f(cx - rx - 6)} 46Z" fill="${outDeep}"/>`;
  if (hat === 'cap')
    s += `<path d="M${f(cx - rx - 1)} 44A${f(rx + 1)} 29 0 0 1 ${f(cx + rx + 1)} 44Z" fill="${out}"/><path d="M${f(cx - rx - 1)} 44Q${f(cx - rx - 12)} 43 ${f(cx - rx - 14)} 48Q${f(cx - rx - 4)} 49 ${f(cx - rx + 4)} 46Z" fill="${outDeep}"/><circle cx="50" cy="${f(top + 1)}" r="2" fill="${outDeep}"/>`;
  if (hat === 'bow')
    s += `<g transform="translate(${f(cx + rx * 0.55)} ${f(top + 5)}) rotate(18)"><path d="M0 0L-8.5 -5.5V5.5Z M0 0L8.5 -5.5V5.5Z" fill="${out}" stroke="${out}" stroke-width="2.4" stroke-linejoin="round"/><circle r="2.8" fill="${outDeep}"/></g>`;
  if (hat === 'headband')
    s +=
      `<path d="M${f(cx - rx + 2)} 40A${f(rx)} ${ry} 0 0 1 ${f(cx + rx - 2)} 40" fill="none" stroke="${out}" stroke-width="4"/><g transform="translate(${f(cx - rx * 0.55)} 30)">` +
      [0, 72, 144, 216, 288]
        .map(
          (a) =>
            `<circle cx="${f(3.6 * Math.cos((a * Math.PI) / 180))}" cy="${f(3.6 * Math.sin((a * Math.PI) / 180))}" r="3" fill="${trim}"/>`,
        )
        .join('') +
      `<circle r="2.2" fill="${tone(A.flower)}"/></g>`;

  if (hat === 'earflap')
    s +=
      [-1, 1]
        .map(
          (k) =>
            `<rect x="${f(cx + k * (rx - 1) - 5)}" y="42" width="10" height="19" rx="5" fill="${out}"/><path d="M${f(cx + k * (rx - 1))} 60V68" stroke="${outDeep}" stroke-width="1.6" stroke-linecap="round"/>`,
        )
        .join('') +
      dome +
      band(40);
  if (hat === 'beret')
    s += `<ellipse cx="48" cy="${f(top + 7)}" rx="${f(rx + 3)}" ry="8.5" transform="rotate(-8 48 ${f(top + 7)})" fill="${out}"/><circle cx="50" cy="${f(top - 1.5)}" r="2.2" fill="${outDeep}"/>`;
  if (hat === 'bonnet')
    s += `<path fill-rule="evenodd" d="M${f(cx - rx - 5)} ${cy + 14}V${cy}A${f(rx + 5)} ${ry + 5} 0 0 1 ${f(cx + rx + 5)} ${cy}V${cy + 14}Q${f(cx + rx)} ${cy + 16} ${f(cx + rx - 3)} ${cy + 12}Q${f(cx + rx - 2)} ${cy - 16} 50 ${cy - 17}Q${f(cx - rx + 2)} ${cy - 16} ${f(cx - rx + 3)} ${cy + 12}Q${f(cx - rx)} ${cy + 16} ${f(cx - rx - 5)} ${cy + 14}Z" fill="${out}"/><path d="M${f(cx - rx + 3)} ${cy + 12}Q${f(cx - rx + 2)} ${cy - 16} 50 ${cy - 17}Q${f(cx + rx - 2)} ${cy - 16} ${f(cx + rx - 3)} ${cy + 12}" fill="none" stroke="${trim}" stroke-width="2"/>`;
  const flower = (x: number, y: number, r: number) =>
    `<g transform="translate(${f(x)} ${f(y)})">` +
    [0, 72, 144, 216, 288]
      .map(
        (a) =>
          `<circle cx="${f(r * 1.2 * Math.cos((a * Math.PI) / 180))}" cy="${f(r * 1.2 * Math.sin((a * Math.PI) / 180))}" r="${r}" fill="${trim}"/>`,
      )
      .join('') +
    `<circle r="${f(r * 0.75)}" fill="${tone(A.flower)}"/></g>`;
  if (hat === 'flowers')
    s += [235, 262, 290]
      .map((a) => {
        const rad = (a * Math.PI) / 180;
        return flower(cx + (rx - 2) * Math.cos(rad), cy + (ry - 2) * Math.sin(rad), 2.4);
      })
      .join('');
  if (hat === 'clip')
    s += `<g transform="translate(${f(cx + rx * 0.5)} ${f(cy - ry * 0.62)}) rotate(-28)"><rect x="-5.5" y="-2" width="11" height="4" rx="2" fill="${out}"/><rect x="-5.5" y="-2" width="11" height="4" rx="2" fill="none" stroke="${outDeep}" stroke-width="1"/></g>`;

  return {
    back: placed(back + close),
    eyes: placed(open() + eyeLayer + close),
    smile: placed(open() + smileLayer + close),
    front: placed(open() + s + close),
  };
}
