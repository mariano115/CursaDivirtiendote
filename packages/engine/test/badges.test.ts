import { describe, expect, it } from 'vitest';

import {
  createHintUsed,
  createMissionCompleted,
  createQuizAnswered,
  createSettingRecorded,
  createTeardownVerified,
  createTerminalStepCompleted,
  createVerifiedMissionCompleted,
  evaluateBadges,
  EngineError,
} from '../src/index.js';
import { demo, forja, receipt } from './fixtures/courses.js';
import { sequentialIds, World } from './fixtures/helpers.js';

function badgeIds(world: World, timeZone?: string): string[] {
  return evaluateBadges(world.course, world.events, {
    clock: () => new Date(world.now),
    newId: sequentialIds('badge'),
    ...(timeZone === undefined ? {} : { timeZone }),
  })
    .map((e) => e.badgeId)
    .sort();
}

/** Drives a learner through level 1, answering quizzes perfectly. */
function levelOne(w: World, { hints = false, perfect = true } = {}): void {
  w.add((c) => createSettingRecorded({ ...c, key: 'plan', value: 'free' }));
  w.add((c) => createMissionCompleted({ ...c, missionId: 'intro' }));
  if (hints) w.add((c) => createHintUsed({ ...c, missionId: 'trivia', hintId: 'h1' }));
  w.add((c) =>
    createQuizAnswered({ ...c, missionId: 'trivia', questionId: 'q1', correct: perfect }),
  );
  w.add((c) => createQuizAnswered({ ...c, missionId: 'trivia', questionId: 'q2', correct: true }));
  w.add((c) => createMissionCompleted({ ...c, missionId: 'trivia', score: perfect ? 1 : 0.5 }));
  w.add((c) => createTerminalStepCompleted({ ...c, missionId: 'consola', stepId: 's1' }));
  w.add((c) => createTerminalStepCompleted({ ...c, missionId: 'consola', stepId: 's2' }));
  w.add((c) => createMissionCompleted({ ...c, missionId: 'consola' }));
}

describe('evaluateBadges: atoms', () => {
  it('awards nothing on an empty log', () => {
    expect(badgeIds(new World(forja))).toEqual([]);
  });

  it('mission-completed, any and xp-total follow the first mission', () => {
    const w = new World(forja);
    w.add((c) => createSettingRecorded({ ...c, key: 'plan', value: 'free' }));
    w.add((c) => createMissionCompleted({ ...c, missionId: 'intro' }));
    // intro = 100 XP: `all` needs 300 XP, `xp-total` needs 500
    expect(badgeIds(w)).toEqual(['b-mission']);
  });

  it('level-completed, all, xp-total, completions-without-hints and perfect quizzes after level 1', () => {
    const w = new World(forja);
    levelOne(w);
    expect(badgeIds(w)).toEqual(
      [
        'b-all',
        'b-level',
        'b-no-hints',
        'b-perfect-any-nohints',
        'b-perfect-first',
        'b-mission',
      ].sort(),
    );
  });

  it('hints break the without-hints counters and the withoutHints quiz condition', () => {
    const w = new World(forja);
    levelOne(w, { hints: true });
    const ids = badgeIds(w);
    expect(ids).toContain('b-perfect-first');
    expect(ids).not.toContain('b-perfect-any-nohints');
    expect(ids).not.toContain('b-no-hints'); // only `consola` is hint-free: 1 < 2
  });

  it('a hint revealed after the completion does not count against it', () => {
    const w = new World(forja);
    levelOne(w);
    w.add((c) => createHintUsed({ ...c, missionId: 'trivia', hintId: 'h1' }));
    expect(badgeIds(w)).toContain('b-no-hints');
  });

  it('perfect-quizzes: first attempt vs any complete attempt', () => {
    const w = new World(forja);
    levelOne(w, { perfect: false });
    let ids = badgeIds(w);
    expect(ids).not.toContain('b-perfect-first');
    expect(ids).not.toContain('b-perfect-any-nohints');
    // A second, flawless attempt qualifies for "any attempt" but not for "first attempt".
    w.add((c) =>
      createQuizAnswered({ ...c, missionId: 'trivia', questionId: 'q1', correct: true }),
    );
    w.add((c) =>
      createQuizAnswered({ ...c, missionId: 'trivia', questionId: 'q2', correct: true }),
    );
    ids = badgeIds(w);
    expect(ids).toContain('b-perfect-any-nohints');
    expect(ids).not.toContain('b-perfect-first');
  });

  it('perfect-quizzes needs the quizzes completed, and a level that has quizzes', () => {
    const w = new World(forja);
    w.add((c) => createSettingRecorded({ ...c, key: 'plan', value: 'free' }));
    w.add((c) => createMissionCompleted({ ...c, missionId: 'intro' }));
    w.add((c) =>
      createQuizAnswered({ ...c, missionId: 'trivia', questionId: 'q1', correct: true }),
    );
    w.add((c) =>
      createQuizAnswered({ ...c, missionId: 'trivia', questionId: 'q2', correct: true }),
    );
    expect(badgeIds(w)).not.toContain('b-perfect-first');
    expect(badgeIds(w)).not.toContain('b-no-quiz-level');
  });

  it('unknown levels never satisfy a condition', () => {
    const w = new World(forja);
    levelOne(w);
    const ids = badgeIds(w);
    for (const id of ['b-unknown-level', 'b-unknown-level-quiz', 'b-unknown-level-td']) {
      expect(ids).not.toContain(id);
    }
  });
});

