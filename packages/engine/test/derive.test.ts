import {
  CourseManifestSchema,
  validateCourse,
  validationErrors,
  type ProgressEvent,
} from '@reino/course-sdk';
import { describe, expect, it } from 'vitest';

import { deriveProgress, EngineError, levelForXp } from '../src/index.js';
import { demo, forja, forjaVerifiers } from './fixtures/courses.js';

const NOW = '2026-11-10T20:00:00.000Z';
const opts = { now: NOW };

let counter = 0;
function done(
  missionId: string,
  at: string,
  xp: number,
  extra: Partial<ProgressEvent> & { courseId?: string; id?: string } = {},
): ProgressEvent {
  counter += 1;
  return {
    schemaVersion: 1,
    id: extra.id ?? `m-${counter}`,
    courseId: extra.courseId ?? 'forja',
    courseVersion: '1.2.0',
    at,
    type: 'mission.completed',
    missionId,
    xp,
    ...(extra as object),
  }; // Test helper: `extra` only carries valid optional fields of the event.
}

function plain(
  type: string,
  fields: Record<string, unknown>,
  at: string,
  id: string,
): ProgressEvent {
  return {
    schemaVersion: 1,
    id,
    courseId: 'forja',
    courseVersion: '1.2.0',
    at,
    type,
    ...fields,
  } as ProgressEvent; // Test helper: callers pass the fields the type requires.
}

describe('fixtures', () => {
  it('pass validateCourse without errors (level and boss gating, costs, verifiers)', () => {
    expect(validationErrors(validateCourse(forja, { verifiers: forjaVerifiers }))).toEqual([]);
    expect(validationErrors(validateCourse(demo, { verifiers: [] }))).toEqual([]);
  });

  it('are valid manifests', () => {
    expect(() => CourseManifestSchema.parse(forja)).not.toThrow();
    expect(() => CourseManifestSchema.parse(demo)).not.toThrow();
  });
});

describe('deriveProgress: empty and basic', () => {
  it('works with no courses and no events', () => {
    const state = deriveProgress([], [], opts);
    expect(state.courses).toEqual({});
    expect(state.global).toMatchObject({ xp: 0, badgeCount: 0, completedMissionCount: 0 });
    expect(state.global.level.level).toBe(1);
    expect(state.orphans).toEqual([]);
  });

  it('starts a course with the starting rank, only free missions available', () => {
    const { courses } = deriveProgress([forja], [], opts);
    const c = courses.forja!;
    expect(c.xp).toBe(0);
    expect(c.rank).toEqual({ id: 'aprendiz', title: { es: 'Aprendiz' }, levelId: undefined });
    expect(c.availableMissionIds).toEqual(['intro']);
    expect(c.lockedMissionIds).toEqual([
      'trivia',
      'consola',
      'taller',
      'jefe',
      'repaso',
      'guardian',
    ]);
    expect(c.unlockedMissionIds).toEqual(['intro']);
    expect(c.completedMissionIds).toEqual([]);
    expect(c.missingRequiredSettings).toEqual(['plan']);
    expect(c.missions.intro?.missingSettings).toEqual(['plan']);
    expect(c.missions.trivia?.status).toBe('locked');
  });

  it('a course without theme has no rank until a level grants one', () => {
    expect(deriveProgress([demo], [], opts).courses.demo?.rank).toBeUndefined();
  });

  it('adds mission XP and teardown bonuses of the course', () => {
    const events = [
      done('intro', '2026-11-10T10:00:00Z', 100),
      done('trivia', '2026-11-10T10:05:00Z', 150),
      done('taller', '2026-11-10T10:30:00Z', 300),
      plain(
        'teardown.verified',
        { missionId: 'taller', bonusXp: 40, receipt: 'x' },
        '2026-11-10T11:00:00Z',
        't1',
      ),
    ];
    const c = deriveProgress([forja], events, opts).courses.forja!;
    expect(c).toMatchObject({ missionXp: 550, bonusXp: 40, xp: 590 });
    expect(c.verifiedTeardownIds).toEqual(['taller']);
    expect(c.missions.taller).toMatchObject({ teardownVerified: true, bonusXp: 40 });
  });
});

