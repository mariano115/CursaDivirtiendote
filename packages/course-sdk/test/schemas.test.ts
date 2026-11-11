import { describe, expect, it } from 'vitest';

import {
  allMissions,
  ContentRefSchema,
  CourseManifestSchema,
  I18nTextSchema,
  LocaleSchema,
  matchesCommand,
  matchesNetworkExpectation,
  MissionSchema,
  normalizeCommand,
  practiceOf,
  terminalPlaceholderValues,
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

describe('normalizeCommand', () => {
  it('trims and collapses every run of whitespace (tabs, newlines) into one space', () => {
    expect(normalizeCommand('  aws\ts3   ls\n')).toBe('aws s3 ls');
    expect(normalizeCommand('')).toBe('');
    expect(normalizeCommand('git commit -m "a  b"')).toBe('git commit -m "a b"');
  });
});

describe('matchesCommand', () => {
  it('normalises whitespace for exact matchers', () => {
    expect(matchesCommand({ type: 'exact', command: 'aws s3 ls' }, '  aws   s3 ls ', {})).toBe(
      true,
    );
  });

  it('anchors regex matchers to the whole command', () => {
    const matcher = { type: 'regex' as const, pattern: 'aws s3 ls( s3://\\S+)?' };
    expect(matchesCommand(matcher, 'aws s3 ls s3://aq-bucket', {})).toBe(true);
    expect(matchesCommand(matcher, 'aws s3 ls; rm -rf /', {})).toBe(false);
  });

  it('applies regex flags (i) and keeps the match anchored', () => {
    const matcher = { type: 'regex' as const, pattern: 'aws s3 ls', flags: 'i' };
    expect(matchesCommand(matcher, 'AWS S3 LS', {})).toBe(true);
    expect(matchesCommand({ ...matcher, flags: '' }, 'AWS S3 LS', {})).toBe(false);
    expect(matchesCommand(matcher, 'xAWS S3 LS', {})).toBe(false);
  });

  it('interpolates placeholders as is in exact matchers', () => {
    const matcher = { type: 'exact' as const, command: 'aws s3 ls --region {{REGION}}' };
    expect(matchesCommand(matcher, 'aws s3 ls --region eu-north-1', { REGION: 'eu-north-1' })).toBe(
      true,
    );
    expect(matchesCommand(matcher, 'aws s3 ls --region {{REGION}}', {})).toBe(true);
  });

  it('interpolates placeholders escaped in regex matchers', () => {
    const matcher = { type: 'regex' as const, pattern: 'echo {{VALUE}}( --x)?' };
    const values = { VALUE: 'a.b*' };
    expect(matchesCommand(matcher, 'echo a.b*', values)).toBe(true);
    expect(matchesCommand(matcher, 'echo aXbbb', values)).toBe(false);
    expect(matchesCommand(matcher, 'echo a.b* --x', values)).toBe(true);
  });

  it('a scenario fixture wins over a setting placeholder', () => {
    const values = terminalPlaceholderValues(
      { fixtures: { REGION: 'sa-east-1' } },
      { REGION: 'us-east-2' },
    );
    expect(values).toEqual({ REGION: 'sa-east-1' });
  });
});

describe('primitives', () => {
  it('accepts locales with a script subtag', () => {
    for (const locale of ['es', 'es-AR', 'es-419', 'zh-Hant', 'zh-Hant-TW', 'sr-Latn'])
      expect(LocaleSchema.safeParse(locale).success).toBe(true);
    for (const locale of ['ES', 'zh-hant', 'zh_Hant', 'es-ar'])
      expect(LocaleSchema.safeParse(locale).success).toBe(false);
  });

  it('rejects empty and whitespace-only translations', () => {
    expect(I18nTextSchema.safeParse({ es: 'Hola' }).success).toBe(true);
    expect(I18nTextSchema.safeParse({ es: '' }).success).toBe(false);
    expect(I18nTextSchema.safeParse({ es: '  \n\t' }).success).toBe(false);
  });

  it('only accepts relative content paths inside the package', () => {
    const ref = (src: string) => ContentRefSchema.safeParse({ format: 'md', src: { es: src } });
    expect(ref('content/es/n0/m01.mdx').success).toBe(true);
    for (const bad of [
      '../secrets.md',
      'content/../../x.md',
      './content/x.md',
      '/etc/passwd',
      'C:\\x.md',
      'C:/x.md',
      'content\\x.md',
      'https://example.com/x.md',
      'content//x.md',
    ])
      expect(ref(bad).success, bad).toBe(false);
  });
});

describe('network expectations (enforced by the CLI)', () => {
  const expectation = {
    status: [200, 304],
    headers: [{ name: 'Content-Type', includes: 'text/html' }, { name: 'x-cache' }],
    bodyIncludes: 'aws-quest',
  };

  it('passes when status, headers and body match', () => {
    expect(
      matchesNetworkExpectation(expectation, {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8', 'x-cache': 'Hit' },
        body: '<h1>aws-quest</h1>',
      }),
    ).toEqual([]);
  });

  it('lists every unmet expectation', () => {
    expect(
      matchesNetworkExpectation(expectation, {
        status: 403,
        headers: { 'content-type': 'application/xml' },
        body: 'AccessDenied',
      }),
    ).toHaveLength(4);
  });
});
