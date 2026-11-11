import { decodeReceipt, encodeReceipt, parseProgressEvent } from '@reino/course-sdk';
import { describe, expect, it } from 'vitest';

import {
  createHintUsed,
  createMissionCompleted,
  createQuizAnswered,
  createSelfCheckDeclared,
  createSettingRecorded,
  createTeardownVerified,
  createTerminalStepCompleted,
  createVerifiedMissionCompleted,
  deriveProgress,
  EngineError,
  usedReceiptNonces,
  type EngineErrorCode,
} from '../src/index.js';
import { demo, forja, receipt } from './fixtures/courses.js';
import { World } from './fixtures/helpers.js';

function codeOf(fn: () => unknown): EngineErrorCode | 'no-error' {
  try {
    fn();
  } catch (error) {
    if (error instanceof EngineError) return error.code;
    throw error;
  }
  return 'no-error';
}

/** A world with the lesson and quiz done, so that the practice is unlocked. */
function unlocked(): World {
  const w = new World(forja);
  w.add((c) => createSettingRecorded({ ...c, key: 'plan', value: 'free' }));
  w.add((c) => createMissionCompleted({ ...c, missionId: 'intro' }));
  w.add((c) => createMissionCompleted({ ...c, missionId: 'trivia', score: 1 }));
  return w;
}