describe('deriveProgress: determinism', () => {
  const events = [
    done('intro', '2026-11-08T10:00:00Z', 100, { id: 'a' }),
    done('trivia', '2026-11-09T10:00:00Z', 180, { id: 'b' }),
    done('consola', '2026-11-09T10:00:00Z', 150, { id: 'c' }),
    plain('setting.recorded', { key: 'plan', value: 'free' }, '2026-11-08T09:00:00Z', 'd'),
    plain('setting.recorded', { key: 'plan', value: 'paid' }, '2026-11-09T09:00:00Z', 'e'),
    plain(
      'hint.used',
      { missionId: 'trivia', hintId: 'h1', xpCost: 20 },
      '2026-11-09T09:59:00Z',
      'f',
    ),
  ];

  it('gives the same state for any order of arrival', () => {
    const reference = deriveProgress([forja, demo], events, opts);
    const reversed = deriveProgress([forja, demo], [...events].reverse(), opts);
    const shuffled = deriveProgress(
      [forja, demo],
      [events[3]!, events[0]!, events[5]!, events[2]!, events[4]!, events[1]!],
      opts,
    );
    expect(reversed).toEqual(reference);
    expect(shuffled).toEqual(reference);
  });

  it('is idempotent: repeating the whole log changes nothing', () => {
    const once = deriveProgress([forja], events, opts);
    expect(deriveProgress([forja], [...events, ...events], opts)).toEqual(once);
  });

  it('does not mutate its inputs', () => {
    const copy = structuredClone(events);
    deriveProgress([forja], events, opts);
    expect(events).toEqual(copy);
  });

  it('uses the last recorded value of a setting', () => {
    expect(deriveProgress([forja], events, opts).courses.forja?.settings).toEqual({
      plan: 'paid',
      nick: 'anon',
    });
  });

  it('a repeated id counts once even if the copies differ (deterministically)', () => {
    const a = done('intro', '2026-11-08T10:00:00Z', 100, { id: 'same' });
    const b = done('intro', '2026-11-08T10:00:00Z', 999, { id: 'same' });
    const one = deriveProgress([forja], [a, b], opts).courses.forja!;
    const two = deriveProgress([forja], [b, a], opts).courses.forja!;
    expect(one).toEqual(two);
    expect(one.xp).toBe(100);
  });

  it('events with the same instant are ordered by id', () => {
    const first = done('intro', '2026-11-08T10:00:00Z', 100, { id: 'a-1' });
    const second = done('intro', '2026-11-08T10:00:00Z', 70, { id: 'b-1' });
    expect(deriveProgress([forja], [second, first], opts).courses.forja?.xp).toBe(100);
  });

  it('compares instants with offsets correctly', () => {
    const early = done('intro', '2026-11-08T10:00:00+05:00', 100, { id: 'z' }); // 05:00Z
    const late = done('intro', '2026-11-08T08:00:00Z', 70, { id: 'a' });
    expect(deriveProgress([forja], [late, early], opts).courses.forja?.xp).toBe(100);
  });
});

describe('deriveProgress: no double XP', () => {
  it('completing the same mission twice gives its XP once (the first completion)', () => {
    const events = [
      done('intro', '2026-11-08T10:00:00Z', 100),
      done('intro', '2026-11-09T10:00:00Z', 100),
    ];
    const c = deriveProgress([forja], events, opts).courses.forja!;
    expect(c.xp).toBe(100);
    expect(c.completedMissionIds).toEqual(['intro']);
    expect(c.missions.intro?.completedAt).toBe('2026-11-08T10:00:00Z');
  });

  it('a second teardown of the same mission gives its bonus once', () => {
    const events = [
      done('taller', '2026-11-10T10:30:00Z', 300),
      plain(
        'teardown.verified',
        { missionId: 'taller', bonusXp: 40, receipt: 'x' },
        '2026-11-10T11:00:00Z',
        't1',
      ),
      plain(
        'teardown.verified',
        { missionId: 'taller', bonusXp: 40, receipt: 'y' },
        '2026-11-10T12:00:00Z',
        't2',
      ),
    ];
    expect(deriveProgress([forja], events, opts).courses.forja?.bonusXp).toBe(40);
  });

  it('keeps the stored snapshot of XP even if the mission XP changed later', () => {
    const c = deriveProgress([forja], [done('intro', '2026-11-08T10:00:00Z', 7)], opts).courses
      .forja!;
    expect(c.xp).toBe(7);
  });
});

