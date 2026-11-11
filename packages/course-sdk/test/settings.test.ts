import { describe, expect, it } from 'vitest';

import {
  buildSettingArgs,
  evaluateChecks,
  formatShellCommand,
  interpolate,
  matchesConditions,
  parseSettingArgs,
  placeholderValues,
  planChecks,
  resolveSettings,
  resolveVariant,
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
  it('passes when no required check failed or was blocked and something passed', () => {
    expect(
      evaluateChecks([
        { id: 'a', status: 'passed', severity: 'required' },
        { id: 'b', status: 'failed', severity: 'optional' },
        { id: 'c', status: 'skipped', severity: 'required', skipReason: 'not-applicable' },
        { id: 'd', status: 'skipped', severity: 'optional', skipReason: 'network-disabled' },
      ]).passed,
    ).toBe(true);
  });

  it('a required check skipped for any reason but not-applicable blocks', () => {
    for (const skipReason of [
      'network-disabled',
      'access-denied',
      'unavailable',
      'precondition-failed',
      undefined,
    ] as const) {
      const outcome = evaluateChecks([
        { id: 'a', status: 'passed', severity: 'required' },
        { id: 'b', status: 'skipped', severity: 'required', skipReason },
      ]);
      expect(outcome.passed).toBe(false);
      expect(outcome.blockedRequired).toEqual(['b']);
    }
  });

  it('fails on a failed required check, or when nothing passed', () => {
    expect(
      evaluateChecks([{ id: 'a', status: 'failed', severity: 'required' }]).failedRequired,
    ).toEqual(['a']);
    expect(
      evaluateChecks([
        { id: 'a', status: 'skipped', severity: 'required', skipReason: 'not-applicable' },
      ]).passed,
    ).toBe(false);
  });
});

describe('settings channel web -> CLI', () => {
  const values = resolveSettings(settings, { 'account-kind': 'B-free' });

  it('builds one --setting flag per declared setting with a value', () => {
    expect(buildSettingArgs(settings, values)).toEqual([
      '--setting',
      'account-kind=B-free',
      '--setting',
      'region=us-east-2',
    ]);
    expect(buildSettingArgs(settings, {})).toEqual([]);
  });

  it('round-trips: what the web builds, the CLI parses back', () => {
    const args = buildSettingArgs(settings, values);
    const assignments = args.filter((_, i) => i % 2 === 1);
    expect(parseSettingArgs(assignments, settings)).toEqual({ ok: true, values });
  });

  it('rejects malformed pairs, unknown and repeated keys, and invalid values', () => {
    const result = parseSettingArgs(
      ['account-kind', 'plan=free', 'account-kind=Z', 'region=us-east-2', 'region=eu-north-1'],
      settings,
    );
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.errors).toEqual([
        '"account-kind" is not a key=value pair.',
        'Unknown setting "plan" (known: account-kind, region).',
        expect.stringContaining('"Z" is not an option of setting "account-kind"'),
        'Setting "region" was given more than once.',
      ]);
    expect(parseSettingArgs(['region=Mars'], settings).ok).toBe(false);
  });

  it('keeps "=" inside values', () => {
    const text = [{ type: 'text' as const, key: 'note', label: { es: 'Nota' }, required: false }];
    expect(parseSettingArgs(['note=a=b'], text)).toEqual({ ok: true, values: { note: 'a=b' } });
  });

  it('formats the full command, quoting only what needs it', () => {
    expect(
      formatShellCommand([
        'aws-quest',
        'verify',
        'n0-m10',
        ...buildSettingArgs(settings, values),
        '--note',
        "it's ok",
      ]),
    ).toBe(
      "aws-quest verify n0-m10 --setting account-kind=B-free --setting region=us-east-2 --note 'it'\\''s ok'",
    );
  });
});

describe('resolveVariant (first matching variant wins)', () => {
  const variants = [
    { id: 'c', when: [{ setting: 'k', in: ['C'] }], support: 'partial' as const },
    { id: 'not-a', when: [{ setting: 'k', notIn: ['A'] }], support: 'full' as const },
  ];

  it('returns the first variant whose conditions hold', () => {
    expect(resolveVariant(variants, { k: 'C' })?.id).toBe('c');
    expect(resolveVariant(variants, { k: 'B' })?.id).toBe('not-a');
  });

  it('returns undefined when no variant applies (the base mission)', () => {
    expect(resolveVariant(variants, { k: 'A' })).toBeUndefined();
    expect(resolveVariant(undefined, { k: 'A' })).toBeUndefined();
  });
});

describe('xpAfterHints', () => {
  it('subtracts hint costs down to the floor', () => {
    expect(xpAfterHints(75, { defaultXpCost: 10, xpFloor: 40 }, [10])).toBe(65);
    expect(xpAfterHints(75, { defaultXpCost: 10, xpFloor: 40 }, [10, 10, 10, 10])).toBe(40);
  });
});