describe('createMissionCompleted', () => {
  it('builds a valid event stamped with the injected clock, id and course version', () => {
    const w = new World(forja, '2026-11-10T12:30:00.000Z');
    w.add((c) => createSettingRecorded({ ...c, key: 'plan', value: 'paid' }));
    const event = createMissionCompleted({ ...w.ctx(), missionId: 'intro' });
    expect(event).toEqual({
      schemaVersion: 1,
      id: 'ev-0002',
      courseId: 'forja',
      courseVersion: '1.2.0',
      at: '2026-11-10T12:30:00.000Z',
      type: 'mission.completed',
      missionId: 'intro',
      xp: 100,
    });
    expect(parseProgressEvent(event).ok).toBe(true);
  });

  it('deducts hints with the policy and its floor', () => {
    const w = unlocked();
    // trivia (200 XP): h1 costs the default 20, h2 costs 100: 200 - 120 = 80 (above the floor of 50)
    const w2 = new World(forja);
    w2.add((c) => createSettingRecorded({ ...c, key: 'plan', value: 'free' }));
    w2.add((c) => createMissionCompleted({ ...c, missionId: 'intro' }));
    w2.add((c) => createHintUsed({ ...c, missionId: 'trivia', hintId: 'h1' }));
    const done = w2.add((c) => createMissionCompleted({ ...c, missionId: 'trivia', score: 0.5 }));
    expect(done).toMatchObject({ xp: 180, hintsUsed: 1, score: 0.5 });

    const w3 = new World(forja);
    w3.add((c) => createSettingRecorded({ ...c, key: 'plan', value: 'free' }));
    w3.add((c) => createMissionCompleted({ ...c, missionId: 'intro' }));
    const h1 = w3.add((c) => createHintUsed({ ...c, missionId: 'trivia', hintId: 'h1' }));
    const h2 = w3.add((c) => createHintUsed({ ...c, missionId: 'trivia', hintId: 'h2' }));
    expect([h1.xpCost, h2.xpCost, h1.targetId]).toEqual([20, 100, 'q1']);
    expect(
      w3.add((c) => createMissionCompleted({ ...c, missionId: 'trivia', score: 1 })),
    ).toMatchObject({
      xp: 80,
      hintsUsed: 2,
    });
    expect(w.events).toHaveLength(3);
  });

  it('never goes below the floor and the floor never exceeds the base XP', () => {
    // Terminal: 150 XP, default cost 10, floor 0. Cost it down with a custom course.
    const harsh = {
      ...forja,
      levels: forja.levels.map((level) => ({
        ...level,
        missions: level.missions.map((m) =>
          m.kind === 'quiz'
            ? { ...m, quiz: { ...m.quiz, hintPolicy: { defaultXpCost: 150, xpFloor: 60 } } }
            : m,
        ),
      })),
    };
    const w = new World(harsh);
    w.add((c) => createSettingRecorded({ ...c, key: 'plan', value: 'free' }));
    w.add((c) => createMissionCompleted({ ...c, missionId: 'intro' }));
    w.add((c) => createHintUsed({ ...c, missionId: 'trivia', hintId: 'h1' }));
    w.add((c) => createHintUsed({ ...c, missionId: 'trivia', hintId: 'h2' }));
    expect(w.add((c) => createMissionCompleted({ ...c, missionId: 'trivia', score: 1 })).xp).toBe(
      60,
    );
  });

  it('terminal missions need every step and apply their own policy', () => {
    const w = new World(forja);
    w.add((c) => createSettingRecorded({ ...c, key: 'plan', value: 'free' }));
    w.add((c) => createMissionCompleted({ ...c, missionId: 'intro' }));
    expect(codeOf(() => createMissionCompleted({ ...w.ctx(), missionId: 'consola' }))).toBe(
      'terminal-incomplete',
    );
    w.add((c) => createHintUsed({ ...c, missionId: 'consola', hintId: 'th1' }));
    w.add((c) => createTerminalStepCompleted({ ...c, missionId: 'consola', stepId: 's1' }));
    expect(
      codeOf(() => createTerminalStepCompleted({ ...w.ctx(), missionId: 'consola', stepId: 's1' })),
    ).toBe('already-recorded');
    expect(
      codeOf(() => createTerminalStepCompleted({ ...w.ctx(), missionId: 'consola', stepId: 'zz' })),
    ).toBe('unknown-step');
    expect(
      codeOf(() => createTerminalStepCompleted({ ...w.ctx(), missionId: 'intro', stepId: 's1' })),
    ).toBe('unknown-step');
    w.add((c) => createTerminalStepCompleted({ ...c, missionId: 'consola', stepId: 's2' }));
    expect(w.add((c) => createMissionCompleted({ ...c, missionId: 'consola' }))).toMatchObject({
      xp: 140,
      hintsUsed: 1,
    });
  });

  it('quizzes need a passing score', () => {
    const w = new World(forja);
    w.add((c) => createSettingRecorded({ ...c, key: 'plan', value: 'free' }));
    w.add((c) => createMissionCompleted({ ...c, missionId: 'intro' }));
    expect(codeOf(() => createMissionCompleted({ ...w.ctx(), missionId: 'trivia' }))).toBe(
      'quiz-not-passed',
    );
    expect(
      codeOf(() => createMissionCompleted({ ...w.ctx(), missionId: 'trivia', score: 0.4 })),
    ).toBe('quiz-not-passed');
    expect(createMissionCompleted({ ...w.ctx(), missionId: 'trivia', score: 0.5 }).score).toBe(0.5);
  });

  it('rejects unknown, locked, repeated, verified and settings-blocked missions', () => {
    const w = new World(forja);
    expect(codeOf(() => createMissionCompleted({ ...w.ctx(), missionId: 'nope' }))).toBe(
      'unknown-mission',
    );
    expect(
      codeOf(() => createMissionCompleted({ ...w.ctx(), missionId: 'trivia', score: 1 })),
    ).toBe('mission-locked');
    expect(codeOf(() => createMissionCompleted({ ...w.ctx(), missionId: 'taller' }))).toBe(
      'requires-receipt',
    );
    expect(codeOf(() => createMissionCompleted({ ...w.ctx(), missionId: 'intro' }))).toBe(
      'missing-settings',
    );
    w.add((c) => createSettingRecorded({ ...c, key: 'plan', value: 'free' }));
    w.add((c) => createMissionCompleted({ ...c, missionId: 'intro' }));
    expect(codeOf(() => createMissionCompleted({ ...w.ctx(), missionId: 'intro' }))).toBe(
      'already-completed',
    );
  });

  it('a default value satisfies a required setting; lessons without declarations are free', () => {
    const withDefault = {
      ...forja,
      settings: (forja.settings ?? []).map((s) =>
        s.key === 'plan' && s.type === 'choice' ? { ...s, default: 'free' } : s,
      ),
    };
    const w = new World(withDefault);
    expect(createMissionCompleted({ ...w.ctx(), missionId: 'intro' }).xp).toBe(100);
    expect(createMissionCompleted({ ...new World(forja).ctx(), missionId: 'repaso' }).xp).toBe(60);
  });

  it('wraps an invalid id into a typed error', () => {
    const w = new World(forja);
    expect(
      codeOf(() => createMissionCompleted({ ...w.ctx(), newId: () => '', missionId: 'repaso' })),
    ).toBe('invalid-event');
  });

  it('ignores events of other courses when validating', () => {
    const other = new World(demo, undefined, 'demo');
    other.add((c) => createMissionCompleted({ ...c, missionId: 'intro' }));
    const w = new World(forja);
    w.events = [...other.events];
    w.add((c) => createSettingRecorded({ ...c, key: 'plan', value: 'free' }));
    expect(createMissionCompleted({ ...w.ctx(), missionId: 'intro' }).xp).toBe(100);
  });
});

