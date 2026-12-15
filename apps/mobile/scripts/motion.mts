// Holds Sprig's motion to what docs/motion.md says it is. `npm test` runs it with --check.
//
//   node apps/mobile/scripts/motion.mts           # the report: every spring, how it feels, where it's used
//   node apps/mobile/scripts/motion.mts --check   # fail if a spring drifts from its intent or a rule is broken
//
// Springs (src/ui/physics.ts): each one is stepped through its physics and must still feel as its intent says, within
// 1 point of overshoot and 15 % of settle time. So a spring is never tuned on the spot: change its intent, on purpose.
//
// Rules, over every file in src/:
// - Haptics only through `haptic` (src/ui/haptics.ts): the same thing always feels the same.
// - No spring config written inline (`stiffness:`, `damping:`): every spring is a named token.
// - No React Native `Animated`: motion runs on the UI thread, with Reanimated.
// - Anything that loops (`withRepeat`) sits in a file that reads Reduce Motion.
// - No `opacity: pressed ?` blink: things answer a press through `Press` (src/ui/press.tsx), which fades back.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { INTENT, SPRINGS, measure, type SpringName } from '../src/ui/physics.ts';

const ROOT = join(import.meta.dirname, '..');
const SRC = join(ROOT, 'src');
const check = process.argv.includes('--check');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}
const sources = files(SRC).map((p) => ({ path: relative(ROOT, p), text: readFileSync(p, 'utf8') }));

const problems: string[] = [];

// Springs.
const rows: string[][] = [];
for (const name of Object.keys(SPRINGS) as SpringName[]) {
  const m = measure(SPRINGS[name]);
  const want = INTENT[name];
  const uses = sources.reduce((n, f) => n + (f.text.match(new RegExp(`SPRINGS\\.${name}\\b`, 'g'))?.length ?? 0), 0);
  rows.push([
    name,
    `${(m.overshoot * 100).toFixed(1)} %`,
    `${m.settleMs} ms`,
    m.ratio.toFixed(2),
    String(uses),
    want.why,
  ]);
  if (Math.abs(m.overshoot - want.overshoot) > 0.01)
    problems.push(
      `SPRINGS.${name} goes ${(m.overshoot * 100).toFixed(1)} % over; its intent is ${(want.overshoot * 100).toFixed(1)} %`,
    );
  if (Math.abs(m.settleMs - want.settleMs) > want.settleMs * 0.15)
    problems.push(`SPRINGS.${name} settles in ${m.settleMs} ms; its intent is ${want.settleMs} ms`);
}

// Rules.
const rule = (re: RegExp, why: string, except: (path: string, text: string) => boolean = () => false) => {
  for (const f of sources) {
    if (except(f.path, f.text)) continue;
    f.text.split('\n').forEach((line, i) => {
      if (re.test(line)) problems.push(`${f.path}:${i + 1}: ${why}`);
    });
  }
};
rule(/from 'expo-haptics'/, 'haptics go through `haptic` (src/ui/haptics.ts)', (p) => p === 'src/ui/haptics.ts');
rule(
  /\b(stiffness|damping)\s*:\s*\d/,
  'a spring is a named token in src/ui/physics.ts, not written inline',
  (p) => p === 'src/ui/physics.ts',
);
rule(
  /import\s*\{[^}]*\bAnimated\b[^}]*\}\s*from 'react-native'/,
  'motion runs on the UI thread: Reanimated, not React Native Animated',
);
rule(/withRepeat\(/, 'something that loops must stop under Reduce Motion', (_p, text) =>
  /useReduceMotion\(\)/.test(text),
);
rule(
  /opacity:\s*pressed\s*\?/,
  'answer a press with `Press` (src/ui/press.tsx), which fades back rather than blinking',
);

if (!check) {
  const w = rows[0].map((_, c) =>
    Math.max(...[['spring', 'over', 'settles', 'ζ', 'uses', 'why'], ...rows].map((r) => r[c].length)),
  );
  const line = (r: string[]) => r.map((v, c) => (c === r.length - 1 ? v : v.padEnd(w[c]))).join('  ');
  console.log(line(['spring', 'over', 'settles', 'ζ', 'uses', 'why']));
  rows.forEach((r) => console.log(line(r)));
  console.log();
}
if (problems.length) {
  console.error(problems.map((p) => `✗ ${p}`).join('\n'));
  process.exit(1);
}
console.log(`Motion: ${rows.length} springs as intended, every rule kept.`);
