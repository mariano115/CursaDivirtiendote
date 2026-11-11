import { describe, expect, it } from 'vitest';

import {
  evaluateChecks,
  interpolate,
  matchesConditions,
  placeholderValues,
  planChecks,
  resolveSettings,
  xpAfterHints,
} from '../src/index.js';
import { awsSampleCourse, awsSampleVerifiers } from './fixtures/aws-sample.js';

const settings = awsSampleCourse.settings ?? [];
const n0m10 = awsSampleVerifiers.find((v) => v.id === 'n0-m10')!;
const n1boss = awsSampleVerifiers.find((v) => v.id === 'n1-boss')!;

function planFor(accountKind: string, networkEnabled = true) {
  const values = resolveSettings(settings, { 'account-kind': accountKind });
  return Object.fromEntries(
    planChecks(n0m10, { settings: values, networkEnabled }).map((p) => [p.id, p]),
  );
}

describe('learner settings', () => {
  it('falls back to declared defaults', () => {
    expect(resolveSettings(settings, {})).toEqual({ region: 'us-east-2' });
    expect(resolveSettings(settings, { region: 'eu-north-1' })).toEqual({ region: 'eu-north-1' });
  });

  it('evaluates in / notIn conjunctions', () => {
    expect(matchesConditions(undefined, {})).toBe(true);
    expect(matchesConditions([{ setting: 'k', in: ['A'] }], { k: 'A' })).toBe(true);
    expect(matchesConditions([{ setting: 'k', in: ['A'] }], {})).toBe(false);
    expect(matchesConditions([{ setting: 'k', notIn: ['A'] }], {})).toBe(true);
    expect(
      matchesConditions(
        [
          { setting: 'k', in: ['A'] },
          { setting: 'r', notIn: ['x'] },
        ],
        { k: 'A', r: 'x' },
      ),
    ).toBe(false);
  });

  it('interpolates placeholders bound to settings', () => {
    const values = placeholderValues(settings, resolveSettings(settings, {}));
    expect(interpolate('s3.{{REGION}}.amazonaws.com {{UNKNOWN}}', values)).toBe(
      's3.us-east-2.amazonaws.com {{UNKNOWN}}',
    );
  });
});

describe('planChecks (n0-m10 by kind of account)', () => {
  it('A: billing alarm checks are required', () => {
    const plan = planFor('A');
    expect(plan['billing-alarm']).toEqual({ id: 'billing-alarm', severity: 'required', run: true });
    expect(plan['credit-activity']?.skipReason).toBe('not-applicable');
  });

  it('B-free: billing alarm checks become optional', () => {
    expect(planFor('B-free')['billing-alarm']?.severity).toBe('optional');
  });

  it('C: billing alarm checks are skipped as not applicable', () => {
    const plan = planFor('C-paid');
    expect(plan['billing-alarm']).toMatchObject({ run: false, skipReason: 'not-applicable' });
    expect(plan['budget-exists']?.run).toBe(true);
  });

  it('network checks are skipped when the network is disabled', () => {
    const plan = planChecks(n1boss, { settings: { 'account-kind': 'A' }, networkEnabled: false });
    expect(plan.find((p) => p.id === 'site-served')).toMatchObject({
      run: false,
      skipReason: 'network-disabled',
    });
    expect(plan.find((p) => p.id === 'bucket-private-bpa')?.run).toBe(true);
  });
});

describe('evaluateChecks', () => {
  it('passes when no required check failed and something passed', () => {
    expect(
      evaluateChecks([
        { id: 'a', status: 'passed', severity: 'required' },
        { id: 'b', status: 'failed', severity: 'optional' },
        { id: 'c', status: 'skipped', severity: 'required' },
      ]).passed,
    ).toBe(true);
  });

  it('fails on a failed required check, or when nothing passed', () => {
    expect(
      evaluateChecks([{ id: 'a', status: 'failed', severity: 'required' }]).failedRequired,
    ).toEqual(['a']);
    expect(evaluateChecks([{ id: 'a', status: 'skipped', severity: 'required' }]).passed).toBe(
      false,
    );
  });
});

describe('xpAfterHints', () => {
  it('subtracts hint costs down to the floor', () => {
    expect(xpAfterHints(75, { defaultXpCost: 10, xpFloor: 40 }, [10])).toBe(65);
    expect(xpAfterHints(75, { defaultXpCost: 10, xpFloor: 40 }, [10, 10, 10, 10])).toBe(40);
  });
});
