import { describe, expect, it } from 'vitest';

import {
  parseProgressEvent,
  parseProgressExport,
  PROGRESS_EXPORT_FORMAT,
  progressEventMigrations,
  type ProgressEvent,
  type ProgressEventMigrations,
} from '../src/index.js';

const base = {
  schemaVersion: 1 as const,
  courseId: 'aws',
  courseVersion: '0.1.0',
  at: '2026-11-10T12:00:00.000Z',
};

const events: ProgressEvent[] = [
  { ...base, id: 'e1', type: 'setting.recorded', key: 'account-kind', value: 'B-free' },
  {
    ...base,
    id: 'e2',
    type: 'quiz.answered',
    missionId: 'n0-m04',
    questionId: 'whoami',
    correct: true,
    attempt: 1,
  },
  {
    ...base,
    id: 'e3',
    type: 'hint.used',
    missionId: 'n0-m04',
    hintId: 'hint-profile',
    targetId: 'whoami',
    xpCost: 5,
  },
  {
    ...base,
    id: 'e4',
    type: 'mission.completed',
    missionId: 'n0-m04',
    xp: 70,
    score: 1,
    hintsUsed: 1,
  },
  { ...base, id: 'e5', type: 'terminal.step-completed', missionId: 'n0-m06', stepId: 'whoami' },
  {
    ...base,
    id: 'e6',
    type: 'mission.completed',
    missionId: 'n1-boss',
    xp: 500,
    receipt: 'eyJ2IjoxfQ',
  },
  {
    ...base,
    id: 'e7',
    type: 'teardown.verified',
    missionId: 'n1-boss',
    bonusXp: 150,
    receipt: 'eyJ2IjoxfQ',
  },
  { ...base, id: 'e8', type: 'badge.earned', badgeId: 'matadragones' },
  {
    ...base,
    id: 'e9',
    type: 'self-check.declared',
    missionId: 'n0-m10',
    selfCheckId: 'spend-limit',
  },
];

describe('progress events', () => {
  it('parses every event type', () => {
    for (const event of events)
      expect(parseProgressEvent(event)).toEqual({ ok: true, value: event });
  });

  it('rejects unknown types, unknown versions and missing fields', () => {
    expect(parseProgressEvent({ ...events[0], type: 'mission.started' }).ok).toBe(false);
    expect(parseProgressEvent({ ...events[0], schemaVersion: 2 }).ok).toBe(false);
    expect(parseProgressEvent({ ...events[0], at: 'yesterday' }).ok).toBe(false);
  });

  it('parses an export document', () => {
    const json = JSON.stringify({
      format: PROGRESS_EXPORT_FORMAT,
      version: 1,
      exportedAt: base.at,
      events,
    });
    const result = parseProgressExport(json);
    expect(result.ok && result.value.events).toHaveLength(events.length);
    expect(result.ok && result.rejected).toEqual([]);
    expect(parseProgressExport('not json').ok).toBe(false);
    expect(
      parseProgressExport(
        JSON.stringify({ format: 'other', version: 1, exportedAt: base.at, events: [] }),
      ).ok,
    ).toBe(false);
  });

  it('an invalid event does not reject the whole import', () => {
    const json = JSON.stringify({
      format: PROGRESS_EXPORT_FORMAT,
      version: 1,
      exportedAt: base.at,
      events: [events[0], { ...events[1], type: 'mission.started' }, 'garbage', events[2]],
    });
    const result = parseProgressExport(json);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.events.map((e) => e.id)).toEqual(['e1', 'e3']);
    expect(result.rejected).toEqual([
      expect.objectContaining({ index: 1, id: 'e2' }),
      { index: 2, error: 'The event is not an object.' },
    ]);
  });
});

describe('verification.recorded', () => {
  it('is emitted per accepted receipt, of kind verify or teardown', () => {
    for (const kind of ['verify', 'teardown'] as const) {
      const event = {
        ...base,
        id: `v-${kind}`,
        type: 'verification.recorded',
        missionId: 'n1-boss',
        kind,
        receipt: 'eyJ2IjoyfQ',
      };
      expect(parseProgressEvent(event)).toEqual({ ok: true, value: event });
    }
    expect(
      parseProgressEvent({
        ...base,
        id: 'v',
        type: 'verification.recorded',
        missionId: 'n1-boss',
        kind: 'cleanup',
        receipt: 'x',
      }).ok,
    ).toBe(false);
  });
});

describe('event migrations', () => {
  // A fictitious version 0 where `setting.recorded` called its value `val`.
  const migrations: ProgressEventMigrations = {
    0: ({ val, ...rest }) => ({ ...rest, value: val, schemaVersion: 1 }),
  };
  const v0 = { ...base, schemaVersion: 0, id: 'old', type: 'setting.recorded', key: 'k', val: 'A' };

  it('the default registry is empty: version 0 has no migration', () => {
    expect(progressEventMigrations).toEqual({});
    expect(parseProgressEvent(v0)).toEqual({
      ok: false,
      error: 'schemaVersion: no migration from version 0.',
    });
  });

  it('migrates an old event step by step and validates the result', () => {
    expect(parseProgressEvent(v0, migrations)).toEqual({
      ok: true,
      value: { ...base, id: 'old', type: 'setting.recorded', key: 'k', value: 'A' },
    });
  });

  it('migrates every event of an export', () => {
    const json = JSON.stringify({
      format: PROGRESS_EXPORT_FORMAT,
      version: 1,
      exportedAt: base.at,
      events: [v0, events[0]],
    });
    const result = parseProgressExport(json, migrations);
    expect(result.ok && result.value.events.map((e) => e.id)).toEqual(['old', 'e1']);
  });

  it('rejects a migration that does not bump the version, and newer versions', () => {
    const broken: ProgressEventMigrations = { 0: (event) => ({ ...event }) };
    expect(parseProgressEvent(v0, broken).ok).toBe(false);
    expect(parseProgressEvent({ ...events[0], schemaVersion: 2 }).ok).toBe(false);
  });
});