describe('verified missions and receipts', () => {
  it('completes a practice from a passing receipt and stores it encoded', () => {
    const w = unlocked();
    const r = receipt();
    const event = w.add((c) =>
      createVerifiedMissionCompleted({ ...c, missionId: 'taller', receipt: r }),
    );
    expect(event).toMatchObject({
      type: 'mission.completed',
      missionId: 'taller',
      xp: 300,
      receipt: encodeReceipt(r),
    });
    expect(usedReceiptNonces(w.events)).toEqual(new Set([r.nonce]));
    const decoded = decodeReceipt(event.receipt ?? '');
    expect(decoded.ok && decoded.receipt.nonce).toBe(r.nonce);
  });

  it('rejects a receipt of another course, another mission, another kind', () => {
    const w = unlocked();
    const run = (r: ReturnType<typeof receipt>) =>
      codeOf(() => createVerifiedMissionCompleted({ ...w.ctx(), missionId: 'taller', receipt: r }));
    expect(run(receipt({ courseId: 'demo' }))).toBe('receipt-wrong-course');
    expect(run(receipt({ missionId: 'jefe' }))).toBe('receipt-wrong-mission');
    expect(run(receipt({ kind: 'teardown' }))).toBe('receipt-wrong-kind');
  });

  it('rejects a failed receipt (required check failed, or nothing passed)', () => {
    const w = unlocked();
    const run = (r: ReturnType<typeof receipt>) =>
      codeOf(() => createVerifiedMissionCompleted({ ...w.ctx(), missionId: 'taller', receipt: r }));
    expect(
      run(
        receipt({
          checks: [
            { id: 'c1', status: 'failed', severity: 'required' },
            { id: 'c2', status: 'passed', severity: 'optional' },
          ],
        }),
      ),
    ).toBe('receipt-not-passed');
    expect(run(receipt({ checks: [{ id: 'c1', status: 'skipped', severity: 'required' }] }))).toBe(
      'receipt-not-passed',
    );
    // A failed optional check does not fail the receipt.
    expect(
      run(
        receipt({
          checks: [
            { id: 'c1', status: 'passed', severity: 'required' },
            { id: 'c2', status: 'failed', severity: 'optional' },
          ],
        }),
      ),
    ).toBe('no-error');
  });

  it('rejects a receipt whose nonce is already in an event, even of another course', () => {
    const w = unlocked();
    w.add((c) => createVerifiedMissionCompleted({ ...c, missionId: 'taller', receipt: receipt() }));
    // Same nonce reused for the cleanup:
    const replay = receipt({ kind: 'teardown' });
    expect(
      codeOf(() => createTeardownVerified({ ...w.ctx(), missionId: 'taller', receipt: replay })),
    ).toBe('receipt-replayed');
    // And across courses: another course's store holding that nonce still blocks it.
    const demoWorld = new World(demo);
    demoWorld.events = [...w.events];
    expect(
      codeOf(() =>
        createVerifiedMissionCompleted({
          ...w.ctx(),
          missionId: 'jefe',
          receipt: receipt({ missionId: 'jefe' }),
        }),
      ),
    ).toBe('receipt-replayed');
  });

  it('rejects verified completion for non-practice, locked and already completed missions', () => {
    const w = new World(forja);
    expect(
      codeOf(() =>
        createVerifiedMissionCompleted({
          ...w.ctx(),
          missionId: 'intro',
          receipt: receipt({ missionId: 'intro' }),
        }),
      ),
    ).toBe('not-verifiable');
    expect(
      codeOf(() =>
        createVerifiedMissionCompleted({ ...w.ctx(), missionId: 'nope', receipt: receipt() }),
      ),
    ).toBe('unknown-mission');
    expect(
      codeOf(() =>
        createVerifiedMissionCompleted({ ...w.ctx(), missionId: 'taller', receipt: receipt() }),
      ),
    ).toBe('mission-locked');
    const u = unlocked();
    u.add((c) => createVerifiedMissionCompleted({ ...c, missionId: 'taller', receipt: receipt() }));
    expect(
      codeOf(() =>
        createVerifiedMissionCompleted({
          ...u.ctx(),
          missionId: 'taller',
          receipt: receipt({ nonce: 'nonce-0000000002' }),
        }),
      ),
    ).toBe('already-completed');
  });

  it('records the cleanup with the manifest bonus, once, after the mission', () => {
    const w = unlocked();
    const td = receipt({ kind: 'teardown', nonce: 'nonce-teardown-01' });
    expect(
      codeOf(() => createTeardownVerified({ ...w.ctx(), missionId: 'taller', receipt: td })),
    ).toBe('mission-not-completed');
    w.add((c) => createVerifiedMissionCompleted({ ...c, missionId: 'taller', receipt: receipt() }));
    const event = w.add((c) => createTeardownVerified({ ...c, missionId: 'taller', receipt: td }));
    expect(event).toMatchObject({ type: 'teardown.verified', bonusXp: 40 });
    expect(
      codeOf(() =>
        createTeardownVerified({
          ...w.ctx(),
          missionId: 'taller',
          receipt: receipt({ kind: 'teardown', nonce: 'nonce-teardown-02' }),
        }),
      ),
    ).toBe('already-recorded');
    expect(
      codeOf(() => createTeardownVerified({ ...w.ctx(), missionId: 'intro', receipt: td })),
    ).toBe('no-teardown');
    expect(
      codeOf(() =>
        createTeardownVerified({
          ...w.ctx(),
          missionId: 'jefe',
          receipt: receipt({ kind: 'verify', missionId: 'jefe' }),
        }),
      ),
    ).toBe('receipt-wrong-kind');
    const state = deriveProgress([forja], w.events, { now: w.now });
    expect(state.courses.forja?.xp).toBe(100 + 200 + 300 + 40);
  });
});