describe('deriveProgress: unlocking, levels and ranks', () => {
  it('unlocks missions when every prerequisite is completed', () => {
    const c = deriveProgress([forja], [done('intro', '2026-11-08T10:00:00Z', 100)], opts).courses
      .forja!;
    expect(c.completedMissionIds).toEqual(['intro']);
    expect(c.availableMissionIds).toEqual(['trivia', 'consola']);
    expect(c.lockedMissionIds).toEqual(['taller', 'jefe', 'repaso', 'guardian']);
    expect(c.unlockedMissionIds).toEqual(['intro', 'trivia', 'consola']);
  });

  it('a level without boss completes with all its missions and grants its rank', () => {
    const partial = [
      done('intro', '2026-11-08T10:00:00Z', 100),
      done('trivia', '2026-11-09T10:00:00Z', 200),
    ];
    const before = deriveProgress([forja], partial, opts).courses.forja!;
    expect(before.completedLevelIds).toEqual([]);
    expect(before.levels[0]).toMatchObject({
      missionsCompleted: 2,
      missionsTotal: 3,
      completed: false,
      completedAt: undefined,
    });
    expect(before.rank?.id).toBe('aprendiz');

    const all = [...partial, done('consola', '2026-11-10T09:00:00+00:00', 150)];
    const after = deriveProgress([forja], all, opts).courses.forja!;
    expect(after.completedLevelIds).toEqual(['l1']);
    expect(after.levels[0]?.completedAt).toBe('2026-11-10T09:00:00+00:00');
    expect(after.rank).toEqual({ id: 'escudero', title: { es: 'Escudero' }, levelId: 'l1' });
  });

  it('a level with a boss completes when the boss is defeated, not before', () => {
    const base = [
      done('intro', '2026-11-08T10:00:00Z', 100),
      done('trivia', '2026-11-08T11:00:00Z', 200),
      done('taller', '2026-11-08T12:00:00Z', 300),
    ];
    const noBoss = deriveProgress([forja], base, opts).courses.forja!;
    expect(noBoss.levels[1]).toMatchObject({
      completed: false,
      missionsCompleted: 1,
      missionsTotal: 2,
    });
    expect(noBoss.rank?.id).toBe('aprendiz');
    const withBoss = deriveProgress(
      [forja],
      [...base, done('jefe', '2026-11-09T12:00:00Z', 500)],
      opts,
    ).courses.forja!;
    expect(withBoss.levels[1]).toMatchObject({
      completed: true,
      completedAt: '2026-11-09T12:00:00Z',
    });
    expect(withBoss.completedLevelIds).toEqual(['l2']);
    expect(withBoss.rank).toEqual({ id: 'caballero', title: { es: 'Caballero' }, levelId: 'l2' });
    expect(withBoss.ranksEarned.map((r) => r.id)).toEqual(['caballero']);
  });

  it('the current rank is the highest granted by a completed level, in level order', () => {
    const events = [
      done('intro', '2026-11-08T10:00:00Z', 100),
      done('trivia', '2026-11-08T10:00:00Z', 200),
      done('consola', '2026-11-08T10:00:00Z', 150),
      done('taller', '2026-11-08T10:00:00Z', 300),
      done('jefe', '2026-11-08T10:00:00Z', 500),
    ];
    const c = deriveProgress([forja], events, opts).courses.forja!;
    expect(c.ranksEarned.map((r) => r.id)).toEqual(['escudero', 'caballero']);
    expect(c.rank?.id).toBe('caballero');
  });

  it('a boss that is a quiz also completes its level (level without rank keeps the previous one)', () => {
    const events = [
      done('repaso', '2026-11-08T10:00:00Z', 60),
      done('guardian', '2026-11-08T11:00:00Z', 400),
    ];
    const c = deriveProgress([forja], events, opts).courses.forja!;
    expect(c.completedLevelIds).toEqual(['l3']);
    expect(c.rank?.id).toBe('aprendiz');
  });

  it('reports skill progress, including skills with no missions', () => {
    const events = [
      done('intro', '2026-11-08T10:00:00Z', 100),
      done('taller', '2026-11-08T11:00:00Z', 300),
    ];
    const skills = deriveProgress([forja], events, opts).courses.forja!.skills;
    const by = Object.fromEntries(skills.map((s) => [s.skillId, s]));
    expect(by.core).toMatchObject({
      missionsTotal: 7,
      missionsCompleted: 2,
      parentId: undefined,
    });
    expect(by.ops).toMatchObject({
      missionsTotal: 1,
      missionsCompleted: 1,
      fraction: 1,
      parentId: 'core',
    });
    expect(by.unused).toMatchObject({ missionsTotal: 0, fraction: 0 });
  });

  it('records self-checks and hints per mission', () => {
    const events = [
      plain(
        'self-check.declared',
        { missionId: 'taller', selfCheckId: 'no-root' },
        '2026-11-08T10:00:00Z',
        's1',
      ),
      plain(
        'hint.used',
        { missionId: 'trivia', hintId: 'h1', xpCost: 20 },
        '2026-11-08T10:00:00Z',
        'h-a',
      ),
      plain(
        'hint.used',
        { missionId: 'trivia', hintId: 'h1', xpCost: 20 },
        '2026-11-08T10:01:00Z',
        'h-b',
      ),
      plain(
        'hint.used',
        { missionId: 'trivia', hintId: 'h2', xpCost: 100 },
        '2026-11-08T10:02:00Z',
        'h-c',
      ),
    ];
    const c = deriveProgress([forja], events, opts).courses.forja!;
    expect(c.missions.taller?.selfChecksDeclared).toEqual(['no-root']);
    expect(c.missions.trivia?.hintsUsed).toBe(2);
    expect(c.xp).toBe(0);
  });
});

