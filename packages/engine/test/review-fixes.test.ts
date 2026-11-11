import type { ProgressEvent } from '@reino/course-sdk';
import { describe, expect, it } from 'vitest';

import {
  createHintUsed,
  createMissionCompleted,
  createSettingRecorded,
  createTeardownVerified,
  createVerifiedMissionCompleted,
  deriveProgress,
  evaluateBadges,
  EngineError,
  MemoryProgressStore,
  type EngineErrorCode,
} from '../src/index.js';
import { compareEvents } from '../src/normalize.js';
import { demo, forja, receipt } from './fixtures/courses.js';
import { World } from './fixtures/helpers.js';

const NOW = '2026-11-10T20:00:00.000Z';
const opts = { now: NOW };

let counter = 0;
function ev(type: string, fields: Record<string, unknown>, at: string, id?: string): ProgressEvent {
  counter += 1;
  return {
    schemaVersion: 1,
    id: id ?? `rf-${String(counter)}`,
    courseId: 'forja',
    courseVersion: '1.2.0',
    at,
    type,
    ...fields,
  } as ProgressEvent; // Test helper: callers pass the fields the type requires.
}
const withXp = (event: ProgressEvent, xp: number) => ({ ...event, xp }) as ProgressEvent;
const completed = (missionId: string, xp: number, at: string, id?: string) =>
  ev('mission.completed', { missionId, xp }, at, id);
const teardown = (missionId: string, bonusXp: number, at: string, id?: string) =>
  ev('teardown.verified', { missionId, bonusXp, receipt: 'x' }, at, id);

function codeOf(fn: () => unknown): EngineErrorCode | 'no-error' {
  try {
    fn();
  } catch (error) {
    if (error instanceof EngineError) return error.code;
    throw error;
  }
  return 'no-error';
}