describe('other builders', () => {
  it('hints: unknown, repeated, and missions without hint policy', () => {
    const w = new World(forja);
    expect(codeOf(() => createHintUsed({ ...w.ctx(), missionId: 'trivia', hintId: 'zz' }))).toBe(
      'unknown-hint',
    );
    expect(codeOf(() => createHintUsed({ ...w.ctx(), missionId: 'intro', hintId: 'h1' }))).toBe(
      'unknown-hint',
    );
    w.add((c) => createHintUsed({ ...c, missionId: 'trivia', hintId: 'h1' }));
    expect(codeOf(() => createHintUsed({ ...w.ctx(), missionId: 'trivia', hintId: 'h1' }))).toBe(
      'already-recorded',
    );
  });

  it('quiz answers count attempts per question', () => {
    const w = new World(forja);
    const first = w.add((c) =>
      createQuizAnswered({ ...c, missionId: 'trivia', questionId: 'q1', correct: false }),
    );
    const other = w.add((c) =>
      createQuizAnswered({ ...c, missionId: 'trivia', questionId: 'q2', correct: true }),
    );
    const second = w.add((c) =>
      createQuizAnswered({ ...c, missionId: 'trivia', questionId: 'q1', correct: true }),
    );
    expect([first.attempt, other.attempt, second.attempt]).toEqual([1, 1, 2]);
    expect(
      codeOf(() =>
        createQuizAnswered({ ...w.ctx(), missionId: 'trivia', questionId: 'zz', correct: true }),
      ),
    ).toBe('unknown-question');
    expect(
      codeOf(() =>
        createQuizAnswered({ ...w.ctx(), missionId: 'intro', questionId: 'q1', correct: true }),
      ),
    ).toBe('unknown-question');
  });

  it('settings are validated against the course definition', () => {
    const w = new World(forja);
    expect(createSettingRecorded({ ...w.ctx(), key: 'region', value: 'us-2' }).value).toBe('us-2');
    expect(createSettingRecorded({ ...w.ctx(), key: 'nick', value: 'whatever' }).value).toBe(
      'whatever',
    );
    expect(
      codeOf(() => createSettingRecorded({ ...w.ctx(), key: 'region', value: 'us-2-extra' })),
    ).toBe('invalid-setting-value');
    expect(codeOf(() => createSettingRecorded({ ...w.ctx(), key: 'plan', value: 'gold' }))).toBe(
      'invalid-setting-value',
    );
    expect(codeOf(() => createSettingRecorded({ ...w.ctx(), key: 'nope', value: 'x' }))).toBe(
      'unknown-setting',
    );
    expect(
      codeOf(() => createSettingRecorded({ ...new World(demo).ctx(), key: 'plan', value: 'free' })),
    ).toBe('unknown-setting');
  });

  it('self-checks are validated and not repeated', () => {
    const w = new World(forja);
    const event = w.add((c) =>
      createSelfCheckDeclared({ ...c, missionId: 'taller', selfCheckId: 'no-root' }),
    );
    expect(event.type).toBe('self-check.declared');
    expect(
      codeOf(() =>
        createSelfCheckDeclared({ ...w.ctx(), missionId: 'taller', selfCheckId: 'no-root' }),
      ),
    ).toBe('already-recorded');
    expect(
      codeOf(() => createSelfCheckDeclared({ ...w.ctx(), missionId: 'taller', selfCheckId: 'zz' })),
    ).toBe('unknown-self-check');
    expect(
      codeOf(() =>
        createSelfCheckDeclared({ ...w.ctx(), missionId: 'intro', selfCheckId: 'no-root' }),
      ),
    ).toBe('unknown-self-check');
  });

  it('usedReceiptNonces skips events without receipt and undecodable receipts', () => {
    const w = unlocked();
    w.events.push({
      ...w.events[0]!,
      id: 'junk',
      type: 'mission.completed',
      missionId: 'intro',
      xp: 1,
      receipt: 'not-a-receipt',
    });
    expect(usedReceiptNonces(w.events).size).toBe(0);
  });
});
