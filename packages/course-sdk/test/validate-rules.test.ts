/** Rules added after the first review (I2, I3, I4, I5, I9 and minor findings). */
import { describe, expect, it } from 'vitest';

import {
  allMissions,
  practiceOf,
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
  ACCOUNT_KINDS,
  awsSampleCourse,
  awsSampleVerifiers,
  isReadOnlyAwsPermission,
} from './fixtures/aws-sample.js';
import { demoCourse } from './fixtures/demo-course.js';
import { localToolCourse, localToolVerifiers } from './fixtures/local-tool-course.js';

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

describe('validateCourse: unlock graph (I2)', () => {
  it('duplicate-prerequisite', () => {
    const issues = validateMutated((c) => {
      mission(c, 'n0-m10').prerequisites = ['n0-m04', 'n0-m06', 'n0-m04'];
    });
    expect(find(issues, 'duplicate-prerequisite').map((i) => i.path)).toEqual([
      'levels[0].missions[3].prerequisites[2]',
    ]);
  });

  it('prerequisite-in-later-level', () => {
    const issues = validateMutated((c) => {
      const lesson = structuredClone(c.levels[1]!.missions[0]!);
      c.levels[0]!.missions.push({ ...lesson, id: 'n0-m99', prerequisites: ['n0-m01', 'n1-m01'] });
    });
    expect(find(issues, 'prerequisite-in-later-level').map((i) => i.path)).toEqual([
      'levels[0].missions[4].prerequisites[1]',
    ]);
  });

  it('level-gating: level missions must depend on the boss of the previous level', () => {
    const issues = validateMutated((c) => {
      mission(c, 'n1-m01').prerequisites = ['n0-m10'];
    });
    expect(find(issues, 'level-gating').map((i) => i.path)).toEqual([
      'levels[1].missions[0].prerequisites',
      'levels[1].boss.prerequisites',
    ]);
  });

  it('level-gating: without a boss, on at least one mission of the previous level', () => {
    const course = structuredClone(localToolCourse);
    course.levels[1]!.missions[0]!.prerequisites = [];
    const issues = validateCourse(course, { verifiers: localToolVerifiers });
    expect(
      find(issues, 'level-gating')
        .map((i) => i.message)
        .join(' '),
    ).toContain('at least one mission of the previous level');
  });

  it('boss-gating: the boss depends on a mission of its own level', () => {
    const issues = validateMutated((c) => {
      mission(c, 'n1-boss').prerequisites = ['n0-boss'];
    });
    expect(find(issues, 'boss-gating').map((i) => i.path)).toEqual([
      'levels[1].boss.prerequisites',
    ]);
    expect(find(issues, 'level-gating')).toEqual([]);
  });
});

