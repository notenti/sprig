import { describe, expect, it } from 'vite-plus/test';
import {
  courseDay,
  courseIsOver,
  dueTimes,
  isValidCell,
  MEDICINES,
  readTimes,
  scheduleOf,
  slotsAround,
  timesCell,
} from '../src/index.ts';

// Local times, as the phones use them.
const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m).getTime();
const ROW = '0b6c2c3e-7f1a-4d2b-9a3e-1c2d3e4f5a6b';
const twiceDaily = { times: '[480,1200]', startDay: at(1, 0), days: 10, createdAt: at(1, 9) };

describe("a medicine's times of day", () => {
  it('reads and writes them sorted, once each', () => {
    expect(timesCell([1200, 480, 480])).toBe('[480,1200]');
    expect(readTimes('[1200,480]')).toEqual([480, 1200]);
    expect(timesCell([])).toBeNull();
  });

  it("leaves out what it can't read", () => {
    expect(readTimes('not json')).toEqual([]);
    expect(readTimes('{"a":1}')).toEqual([]);
    expect(readTimes('[480,-1,1440,7.5,"8"]')).toEqual([480]);
    expect(readTimes(undefined)).toEqual([]);
  });

  it('is a text cell the server takes', () => {
    expect(isValidCell(MEDICINES, ROW, 'times', '[480,1200]')).toBe(true);
    expect(isValidCell(MEDICINES, ROW, 'startDay', at(1, 0))).toBe(true);
    expect(isValidCell(MEDICINES, ROW, 'days', 10)).toBe(true);
    expect(isValidCell(MEDICINES, ROW, 'days', '10')).toBe(false);
  });
});

describe('a schedule', () => {
  it('is none for a medicine given as needed', () => {
    expect(scheduleOf({ createdAt: at(1, 9) })).toBeNull();
    expect(scheduleOf({ times: '[]', createdAt: at(1, 9) })).toBeNull();
  });

  it('starts the day it was set up when no first day is set', () => {
    expect(scheduleOf({ times: '[480]', createdAt: at(3, 15) })?.startDay).toBe(at(3, 0));
  });

  it("is due at its times, on the course's days only", () => {
    const s = scheduleOf(twiceDaily)!;
    expect(dueTimes(s, at(1, 0), at(3, 0))).toEqual([at(1, 8), at(1, 20), at(2, 8), at(2, 20)]);
    expect(dueTimes(s, at(10, 12), at(13, 0))).toEqual([at(10, 20)]);
    expect(dueTimes(s, at(0, 0), at(1, 0))).toEqual([]);
  });

  it("counts the course's days and knows when it's over", () => {
    const s = scheduleOf(twiceDaily)!;
    expect(courseDay(s, at(3, 12))).toEqual({ day: 3, of: 10 });
    expect(courseDay(s, at(11, 1))).toBeNull();
    expect(courseIsOver(s, at(10, 23, 59))).toBe(false);
    expect(courseIsOver(s, at(11, 0))).toBe(true);
    expect(courseIsOver(scheduleOf({ times: '[480]', createdAt: at(1, 9) })!, at(30, 0))).toBe(false);
  });
});

describe('which dose a due time got', () => {
  const s = scheduleOf(twiceDaily)!;

  it('counts a dose given a little early or late for the nearest due time', () => {
    const { previous, current, next } = slotsAround(s, [at(2, 7, 30)], at(2, 9));
    expect(current).toMatchObject({ due: at(2, 8), given: at(2, 7, 30) });
    expect(previous).toMatchObject({ due: at(1, 20), given: null });
    expect(next).toMatchObject({ due: at(2, 20), given: null });
  });

  it('moves on to the next due time halfway there', () => {
    // 8 AM and 8 PM: the windows meet at 2 PM and 2 AM.
    expect(slotsAround(s, [], at(2, 13, 59)).current?.due).toBe(at(2, 8));
    expect(slotsAround(s, [], at(2, 14)).current?.due).toBe(at(2, 20));
    expect(slotsAround(s, [at(2, 13)], at(2, 15)).previous?.given).toBe(at(2, 13));
  });

  it("has nothing current before the course starts or after it's over", () => {
    const before = slotsAround(s, [], at(1, 1));
    expect(before.current).toBeNull();
    expect(before.next?.due).toBe(at(1, 8));
    const after = slotsAround(s, [at(10, 20)], at(12, 9));
    expect(after.current).toBeNull();
    expect(after.previous).toMatchObject({ due: at(10, 20), given: at(10, 20) });
  });

  it('takes once a day as a day either side', () => {
    const daily = scheduleOf({ times: '[480]', createdAt: at(1, 7) })!;
    const { current, next } = slotsAround(daily, [at(2, 10)], at(2, 19));
    expect(current).toMatchObject({ due: at(2, 8), given: at(2, 10) });
    expect(next?.due).toBe(at(3, 8));
    expect(slotsAround(daily, [], at(2, 20)).current?.due).toBe(at(3, 8));
  });
});