describe('deriveProgress: orphans', () => {
  it('keeps unknown courses, missions, badges and settings out of the XP and reports them', () => {
    const good = done('intro', '2026-11-08T10:00:00Z', 100);
    const unknownCourse = done('intro', '2026-11-08T10:00:00Z', 500, {
      courseId: 'gone',
      id: 'o1',
    });
    const unknownMission = done('retired', '2026-11-08T10:00:00Z', 500, { id: 'o2' });
    const unknownBadge = plain(
      'badge.earned',
      { badgeId: 'retired-badge' },
      '2026-11-08T10:00:00Z',
      'o3',
    );
    const unknownSetting = plain(
      'setting.recorded',
      { key: 'retired', value: 'x' },
      '2026-11-08T10:00:00Z',
      'o4',
    );
    const hint = plain(
      'hint.used',
      { missionId: 'retired', hintId: 'h', xpCost: 1 },
      '2026-11-08T10:00:00Z',
      'o5',
    );
    const state = deriveProgress(
      [forja],
      [unknownCourse, unknownMission, good, unknownBadge, unknownSetting, hint, unknownCourse],
      opts,
    );
    expect(state.courses.forja?.xp).toBe(100);
    expect(state.global.xp).toBe(100);
    expect(state.orphans.map((o) => [o.event.id, o.reason])).toEqual([
      ['o1', 'unknown-course'],
      ['o2', 'unknown-mission'],
      ['o3', 'unknown-badge'],
      ['o4', 'unknown-setting'],
      ['o5', 'unknown-mission'],
    ]);
    expect(state.courses.forja?.badges).toEqual([]);
    expect(state.courses.forja?.settings).not.toHaveProperty('retired');
  });

  it('an orphan comes back to life when its course is loaded again', () => {
    const event = done('intro', '2026-11-08T10:00:00Z', 50, { courseId: 'demo', id: 'x' });
    expect(deriveProgress([forja], [event], opts).orphans).toHaveLength(1);
    const state = deriveProgress([forja, demo], [event], opts);
    expect(state.orphans).toEqual([]);
    expect(state.courses.demo?.xp).toBe(50);
  });

  it('rejects the same course loaded twice', () => {
    expect(() => deriveProgress([forja, forja], [], opts)).toThrow(EngineError);
  });
});

