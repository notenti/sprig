// Charts that move to their new values instead of jumping: when the Log changes range, a bar grows or shrinks and a
// line bends into its new shape, all on the UI thread (`useSharedTween`, read in worklets with `mixed`), so nothing
// waits on the JS thread. Numbers change at once: counting them redrew React every frame and dropped frames.
// Nothing moves with Reduce Motion.
import { useLayoutEffect, useRef } from 'react';
import { scheduleOnUI } from 'react-native-worklets';
import { Easing, type SharedValue, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useReduceMotion } from './theme';

const MS = 600;
/** Quick to leave, long to settle: an ease-out with a soft landing. */
export const MOTION = { duration: MS, easing: Easing.bezier(0.22, 1, 0.36, 1) };

export type SharedTween = { from: SharedValue<number[]>; to: SharedValue<number[]>; t: SharedValue<number> };

/**
 * `useTween` for the UI thread: `target` as shared values a worklet reads with `mixed`. The values change before the
 * next frame is drawn, so the first frame of a change is still the last frame of the old one.
 */
export function useSharedTween(target: readonly number[], { stride = 1 }: { stride?: number } = {}): SharedTween {
  const reduce = useReduceMotion();
  const from = useSharedValue<number[]>([...target]);
  const to = useSharedValue<number[]>([...target]);
  const t = useSharedValue(1);
  const latest = useRef(target);
  useLayoutEffect(() => {
    latest.current = target;
  });
  const key = target.join(',');
  useLayoutEffect(() => {
    // All on the UI thread: reading a shared value from the JS thread waits for the UI thread, a dozen charts a change.
    scheduleOnUI(retarget, { from, to, t }, [...latest.current], stride, reduce);
  }, [key, reduce, stride, from, to, t]);
  return { from, to, t };
}

/** A shared tween's values now, in a worklet. NaN stays a gap (`v !== v` is NaN: the worklets need no function for it). */
export function mixed(tw: SharedTween): number[] {
  'worklet';
  const f = tw.from.get();
  const o = tw.to.get();
  const p = tw.t.get();
  const out: number[] = [];
  for (let i = 0; i < o.length; i++) {
    const a = f[i];
    const b = o[i];
    out.push((b !== b) || a === undefined || (a !== a) ? b : a + (b - a) * p);
  }
  return out;
}

// Worklets are compiled to constants, not hoisted: each one is defined before the worklets that call it.

/** `values` stretched or squeezed to `n` (in rows of `stride`), each column read off the old ones by position. */
function resample(values: number[], n: number, stride: number): number[] {
  'worklet';
  if (values.length === n) return values;
  const rows = values.length / stride;
  const out = Math.round(n / stride);
  if (rows < 1 || rows % 1 !== 0 || out * stride !== n) {
    const gaps: number[] = [];
    for (let i = 0; i < n; i++) gaps.push(NaN);
    return gaps;
  }
  const next: number[] = [];
  for (let r = 0; r < out; r++) {
    const at = out === 1 ? 0 : (r / (out - 1)) * (rows - 1);
    const lo = Math.floor(at);
    const hi = Math.min(rows - 1, lo + 1);
    const f = at - lo;
    for (let s = 0; s < stride; s++) {
      const a = values[lo * stride + s];
      const b = values[hi * stride + s];
      next.push((a !== a) ? b : (b !== b) ? a : a + (b - a) * f);
    }
  }
  return next;
}

/** From wherever the tween is now to `next`. */
function retarget(tw: SharedTween, next: number[], stride: number, reduce: boolean) {
  'worklet';
  const old = tw.to.value;
  let unchanged = old.length === next.length && tw.t.value === 1;
  for (let i = 0; unchanged && i < next.length; i++) unchanged = old[i] === next[i] || ((old[i] !== old[i]) && (next[i] !== next[i]));
  if (unchanged) return;
  const shown = mixed(tw);
  tw.from.value = reduce ? next : resample(shown, next.length, stride);
  tw.to.value = next;
  tw.t.value = reduce ? 1 : withSequence(withTiming(0, { duration: 0 }), withTiming(1, MOTION));
}
