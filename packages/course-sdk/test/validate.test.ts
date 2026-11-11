import { describe, expect, it } from 'vitest';

import {
  allMissions,
  practiceOf,
  quizOf,
  validateCourse,
  validationErrors,
  type CourseManifest,
  type Mission,
  type ValidateCourseOptions,
  type ValidationIssue,
  type ValidationRule,
  type VerifierSpec,
} from '../src/index.js';
import {
  awsSampleCourse,
  awsSampleVerifiers,
  isReadOnlyAwsPermission,
} from './fixtures/aws-sample.js';
import { demoCourse } from './fixtures/demo-course.js';
import {
  localToolCourse,
  localToolRuntime,
  localToolVerifiers,
} from './fixtures/local-tool-course.js';

function mission(course: CourseManifest, id: string): Mission {
  const found = allMissions(course).find((m) => m.id === id);
  if (found === undefined) throw new Error(`no mission ${id}`);
  return found;
}

function validateMutated(
  mutate: (course: CourseManifest, verifiers: VerifierSpec[]) => void,
  options: Omit<ValidateCourseOptions, 'verifiers'> = {},
): ValidationIssue[] {
  const course = structuredClone(awsSampleCourse);
  const verifiers = structuredClone(awsSampleVerifiers);
  mutate(course, verifiers);
  return validateCourse(course, { verifiers, ...options });
}

function find(issues: readonly ValidationIssue[], rule: ValidationRule): ValidationIssue[] {
  return issues.filter((issue) => issue.rule === rule);
}

describe('validateCourse: valid courses', () => {
  it('accepts the AWS sample course with its verifiers and read-only predicate', () => {
    expect(
      validateCourse(awsSampleCourse, {
        verifiers: awsSampleVerifiers,
        isReadOnlyPermission: isReadOnlyAwsPermission,
      }),
    ).toEqual([]);
  });

  it('accepts the non-AWS demo course (two locales, no verifiers needed)', () => {
    expect(validateCourse(demoCourse, { verifiers: [] })).toEqual([]);
  });

  it('accepts a course without account nor cloud (local practice, zh-Hant, no boss in l0)', () => {
    expect(
      validateCourse(localToolCourse, {
        verifiers: localToolVerifiers,
        requireReadOnlyPredicate: true,
      }),
    ).toEqual([]);
  });

  it('accepts executable verifiers (the run function is ignored)', () => {
    expect(validateCourse(localToolCourse, { verifiers: localToolRuntime.verifiers })).toEqual([]);
  });

  it('warns (but does not fail) when no verifier list is provided', () => {
    const issues = validateCourse(awsSampleCourse);
    expect(validationErrors(issues)).toEqual([]);
    expect(find(issues, 'verifiers-not-provided')).toHaveLength(1);
  });
});