describe('I2: ids are globally unique and a conflict is never silent', () => {
  const a = completed('intro', 100, '2026-11-10T10:00:00Z', 'same-id');
  const b = { ...completed('intro', 50, '2026-11-10T11:00:00Z', 'same-id'), courseId: 'demo' };

  it('ignores an identical repetition (even with another key order) without reporting it', () => {
    const reordered = Object.fromEntries(Object.entries(a).reverse()) as ProgressEvent;
    const state = deriveProgress([forja, demo], [a, reordered, a], opts);
    expect(state.duplicates).toEqual([]);
    expect(state.courses.forja?.xp).toBe(100);
  });

  it('keeps the first event and reports the discarded one of a conflict, in any input order', () => {
    const forward = deriveProgress([forja, demo], [a, b], opts);
    const backward = deriveProgress([forja, demo], [b, a], opts);
    expect(forward.duplicates).toEqual([{ id: 'same-id', event: b, kept: a }]);
    expect(backward.duplicates).toEqual(forward.duplicates);
    expect(forward.courses.forja?.xp).toBe(100);
    expect(forward.courses.demo?.xp).toBe(0);
  });

  it('reports a conflict with an event of a course that is not loaded too', () => {
    const state = deriveProgress([forja], [a, b], opts);
    expect(state.duplicates.map((d) => d.id)).toEqual(['same-id']);
  });

  it('the store: identical append is a no-op, a conflicting one throws and changes nothing', async () => {
    const store = new MemoryProgressStore({ clock: () => new Date(NOW) });
    const seen: string[] = [];
    store.subscribe((e) => seen.push(e.id));
    await store.append(a);
    await store.append({ ...a });
    await expect(store.append(withXp(a, 5))).rejects.toMatchObject({
      code: 'duplicate-event-id',
    });
    expect(await store.all()).toEqual([a]);
    expect(seen).toEqual(['same-id']);
  });

  it('the store: initial conflicting events throw', () => {
    expect(
      () => new MemoryProgressStore({ clock: () => new Date(NOW), initial: [a, withXp(a, 1)] }),
    ).toThrow(expect.objectContaining({ code: 'duplicate-event-id' }) as Error);
  });

  it('the store: import tells identical repetitions from conflicts', async () => {
    const store = new MemoryProgressStore({ clock: () => new Date(NOW) });
    await store.append(a);
    const other = completed('trivia', 10, '2026-11-10T12:00:00Z', 'other');
    const document = JSON.stringify({
      format: 'reino-progress',
      version: 1,
      exportedAt: NOW,
      events: [a, withXp(a, 1), other, { nonsense: true }, other, withXp(other, 2)],
    });
    const summary = await store.import(document);
    expect(summary).toMatchObject({
      added: 1,
      skippedDuplicates: 4,
      identicalDuplicates: 2,
    });
    expect(summary.rejected).toHaveLength(1);
    expect(
      summary.conflicts.map((c) => [c.id, c.event.type === 'mission.completed' && c.event.xp]),
    ).toEqual([
      ['same-id', 1],
      ['other', 2],
    ]);
    expect((await store.all()).map((e) => e.id)).toEqual(['same-id', 'other']);
    // Replace mode starts clean: the same document no longer conflicts with the old content.
    const replaced = await store.import(
      JSON.stringify({ format: 'reino-progress', version: 1, exportedAt: NOW, events: [a] }),
      { mode: 'replace' },
    );
    expect(replaced).toMatchObject({ added: 1, identicalDuplicates: 0, conflicts: [] });
  });

  it('builders throw duplicate-event-id when newId returns an id that is already used', () => {
    const w = new World(forja);
    const first = w.add((c) => createSettingRecorded({ ...c, key: 'plan', value: 'free' }));
    const reuse = { ...w.ctx(), newId: () => first.id };
    expect(codeOf(() => createMissionCompleted({ ...reuse, missionId: 'intro' }))).toBe(
      'duplicate-event-id',
    );
    expect(codeOf(() => createSettingRecorded({ ...reuse, key: 'plan', value: 'paid' }))).toBe(
      'duplicate-event-id',
    );
  });

  it('receipt builders also refuse a newId that repeats within the same call', () => {
    const w = new World(forja);
    w.add((c) => createSettingRecorded({ ...c, key: 'plan', value: 'free' }));
    w.add((c) => createMissionCompleted({ ...c, missionId: 'intro' }));
    w.add((c) => createMissionCompleted({ ...c, missionId: 'trivia', score: 1 }));
    const constant = { ...w.ctx(), newId: () => 'constant-id' };
    expect(
      codeOf(() =>
        createVerifiedMissionCompleted({
          ...w.receiptInput('taller', receipt()),
          newId: constant.newId,
        }),
      ),
    ).toBe('duplicate-event-id');
    w.verify(receipt());
    const td = receipt({ kind: 'teardown', nonce: 'nonce-teardown-01' });
    expect(
      codeOf(() =>
        createTeardownVerified({ ...w.receiptInput('taller', td), newId: constant.newId }),
      ),
    ).toBe('duplicate-event-id');
  });

  it('evaluateBadges refuses a newId that is in use or repeats', () => {
    const w = new World(forja);
    w.add((c) => createSettingRecorded({ ...c, key: 'plan', value: 'free' }));
    w.add((c) => createMissionCompleted({ ...c, missionId: 'intro' }));
    w.add((c) => createSettingRecorded({ ...c, key: 'region', value: 'us-2' })); // 3 badges
    const clock = () => new Date(w.now);
    const taken = w.events[0]?.id ?? '';
    expect(codeOf(() => evaluateBadges([forja], w.events, { clock, newId: () => taken }))).toBe(
      'duplicate-event-id',
    );
    expect(codeOf(() => evaluateBadges([forja], w.events, { clock, newId: () => 'twice' }))).toBe(
      'duplicate-event-id',
    );
  });
});

