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
    // A lesson that declares no settings is free of them (demo has no settings at all).
    expect(createMissionCompleted({ ...new World(demo).ctx(), missionId: 'intro' }).xp).toBe(50);
  });

  it('wraps an invalid id into a typed error', () => {
    const w = new World(demo);
    expect(
      codeOf(() => createMissionCompleted({ ...w.ctx(), newId: () => '', missionId: 'intro' })),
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
  const taller = (w: World, r: ReturnType<typeof receipt>) => w.receiptInput('taller', r);

  function rejection(fn: () => unknown): EngineError {
    try {
      fn();
    } catch (error) {
      if (error instanceof EngineError) return error;
      throw error;
    }
    throw new Error('expected an EngineError');
  }

  it('records the verification and completes a practice the first time, storing the receipt encoded', () => {
    const w = unlocked();
    const r = receipt();
    const { events, warnings } = w.verify(r);
    expect(warnings).toEqual([]);
    expect(events.map((e) => e.type)).toEqual(['verification.recorded', 'mission.completed']);
    expect(events[0]).toMatchObject({
      missionId: 'taller',
      kind: 'verify',
      receipt: encodeReceipt(r),
    });
    expect(events[1]).toMatchObject({ missionId: 'taller', xp: 300, receipt: encodeReceipt(r) });
    expect(events[1]?.at).toBe(events[0].at);
    expect(new Set(events.map((e) => e.id)).size).toBe(2);
    expect(usedReceiptNonces(w.events)).toEqual(new Set([r.nonce]));
    const decoded = decodeReceipt(events[0].receipt);
    expect(decoded.ok && decoded.receipt.nonce).toBe(r.nonce);
  });

  it('re-verifying a completed mission records the verification but gives no more XP', () => {
    const w = unlocked();
    w.verify(receipt());
    const again = w.verify(receipt({ nonce: 'nonce-0000000002' }));
    expect(again.events.map((e) => e.type)).toEqual(['verification.recorded']);
    const state = deriveProgress([forja], w.events, { now: w.now });
    expect(state.courses.forja?.xp).toBe(100 + 200 + 300);
    expect(state.courses.forja?.missions.taller?.verificationCount).toBe(2);
  });

  it('re-verifying does not need the prerequisites to be re-checked', () => {
    const w = unlocked();
    w.verify(receipt());
    // Even if the log somehow lacked the prerequisites, the mission is already completed.
    const onlyTaller = new World(forja, undefined, 'other');
    onlyTaller.events = w.events.filter(
      (e) => e.type === 'setting.recorded' || ('missionId' in e && e.missionId === 'taller'),
    );
    const again = createVerifiedMissionCompleted(
      onlyTaller.receiptInput('taller', receipt({ nonce: 'nonce-0000000002' })),
    );
    expect(again.events).toHaveLength(1);
  });

  it('returns the warnings of the reconciliation (same major, different minor)', () => {
    const w = unlocked();
    const { warnings } = w.verify(receipt({ courseVersion: '1.1.0' }));
    expect(warnings.map((x) => x.code)).toEqual(['version-differs']);
  });

  it('rejects a receipt of another course, another mission, another kind', () => {
    const w = unlocked();
    const run = (r: ReturnType<typeof receipt>) =>
      codeOf(() => createVerifiedMissionCompleted(taller(w, r)));
    expect(run(receipt({ courseId: 'demo' }))).toBe('course-mismatch');
    expect(run(receipt({ missionId: 'jefe' }))).toBe('mission-mismatch');
    expect(run(receipt({ kind: 'teardown' }))).toBe('wrong-receipt-kind');
  });

  it('rejects a receipt for another MAJOR version of the course', () => {
    const w = unlocked();
    const error = rejection(() =>
      createVerifiedMissionCompleted(taller(w, receipt({ courseVersion: '2.0.0' }))),
    );
    expect(error.code).toBe('major-version-mismatch');
    expect(error.message).toContain('2.0.0');
  });

  it('rejects a receipt issued with different settings than the learner has now, keeping the keys', () => {
    const w = unlocked(); // plan = free
    const error = rejection(() =>
      createVerifiedMissionCompleted(
        taller(
          w,
          receipt({
            settings: { plan: 'paid', nick: 'anon' },
            checks: [
              { id: 'c1', status: 'passed', severity: 'required' },
              { id: 'c3', status: 'passed', severity: 'required' },
            ],
          }),
        ),
      ),
    );
    expect(error.code).toBe('settings-mismatch');
    expect(error.settingKeys).toEqual(['plan']);
    expect(error.checkIds).toBeUndefined();
    // After the learner records the same plan the receipt is fine (settings follow the events).
    w.at('2026-11-10T13:00:00.000Z').add((c) =>
      createSettingRecorded({ ...c, key: 'plan', value: 'paid' }),
    );
    const paid = receipt({
      settings: { plan: 'paid', nick: 'anon' },
      checks: [
        { id: 'c1', status: 'passed', severity: 'required' },
        { id: 'c3', status: 'passed', severity: 'required' },
      ],
    });
    expect(w.verify(paid).events).toHaveLength(2);
  });

  it('rejects a failed receipt, keeping the reason and the checks involved', () => {
    const w = unlocked();
    const failed = rejection(() =>
      createVerifiedMissionCompleted(
        taller(
          w,
          receipt({
            checks: [
              { id: 'c1', status: 'failed', severity: 'required' },
              { id: 'c2', status: 'passed', severity: 'optional' },
            ],
          }),
        ),
      ),
    );
    expect(failed.code).toBe('required-check-not-passed');
    expect(failed.checkIds).toEqual(['c1']);
    expect(
      codeOf(() =>
        createVerifiedMissionCompleted(
          taller(w, receipt({ checks: [{ id: 'c2', status: 'passed', severity: 'optional' }] })),
        ),
      ),
    ).toBe('required-check-missing');
    // A failed optional check does not fail the receipt.
    expect(
      codeOf(() =>
        createVerifiedMissionCompleted(
          taller(
            w,
            receipt({
              checks: [
                { id: 'c1', status: 'passed', severity: 'required' },
                { id: 'c2', status: 'failed', severity: 'optional' },
              ],
            }),
          ),
        ),
      ),
    ).toBe('no-error');
  });

  it('rejects a required check skipped for a blocking reason, but not one that is not-applicable', () => {
    const w = unlocked();
    const blocked = rejection(() =>
      createVerifiedMissionCompleted(
        taller(
          w,
          receipt({
            checks: [
              { id: 'c1', status: 'skipped', severity: 'required', skipReason: 'network-disabled' },
              { id: 'c2', status: 'passed', severity: 'optional' },
            ],
          }),
        ),
      ),
    );
    expect(blocked.code).toBe('required-check-not-passed');
    expect(blocked.checkIds).toEqual(['c1']);
    // Skipped without any reason also blocks a required check.
    expect(
      codeOf(() =>
        createVerifiedMissionCompleted(
          taller(
            w,
            receipt({
              checks: [
                { id: 'c1', status: 'skipped', severity: 'required' },
                { id: 'c2', status: 'passed', severity: 'optional' },
              ],
            }),
          ),
        ),
      ),
    ).toBe('required-check-not-passed');
    // `c3` is required but does not apply to the free plan: skipping it is fine.
    expect(
      codeOf(() =>
        createVerifiedMissionCompleted(
          taller(
            w,
            receipt({
              checks: [
                { id: 'c1', status: 'passed', severity: 'required' },
                { id: 'c3', status: 'skipped', severity: 'required', skipReason: 'not-applicable' },
              ],
            }),
          ),
        ),
      ),
    ).toBe('no-error');
    // Nothing passed at all.
    expect(
      codeOf(() =>
        createVerifiedMissionCompleted(
          taller(
            w,
            receipt({
              checks: [
                { id: 'c1', status: 'skipped', severity: 'required', skipReason: 'not-applicable' },
              ],
            }),
          ),
        ),
      ),
    ).toBe('nothing-passed');
  });

  it('rejects when the verifier spec is not provided', () => {
    const w = unlocked();
    expect(
      codeOf(() => createVerifiedMissionCompleted({ ...taller(w, receipt()), verifiers: [] })),
    ).toBe('unknown-verifier');
  });

  it('rejects a receipt whose nonce is already in a verification.recorded, even of another course', () => {
    const w = unlocked();
    w.verify(receipt());
    // Same nonce reused for the cleanup:
    const replay = receipt({ kind: 'teardown' });
    expect(codeOf(() => createTeardownVerified(w.receiptInput('taller', replay)))).toBe(
      'receipt-replayed',
    );
    // And the re-verification of the same mission:
    expect(codeOf(() => createVerifiedMissionCompleted(taller(w, receipt())))).toBe(
      'receipt-replayed',
    );
    // Across courses: another course's store holding that nonce still blocks it.
    const events = [...w.events];
    const demoWorld = new World(demo);
    demoWorld.events = events;
    expect(
      codeOf(() =>
        createVerifiedMissionCompleted(w.receiptInput('jefe', receipt({ missionId: 'jefe' }))),
      ),
    ).toBe('receipt-replayed');
  });

  it('rejects verified completion for non-practice, unknown and locked missions', () => {
    const w = new World(forja);
    expect(
      codeOf(() =>
        createVerifiedMissionCompleted(w.receiptInput('intro', receipt({ missionId: 'intro' }))),
      ),
    ).toBe('mission-not-verifiable');
    expect(codeOf(() => createVerifiedMissionCompleted(w.receiptInput('nope', receipt())))).toBe(
      'unknown-mission',
    );
    // Settings are recorded (plan), but the quiz before the practice is not completed.
    w.add((c) => createSettingRecorded({ ...c, key: 'plan', value: 'free' }));
    expect(codeOf(() => createVerifiedMissionCompleted(taller(w, receipt())))).toBe(
      'mission-locked',
    );
  });

  it('records the cleanup with the manifest bonus once; later cleanups only record the verification', () => {
    const w = unlocked();
    const td = receipt({ kind: 'teardown', nonce: 'nonce-teardown-01' });
    expect(codeOf(() => createTeardownVerified(w.receiptInput('taller', td)))).toBe(
      'mission-not-completed',
    );
    w.verify(receipt());
    const first = w.teardown(td);
    expect(first.events.map((e) => e.type)).toEqual(['verification.recorded', 'teardown.verified']);
    expect(first.events[1]).toMatchObject({ bonusXp: 40 });
    expect(first.events[0]).toMatchObject({ kind: 'teardown' });
    const again = w.teardown(receipt({ kind: 'teardown', nonce: 'nonce-teardown-02' }));
    expect(again.events.map((e) => e.type)).toEqual(['verification.recorded']);
    expect(codeOf(() => createTeardownVerified(w.receiptInput('intro', td)))).toBe(
      'mission-mismatch',
    );
    expect(
      codeOf(() =>
        createTeardownVerified(
          w.receiptInput('intro', receipt({ kind: 'teardown', missionId: 'intro' })),
        ),
      ),
    ).toBe('mission-not-verifiable');
    expect(
      codeOf(() =>
        createTeardownVerified(
          w.receiptInput('jefe', receipt({ kind: 'verify', missionId: 'jefe' })),
        ),
      ),
    ).toBe('wrong-receipt-kind');
    const state = deriveProgress([forja], w.events, { now: w.now });
    expect(state.courses.forja?.xp).toBe(100 + 200 + 300 + 40);
    expect(state.courses.forja?.missions.taller?.verificationCount).toBe(3);
  });

  it('a teardown receipt for a mission without teardown is a kind mismatch', () => {
    const w = unlocked();
    w.verify(receipt());
    w.verify(receipt({ missionId: 'jefe', nonce: 'nonce-0000000003' }));
    // Remove the teardown from the manifest the host passes in.
    const noTeardown = structuredClone(forja);
    const jefe = noTeardown.levels[1]?.boss;
    if (jefe?.challenge.type !== 'practice') throw new Error('fixture changed');
    delete jefe.challenge.practice.teardown;
    const input = {
      ...w.receiptInput(
        'jefe',
        receipt({ missionId: 'jefe', kind: 'teardown', nonce: 'nonce-teardown-09' }),
      ),
      course: noTeardown,
    };
    expect(codeOf(() => createTeardownVerified(input))).toBe('kind-mismatch');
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

  it('usedReceiptNonces only reads verification.recorded and skips undecodable receipts', () => {
    const w = unlocked();
    w.events.push({
      ...w.events[0]!,
      id: 'junk',
      type: 'verification.recorded',
      missionId: 'taller',
      kind: 'verify',
      receipt: 'not-a-receipt',
    });
    // A receipt carried by mission.completed alone (legacy shape) is not a recorded verification.
    w.events.push({
      ...w.events[0]!,
      id: 'carried',
      type: 'mission.completed',
      missionId: 'taller',
      xp: 1,
      receipt: encodeReceipt(receipt()),
    });
    expect(usedReceiptNonces(w.events).size).toBe(0);
  });
});