describe('deriveProgress: two courses at once', () => {
  const events = [
    done('intro', '2026-11-08T10:00:00Z', 100, { id: 'f1' }),
    done('trivia', '2026-11-09T10:00:00Z', 200, { id: 'f2' }),
    done('intro', '2026-11-09T11:00:00Z', 50, { courseId: 'demo', id: 'd1' }),
    done('next', '2026-11-10T11:00:00Z', 70, { courseId: 'demo', id: 'd2' }),
    {
      ...plain('badge.earned', { badgeId: 'demo-first' }, '2026-11-09T11:01:00Z', 'd3'),
      courseId: 'demo',
      courseVersion: '1.0.0',
    },
  ];

  it('sums XP across courses without mixing their missions, even with colliding ids', () => {
    const state = deriveProgress([forja, demo], events, opts);
    expect(state.courses.forja?.xp).toBe(300);
    expect(state.courses.demo?.xp).toBe(120);
    expect(state.global.xp).toBe(420);
    expect(state.global.completedMissionCount).toBe(4);
    expect(state.courses.forja?.completedMissionIds).toEqual(['intro', 'trivia']);
    expect(state.courses.demo?.completedMissionIds).toEqual(['intro', 'next']);
    expect(state.courses.demo?.completedLevelIds).toEqual(['d1']);
    expect(state.courses.demo?.rank?.id).toBe('viajero');
    expect(state.courses.forja?.rank?.id).toBe('aprendiz');
  });

  it('a course never sees the events of another one', () => {
    const onlyDemoLoaded = deriveProgress([demo], events, opts);
    expect(onlyDemoLoaded.courses.demo?.xp).toBe(120);
    expect(onlyDemoLoaded.orphans.map((o) => o.event.id)).toEqual(['f1', 'f2']);
    const forjaAlone = deriveProgress(
      [forja],
      events.filter((e) => e.courseId === 'forja'),
      opts,
    );
    expect(deriveProgress([forja, demo], events, opts).courses.forja).toEqual(
      forjaAlone.courses.forja,
    );
  });

  it('computes the global level from the summed XP and lists every badge', () => {
    const state = deriveProgress([forja, demo], events, opts);
    expect(state.global.level.level).toBe(levelForXp(420));
    expect(state.global.level).toMatchObject({ level: 3, xpToNext: 30 });
    expect(state.global.badgeCount).toBe(1);
    expect(state.global.badges[0]).toMatchObject({ courseId: 'demo', badgeId: 'demo-first' });
  });

  it('computes the global streak over every course and honours a custom curve', () => {
    const state = deriveProgress([forja, demo], events, {
      now: '2026-11-10T22:00:00Z',
      curve: { firstLevelCost: 1000, costIncrement: 0 },
    });
    expect(state.global.streak).toMatchObject({ current: 3, longest: 3, activeToday: true });
    expect(state.courses.forja?.streak).toMatchObject({
      current: 2,
      longest: 2,
      activeToday: false,
    });
    expect(state.courses.demo?.streak).toMatchObject({ current: 2, longest: 2 });
    expect(state.global.level.level).toBe(1);
  });

  it('rejects an invalid time zone', () => {
    expect(() => deriveProgress([forja], [], { now: NOW, timeZone: 'Nope/Zone' })).toThrow(
      EngineError,
    );
  });
});

describe('deriveProgress: verification.recorded', () => {
  const recorded = (missionId: string, at: string, id: string): ProgressEvent =>
    plain('verification.recorded', { missionId, kind: 'verify', receipt: 'x' }, at, id);

  it('awards no XP, counts per mission and is never an activity for the streak', () => {
    const events = [
      done('intro', '2026-11-08T10:00:00Z', 100),
      recorded('taller', '2026-11-09T10:00:00Z', 'v1'),
      recorded('taller', '2026-11-10T10:00:00Z', 'v2'),
    ];
    const { courses } = deriveProgress([forja], events, opts);
    const c = courses.forja!;
    expect(c.xp).toBe(100);
    expect(c.missions.taller).toMatchObject({ status: 'locked', verificationCount: 2, xp: 0 });
    expect(c.missions.intro?.verificationCount).toBe(0);
    // Only the completion of day 8 counts: the verifications of days 9 and 10 are not activity.
    expect(c.streak).toMatchObject({ longest: 1, current: 0, lastActiveDay: '2026-11-08' });
  });

  it('a repeated verification event id counts once; one of an unknown mission is an orphan', () => {
    const events = [
      recorded('taller', '2026-11-09T10:00:00Z', 'v1'),
      recorded('taller', '2026-11-09T10:00:00Z', 'v1'),
      recorded('nope', '2026-11-09T11:00:00Z', 'v2'),
    ];
    const state = deriveProgress([forja], events, opts);
    expect(state.courses.forja?.missions.taller?.verificationCount).toBe(1);
    expect(state.orphans.map((o) => o.reason)).toEqual(['unknown-mission']);
  });
});