describe('I3: events must agree with the manifest', () => {
  const base = [
    completed('intro', 100, '2026-11-10T09:00:00Z'),
    completed('trivia', 200, '2026-11-10T09:10:00Z'),
  ];

  it('caps the XP of a mission at the manifest XP and reports it', () => {
    const inflated = completed('intro', 100_000, '2026-11-10T09:00:00Z', 'big');
    const state = deriveProgress([forja], [inflated], opts);
    expect(state.courses.forja?.xp).toBe(100);
    expect(state.courses.forja?.missions.intro?.xp).toBe(100);
    expect(state.global.xp).toBe(100);
    expect(state.inconsistencies).toEqual([
      { event: inflated, reason: 'xp-capped', countedXp: 100 },
    ]);
    expect(state.orphans).toEqual([]);
  });

  it('keeps lower XP (hints) and never counts negative XP', () => {
    const state = deriveProgress(
      [forja],
      [
        completed('intro', 40, '2026-11-10T09:00:00Z'),
        completed('trivia', -30, '2026-11-10T09:10:00Z'),
      ],
      opts,
    );
    expect(state.courses.forja?.missions.intro?.xp).toBe(40);
    expect(state.courses.forja?.missions.trivia?.xp).toBe(0);
    expect(state.inconsistencies).toEqual([]);
  });

  it('counts a completion whose prerequisites are missing, without reporting it', () => {
    const state = deriveProgress([forja], [completed('taller', 300, '2026-11-10T09:00:00Z')], opts);
    expect(state.courses.forja?.missions.taller?.status).toBe('completed');
    expect(state.courses.forja?.xp).toBe(300);
    expect(state.inconsistencies).toEqual([]);
  });

  it('only counts a teardown of a mission that defines one', () => {
    const t = teardown('intro', 50, '2026-11-10T10:00:00Z');
    const state = deriveProgress([forja], [...base, t], opts);
    expect(state.courses.forja?.bonusXp).toBe(0);
    expect(state.courses.forja?.verifiedTeardownIds).toEqual([]);
    expect(state.inconsistencies).toEqual([
      { event: t, reason: 'teardown-not-defined', countedXp: 0 },
    ]);
  });

  it('only counts a teardown of a completed mission, and not one dated before the completion', () => {
    const never = teardown('taller', 40, '2026-11-10T10:00:00Z', 'never');
    let state = deriveProgress([forja], [...base, never], opts);
    expect(state.courses.forja?.bonusXp).toBe(0);
    expect(state.inconsistencies.map((i) => i.reason)).toEqual(['teardown-before-completion']);

    const early = teardown('taller', 40, '2026-11-10T09:30:00Z', 'early');
    const late = teardown('taller', 40, '2026-11-10T11:00:00Z', 'late');
    state = deriveProgress(
      [forja],
      [...base, completed('taller', 300, '2026-11-10T10:00:00Z'), early, late],
      opts,
    );
    expect(state.courses.forja?.bonusXp).toBe(40);
    expect(state.courses.forja?.missions.taller?.teardownVerified).toBe(true);
    expect(state.inconsistencies).toEqual([
      { event: early, reason: 'teardown-before-completion', countedXp: 0 },
    ]);
  });

  it('caps the bonus at the manifest bonus and reports it; repetitions stay silent', () => {
    const big = teardown('taller', 9999, '2026-11-10T11:00:00Z', 'big-bonus');
    const again = teardown('taller', 9999, '2026-11-10T12:00:00Z', 'again');
    const state = deriveProgress(
      [forja],
      [...base, completed('taller', 300, '2026-11-10T10:00:00Z'), big, again],
      opts,
    );
    expect(state.courses.forja?.bonusXp).toBe(40);
    expect(state.inconsistencies).toEqual([{ event: big, reason: 'bonus-capped', countedXp: 40 }]);
  });

  it('negative bonus counts as zero', () => {
    const state = deriveProgress(
      [forja],
      [
        ...base,
        completed('taller', 300, '2026-11-10T10:00:00Z'),
        teardown('taller', -5, '2026-11-10T11:00:00Z'),
      ],
      opts,
    );
    expect(state.courses.forja?.bonusXp).toBe(0);
  });

  it('badges follow the counted facts: an ignored teardown earns no teardown badge', () => {
    const events = [...base, teardown('taller', 40, '2026-11-10T10:00:00Z')];
    const { events: earned } = evaluateBadges([forja], events, {
      clock: () => new Date(NOW),
      newId: () => `b-${String(++counter)}`,
    });
    expect(earned.map((e) => e.badgeId)).not.toContain('b-teardown');
  });
});

