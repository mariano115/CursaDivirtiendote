import { describe, expect, it } from 'vitest';

import { EngineError, computeStreak } from '../src/index.js';

describe('computeStreak', () => {
  it('is empty without activity', () => {
    expect(computeStreak([], { now: '2026-11-10T12:00:00Z' })).toEqual({
      current: 0,
      longest: 0,
      lastActiveDay: undefined,
      activeToday: false,
    });
  });

  it('counts consecutive days and several activities in one day once', () => {
    const state = computeStreak(
      [
        '2026-11-08T10:00:00Z',
        '2026-11-09T08:00:00Z',
        '2026-11-09T22:00:00Z',
        '2026-11-10T01:00:00Z',
      ],
      { now: '2026-11-10T12:00:00Z' },
    );
    expect(state).toEqual({
      current: 3,
      longest: 3,
      lastActiveDay: '2026-11-10',
      activeToday: true,
    });
  });

  it('keeps the streak alive until the end of the day after the last activity', () => {
    const activity = ['2026-11-08T10:00:00Z', '2026-11-09T10:00:00Z'];
    expect(computeStreak(activity, { now: '2026-11-10T23:59:00Z' })).toMatchObject({
      current: 2,
      activeToday: false,
    });
    expect(computeStreak(activity, { now: '2026-11-11T00:00:00Z' })).toMatchObject({
      current: 0,
      longest: 2,
    });
  });

  it('a skipped day breaks the run but keeps the longest', () => {
    const state = computeStreak(
      [
        '2026-11-01T10:00:00Z',
        '2026-11-02T10:00:00Z',
        '2026-11-03T10:00:00Z',
        '2026-11-05T10:00:00Z',
        '2026-11-06T10:00:00Z',
      ],
      { now: '2026-11-06T20:00:00Z' },
    );
    expect(state).toMatchObject({ current: 2, longest: 3 });
  });

  it('the time zone decides where the day ends', () => {
    const activity = ['2026-11-01T23:00:00Z', '2026-11-02T01:00:00Z'];
    const now = '2026-11-02T12:00:00Z';
    expect(computeStreak(activity, { now })).toMatchObject({ current: 2, longest: 2 });
    // In Tokyo (UTC+9) both happen on 2 November.
    expect(computeStreak(activity, { now, timeZone: 'Asia/Tokyo' })).toMatchObject({
      current: 1,
      longest: 1,
      lastActiveDay: '2026-11-02',
    });
    // In Honolulu (UTC-10) they are on 1 November, 13:00 and 15:00.
    expect(computeStreak(activity, { now, timeZone: 'Pacific/Honolulu' })).toMatchObject({
      longest: 1,
      lastActiveDay: '2026-11-01',
    });
  });

  it('moving the learner to another zone can split or join days', () => {
    // Late-evening activity in Buenos Aires (UTC-3) lands on the next UTC day.
    const activity = [
      '2026-11-01T22:30:00-03:00',
      '2026-11-02T22:30:00-03:00',
      '2026-11-03T22:30:00-03:00',
    ];
    const now = '2026-11-03T23:00:00-03:00';
    expect(
      computeStreak(activity, { now, timeZone: 'America/Argentina/Buenos_Aires' }).longest,
    ).toBe(3);
    expect(computeStreak(activity, { now, timeZone: 'UTC' }).longest).toBe(3);
    // Two activities 2 hours apart across local midnight: 2 days in Buenos Aires, 1 in Madrid.
    const split = ['2026-11-01T23:30:00-03:00', '2026-11-02T00:30:00-03:00'];
    expect(computeStreak(split, { now, timeZone: 'America/Argentina/Buenos_Aires' }).longest).toBe(
      2,
    );
    expect(computeStreak(split, { now, timeZone: 'Europe/Madrid' }).longest).toBe(1);
  });

  it('is not fooled by daylight-saving days of 23 or 25 hours', () => {
    const zone = 'America/New_York';
    // Spring forward (8 March 2026, 23-hour day) and fall back (1 November 2026, 25-hour day).
    const spring = [
      '2026-03-07T23:30:00-05:00',
      '2026-03-08T23:30:00-04:00',
      '2026-03-09T00:10:00-04:00',
    ];
    expect(
      computeStreak(spring, { now: '2026-03-09T12:00:00-04:00', timeZone: zone }),
    ).toMatchObject({
      current: 3,
      longest: 3,
    });
    const fall = [
      '2026-10-31T00:30:00-04:00',
      '2026-11-01T00:30:00-04:00',
      '2026-11-01T23:30:00-05:00',
      '2026-11-02T00:30:00-05:00',
    ];
    expect(computeStreak(fall, { now: '2026-11-02T12:00:00-05:00', timeZone: zone })).toMatchObject(
      {
        current: 3,
        longest: 3,
      },
    );
  });

  it('accepts a Date as now', () => {
    const state = computeStreak(['2026-11-10T10:00:00Z'], {
      now: new Date('2026-11-10T12:00:00Z'),
    });
    expect(state).toMatchObject({ current: 1, longest: 1, activeToday: true });
  });

  it('M1: days after today count for neither the current nor the longest streak', () => {
    // "Today" is the 10th; the activity of the 11th and 12th is in the future (clock skew).
    const now = new Date('2026-11-10T12:00:00Z');
    const onlyFuture = computeStreak(['2026-11-11T10:00:00Z'], { now });
    expect(onlyFuture).toEqual({
      current: 0,
      longest: 0,
      lastActiveDay: undefined,
      activeToday: false,
    });
    const mixed = computeStreak(
      ['2026-11-09T10:00:00Z', '2026-11-11T10:00:00Z', '2026-11-12T10:00:00Z'],
      { now },
    );
    expect(mixed).toEqual({
      current: 1,
      longest: 1,
      lastActiveDay: '2026-11-09',
      activeToday: false,
    });
    const withToday = computeStreak(['2026-11-10T01:00:00Z', '2026-11-11T10:00:00Z'], { now });
    expect(withToday).toMatchObject({ current: 1, longest: 1, activeToday: true });
  });

  it('I4: an invalid now or activity instant is a typed invalid-argument error', () => {
    for (const now of ['nope', new Date(Number.NaN)]) {
      expect(() => computeStreak([], { now })).toThrow(
        expect.objectContaining({ code: 'invalid-argument' }) as Error,
      );
    }
    expect(() => computeStreak(['not a date'], { now: '2026-11-10T12:00:00Z' })).toThrow(
      expect.objectContaining({ code: 'invalid-argument' }) as Error,
    );
  });

  it('rejects an unknown time zone', () => {
    expect(() =>
      computeStreak([], { now: '2026-11-10T12:00:00Z', timeZone: 'Mars/Olympus' }),
    ).toThrow(expect.objectContaining({ code: 'invalid-time-zone' }) as Error);
    expect(() =>
      computeStreak([], { now: '2026-11-10T12:00:00Z', timeZone: 'Mars/Olympus' }),
    ).toThrow(EngineError);
  });
});
