import {
  allMissions,
  planChecks,
  practiceOf,
  validateCourse,
  validateCourseRuntime,
  type CheckResult,
  type VerifyContext,
} from '@reino/course-sdk';
import { describe, expect, it } from 'vitest';

import { manifest } from '../src/manifest.js';
import { isReadOnlyPermission, verifierSpecs } from '../src/verifiers/specs.js';
import * as runtime from '../src/verifiers/runtime.js';

/** docs/syllabus-aws.md §2.1: id, kind, prerequisites, minutes, XP. */
const SYLLABUS_N0 = [
  ['n0-m01', 'lesson', [], 15, 50],
  ['n0-m02', 'lesson', ['n0-m01'], 15, 50],
  ['n0-m03', 'lesson', ['n0-m02'], 20, 50],
  ['n0-m04', 'quiz', ['n0-m03'], 10, 75],
  ['n0-m05', 'lesson', ['n0-m02'], 15, 50],
  ['n0-m06', 'terminal-sim', ['n0-m05', 'n0-m03'], 15, 100],
  ['n0-m07', 'practice', ['n0-m06'], 25, 200],
  ['n0-m08', 'practice', ['n0-m02', 'n0-m07'], 20, 200],
  ['n0-m09', 'lesson', ['n0-m01'], 15, 50],
  ['n0-m10', 'practice', ['n0-m07', 'n0-m09'], 20, 200],
  ['n0-m11', 'quiz', ['n0-m05', 'n0-m09'], 10, 75],
  ['n0-boss', 'boss', ['n0-m04', 'n0-m08', 'n0-m10', 'n0-m11'], 20, 500],
] as const;

describe('manifest', () => {
  it('validates without errors nor warnings, with specs and the read-only predicate', () => {
    const issues = validateCourse(manifest, {
      verifiers: verifierSpecs,
      isReadOnlyPermission,
      requireReadOnlyPredicate: true,
    });
    expect(issues).toEqual([]);
  });

  it('has the 12 missions of N0 with the syllabus ids, kinds, prerequisites, minutes and XP', () => {
    const missions = allMissions(manifest);
    expect(missions.map((m) => [m.id, m.kind, m.prerequisites, m.estimatedMinutes, m.xp])).toEqual(
      SYLLABUS_N0.map((row) => [row[0], row[1], [...row[2]], row[3], row[4]]),
    );
  });

  it('gives 1.600 XP in N0', () => {
    expect(allMissions(manifest).reduce((sum, m) => sum + m.xp, 0)).toBe(1600);
  });

  it('declares the settings of the integration contract', () => {
    expect(manifest.locales).toEqual({ default: 'es', supported: ['es'] });
    const settings = manifest.settings ?? [];
    expect(settings.map((s) => s.key)).toEqual(['account-kind', 'region']);
    const region = settings[1];
    expect(region?.type === 'text' ? [region.default, region.placeholder] : []).toEqual([
      'us-east-2',
      'REGION',
    ]);
  });

  it('keeps every N0 practice at costRisk none (N0 creates nothing that costs)', () => {
    for (const mission of allMissions(manifest)) {
      const practice = practiceOf(mission);
      if (practice !== undefined) expect(practice.costRisk, mission.id).toBe('none');
    }
  });

  it('quizzes have 8 to 10 questions mixing the three types, with feedback', () => {
    for (const id of ['n0-m04', 'n0-m11']) {
      const mission = allMissions(manifest).find((m) => m.id === id);
      if (mission?.kind !== 'quiz') throw new Error(`${id} is not a quiz`);
      const { questions } = mission.quiz;
      expect(questions.length).toBeGreaterThanOrEqual(8);
      expect(questions.length).toBeLessThanOrEqual(10);
      expect(new Set(questions.map((q) => q.type))).toEqual(
        new Set(['choice', 'order', 'fill-command']),
      );
      expect(questions.some((q) => q.prompt.es?.includes('```'))).toBe(true);
    }
  });
});

describe('verifier specs', () => {
  it('are read-only and only declare read permissions', () => {
    for (const spec of verifierSpecs) {
      expect(spec.readOnly).toBe(true);
      for (const permission of spec.requiredPermissions)
        expect(isReadOnlyPermission(permission), permission).toBe(true);
    }
  });

  it('declare every per-check permission in requiredPermissions', () => {
    for (const spec of verifierSpecs)
      for (const check of spec.checks)
        for (const permission of check.permissions ?? [])
          expect(spec.requiredPermissions, `${spec.id}/${check.id}`).toContain(permission);
  });

  it('the read-only predicate rejects writes and excluded reads', () => {
    for (const permission of [
      'iam:CreateUser',
      's3:DeleteBucket',
      'budgets:ModifyBudget',
      'cloudwatch:GetMetricData',
      'iam:GenerateCredentialReport',
      'iam:*',
      'garbage',
    ])
      expect(isReadOnlyPermission(permission), permission).toBe(false);
  });

  it('plan the B-free variant of n0-m10 with the billing alarm optional', () => {
    const spec = verifierSpecs.find((s) => s.id === 'n0-m10');
    if (spec === undefined) throw new Error('missing n0-m10');
    const plan = planChecks(spec, {
      settings: { 'account-kind': 'B-free', region: 'us-east-2' },
      networkEnabled: true,
    });
    expect(plan.find((p) => p.id === 'billing-alarm')).toMatchObject({
      run: true,
      severity: 'optional',
    });
    expect(plan.find((p) => p.id === 'budget-gross')).toMatchObject({
      run: true,
      severity: 'required',
    });
  });
});

describe('runtime (stub until F2-07)', () => {
  it('has the shape of a CourseRuntimeModule matching the specs', () => {
    expect(validateCourseRuntime(runtime, verifierSpecs)).toEqual([]);
  });

  it('never approves: every planned check fails with "not implemented"', async () => {
    for (const verifier of runtime.verifiers) {
      const plan = planChecks(verifier, {
        settings: { 'account-kind': 'B-free', region: 'us-east-2' },
        networkEnabled: true,
      });
      const ctx: VerifyContext<typeof runtime.createServices extends () => infer S ? S : never> = {
        courseId: 'aws',
        courseVersion: '0.1.0',
        missionId: verifier.id,
        purpose: 'verify',
        locale: 'es',
        settings: { 'account-kind': 'B-free', region: 'us-east-2' },
        params: {},
        plan,
        network: {
          enabled: false,
          get: () => Promise.reject(new Error('no network in tests')),
        },
        services: runtime.createServices(),
        now: () => new Date('2026-11-12T00:00:00Z'),
      };
      const results: CheckResult[] = await verifier.run(ctx);
      expect(results.length).toBe(plan.filter((p) => p.run).length);
      for (const result of results) {
        expect(result.status).toBe('failed');
        expect(result.message.es).toBe(runtime.NOT_IMPLEMENTED_MESSAGE);
      }
    }
  });
});
