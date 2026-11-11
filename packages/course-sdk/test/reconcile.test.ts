import { describe, expect, it } from 'vitest';

import {
  checkReceiptAgainstCourse,
  type ReceiptCheck,
  type VerificationReceipt,
} from '../src/index.js';
import { awsSampleCourse, awsSampleVerifiers } from './fixtures/aws-sample.js';

const N1_BOSS_CHECKS = [
  'bucket-private-bpa',
  'account-bpa',
  'policy-oac-only',
  'no-website-endpoint',
  'https-enforced',
  'site-served',
  'bucket-direct-denied',
];

const allPassed: ReceiptCheck[] = N1_BOSS_CHECKS.map((id) => ({
  id,
  status: 'passed',
  severity: 'required',
}));

const current = { 'account-kind': 'A', region: 'us-east-2' };

function receipt(overrides: Partial<VerificationReceipt> = {}): VerificationReceipt {
  return {
    v: 2,
    courseId: 'aws',
    courseVersion: '0.1.0',
    missionId: 'n1-boss',
    kind: 'verify',
    settings: { ...current },
    checks: allPassed,
    issuedAt: '2026-11-10T12:00:00.000Z',
    cliVersion: '0.1.0',
    nonce: 'abcdefghijklmnop_-12',
    ...overrides,
  };
}

function check(r: VerificationReceipt, settings: Record<string, string> = current) {
  return checkReceiptAgainstCourse(r, awsSampleCourse, awsSampleVerifiers, settings);
}

function replace(id: string, value: Partial<ReceiptCheck>): ReceiptCheck[] {
  return allPassed.map((c) => (c.id === id ? { ...c, ...value } : c));
}

describe('checkReceiptAgainstCourse', () => {
  it('accepts a coherent receipt with every required check passed', () => {
    const result = check(receipt());
    expect(result.ok).toBe(true);
    expect(result.warnings).toEqual([]);
    expect(result.ok && result.outcome.passed).toBe(true);
  });

  it('rejects another course', () => {
    expect(check(receipt({ courseId: 'docker' }))).toMatchObject({
      ok: false,
      reason: 'course-mismatch',
    });
  });

  it('rejects an unknown mission', () => {
    expect(check(receipt({ missionId: 'n9-boss' }))).toMatchObject({
      ok: false,
      reason: 'unknown-mission',
    });
  });

  it('rejects a mission without a verified practice', () => {
    expect(check(receipt({ missionId: 'n0-m01' }))).toMatchObject({
      ok: false,
      reason: 'mission-not-verifiable',
    });
  });

  it('rejects a teardown receipt for a mission without teardown', () => {
    expect(check(receipt({ missionId: 'n0-m10', kind: 'teardown' }))).toMatchObject({
      ok: false,
      reason: 'kind-mismatch',
    });
  });

  it('accepts a teardown receipt for a mission that defines one', () => {
    const result = check(
      receipt({
        kind: 'teardown',
        checks: ['distribution-gone', 'oac-gone', 'bucket-gone'].map((id) => ({
          id,
          status: 'passed',
          severity: 'required',
        })),
      }),
    );
    expect(result.ok).toBe(true);
  });

  it('rejects when the installed course lacks the verifier spec', () => {
    const result = checkReceiptAgainstCourse(
      receipt(),
      awsSampleCourse,
      awsSampleVerifiers.filter((v) => v.id !== 'n1-boss'),
      current,
    );
    expect(result).toMatchObject({ ok: false, reason: 'unknown-verifier' });
  });

  it('rejects another major version and accepts another minor with a warning', () => {
    expect(check(receipt({ courseVersion: '1.0.0' }))).toMatchObject({
      ok: false,
      reason: 'major-version-mismatch',
    });
    const minor = check(receipt({ courseVersion: '0.2.3' }));
    expect(minor.ok).toBe(true);
    expect(minor.warnings.map((w) => w.code)).toEqual(['version-differs']);
  });

  it('rejects when a setting used by the mission conditions differs from the current one', () => {
    const result = check(receipt(), { ...current, 'account-kind': 'C-free' });
    expect(result).toMatchObject({
      ok: false,
      reason: 'settings-mismatch',
      settingKeys: ['account-kind'],
    });
  });

  it('ignores settings that no condition of the mission uses', () => {
    expect(check(receipt(), { ...current, region: 'eu-north-1' }).ok).toBe(true);
  });

  it('requires every required applicable check to be present', () => {
    const result = check(receipt({ checks: allPassed.filter((c) => c.id !== 'https-enforced') }));
    expect(result).toMatchObject({
      ok: false,
      reason: 'required-check-missing',
      checkIds: ['https-enforced'],
    });
  });

  it('a required check skipped because the network was disabled is not enough', () => {
    const result = check(
      receipt({
        checks: replace('site-served', { status: 'skipped', skipReason: 'network-disabled' }),
      }),
    );
    expect(result).toMatchObject({
      ok: false,
      reason: 'required-check-not-passed',
      checkIds: ['site-served'],
    });
  });

  it('re-plans severities: a receipt cannot downgrade a required check', () => {
    const result = check(
      receipt({ checks: replace('account-bpa', { status: 'failed', severity: 'optional' }) }),
    );
    expect(result).toMatchObject({ ok: false, reason: 'required-check-not-passed' });
    expect(result.warnings.map((w) => w.code)).toEqual(['severity-differs']);
  });

  it('lets a check that is optional for the learner fail (optionalWhen)', () => {
    const settings = { ...current, 'account-kind': 'C-free' };
    const result = check(
      receipt({
        settings,
        checks: replace('account-bpa', { status: 'failed', severity: 'optional' }),
      }),
      settings,
    );
    expect(result.ok).toBe(true);
  });

  it('ignores unknown check ids with a warning', () => {
    const result = check(
      receipt({
        checks: [...allPassed, { id: 'mystery', status: 'passed', severity: 'required' }],
      }),
    );
    expect(result.ok).toBe(true);
    expect(result.warnings).toEqual([
      expect.objectContaining({ code: 'unknown-check-ignored', checkId: 'mystery' }),
    ]);
  });

  it('does not require checks that do not apply to the learner (n0-m10, kind C)', () => {
    const settings = { ...current, 'account-kind': 'C-paid' };
    const ids = ['budget-exists', 'budget-gross', 'budget-notification', 'budget-subscriber'];
    const result = check(
      receipt({
        missionId: 'n0-m10',
        settings,
        checks: ids.map((id) => ({ id, status: 'passed', severity: 'required' })),
      }),
      settings,
    );
    expect(result.ok).toBe(true);
  });
});