describe('validateCourse: one rule per invalid fixture', () => {
  it('schema: XP must be positive', () => {
    const issues = validateMutated((c) => {
      c.levels[0]!.missions[0]!.xp = 0;
    });
    expect(issues).toEqual([
      expect.objectContaining({ rule: 'schema', path: 'levels[0].missions[0].xp' }),
    ]);
  });

  it('schema: rejects a non-object manifest', () => {
    expect(find(validateCourse(null), 'schema').length).toBeGreaterThan(0);
  });

  it('duplicate-id: two missions with the same id', () => {
    const issues = validateMutated((c) => {
      mission(c, 'n0-m04').id = 'n0-m01';
    });
    expect(find(issues, 'duplicate-id')[0]?.path).toBe('levels[0].missions[1].id');
  });

  it('duplicate-id: ids are unique across entity kinds (skill vs mission)', () => {
    const issues = validateMutated((c) => {
      c.skills[0]!.id = 'n0-m01';
      c.levels[0]!.missions[0]!.skills = ['n0-m01'];
    });
    expect(find(issues, 'duplicate-id')).toHaveLength(1);
  });

  it('duplicate-nested-id: two questions with the same id in a quiz', () => {
    const issues = validateMutated((c) => {
      const quiz = quizOf(mission(c, 'n0-m04'))!;
      quiz.questions[1]!.id = quiz.questions[0]!.id;
    });
    expect(find(issues, 'duplicate-nested-id')[0]?.path).toBe(
      'levels[0].missions[1].quiz.questions[1].id',
    );
  });

  it('unknown-prerequisite (and the mission becomes unreachable)', () => {
    const issues = validateMutated((c) => {
      mission(c, 'n0-m04').prerequisites = ['n0-m99'];
    });
    expect(find(issues, 'unknown-prerequisite')[0]?.path).toBe(
      'levels[0].missions[1].prerequisites[0]',
    );
    expect(
      find(issues, 'unreachable-mission')
        .map((i) => i.message)
        .join(' '),
    ).toContain('n0-m04');
  });

  it('prerequisite-cycle', () => {
    const issues = validateMutated((c) => {
      mission(c, 'n0-m01').prerequisites = ['n0-m10'];
    });
    // n0-m10 needs n0-m04 and n0-m06, and both need n0-m01: two distinct cycles.
    const cycles = find(issues, 'prerequisite-cycle').map((i) => i.message);
    expect(cycles).toHaveLength(2);
    expect(cycles[0]).toMatch(/n0-m01 -> n0-m10 -> n0-m04 -> n0-m01/);
  });

  it('unreachable-mission: every mission downstream of a cycle is reported', () => {
    const issues = validateMutated((c) => {
      mission(c, 'n0-m01').prerequisites = ['n0-m10'];
    });
    const unreachable = find(issues, 'unreachable-mission').map((i) => i.message);
    expect(unreachable.some((m) => m.includes('"n1-boss"'))).toBe(true);
  });

  it('unknown-verifier', () => {
    const issues = validateMutated((c) => {
      practiceOf(mission(c, 'n0-m10'))!.verifierId = 'n0-m99';
    });
    expect(find(issues, 'unknown-verifier')[0]?.path).toBe(
      'levels[0].missions[3].practice.verifierId',
    );
  });

  it('verifier-purpose-mismatch: a verify verifier used as teardown', () => {
    const issues = validateMutated((c) => {
      practiceOf(mission(c, 'n1-boss'))!.teardown!.verifierId = 'n1-boss';
    });
    expect(find(issues, 'verifier-purpose-mismatch')[0]?.path).toBe(
      'levels[1].boss.challenge.practice.teardown.verifierId',
    );
  });

  it('invalid-verifier: a verifier that is not read-only by declaration', () => {
    const issues = validateMutated((_c, v) => {
      (v[0] as { readOnly: boolean }).readOnly = false;
    });
    expect(find(issues, 'invalid-verifier')[0]?.path).toBe('verifiers[0].readOnly');
  });

  it('unknown-check: badge refers to a check the verifier does not have', () => {
    const issues = validateMutated((c) => {
      c.badges[1]!.condition = {
        type: 'checks-passed',
        missionId: 'n0-m10',
        purpose: 'verify',
        checkIds: ['nope'],
      };
    });
    expect(find(issues, 'unknown-check')[0]?.path).toBe('badges[1].condition.checkIds[0]');
  });

  it('permission-not-read-only (with a course predicate)', () => {
    const issues = validateMutated(
      (_c, v) => {
        v[0]!.requiredPermissions.push('s3:DeleteBucket');
      },
      { isReadOnlyPermission: isReadOnlyAwsPermission },
    );
    expect(find(issues, 'permission-not-read-only')[0]?.message).toContain('s3:DeleteBucket');
  });

  it('teardown-required when costRisk is not none', () => {
    const issues = validateMutated((c) => {
      delete practiceOf(mission(c, 'n1-boss'))!.teardown;
    });
    expect(find(issues, 'teardown-required')[0]?.path).toBe(
      'levels[1].boss.challenge.practice.teardown',
    );
    // ...and the badge that needs every teardown of n1 ("austero-n1") can no longer be earned.
    expect(find(issues, 'unreachable-badge')).toEqual([
      expect.objectContaining({ severity: 'warning', path: 'badges[4].condition' }),
    ]);
  });

  it('missing-translation: every I18nText needs every declared locale', () => {
    const issues = validateMutated((c) => {
      c.locales.supported = ['es', 'en'];
    });
    const missing = find(issues, 'missing-translation');
    expect(missing.map((i) => i.path)).toEqual(
      expect.arrayContaining([
        'title',
        'settings[0].options[0].label',
        'levels[0].missions[0].content.src',
        'levels[0].missions[0].declaresSettings.wizard.questions[0].prompt',
        'levels[0].missions[1].quiz.questions[0].options[0].feedback',
        'levels[0].missions[2].terminal.steps[0].traps[0].feedback',
        'levels[1].boss.challenge.practice.teardown.instructions.src',
        'verifiers[2].checks[5].request.target',
      ]),
    );
  });

  it('missing-translation: warns about locales the course does not declare', () => {
    const issues = validateMutated((c) => {
      c.title = { es: 'AWS', en: 'AWS' };
    });
    expect(issues).toEqual([
      expect.objectContaining({ rule: 'missing-translation', severity: 'warning', path: 'title' }),
    ]);
  });

  it('locale-default-unsupported', () => {
    const issues = validateMutated((c) => {
      c.locales.default = 'en';
    });
    expect(find(issues, 'locale-default-unsupported')).toHaveLength(1);
  });

  it('unknown-skill: mission skill and skill parent', () => {
    const issues = validateMutated((c) => {
      mission(c, 'n0-m01').skills = ['docker'];
      c.skills[0]!.parent = 'nope';
    });
    expect(find(issues, 'unknown-skill').map((i) => i.path)).toEqual([
      'skills[0].parent',
      'levels[0].missions[0].skills[0]',
    ]);
  });

  it('skill-cycle', () => {
    const issues = validateMutated((c) => {
      c.skills[0]!.parent = 'budgets'; // budgets -> account-billing -> budgets
    });
    expect(find(issues, 'skill-cycle')).toHaveLength(2);
  });

  it('unknown-badge: a mission showcases a badge that does not exist', () => {
    const issues = validateMutated((c) => {
      mission(c, 'n0-m01').badges = ['nope'];
    });
    expect(find(issues, 'unknown-badge')[0]?.path).toBe('levels[0].missions[0].badges[0]');
  });

  it('unknown-reference: badge conditions point to missing missions or teardowns', () => {
    const issues = validateMutated((c) => {
      c.badges[2]!.condition = { type: 'mission-completed', missionId: 'n9-boss' };
      c.badges[3]!.condition = { type: 'teardown-verified', missionId: 'n0-m10' };
      c.badges[4]!.condition = { type: 'level-completed', levelId: 'n9' };
    });
    expect(find(issues, 'unknown-reference').map((i) => i.path)).toEqual([
      'badges[2].condition.missionId',
      'badges[3].condition.missionId',
      'badges[4].condition.levelId',
    ]);
  });

  it('unknown-setting: conditions and declarations must reference declared settings', () => {
    const issues = validateMutated((c, v) => {
      v[0]!.checks[4]!.appliesWhen = [{ setting: 'plan', in: ['free'] }];
      mission(c, 'n0-m10').variants![0]!.when = [{ setting: 'plan', in: ['free'] }];
      const lesson = mission(c, 'n0-m01');
      if (lesson.kind === 'lesson') lesson.declaresSettings!.settings = ['account-kind', 'nope'];
      c.badges[5]!.condition = { type: 'setting-recorded', key: 'nope' };
    });
    expect(find(issues, 'unknown-setting').map((i) => i.path)).toEqual(
      expect.arrayContaining([
        'verifiers[0].checks[4].appliesWhen[0].setting',
        'levels[0].missions[3].variants[0].when[0].setting',
        'levels[0].missions[0].declaresSettings.settings[1]',
        'badges[5].condition.key',
      ]),
    );
  });

  it('invalid-setting-value: condition values must be options of the setting', () => {
    const issues = validateMutated((c) => {
      mission(c, 'n0-m10').variants![0]!.when = [{ setting: 'account-kind', in: ['Z'] }];
    });
    expect(find(issues, 'invalid-setting-value')[0]?.path).toBe(
      'levels[0].missions[3].variants[0].when[0].in[0]',
    );
  });

  it('hint-floor: the XP floor cannot exceed the mission XP', () => {
    const issues = validateMutated((c) => {
      quizOf(mission(c, 'n0-m04'))!.hintPolicy.xpFloor = 100;
    });
    expect(find(issues, 'hint-floor')[0]?.path).toBe(
      'levels[0].missions[1].quiz.hintPolicy.xpFloor',
    );
  });

  it('quiz-answer: a single-answer question needs exactly one correct option', () => {
    const issues = validateMutated((c) => {
      const question = quizOf(mission(c, 'n0-m04'))!.questions[0]!;
      if (question.type === 'choice') question.options[1]!.correct = true;
    });
    expect(find(issues, 'quiz-answer')).toHaveLength(1);
  });

  it('fill-command-blanks: template and declared blanks must match', () => {
    const issues = validateMutated((c) => {
      const question = quizOf(mission(c, 'n0-m04'))!.questions[2]!;
      if (question.type === 'fill-command')
        question.template = 'aws sts get-caller-identity --profile [[prof]]';
    });
    expect(find(issues, 'fill-command-blanks')).toHaveLength(1);
  });

  it('invalid-pattern: regex matchers must compile', () => {
    const issues = validateMutated((c) => {
      const terminal = mission(c, 'n0-m06');
      if (terminal.kind === 'terminal-sim')
        terminal.terminal.steps[1]!.accept = [{ type: 'regex', pattern: 'aws (' }];
    });
    expect(find(issues, 'invalid-pattern')[0]?.path).toBe(
      'levels[0].missions[2].terminal.steps[1].accept[0].pattern',
    );
  });
});
