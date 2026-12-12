// Figures and charts that move to their new values instead of jumping: when the Log changes day or range, a
// number counts to its new value, a bar grows or shrinks, a line bends into its new shape. Plain numbers tweened on
// the JS thread, a frame at a time, so any chart can draw from them; nothing moves with Reduce Motion.
import { useEffect, useRef, useState } from 'react';
import { useReduceMotion } from './theme';

const MS = 420;
const ease = (p: number) => 1 - Math.pow(1 - p, 3);

/**
 * `target`, eased from whatever was shown before. NaN is a gap (nothing to draw): it appears and disappears at once.
 * When the length changes, the old values are stretched over the new length first (in rows of `stride`, one row a
 * bar or a day), so 7 bars melt into 30 rather than jumping. A change of `snap` jumps straight to the target.
 */
export function useTween(target: readonly number[], { stride = 1, snap = '' }: { stride?: number; snap?: string } = {}): readonly number[] {
  const reduce = useReduceMotion();
  const [shown, setShown] = useState(target);
  const current = useRef(target);
  const latest = useRef({ target, snap });
  useEffect(() => {
    latest.current = { target, snap };
  });
  const key = target.join(',');
  const lastSnap = useRef(snap);
  useEffect(() => {
    const { target: to, snap: s } = latest.current;
    const jump = reduce || s !== lastSnap.current;
    lastSnap.current = s;
    const from = jump ? to : resample(current.current, to.length, stride);
    const now = current.current;
    if (now.length === to.length && now.every((v, i) => same(v, to[i]))) {
      current.current = to;
      return;
    }
    const start = Date.now();
    let frame = 0;
    const tick = () => {
      const p = jump ? 1 : Math.min(1, (Date.now() - start) / MS);
      const e = ease(p);
      const next = p === 1 ? to : to.map((v, i) => (Number.isNaN(v) || Number.isNaN(from[i]) ? v : from[i] + (v - from[i]) * e));
      current.current = next;
      setShown(next);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [key, reduce, stride]);
  return shown.length === target.length ? shown : target;
}

/** One number, eased. */
export function useTweenNumber(target: number) {
  return useTween([target])[0];
}

/**
 * A figure as text ("1h 23m", "8.7", "1.9 oz"), its numbers counting to their new values. When the shape of the text
 * changes ("59m" to "1h 2m", or "–"), it changes at once.
 */
export function useTweenText(value: string) {
  const parts = value.split(/(\d+(?:\.\d+)?)/);
  const numbers = parts.filter((_, i) => i % 2 === 1);
  const shape = parts.filter((_, i) => i % 2 === 0).join('#');
  const shown = useTween(numbers.map(Number), { snap: shape });
  if (shown.length !== numbers.length) return value;
  return parts
    .map((part, i) => {
      if (i % 2 === 0) return part;
      const k = (i - 1) / 2;
      const decimals = numbers[k].split('.')[1]?.length ?? 0;
      return shown[k].toFixed(decimals);
    })
    .join('');
}

const same = (a: number, b: number) => a === b || (Number.isNaN(a) && Number.isNaN(b));

/** `values` stretched or squeezed to `n` (in rows of `stride`), each column read off the old ones by position. */
function resample(values: readonly number[], n: number, stride: number): readonly number[] {
  if (values.length === n) return values;
  const rows = values.length / stride;
  const out = Math.round(n / stride);
  if (rows < 1 || !Number.isInteger(rows) || out * stride !== n) return Array.from({ length: n }, () => NaN);
  const next: number[] = [];
  for (let r = 0; r < out; r++) {
    const at = out === 1 ? 0 : (r / (out - 1)) * (rows - 1);
    const lo = Math.floor(at);
    const hi = Math.min(rows - 1, lo + 1);
    const f = at - lo;
    for (let s = 0; s < stride; s++) {
      const a = values[lo * stride + s];
      const b = values[hi * stride + s];
      next.push(Number.isNaN(a) ? b : Number.isNaN(b) ? a : a + (b - a) * f);
    }
  }
  return next;
}