describe('validateCourse: variants and conditions (I3)', () => {
  it('impossible-condition: notIn every option, or contradictory conditions', () => {
    const issues = validateMutated((c) => {
      const variants = mission(c, 'n0-m10').variants!;
      variants[0]!.when = [{ setting: 'account-kind', notIn: [...ACCOUNT_KINDS] }];
      variants[1]!.when = [
        { setting: 'account-kind', in: ['A'] },
        { setting: 'account-kind', notIn: ['A'] },
      ];
    });
    const impossible = find(issues, 'impossible-condition');
    expect(impossible.map((i) => i.path)).toEqual([
      'levels[0].missions[3].variants[0].when',
      'levels[0].missions[3].variants[1].when',
    ]);
    expect(impossible[0]?.message).toContain('options: A, B-free, B-paid, C-free, C-paid');
  });

  it('impossible-condition also applies to check conditions', () => {
    const issues = validateMutated((_c, v) => {
      v[0]!.checks[4]!.appliesWhen = [
        { setting: 'account-kind', in: ['A'] },
        { setting: 'account-kind', in: ['B-free'] },
      ];
    });
    expect(find(issues, 'impossible-condition')[0]?.path).toBe(
      'verifiers[0].checks[4].appliesWhen',
    );
  });

  it('setting-not-collected: no lesson before the mission declares the setting', () => {
    const issues = validateMutated((c) => {
      const lesson = mission(c, 'n0-m01');
      if (lesson.kind === 'lesson') lesson.declaresSettings = { settings: ['region'] };
    });
    expect(find(issues, 'setting-not-collected').map((i) => i.path)).toEqual(
      expect.arrayContaining([
        'levels[0].missions[3].variants[0].when[0].setting',
        'verifiers[1].checks[2].appliesWhen[0].setting',
        'levels[1].boss.variants[0].when[0].setting',
      ]),
    );
  });

  it('shadowed-variant: a later variant fully covered by an earlier one (warning)', () => {
    const issues = validateMutated((c) => {
      mission(c, 'n0-m10').variants!.push({
        id: 'c-paid-only',
        when: [{ setting: 'account-kind', in: ['C-paid'] }],
        support: 'unsupported',
      });
    });
    expect(find(issues, 'shadowed-variant')).toEqual([
      expect.objectContaining({ severity: 'warning', path: 'levels[0].missions[3].variants[3]' }),
    ]);
    expect(validationErrors(issues)).toEqual([]);
  });

  it('shadowed-variant: a narrower variant before a general one is fine', () => {
    const issues = validateMutated((c) => {
      mission(c, 'n0-m10').variants!.push({
        id: 'everyone-else',
        when: [{ setting: 'account-kind', notIn: ['A'] }],
        support: 'full',
      });
    });
    expect(find(issues, 'shadowed-variant')).toEqual([]);
  });
});

describe('validateCourse: costs (I4) and read-only (I5)', () => {
  it('cost-lifetime-required: watch needs maxLifetimeMinutes', () => {
    const issues = validateMutated((c) => {
      practiceOf(mission(c, 'n1-boss'))!.costRisk = 'watch';
    });
    expect(find(issues, 'cost-lifetime-required').map((i) => i.path)).toEqual([
      'levels[1].boss.challenge.practice.maxLifetimeMinutes',
    ]);
  });

  it('cost-estimate-required and cost-notes-required for low/watch', () => {
    const issues = validateMutated((c) => {
      const practice = practiceOf(mission(c, 'n1-boss'))!;
      delete practice.costEstimate;
      delete practice.costNotes;
    });
    expect(find(issues, 'cost-estimate-required')).toHaveLength(1);
    expect(find(issues, 'cost-notes-required')).toHaveLength(1);
  });

  it('costNotes is optional when costRisk is none', () => {
    const issues = validateMutated((c) => {
      delete practiceOf(mission(c, 'n0-m10'))!.costNotes;
    });
    expect(issues).toEqual([]);
  });

  it('read-only-predicate-missing: permissions need the course predicate', () => {
    const issues = validateCourse(awsSampleCourse, {
      verifiers: awsSampleVerifiers,
      requireReadOnlyPredicate: true,
    });
    expect(find(issues, 'read-only-predicate-missing')).toHaveLength(1);
    expect(
      validateCourse(awsSampleCourse, {
        verifiers: awsSampleVerifiers,
        requireReadOnlyPredicate: true,
        isReadOnlyPermission: isReadOnlyAwsPermission,
      }),
    ).toEqual([]);
  });

  it('unused-verifier: a verifier no mission references (warning)', () => {
    const issues = validateMutated((_c, v) => {
      v.push({ ...structuredClone(v[0]!), id: 'orphan' });
    });
    expect(find(issues, 'unused-verifier')).toEqual([
      expect.objectContaining({ severity: 'warning', path: 'verifiers[4].id' }),
    ]);
  });

  it('invalid-verifier: null and non-object entries are reported, not thrown', () => {
    const issues = validateCourse(awsSampleCourse, {
      verifiers: [null, 42, ...awsSampleVerifiers],
    });
    expect(find(issues, 'invalid-verifier').map((i) => i.path)).toEqual([
      'verifiers[0]',
      'verifiers[1]',
    ]);
  });

  it('optional-when-not-required', () => {
    const issues = validateMutated((_c, v) => {
      v[0]!.checks[7]!.optionalWhen = [{ setting: 'account-kind', in: ['A'] }];
    });
    expect(find(issues, 'optional-when-not-required').map((i) => i.path)).toEqual([
      'verifiers[0].checks[7].optionalWhen',
    ]);
  });
});

