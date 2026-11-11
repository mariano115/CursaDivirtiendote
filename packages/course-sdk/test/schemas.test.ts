import { describe, expect, it } from 'vitest';

import {
  allMissions,
  CourseManifestSchema,
  matchesCommand,
  MissionSchema,
  practiceOf,
  type CourseManifest,
} from '../src/index.js';
import { awsSampleCourse } from './fixtures/aws-sample.js';
import { demoCourse } from './fixtures/demo-course.js';

describe('CourseManifestSchema', () => {
  it('accepts the AWS sample course', () => {
    expect(CourseManifestSchema.safeParse(awsSampleCourse).success).toBe(true);
  });

  it('accepts a minimal non-AWS course with a quiz boss and no settings', () => {
    expect(CourseManifestSchema.safeParse(demoCourse).success).toBe(true);
  });

  it('exercises the five mission kinds', () => {
    const kinds = new Set(allMissions(awsSampleCourse).map((m) => m.kind));
    expect([...kinds].sort()).toEqual(['boss', 'lesson', 'practice', 'quiz', 'terminal-sim']);
  });

  it('expresses the three reference missions of the syllabus', () => {
    const byId = new Map(allMissions(awsSampleCourse).map((m) => [m.id, m]));
    const m01 = byId.get('n0-m01');
    expect(m01?.kind === 'lesson' && m01.declaresSettings?.settings).toEqual([
      'account-kind',
      'region',
    ]);
    const m10 = byId.get('n0-m10');
    expect(m10 && practiceOf(m10)?.verifierId).toBe('n0-m10');
    const boss = byId.get('n1-boss');
    expect(boss && practiceOf(boss)?.teardown?.verifierId).toBe('n1-boss-teardown');
  });

  it('rejects unknown keys (strict objects catch typos in content)', () => {
    const course = structuredClone(awsSampleCourse) as CourseManifest & { extra?: string };
    course.extra = 'typo';
    expect(CourseManifestSchema.safeParse(course).success).toBe(false);
  });

  it('rejects a boss inside level.missions', () => {
    const course = structuredClone(awsSampleCourse);
    const level = course.levels[0]!;
    (level.missions as unknown[]).push(level.boss);
    expect(CourseManifestSchema.safeParse(course).success).toBe(false);
  });

  it('discriminates missions by kind', () => {
    const result = MissionSchema.safeParse({
      ...allMissions(awsSampleCourse)[0],
      kind: 'onboarding',
    });
    expect(result.success).toBe(false);
  });
});

describe('matchesCommand', () => {
  it('normalises whitespace for exact matchers', () => {
    expect(matchesCommand({ type: 'exact', command: 'aws s3 ls' }, '  aws   s3 ls ')).toBe(true);
  });

  it('anchors regex matchers to the whole command', () => {
    const matcher = { type: 'regex' as const, pattern: 'aws s3 ls( s3://\\S+)?' };
    expect(matchesCommand(matcher, 'aws s3 ls s3://aq-bucket')).toBe(true);
    expect(matchesCommand(matcher, 'aws s3 ls; rm -rf /')).toBe(false);
  });
});
