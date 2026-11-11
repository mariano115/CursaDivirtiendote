import { describe, expect, it } from 'vitest';

import {
  parseProgressEvent,
  parseProgressExport,
  PROGRESS_EXPORT_FORMAT,
  type ProgressEvent,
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
    expect(parseProgressExport('not json').ok).toBe(false);
    expect(
      parseProgressExport(
        JSON.stringify({ format: 'other', version: 1, exportedAt: base.at, events: [] }),
      ).ok,
    ).toBe(false);
  });
});