describe('evaluateBadges: verified practice', () => {
  function practiceWorld(): World {
    const w = new World(forja);
    levelOne(w);
    return w;
  }

  it('checks-passed with ids, verifications and teardown atoms', () => {
    const w = practiceWorld();
    w.add((c) => createVerifiedMissionCompleted({ ...c, missionId: 'taller', receipt: receipt() }));
    let ids = badgeIds(w);
    expect(ids).toContain('b-checks-some');
    expect(ids).toContain('b-checks-all');
    expect(ids).toContain('b-any');
    expect(ids).toContain('b-xp'); // 450 + 300
    expect(ids).not.toContain('b-verifications'); // one receipt only
    expect(ids).not.toContain('b-teardown');

    w.add((c) =>
      createTeardownVerified({
        ...c,
        missionId: 'taller',
        receipt: receipt({ kind: 'teardown', nonce: 'nonce-teardown-01' }),
      }),
    );
    ids = badgeIds(w);
    expect(ids).toContain('b-verifications');
    expect(ids).toContain('b-teardown');
    expect(ids).not.toContain('b-level-teardowns'); // jefe cleanup still missing

    w.add((c) =>
      createVerifiedMissionCompleted({
        ...c,
        missionId: 'jefe',
        receipt: receipt({ missionId: 'jefe', nonce: 'nonce-0000000003' }),
      }),
    );
    w.add((c) =>
      createTeardownVerified({
        ...c,
        missionId: 'jefe',
        receipt: receipt({ missionId: 'jefe', kind: 'teardown', nonce: 'nonce-teardown-03' }),
      }),
    );
    ids = badgeIds(w);
    expect(ids).toContain('b-level-teardowns');
    expect(ids).not.toContain('b-level-teardowns-none'); // level without teardowns is not "all verified"
  });

  it('checks-passed: an optional check that failed or a skipped-only receipt fails "all"', () => {
    const w = practiceWorld();
    w.add((c) =>
      createVerifiedMissionCompleted({
        ...c,
        missionId: 'taller',
        receipt: receipt({
          checks: [
            { id: 'c1', status: 'passed', severity: 'required' },
            { id: 'c2', status: 'failed', severity: 'optional' },
          ],
        }),
      }),
    );
    const ids = badgeIds(w);
    expect(ids).not.toContain('b-checks-all');
    expect(ids).not.toContain('b-checks-some'); // c2 did not pass
  });

  it('checks-passed ignores skipped checks when no ids are given, and receipts of other missions', () => {
    const w = practiceWorld();
    w.add((c) =>
      createVerifiedMissionCompleted({
        ...c,
        missionId: 'taller',
        receipt: receipt({
          checks: [
            { id: 'c1', status: 'passed', severity: 'required' },
            { id: 'c2', status: 'skipped', severity: 'optional' },
          ],
        }),
      }),
    );
    const ids = badgeIds(w);
    expect(ids).toContain('b-checks-all');
    expect(ids).not.toContain('b-checks-some');
  });

  it('a receipt that is not decodable is ignored', () => {
    const w = practiceWorld();
    w.events.push({
      schemaVersion: 1,
      id: 'junk',
      courseId: 'forja',
      courseVersion: '1.2.0',
      at: w.now,
      type: 'mission.completed',
      missionId: 'taller',
      xp: 300,
      receipt: 'garbage',
    });
    expect(badgeIds(w)).not.toContain('b-checks-all');
  });
});