describe('I4: invalid dates', () => {
  const invalidNow = [new Date(Number.NaN), 'not a date'];

  it('an invalid now is a typed invalid-argument in deriveProgress and evaluateBadges', () => {
    for (const now of invalidNow) {
      expect(codeOf(() => deriveProgress([forja], [], { now }))).toBe('invalid-argument');
      expect(
        codeOf(() => evaluateBadges([forja], [], { clock: () => new Date(now), newId: () => 'x' })),
      ).toBe('invalid-argument');
    }
  });

  it('an invalid clock in a builder is a typed invalid-argument', () => {
    const w = new World(forja);
    const ctx = { ...w.ctx(), clock: () => new Date(Number.NaN) };
    expect(codeOf(() => createSettingRecorded({ ...ctx, key: 'plan', value: 'free' }))).toBe(
      'invalid-argument',
    );
  });

  it('an event with an invalid at is excluded and reported as an invalid-time orphan', () => {
    const bad = completed('intro', 100, 'garbage', 'bad-time');
    const good = completed('trivia', 200, '2026-11-10T09:00:00Z');
    const state = deriveProgress([forja], [bad, good], opts);
    expect(state.orphans).toEqual([{ event: bad, reason: 'invalid-time' }]);
    expect(state.courses.forja?.xp).toBe(200);
    expect(state.courses.forja?.streak.current).toBe(1);
  });

  it('compareEvents does not confuse an invalid date with the epoch', () => {
    const invalid = completed('intro', 1, 'garbage', 'z');
    const epoch = completed('intro', 1, '1970-01-01T00:00:00.000Z', 'a');
    expect(compareEvents(invalid, epoch)).toBeLessThan(0);
    expect(compareEvents(epoch, invalid)).toBeGreaterThan(0);
    const other = completed('intro', 1, 'garbage', 'a');
    expect(compareEvents(invalid, other)).toBeGreaterThan(0); // both invalid: by id
  });
});

describe('M1: the streak ignores days after today', () => {
  it('keeps the XP of a future event but not its streak', () => {
    const events = [
      completed('intro', 100, '2026-11-09T10:00:00Z'),
      completed('trivia', 200, '2026-11-12T10:00:00Z'),
    ];
    const state = deriveProgress([forja], events, { now: '2026-11-10T12:00:00Z' });
    expect(state.courses.forja?.xp).toBe(300);
    expect(state.global.streak).toEqual({
      current: 1,
      longest: 1,
      lastActiveDay: '2026-11-09',
      activeToday: false,
    });
    const onlyFuture = deriveProgress([forja], [events[1]!], {
      now: '2026-11-10T12:00:00Z',
    });
    expect(onlyFuture.courses.forja?.xp).toBe(200);
    expect(onlyFuture.global.streak).toMatchObject({ current: 0, longest: 0, activeToday: false });
  });
});

describe('M4: hints on a completed mission', () => {
  it('createHintUsed rejects with already-completed', () => {
    const w = new World(forja);
    w.add((c) => createSettingRecorded({ ...c, key: 'plan', value: 'free' }));
    w.add((c) => createMissionCompleted({ ...c, missionId: 'intro' }));
    w.add((c) => createMissionCompleted({ ...c, missionId: 'trivia', score: 1 }));
    expect(codeOf(() => createHintUsed({ ...w.ctx(), missionId: 'trivia', hintId: 'h1' }))).toBe(
      'already-completed',
    );
  });
});

describe('evaluateBadges warnings', () => {
  const clock = () => new Date(NOW);
  const newId = () => `w-${String(++counter)}`;
  const forjaEvent = completed('intro', 100, '2026-11-10T09:00:00Z');

  it('warns when there are events of an unloaded course and a badge is global', () => {
    const result = evaluateBadges([demo], [forjaEvent], { clock, newId });
    expect(result.warnings).toEqual([
      { type: 'global-badges-missing-courses', courseIds: ['forja'] },
    ]);
  });

  it('does not warn with the same courses as deriveProgress, or without global badges', () => {
    expect(evaluateBadges([forja, demo], [forjaEvent], { clock, newId }).warnings).toEqual([]);
    const demoEvent = { ...completed('intro', 50, '2026-11-10T09:00:00Z'), courseId: 'demo' };
    // forja has no global badge, and demo's events are for an unloaded course.
    expect(evaluateBadges([forja], [demoEvent], { clock, newId }).warnings).toEqual([]);
  });

  it('detects global atoms inside all/any conditions', () => {
    const withAny = {
      ...demo,
      badges: [
        {
          ...demo.badges[0]!,
          id: 'nested',
          condition: {
            type: 'any' as const,
            of: [{ type: 'xp-total' as const, minXp: 1, scope: 'global' as const }],
          },
        },
      ],
    };
    expect(evaluateBadges([withAny], [forjaEvent], { clock, newId }).warnings).toHaveLength(1);
  });
});