describe('validateCourse: placeholders (I9)', () => {
  it('duplicate-placeholder', () => {
    const issues = validateMutated((c) => {
      c.settings![0]!.placeholder = 'REGION';
    });
    expect(find(issues, 'duplicate-placeholder').map((i) => i.path)).toEqual([
      'settings[1].placeholder',
    ]);
  });

  it('unknown-placeholder: in terminal outputs and matchers', () => {
    const issues = validateMutated((c) => {
      const terminal = mission(c, 'n0-m06');
      if (terminal.kind !== 'terminal-sim') return;
      terminal.terminal.steps[1]!.output.stdout = '{{NOPE}}';
      terminal.terminal.steps[1]!.accept = [{ type: 'exact', command: 'echo {{MISSING}}' }];
    });
    expect(find(issues, 'unknown-placeholder').map((i) => i.path)).toEqual([
      'levels[0].missions[2].terminal.steps[1].accept[0].command',
      'levels[0].missions[2].terminal.steps[1].output.stdout',
    ]);
  });

  it('unknown-placeholder: a fixture is only valid inside its scenario', () => {
    const issues = validateMutated((c) => {
      mission(c, 'n0-m10').title = { es: 'Cuenta {{ACCOUNT}}' };
    });
    expect(find(issues, 'unknown-placeholder').map((i) => i.path)).toEqual([
      'levels[0].missions[3].title',
    ]);
  });

  it('invalid-pattern: regexes are compiled after interpolating sample values', () => {
    const ok = validateMutated((c) => {
      const terminal = mission(c, 'n0-m06');
      if (terminal.kind === 'terminal-sim')
        terminal.terminal.steps[1]!.accept = [
          { type: 'regex', pattern: 'aws s3 ls --region {{REGION}}', flags: 'u' },
        ];
    });
    expect(ok).toEqual([]);
    const bad = validateMutated((c) => {
      const terminal = mission(c, 'n0-m06');
      if (terminal.kind === 'terminal-sim')
        terminal.terminal.steps[1]!.accept = [{ type: 'regex', pattern: '({{REGION}}' }];
    });
    expect(find(bad, 'invalid-pattern')).toHaveLength(1);
  });
});

describe('validateCourse: minor rules', () => {
  it('schema: empty or whitespace-only translations', () => {
    const issues = validateMutated((c) => {
      c.title = { es: '   ' };
    });
    expect(issues).toEqual([expect.objectContaining({ rule: 'schema', path: 'title.es' })]);
  });

  it('schema: content paths must stay inside the package', () => {
    const issues = validateMutated((c) => {
      mission(c, 'n0-m01').content = { format: 'mdx', src: { es: '../../etc/passwd' } };
    });
    expect(issues).toEqual([
      expect.objectContaining({ rule: 'schema', path: 'levels[0].missions[0].content.src.es' }),
    ]);
  });

  it('unreachable-badge: perfect quizzes of a level without quizzes, too high minCount', () => {
    const issues = validateMutated((c) => {
      c.badges[5]!.condition = {
        type: 'perfect-quizzes',
        levelId: 'n1',
        firstAttempt: true,
        withoutHints: true,
      };
      c.badges[6]!.condition = {
        type: 'completions-without-hints',
        kinds: ['terminal-sim'],
        minCount: 2,
      };
    });
    expect(find(issues, 'unreachable-badge').map((i) => i.path)).toEqual([
      'badges[5].condition',
      'badges[6].condition',
    ]);
    expect(validationErrors(issues)).toEqual([]);
  });

  it('unreachable-badge: verifications in a course without practices', () => {
    const course = structuredClone(demoCourse);
    course.badges.push({
      id: 'verifier',
      name: { es: 'V', en: 'V' },
      description: { es: 'V', en: 'V' },
      condition: { type: 'verifications', minCount: 1 },
    });
    expect(find(validateCourse(course, { verifiers: [] }), 'unreachable-badge')).toHaveLength(1);
  });
});