describe('evaluateBadges: streak, setting and bookkeeping', () => {
  it('streak: longest run of days with a mission completed, in the chosen zone', () => {
    const w = new World(forja, '2026-11-01T23:00:00.000Z');
    w.add((c) => createSettingRecorded({ ...c, key: 'plan', value: 'free' }));
    w.add((c) => createMissionCompleted({ ...c, missionId: 'intro' }));
    w.at('2026-11-02T01:00:00.000Z').add((c) =>
      createMissionCompleted({ ...c, missionId: 'repaso' }),
    );
    w.at('2026-11-03T10:00:00.000Z').add((c) =>
      createMissionCompleted({ ...c, missionId: 'trivia', score: 1 }),
    );
    expect(badgeIds(w, 'UTC')).toContain('b-streak'); // days 1, 2, 3
    // In Tokyo the first two are on the same day: only 2 consecutive days.
    expect(badgeIds(w, 'Asia/Tokyo')).not.toContain('b-streak');
  });

  it('streak: a skipped day does not give the badge', () => {
    const w = new World(forja, '2026-11-01T12:00:00.000Z');
    w.add((c) => createSettingRecorded({ ...c, key: 'plan', value: 'free' }));
    w.add((c) => createMissionCompleted({ ...c, missionId: 'intro' }));
    w.at('2026-11-02T12:00:00.000Z').add((c) =>
      createMissionCompleted({ ...c, missionId: 'repaso' }),
    );
    w.at('2026-11-04T12:00:00.000Z').add((c) =>
      createMissionCompleted({ ...c, missionId: 'trivia', score: 1 }),
    );
    expect(badgeIds(w)).not.toContain('b-streak');
  });

  it('setting-recorded', () => {
    const w = new World(forja);
    w.add((c) => createSettingRecorded({ ...c, key: 'plan', value: 'free' }));
    expect(badgeIds(w)).not.toContain('b-setting');
    w.add((c) => createSettingRecorded({ ...c, key: 'region', value: 'us-2' }));
    expect(badgeIds(w)).toEqual(['b-any', 'b-setting']);
  });

  it('never returns a badge already earned, and is stable once the host appends the result', () => {
    const w = new World(forja);
    levelOne(w);
    const first = evaluateBadges(forja, w.events, {
      clock: () => new Date(w.now),
      newId: sequentialIds('b'),
    });
    expect(first.length).toBeGreaterThan(0);
    expect(new Set(first.map((e) => e.badgeId)).size).toBe(first.length);
    for (const event of first) {
      expect(event).toMatchObject({
        type: 'badge.earned',
        courseId: 'forja',
        courseVersion: '1.2.0',
        at: w.now,
      });
    }
    w.events.push(...first);
    expect(badgeIds(w)).toEqual([]);
  });

  it('is independent of the order of events', () => {
    const w = new World(forja);
    levelOne(w);
    const forward = badgeIds(w);
    w.events.reverse();
    expect(badgeIds(w)).toEqual(forward);
  });

  it('evaluates one course without being affected by another one', () => {
    const w = new World(forja);
    levelOne(w);
    const d = new World(demo, undefined, 'demo');
    d.add((c) => createMissionCompleted({ ...c, missionId: 'intro' }));
    const mixed = [...w.events, ...d.events];
    const clock = () => new Date(w.now);
    expect(
      evaluateBadges(forja, mixed, { clock, newId: sequentialIds('x') })
        .map((e) => e.badgeId)
        .sort(),
    ).toEqual(badgeIds(w));
    expect(
      evaluateBadges(demo, mixed, { clock, newId: sequentialIds('y') }).map((e) => e.badgeId),
    ).toEqual(['demo-first']);
  });

  it('rejects an invalid time zone', () => {
    expect(() =>
      evaluateBadges(forja, [], {
        clock: () => new Date(0),
        newId: sequentialIds(),
        timeZone: 'Bad/Zone',
      }),
    ).toThrow(EngineError);
  });
});
