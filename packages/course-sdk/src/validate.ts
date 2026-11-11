import { conditionAtoms, type BadgeConditionAtom, type BadgeDefinition } from './badge.js';
import type { HintPolicy } from './hints.js';
import { CourseManifestSchema, type CourseManifest, type Level } from './manifest.js';
import { practiceOf, quizOf, type Mission, type PracticeBlock } from './mission.js';
import type { ContentRef, I18nText } from './primitives.js';
import { templateBlankIds, type QuizDefinition } from './quiz.js';
import {
  placeholdersIn,
  settingValueProblem,
  type LearnerSetting,
  type SettingConditions,
} from './settings.js';
import {
  compileMatcherPattern,
  type CommandMatcher,
  type SimulatedOutput,
  type TerminalScenario,
} from './terminal.js';
import { VerifierSpecSchema, type VerifierPurpose, type VerifierSpec } from './verification.js';

export type ValidationRule =
  | 'schema'
  | 'locale-default-unsupported'
  | 'duplicate-id'
  | 'duplicate-nested-id'
  | 'unknown-prerequisite'
  | 'duplicate-prerequisite'
  | 'prerequisite-cycle'
  | 'prerequisite-in-later-level'
  | 'level-gating'
  | 'boss-gating'
  | 'unreachable-mission'
  | 'verifiers-not-provided'
  | 'invalid-verifier'
  | 'unknown-verifier'
  | 'unused-verifier'
  | 'verifier-purpose-mismatch'
  | 'unknown-check'
  | 'optional-when-not-required'
  | 'permission-not-read-only'
  | 'read-only-predicate-missing'
  | 'teardown-required'
  | 'cost-notes-required'
  | 'cost-estimate-required'
  | 'cost-lifetime-required'
  | 'missing-translation'
  | 'unknown-skill'
  | 'skill-cycle'
  | 'unknown-badge'
  | 'unreachable-badge'
  | 'unknown-reference'
  | 'unknown-setting'
  | 'invalid-setting-value'
  | 'impossible-condition'
  | 'setting-not-collected'
  | 'shadowed-variant'
  | 'duplicate-placeholder'
  | 'unknown-placeholder'
  | 'hint-floor'
  | 'quiz-answer'
  | 'fill-command-blanks'
  | 'invalid-pattern'
  // Reported by `reino-validate-content` (course package level), not by `validateCourse`:
  | 'invalid-course-package'
  | 'invalid-runtime';

export interface ValidationIssue {
  readonly rule: ValidationRule;
  readonly severity: 'error' | 'warning';
  /** Location in the manifest (or in `verifiers[i]`), e.g. `levels[0].missions[2].xp`. */
  readonly path: string;
  readonly message: string;
}

export interface ValidateCourseOptions {
  /**
   * Verifiers implemented for this course (full verifiers or just their specs). When omitted,
   * verifier references cannot be checked and a warning is reported. Entries are untrusted: a
   * malformed entry (even `null`) is reported as `invalid-verifier`, never thrown.
   */
  readonly verifiers?: readonly unknown[];
  /**
   * Course-provided predicate that tells whether a permission is read-only. When given, every
   * `requiredPermissions` entry of every verifier must satisfy it.
   */
  readonly isReadOnlyPermission?: (permission: string) => boolean;
  /**
   * When true, a course whose verifiers declare any permission MUST provide
   * `isReadOnlyPermission` (rule `read-only-predicate-missing`). `reino-validate-content` sets it.
   */
  readonly requireReadOnlyPredicate?: boolean;
}

type Segment = string | number;

export function formatPath(segments: readonly Segment[]): string {
  let out = '';
  for (const segment of segments) {
    if (typeof segment === 'number') out += `[${segment}]`;
    else out += out === '' ? segment : `.${segment}`;
  }
  return out;
}

/** Only errors (warnings filtered out). */
export function validationErrors(issues: readonly ValidationIssue[]): ValidationIssue[] {
  return issues.filter((issue) => issue.severity === 'error');
}

/**
 * Validates a course manifest: schema first, then cross-reference rules. Returns every problem
 * found (empty list = valid). Pure and browser-safe.
 */
export function validateCourse(
  manifest: unknown,
  options: ValidateCourseOptions = {},
): ValidationIssue[] {
  const parsed = CourseManifestSchema.safeParse(manifest);
  if (!parsed.success) {
    return parsed.error.issues.map((issue) => ({
      rule: 'schema',
      severity: 'error',
      path: formatPath(issue.path.filter((s): s is Segment => typeof s !== 'symbol')),
      message: issue.message,
    }));
  }
  return new CourseValidator(parsed.data, options).run();
}

interface MissionEntry {
  readonly mission: Mission;
  readonly path: readonly Segment[];
  readonly level: Level;
  readonly levelIndex: number;
}

interface VerifierEntry {
  readonly spec: VerifierSpec;
  readonly path: readonly Segment[];
}

/** Values a conjunction allows for one setting: a finite set, or "everything except". */
type ValueSet =
  | { readonly finite: true; readonly values: ReadonlySet<string> }
  | { readonly finite: false; readonly excluded: ReadonlySet<string> };

class CourseValidator {
  private readonly issues: ValidationIssue[] = [];
  private readonly missions = new Map<string, MissionEntry>();
  private readonly levels = new Map<string, Level>();
  private readonly settings = new Map<string, LearnerSetting>();
  private readonly skills = new Set<string>();
  private readonly badges = new Set<string>();
  private readonly verifiers = new Map<string, VerifierEntry>();
  private readonly referencedVerifiers = new Set<string>();
  private readonly ancestorCache = new Map<string, ReadonlySet<string>>();

  constructor(
    private readonly course: CourseManifest,
    private readonly options: ValidateCourseOptions,
  ) {}

  run(): ValidationIssue[] {
    this.indexAndCheckIds();
    this.checkLocales();
    this.checkSettings();
    this.checkSkills();
    this.loadVerifiers();
    this.checkMissions();
    this.checkPrerequisiteGraph();
    this.checkLevelGating();
    this.checkSettingCollection();
    this.checkBadges();
    this.checkUnusedVerifiers();
    this.checkTranslations();
    return this.issues;
  }

  private report(
    rule: ValidationRule,
    path: readonly Segment[],
    message: string,
    severity: 'error' | 'warning' = 'error',
  ): void {
    this.issues.push({ rule, severity, path: formatPath(path), message });
  }

  // --- ids ------------------------------------------------------------------------------

  private indexAndCheckIds(): void {
    const seen = new Map<string, string>();
    const claim = (id: string, path: readonly Segment[], what: string): void => {
      const previous = seen.get(id);
      if (previous === undefined) seen.set(id, formatPath(path));
      else
        this.report(
          'duplicate-id',
          path,
          `Duplicate id "${id}" (${what}); ids must be unique in the whole course, already used at ${previous}.`,
        );
    };

    const c = this.course;
    if (c.theme?.startingRank)
      claim(c.theme.startingRank.id, ['theme', 'startingRank', 'id'], 'rank');
    c.settings?.forEach((setting, i) => {
      claim(setting.key, ['settings', i, 'key'], 'setting');
      this.settings.set(setting.key, setting);
    });
    c.skills.forEach((skill, i) => {
      claim(skill.id, ['skills', i, 'id'], 'skill');
      this.skills.add(skill.id);
    });
    c.badges.forEach((badge, i) => {
      claim(badge.id, ['badges', i, 'id'], 'badge');
      this.badges.add(badge.id);
    });
    c.levels.forEach((level, i) => {
      claim(level.id, ['levels', i, 'id'], 'level');
      this.levels.set(level.id, level);
      claim(level.region.id, ['levels', i, 'region', 'id'], 'map region');
      if (level.grantsRank) claim(level.grantsRank.id, ['levels', i, 'grantsRank', 'id'], 'rank');
      const entries: [Mission, Segment[]][] = level.missions.map((m, j) => [
        m,
        ['levels', i, 'missions', j],
      ]);
      if (level.boss) entries.push([level.boss, ['levels', i, 'boss']]);
      for (const [mission, path] of entries) {
        claim(mission.id, [...path, 'id'], 'mission');
        if (!this.missions.has(mission.id))
          this.missions.set(mission.id, { mission, path, level, levelIndex: i });
      }
    });
  }

  private unique(
    items: readonly { readonly id: string }[],
    path: readonly Segment[],
    what: string,
  ): void {
    const seen = new Set<string>();
    items.forEach((item, i) => {
      if (seen.has(item.id))
        this.report(
          'duplicate-nested-id',
          [...path, i, 'id'],
          `Duplicate ${what} id "${item.id}".`,
        );
      seen.add(item.id);
    });
  }

  // --- locales and translations ---------------------------------------------------------

  private checkLocales(): void {
    const { default: def, supported } = this.course.locales;
    if (!supported.includes(def))
      this.report(
        'locale-default-unsupported',
        ['locales', 'default'],
        `Default locale "${def}" is not in locales.supported.`,
      );
    const seen = new Set<string>();
    supported.forEach((locale, i) => {
      if (seen.has(locale))
        this.report(
          'duplicate-nested-id',
          ['locales', 'supported', i],
          `Locale "${locale}" is listed twice.`,
        );
      seen.add(locale);
    });
  }

  private checkTranslations(): void {
    const locales = this.course.locales.supported;
    const settingPlaceholders = this.settingPlaceholderNames();
    const check = (path: readonly Segment[], text: I18nText): void => {
      const missing = locales.filter((locale) => text[locale] === undefined);
      if (missing.length > 0)
        this.report(
          'missing-translation',
          path,
          `Missing translation for locale(s): ${missing.join(', ')}.`,
        );
      const extra = Object.keys(text).filter((locale) => !locales.includes(locale));
      if (extra.length > 0)
        this.report(
          'missing-translation',
          path,
          `Locale(s) not declared by the course: ${extra.join(', ')}.`,
          'warning',
        );
      // Simulated terminals are checked with their fixtures in checkTerminal.
      if (!path.includes('terminal'))
        for (const value of Object.values(text))
          this.checkPlaceholders(value, settingPlaceholders, path);
    };
    forEachManifestText(this.course, check);
    for (const { spec, path } of this.verifiers.values()) forEachVerifierText(spec, path, check);
  }

  // --- placeholders ---------------------------------------------------------------------

  private settingPlaceholderNames(): Set<string> {
    const names = new Set<string>();
    for (const setting of this.settings.values())
      if (setting.placeholder !== undefined) names.add(setting.placeholder);
    return names;
  }

  private checkPlaceholders(
    text: string,
    allowed: ReadonlySet<string>,
    path: readonly Segment[],
  ): void {
    const unknown = [...new Set(placeholdersIn(text))].filter((name) => !allowed.has(name));
    if (unknown.length > 0)
      this.report(
        'unknown-placeholder',
        path,
        `Unknown placeholder(s) ${unknown.map((n) => `{{${n}}}`).join(', ')}: not a setting placeholder${path.includes('terminal') ? ' nor a fixture of the scenario' : ''}.`,
      );
  }

  /** A plausible value per placeholder, to check that interpolated regexes still compile. */
  private samplePlaceholderValues(): Record<string, string> {
    const values: Record<string, string> = {};
    for (const setting of this.settings.values()) {
      if (setting.placeholder === undefined) continue;
      values[setting.placeholder] =
        setting.default ??
        (setting.type === 'choice' ? setting.options[0]?.value : setting.examples?.[0]) ??
        'sample';
    }
    return values;
  }

  // --- settings ---------------------------------------------------------------------------

  private checkSettings(): void {
    const placeholders = new Map<string, string>();
    this.course.settings?.forEach((setting, i) => {
      const path = ['settings', i];
      if (setting.placeholder !== undefined) {
        const previous = placeholders.get(setting.placeholder);
        if (previous !== undefined)
          this.report(
            'duplicate-placeholder',
            [...path, 'placeholder'],
            `Placeholder {{${setting.placeholder}}} is already bound to setting "${previous}".`,
          );
        else placeholders.set(setting.placeholder, setting.key);
      }
      if (setting.type === 'choice') {
        const values = new Set<string>();
        setting.options.forEach((option, j) => {
          if (values.has(option.value))
            this.report(
              'duplicate-nested-id',
              [...path, 'options', j, 'value'],
              `Duplicate option value "${option.value}".`,
            );
          values.add(option.value);
        });
        if (setting.default !== undefined && !values.has(setting.default))
          this.report(
            'invalid-setting-value',
            [...path, 'default'],
            `Default "${setting.default}" is not one of the options of "${setting.key}".`,
          );
      } else if (setting.pattern !== undefined) {
        const regex = compile(setting.pattern, '');
        if (regex === undefined)
          this.report(
            'invalid-pattern',
            [...path, 'pattern'],
            `Invalid regular expression: ${setting.pattern}`,
          );
        else if (
          setting.default !== undefined &&
          !new RegExp(`^(?:${setting.pattern})$`).test(setting.default)
        )
          this.report(
            'invalid-setting-value',
            [...path, 'default'],
            `Default "${setting.default}" does not match the pattern of "${setting.key}".`,
          );
      }
    });
  }

  private checkSettingValue(key: string, value: string, path: readonly Segment[]): void {
    const setting = this.settings.get(key);
    if (setting === undefined) return;
    if (
      setting.type === 'text' &&
      setting.pattern !== undefined &&
      compile(setting.pattern, '') === undefined
    )
      return; // the pattern itself is reported
    const problem = settingValueProblem(setting, value);
    if (problem !== undefined) this.report('invalid-setting-value', path, problem);
  }

  private checkSettingKey(key: string, path: readonly Segment[]): boolean {
    if (this.settings.has(key)) return true;
    this.report('unknown-setting', path, `Unknown learner setting "${key}".`);
    return false;
  }

  /** Values of `setting` allowed by the conditions of a conjunction that talk about it. */
  private allowedValues(setting: LearnerSetting, conditions: SettingConditions): ValueSet {
    let set: ValueSet =
      setting.type === 'choice'
        ? { finite: true, values: new Set(setting.options.map((o) => o.value)) }
        : { finite: false, excluded: new Set() };
    for (const condition of conditions) {
      if (condition.setting !== setting.key) continue;
      const current: ValueSet = set;
      if ('in' in condition) {
        const valid = condition.in.filter((v) => settingValueProblem(setting, v) === undefined);
        const kept = current.finite
          ? valid.filter((v) => current.values.has(v))
          : valid.filter((v) => !current.excluded.has(v));
        set = { finite: true, values: new Set(kept) };
      } else {
        const removed = new Set(condition.notIn);
        set = current.finite
          ? { finite: true, values: new Set([...current.values].filter((v) => !removed.has(v))) }
          : { finite: false, excluded: new Set([...current.excluded, ...removed]) };
      }
    }
    return set;
  }

  private checkConditions(
    conditions: SettingConditions | undefined,
    path: readonly Segment[],
  ): void {
    if (conditions === undefined) return;
    const known = new Set<string>();
    conditions.forEach((condition, i) => {
      if (!this.checkSettingKey(condition.setting, [...path, i, 'setting'])) return;
      known.add(condition.setting);
      const values = 'in' in condition ? condition.in : condition.notIn;
      const field = 'in' in condition ? 'in' : 'notIn';
      values.forEach((value, j) => {
        this.checkSettingValue(condition.setting, value, [...path, i, field, j]);
      });
    });
    for (const key of known) {
      const setting = this.settings.get(key);
      if (setting === undefined) continue;
      const allowed = this.allowedValues(setting, conditions);
      if (allowed.finite && allowed.values.size === 0)
        this.report(
          'impossible-condition',
          path,
          setting.type === 'choice'
            ? `No value of setting "${key}" satisfies these conditions (options: ${setting.options.map((o) => o.value).join(', ')}).`
            : `No value of setting "${key}" satisfies these conditions.`,
        );
    }
  }

  /** True when every settings assignment that satisfies `later` also satisfies `earlier`. */
  private isShadowed(earlier: SettingConditions, later: SettingConditions): boolean {
    for (const key of new Set(earlier.map((c) => c.setting))) {
      const setting = this.settings.get(key);
      if (setting === undefined) return false;
      const a = this.allowedValues(setting, later);
      const b = this.allowedValues(setting, earlier);
      if (!isSubset(a, b)) return false;
    }
    return true;
  }

  // --- skills ---------------------------------------------------------------------------

  private checkSkills(): void {
    const parents = new Map<string, string>();
    this.course.skills.forEach((skill, i) => {
      if (skill.parent === undefined) return;
      if (!this.skills.has(skill.parent))
        this.report(
          'unknown-skill',
          ['skills', i, 'parent'],
          `Unknown parent skill "${skill.parent}".`,
        );
      else parents.set(skill.id, skill.parent);
    });
    this.course.skills.forEach((skill, i) => {
      const visited = new Set<string>([skill.id]);
      let current = parents.get(skill.id);
      while (current !== undefined) {
        if (current === skill.id) {
          this.report(
            'skill-cycle',
            ['skills', i, 'parent'],
            `Skill "${skill.id}" is its own ancestor.`,
          );
          return;
        }
        if (visited.has(current)) return; // cycle not involving this skill; reported for its members
        visited.add(current);
        current = parents.get(current);
      }
    });
  }

  // --- verifiers --------------------------------------------------------------------------

  private loadVerifiers(): void {
    const provided = this.options.verifiers;
    if (provided === undefined) {
      this.report(
        'verifiers-not-provided',
        [],
        'No verifier list was provided; verifier references were not checked.',
        'warning',
      );
      return;
    }
    let predicateNeeded = false as boolean;
    provided.forEach((candidate, i) => {
      const path: Segment[] = ['verifiers', i];
      if (typeof candidate !== 'object' || candidate === null || Array.isArray(candidate)) {
        this.report(
          'invalid-verifier',
          path,
          `A verifier must be an object (got ${candidate === null ? 'null' : Array.isArray(candidate) ? 'an array' : typeof candidate}).`,
        );
        return;
      }
      const data = Object.fromEntries(Object.entries(candidate).filter(([key]) => key !== 'run'));
      const parsed = VerifierSpecSchema.safeParse(data);
      if (!parsed.success) {
        for (const issue of parsed.error.issues)
          this.report(
            'invalid-verifier',
            [...path, ...issue.path.filter((s): s is Segment => typeof s !== 'symbol')],
            issue.message,
          );
        return;
      }
      const verifier = parsed.data;
      if (this.verifiers.has(verifier.id)) {
        this.report('duplicate-id', [...path, 'id'], `Duplicate verifier id "${verifier.id}".`);
        return;
      }
      this.verifiers.set(verifier.id, { spec: verifier, path });
      this.unique(verifier.checks, [...path, 'checks'], 'check');
      const params = new Set<string>();
      verifier.params?.forEach((param, j) => {
        if (params.has(param.name))
          this.report(
            'duplicate-nested-id',
            [...path, 'params', j, 'name'],
            `Duplicate parameter "${param.name}".`,
          );
        params.add(param.name);
      });
      if (verifier.requiredPermissions.length > 0) predicateNeeded = true;
      verifier.checks.forEach((check, j) => {
        const checkPath = [...path, 'checks', j];
        this.checkConditions(check.appliesWhen, [...checkPath, 'appliesWhen']);
        this.checkConditions(check.optionalWhen, [...checkPath, 'optionalWhen']);
        if (check.optionalWhen !== undefined && check.severity !== 'required')
          this.report(
            'optional-when-not-required',
            [...checkPath, 'optionalWhen'],
            `optionalWhen only makes sense on a required check ("${check.id}" is ${check.severity}).`,
          );
        if (check.permissions !== undefined && check.permissions.length > 0) predicateNeeded = true;
        check.permissions?.forEach((permission, k) => {
          if (!verifier.requiredPermissions.includes(permission))
            this.report(
              'unknown-reference',
              [...checkPath, 'permissions', k],
              `Permission "${permission}" is not listed in requiredPermissions.`,
              'warning',
            );
        });
      });
      const isReadOnly = this.options.isReadOnlyPermission;
      if (isReadOnly !== undefined)
        verifier.requiredPermissions.forEach((permission, j) => {
          if (!isReadOnly(permission))
            this.report(
              'permission-not-read-only',
              [...path, 'requiredPermissions', j],
              `Permission "${permission}" is not read-only; verifiers must never write.`,
            );
        });
    });
    if (
      predicateNeeded &&
      this.options.requireReadOnlyPredicate === true &&
      this.options.isReadOnlyPermission === undefined
    )
      this.report(
        'read-only-predicate-missing',
        ['verifiers'],
        'Verifiers declare permissions, so the course must export isReadOnlyPermission(permission) to prove they are read-only.',
      );
  }

  private checkVerifierRef(id: string, purpose: VerifierPurpose, path: readonly Segment[]): void {
    this.referencedVerifiers.add(id);
    if (this.options.verifiers === undefined) return;
    const entry = this.verifiers.get(id);
    if (entry === undefined) {
      this.report(
        'unknown-verifier',
        path,
        `Verifier "${id}" is not implemented (not in the verifier list).`,
      );
      return;
    }
    if (entry.spec.purpose !== purpose)
      this.report(
        'verifier-purpose-mismatch',
        path,
        `Verifier "${id}" has purpose "${entry.spec.purpose}" but is used for "${purpose}".`,
      );
  }

  private checkUnusedVerifiers(): void {
    for (const [id, { path }] of this.verifiers)
      if (!this.referencedVerifiers.has(id))
        this.report(
          'unused-verifier',
          [...path, 'id'],
          `Verifier "${id}" is not referenced by any mission.`,
          'warning',
        );
  }

  // --- missions ---------------------------------------------------------------------------

  private checkMissions(): void {
    for (const { mission, path } of this.missions.values()) {
      mission.skills.forEach((skill, i) => {
        if (!this.skills.has(skill))
          this.report('unknown-skill', [...path, 'skills', i], `Unknown skill "${skill}".`);
      });
      mission.badges?.forEach((badge, i) => {
        if (!this.badges.has(badge))
          this.report('unknown-badge', [...path, 'badges', i], `Unknown badge "${badge}".`);
      });
      if (mission.variants) {
        const variants = mission.variants;
        this.unique(variants, [...path, 'variants'], 'variant');
        variants.forEach((variant, i) => {
          this.checkConditions(variant.when, [...path, 'variants', i, 'when']);
          const shadowing = variants
            .slice(0, i)
            .find((earlier) => this.isShadowed(earlier.when, variant.when));
          if (shadowing !== undefined)
            this.report(
              'shadowed-variant',
              [...path, 'variants', i],
              `Variant "${variant.id}" never applies: every learner it matches already matches the earlier variant "${shadowing.id}" (the first matching variant wins).`,
              'warning',
            );
        });
      }
      switch (mission.kind) {
        case 'lesson':
          if (mission.declaresSettings)
            this.checkSettingsDeclaration(mission.declaresSettings, [...path, 'declaresSettings']);
          break;
        case 'quiz':
          this.checkQuiz(mission.quiz, mission.xp, [...path, 'quiz']);
          break;
        case 'terminal-sim':
          this.checkTerminal(mission.terminal, mission.xp, [...path, 'terminal']);
          break;
        case 'practice':
          this.checkPractice(mission.practice, [...path, 'practice']);
          break;
        case 'boss':
          if (mission.challenge.type === 'practice')
            this.checkPractice(mission.challenge.practice, [...path, 'challenge', 'practice']);
          else this.checkQuiz(mission.challenge.quiz, mission.xp, [...path, 'challenge', 'quiz']);
          break;
      }
    }
  }

  private checkSettingsDeclaration(
    declaration: NonNullable<Extract<Mission, { kind: 'lesson' }>['declaresSettings']>,
    path: readonly Segment[],
  ): void {
    declaration.settings.forEach((key, i) => this.checkSettingKey(key, [...path, 'settings', i]));
    const wizard = declaration.wizard;
    if (wizard === undefined) return;
    this.unique(wizard.questions, [...path, 'wizard', 'questions'], 'wizard question');
    const questions = new Map(
      wizard.questions.map((q) => [q.id, new Set(q.options.map((o) => o.value))]),
    );
    wizard.outcomes.forEach((outcome, i) => {
      const outcomePath = [...path, 'wizard', 'outcomes', i];
      for (const [questionId, answers] of Object.entries(outcome.when)) {
        const options = questions.get(questionId);
        if (options === undefined) {
          this.report(
            'unknown-reference',
            [...outcomePath, 'when', questionId],
            `Unknown wizard question "${questionId}".`,
          );
          continue;
        }
        answers.forEach((answer, j) => {
          if (!options.has(answer))
            this.report(
              'unknown-reference',
              [...outcomePath, 'when', questionId, j],
              `"${answer}" is not an option of question "${questionId}".`,
            );
        });
      }
      for (const [key, value] of Object.entries(outcome.set)) {
        if (!this.checkSettingKey(key, [...outcomePath, 'set', key])) continue;
        if (!declaration.settings.includes(key))
          this.report(
            'unknown-setting',
            [...outcomePath, 'set', key],
            `Setting "${key}" is set by the wizard but not declared by the lesson.`,
          );
        this.checkSettingValue(key, value, [...outcomePath, 'set', key]);
      }
    });
  }

  private checkHintFloor(policy: HintPolicy, xp: number, path: readonly Segment[]): void {
    if (policy.xpFloor > xp)
      this.report(
        'hint-floor',
        [...path, 'xpFloor'],
        `Hint XP floor (${policy.xpFloor}) is greater than the mission XP (${xp}).`,
      );
  }

  private checkQuiz(quiz: QuizDefinition, xp: number, path: readonly Segment[]): void {
    this.checkHintFloor(quiz.hintPolicy, xp, [...path, 'hintPolicy']);
    this.unique(quiz.questions, [...path, 'questions'], 'question');
    const hints: { id: string }[] = [];
    quiz.questions.forEach((question, i) => {
      const qPath = [...path, 'questions', i];
      hints.push(...(question.hints ?? []));
      if (question.type === 'choice') {
        this.unique(question.options, [...qPath, 'options'], 'option');
        const correct = question.options.filter((o) => o.correct).length;
        if (!question.multiple && correct !== 1)
          this.report(
            'quiz-answer',
            [...qPath, 'options'],
            `Single-answer question needs exactly one correct option (found ${correct}).`,
          );
        if (question.multiple && correct < 1)
          this.report(
            'quiz-answer',
            [...qPath, 'options'],
            'Multiple-answer question needs at least one correct option.',
          );
      } else if (question.type === 'order') {
        this.unique(question.steps, [...qPath, 'steps'], 'step');
      } else {
        this.unique(question.blanks, [...qPath, 'blanks'], 'blank');
        const inTemplate = templateBlankIds(question.template);
        const declared = question.blanks.map((b) => b.id);
        const missing = declared.filter((id) => !inTemplate.includes(id));
        const undeclared = inTemplate.filter((id) => !declared.includes(id));
        if (inTemplate.length === 0 || missing.length > 0 || undeclared.length > 0)
          this.report(
            'fill-command-blanks',
            [...qPath, 'template'],
            `Template blanks ([[id]]) and declared blanks differ (not in template: ${missing.join(', ') || '-'}; not declared: ${undeclared.join(', ') || '-'}).`,
          );
      }
    });
    this.unique(hints, [...path, 'hints'], 'hint');
  }

  private checkMatcher(
    matcher: CommandMatcher,
    path: readonly Segment[],
    allowed: ReadonlySet<string>,
    samples: Readonly<Record<string, string>>,
  ): void {
    if (matcher.type === 'exact') {
      this.checkPlaceholders(matcher.command, allowed, [...path, 'command']);
      return;
    }
    this.checkPlaceholders(matcher.pattern, allowed, [...path, 'pattern']);
    try {
      compileMatcherPattern(matcher, samples);
    } catch {
      this.report(
        'invalid-pattern',
        [...path, 'pattern'],
        `Invalid regular expression (after interpolating sample placeholder values): ${matcher.pattern}`,
      );
    }
  }

  private checkOutput(
    output: SimulatedOutput,
    path: readonly Segment[],
    allowed: ReadonlySet<string>,
  ): void {
    if (output.stdout !== undefined)
      this.checkPlaceholders(output.stdout, allowed, [...path, 'stdout']);
    if (output.stderr !== undefined)
      this.checkPlaceholders(output.stderr, allowed, [...path, 'stderr']);
  }

  private checkTerminal(terminal: TerminalScenario, xp: number, path: readonly Segment[]): void {
    this.checkHintFloor(terminal.hintPolicy, xp, [...path, 'hintPolicy']);
    this.unique(terminal.steps, [...path, 'steps'], 'step');
    // Fixtures win over setting placeholders with the same name (see TerminalScenario.fixtures).
    const allowed = new Set([
      ...this.settingPlaceholderNames(),
      ...Object.keys(terminal.fixtures ?? {}),
    ]);
    const samples = { ...this.samplePlaceholderValues(), ...terminal.fixtures };
    if (terminal.shellPrompt !== undefined)
      this.checkPlaceholders(terminal.shellPrompt, allowed, [...path, 'shellPrompt']);
    terminalTexts(terminal, path, (textPath, text) => {
      for (const value of Object.values(text)) this.checkPlaceholders(value, allowed, textPath);
    });
    const hints: { id: string }[] = [];
    terminal.steps.forEach((step, i) => {
      const sPath = [...path, 'steps', i];
      hints.push(...(step.hints ?? []));
      step.accept.forEach((matcher, j) => {
        this.checkMatcher(matcher, [...sPath, 'accept', j], allowed, samples);
      });
      this.checkOutput(step.output, [...sPath, 'output'], allowed);
      if (step.traps) {
        this.unique(step.traps, [...sPath, 'traps'], 'trap');
        step.traps.forEach((trap, j) => {
          this.checkMatcher(trap.match, [...sPath, 'traps', j, 'match'], allowed, samples);
          this.checkOutput(trap.output, [...sPath, 'traps', j, 'output'], allowed);
        });
      }
    });
    terminal.ambient?.forEach((entry, i) => {
      this.checkMatcher(entry.match, [...path, 'ambient', i, 'match'], allowed, samples);
      this.checkOutput(entry.output, [...path, 'ambient', i, 'output'], allowed);
    });
    this.unique(hints, [...path, 'hints'], 'hint');
  }

  private checkPractice(practice: PracticeBlock, path: readonly Segment[]): void {
    this.checkVerifierRef(practice.verifierId, 'verify', [...path, 'verifierId']);
    if (practice.teardown)
      this.checkVerifierRef(practice.teardown.verifierId, 'teardown', [
        ...path,
        'teardown',
        'verifierId',
      ]);
    else if (practice.costRisk !== 'none')
      this.report(
        'teardown-required',
        [...path, 'teardown'],
        `A practice with costRisk "${practice.costRisk}" must declare a verified teardown.`,
      );
    if (practice.costRisk !== 'none') {
      if (practice.costNotes === undefined)
        this.report(
          'cost-notes-required',
          [...path, 'costNotes'],
          `A practice with costRisk "${practice.costRisk}" must explain its cost in costNotes.`,
        );
      if (practice.costEstimate === undefined)
        this.report(
          'cost-estimate-required',
          [...path, 'costEstimate'],
          `A practice with costRisk "${practice.costRisk}" must declare a costEstimate.`,
        );
    }
    if (practice.costRisk === 'watch' && practice.maxLifetimeMinutes === undefined)
      this.report(
        'cost-lifetime-required',
        [...path, 'maxLifetimeMinutes'],
        'A practice with costRisk "watch" must declare maxLifetimeMinutes.',
      );
    if (practice.selfChecks) {
      this.unique(practice.selfChecks, [...path, 'selfChecks'], 'self-check');
      practice.selfChecks.forEach((selfCheck, i) => {
        this.checkConditions(selfCheck.appliesWhen, [...path, 'selfChecks', i, 'appliesWhen']);
      });
    }
  }

  // --- prerequisite graph -------------------------------------------------------------------

  private knownPrerequisites(mission: Mission): string[] {
    return [...new Set(mission.prerequisites.filter((p) => this.missions.has(p)))];
  }

  /** Every mission a mission depends on, transitively (cycle-safe). */
  private ancestors(id: string): ReadonlySet<string> {
    const cached = this.ancestorCache.get(id);
    if (cached !== undefined) return cached;
    const result = new Set<string>();
    const start = this.missions.get(id);
    const stack = start === undefined ? [] : this.knownPrerequisites(start.mission);
    while (stack.length > 0) {
      const next = stack.pop();
      if (next === undefined || result.has(next)) continue;
      result.add(next);
      const entry = this.missions.get(next);
      if (entry !== undefined) stack.push(...this.knownPrerequisites(entry.mission));
    }
    this.ancestorCache.set(id, result);
    return result;
  }

  private checkPrerequisiteGraph(): void {
    const edges = new Map<string, string[]>();
    for (const [id, { mission, path, levelIndex }] of this.missions) {
      const known: string[] = [];
      const seen = new Set<string>();
      mission.prerequisites.forEach((prerequisite, i) => {
        if (seen.has(prerequisite)) {
          this.report(
            'duplicate-prerequisite',
            [...path, 'prerequisites', i],
            `Prerequisite "${prerequisite}" is listed twice.`,
          );
          return;
        }
        seen.add(prerequisite);
        const target = this.missions.get(prerequisite);
        if (target === undefined) {
          this.report(
            'unknown-prerequisite',
            [...path, 'prerequisites', i],
            `Prerequisite "${prerequisite}" is not a mission of the course.`,
          );
          return;
        }
        known.push(prerequisite);
        if (target.levelIndex > levelIndex)
          this.report(
            'prerequisite-in-later-level',
            [...path, 'prerequisites', i],
            `Prerequisite "${prerequisite}" belongs to a later level ("${target.level.id}") than mission "${id}" ("${this.missions.get(id)?.level.id ?? '?'}").`,
          );
      });
      edges.set(id, known);
    }

    // Cycles (iterative DFS with colors, each cycle reported once by its smallest member).
    const state = new Map<string, 'visiting' | 'done'>();
    const reported = new Set<string>();
    const visit = (start: string): void => {
      const stack: { id: string; next: number }[] = [{ id: start, next: 0 }];
      const onPath: string[] = [start];
      state.set(start, 'visiting');
      while (stack.length > 0) {
        const frame = stack[stack.length - 1];
        if (frame === undefined) break;
        const children = edges.get(frame.id) ?? [];
        const child = children[frame.next];
        frame.next += 1;
        if (child === undefined) {
          state.set(frame.id, 'done');
          stack.pop();
          onPath.pop();
          continue;
        }
        const childState = state.get(child);
        if (childState === 'visiting') {
          const cycle = onPath.slice(onPath.indexOf(child));
          const key = [...cycle].sort().join(',');
          if (!reported.has(key)) {
            reported.add(key);
            const entry = this.missions.get(child);
            this.report(
              'prerequisite-cycle',
              entry ? [...entry.path, 'prerequisites'] : [],
              `Prerequisite cycle: ${[...cycle, child].join(' -> ')}.`,
            );
          }
        } else if (childState === undefined) {
          state.set(child, 'visiting');
          stack.push({ id: child, next: 0 });
          onPath.push(child);
        }
      }
    };
    for (const id of edges.keys()) if (!state.has(id)) visit(id);

    // Reachability: a mission is reachable when all its prerequisites exist and are reachable.
    const reachable = new Set<string>();
    let changed = true;
    while (changed) {
      changed = false;
      for (const [id, { mission }] of this.missions) {
        if (reachable.has(id)) continue;
        if (mission.prerequisites.every((p) => reachable.has(p))) {
          reachable.add(id);
          changed = true;
        }
      }
    }
    for (const [id, { path }] of this.missions)
      if (!reachable.has(id))
        this.report(
          'unreachable-mission',
          [...path, 'id'],
          `Mission "${id}" can never be unlocked (missing or cyclic prerequisites).`,
        );
  }

  /**
   * Level order is real: every mission of level i depends (transitively) on the boss of level
   * i-1, or on at least one mission of level i-1 when that level has no boss; and every boss
   * depends on at least one mission of its own level.
   */
  private checkLevelGating(): void {
    const levels = this.course.levels;
    levels.forEach((level, i) => {
      const own = [...level.missions, ...(level.boss ? [level.boss] : [])];
      if (i > 0) {
        const previous = levels[i - 1];
        if (previous === undefined) return;
        for (const mission of own) {
          const entry = this.missions.get(mission.id);
          if (entry?.mission !== mission) continue;
          const ancestors = this.ancestors(mission.id);
          const ok =
            previous.boss !== undefined
              ? ancestors.has(previous.boss.id)
              : previous.missions.some((m) => ancestors.has(m.id));
          if (!ok)
            this.report(
              'level-gating',
              [...entry.path, 'prerequisites'],
              previous.boss !== undefined
                ? `Mission "${mission.id}" (level "${level.id}") must depend, directly or transitively, on the boss of the previous level ("${previous.boss.id}").`
                : `Mission "${mission.id}" (level "${level.id}") must depend, directly or transitively, on at least one mission of the previous level ("${previous.id}").`,
            );
        }
      }
      if (level.boss !== undefined) {
        const entry = this.missions.get(level.boss.id);
        if (entry?.mission !== level.boss) return;
        const ancestors = this.ancestors(level.boss.id);
        if (!level.missions.some((m) => ancestors.has(m.id)))
          this.report(
            'boss-gating',
            [...entry.path, 'prerequisites'],
            `Boss "${level.boss.id}" must depend, directly or transitively, on at least one mission of its own level ("${level.id}").`,
          );
      }
    });
  }

  /**
   * A setting used by the conditions of a mission (its variants, the checks of its verifiers,
   * its self-checks) must be collected by a lesson the mission depends on (transitively), so the
   * learner has recorded it before reaching the mission.
   */
  private checkSettingCollection(): void {
    const declaredBy = new Map<string, readonly string[]>();
    for (const { mission } of this.missions.values())
      if (mission.kind === 'lesson' && mission.declaresSettings)
        declaredBy.set(mission.id, mission.declaresSettings.settings);

    for (const [id, { mission, path }] of this.missions) {
      const usages: { key: string; path: readonly Segment[] }[] = [];
      const collect = (conditions: SettingConditions | undefined, at: readonly Segment[]): void => {
        conditions?.forEach((condition, i) => {
          usages.push({ key: condition.setting, path: [...at, i, 'setting'] });
        });
      };
      mission.variants?.forEach((variant, i) => {
        collect(variant.when, [...path, 'variants', i, 'when']);
      });
      const practice = practiceOf(mission);
      if (practice !== undefined) {
        const practicePath =
          mission.kind === 'boss' ? [...path, 'challenge', 'practice'] : [...path, 'practice'];
        practice.selfChecks?.forEach((selfCheck, i) => {
          collect(selfCheck.appliesWhen, [...practicePath, 'selfChecks', i, 'appliesWhen']);
        });
        for (const verifierId of [practice.verifierId, practice.teardown?.verifierId]) {
          const entry = verifierId === undefined ? undefined : this.verifiers.get(verifierId);
          entry?.spec.checks.forEach((check, j) => {
            collect(check.appliesWhen, [...entry.path, 'checks', j, 'appliesWhen']);
            collect(check.optionalWhen, [...entry.path, 'checks', j, 'optionalWhen']);
          });
        }
      }
      if (usages.length === 0) continue;
      const collected = new Set<string>();
      for (const ancestor of this.ancestors(id))
        for (const key of declaredBy.get(ancestor) ?? []) collected.add(key);
      const reported = new Set<string>();
      for (const usage of usages) {
        if (!this.settings.has(usage.key) || collected.has(usage.key) || reported.has(usage.key))
          continue;
        reported.add(usage.key);
        this.report(
          'setting-not-collected',
          usage.path,
          `Mission "${id}" uses setting "${usage.key}" in a condition, but no lesson it depends on declares it (declaresSettings).`,
        );
      }
    }
  }

  // --- badges -------------------------------------------------------------------------------

  private checkBadges(): void {
    this.course.badges.forEach((badge, i) => {
      const base: Segment[] = ['badges', i, 'condition'];
      const isCombined = badge.condition.type === 'all' || badge.condition.type === 'any';
      conditionAtoms(badge.condition).forEach((atom, j) => {
        this.checkBadgeAtom(atom, isCombined ? [...base, 'of', j] : base);
      });
    });
  }

  private checkBadgeAtom(atom: BadgeConditionAtom, path: readonly Segment[]): void {
    const mission = (id: string): Mission | undefined => {
      const entry = this.missions.get(id);
      if (entry === undefined)
        this.report('unknown-reference', [...path, 'missionId'], `Unknown mission "${id}".`);
      return entry?.mission;
    };
    const level = (id: string): Level | undefined => {
      const found = this.levels.get(id);
      if (found === undefined)
        this.report('unknown-reference', [...path, 'levelId'], `Unknown level "${id}".`);
      return found;
    };
    const unreachable = (message: string): void => {
      this.report('unreachable-badge', path, message, 'warning');
    };
    const all = [...this.missions.values()].map((entry) => entry.mission);
    switch (atom.type) {
      case 'mission-completed':
        mission(atom.missionId);
        break;
      case 'level-completed':
        level(atom.levelId);
        break;
      case 'level-teardowns-verified': {
        const found = level(atom.levelId);
        if (found !== undefined && !levelMissions(found).some((m) => practiceOf(m)?.teardown))
          unreachable(`Level "${atom.levelId}" has no teardown to verify.`);
        break;
      }
      case 'perfect-quizzes': {
        const found = level(atom.levelId);
        if (found !== undefined && !levelMissions(found).some((m) => quizOf(m) !== undefined))
          unreachable(`Level "${atom.levelId}" has no quiz.`);
        break;
      }
      case 'teardown-verified': {
        const m = mission(atom.missionId);
        if (m && practiceOf(m)?.teardown === undefined)
          this.report(
            'unknown-reference',
            [...path, 'missionId'],
            `Mission "${atom.missionId}" has no teardown.`,
          );
        break;
      }
      case 'checks-passed': {
        const m = mission(atom.missionId);
        if (m === undefined) break;
        const practice = practiceOf(m);
        const verifierId =
          atom.purpose === 'verify' ? practice?.verifierId : practice?.teardown?.verifierId;
        if (verifierId === undefined) {
          this.report(
            'unknown-reference',
            [...path, 'missionId'],
            `Mission "${atom.missionId}" has no ${atom.purpose} verifier.`,
          );
          break;
        }
        const spec = this.verifiers.get(verifierId)?.spec;
        if (spec === undefined) break; // reported (or not checkable) elsewhere
        atom.checkIds?.forEach((checkId, k) => {
          if (!spec.checks.some((check) => check.id === checkId))
            this.report(
              'unknown-check',
              [...path, 'checkIds', k],
              `Verifier "${verifierId}" has no check "${checkId}".`,
            );
        });
        break;
      }
      case 'setting-recorded':
        this.checkSettingKey(atom.key, [...path, 'key']);
        break;
      case 'verifications':
        if (!all.some((m) => practiceOf(m) !== undefined))
          unreachable('The course has no verified practice, so no verification can be recorded.');
        break;
      case 'completions-without-hints': {
        const possible = all.filter((m) =>
          atom.kinds.some((kind) => (kind === 'quiz' ? quizOf(m) !== undefined : m.kind === kind)),
        ).length;
        if (atom.minCount > possible)
          unreachable(
            `minCount ${atom.minCount} is greater than the ${possible} mission(s) of kind ${atom.kinds.join('/')} in the course.`,
          );
        break;
      }
      case 'streak':
      case 'xp-total':
        break;
    }
  }
}

function levelMissions(level: Level): Mission[] {
  return level.boss === undefined ? [...level.missions] : [...level.missions, level.boss];
}

function isSubset(a: ValueSet, b: ValueSet): boolean {
  if (a.finite && b.finite) return [...a.values].every((v) => b.values.has(v));
  if (a.finite && !b.finite) return [...a.values].every((v) => !b.excluded.has(v));
  if (!a.finite && b.finite) return false;
  if (!a.finite && !b.finite) return [...b.excluded].every((v) => a.excluded.has(v));
  return false;
}

function compile(pattern: string, flags: string): RegExp | undefined {
  try {
    return new RegExp(pattern, flags);
  } catch {
    return undefined;
  }
}

// --- I18nText traversal -------------------------------------------------------------------

type TextVisitor = (path: readonly Segment[], text: I18nText) => void;

function opt(text: I18nText | undefined, path: readonly Segment[], visit: TextVisitor): void {
  if (text !== undefined) visit(path, text);
}

function contentRef(
  ref: ContentRef | undefined,
  path: readonly Segment[],
  visit: TextVisitor,
): void {
  if (ref !== undefined) visit([...path, 'src'], ref.src);
}

function hintsOf(
  hints: readonly { text: I18nText }[] | undefined,
  path: readonly Segment[],
  visit: TextVisitor,
): void {
  hints?.forEach((hint, i) => {
    visit([...path, 'hints', i, 'text'], hint.text);
  });
}

function quizTexts(quiz: QuizDefinition, path: readonly Segment[], visit: TextVisitor): void {
  quiz.questions.forEach((q, i) => {
    const p = [...path, 'questions', i];
    visit([...p, 'prompt'], q.prompt);
    opt(q.explanation, [...p, 'explanation'], visit);
    hintsOf(q.hints, p, visit);
    if (q.type === 'choice')
      q.options.forEach((o, j) => {
        visit([...p, 'options', j, 'text'], o.text);
        visit([...p, 'options', j, 'feedback'], o.feedback);
      });
    else {
      if (q.type === 'order')
        q.steps.forEach((s, j) => {
          visit([...p, 'steps', j, 'text'], s.text);
        });
      visit([...p, 'feedback', 'correct'], q.feedback.correct);
      visit([...p, 'feedback', 'incorrect'], q.feedback.incorrect);
    }
  });
}

function terminalTexts(t: TerminalScenario, path: readonly Segment[], visit: TextVisitor): void {
  opt(t.intro, [...path, 'intro'], visit);
  opt(t.unknownCommand, [...path, 'unknownCommand'], visit);
  t.steps.forEach((s, i) => {
    const p = [...path, 'steps', i];
    visit([...p, 'instruction'], s.instruction);
    opt(s.explanation, [...p, 'explanation'], visit);
    hintsOf(s.hints, p, visit);
    s.traps?.forEach((trap, j) => {
      visit([...p, 'traps', j, 'feedback'], trap.feedback);
    });
  });
}

function practiceTexts(
  practice: PracticeBlock,
  path: readonly Segment[],
  visit: TextVisitor,
): void {
  opt(practice.costNotes?.notes, [...path, 'costNotes', 'notes'], visit);
  opt(practice.costEstimate?.notes, [...path, 'costEstimate', 'notes'], visit);
  contentRef(practice.teardown?.instructions, [...path, 'teardown', 'instructions'], visit);
  practice.selfChecks?.forEach((s, i) => {
    visit([...path, 'selfChecks', i, 'label'], s.label);
  });
}

function missionTexts(m: Mission, path: readonly Segment[], visit: TextVisitor): void {
  visit([...path, 'title'], m.title);
  opt(m.summary, [...path, 'summary'], visit);
  contentRef(m.content, [...path, 'content'], visit);
  m.variants?.forEach((v, i) => {
    opt(v.notes, [...path, 'variants', i, 'notes'], visit);
    contentRef(v.content, [...path, 'variants', i, 'content'], visit);
  });
  switch (m.kind) {
    case 'lesson':
      m.declaresSettings?.wizard?.questions.forEach((q, i) => {
        const p = [...path, 'declaresSettings', 'wizard', 'questions', i];
        visit([...p, 'prompt'], q.prompt);
        q.options.forEach((o, j) => {
          visit([...p, 'options', j, 'label'], o.label);
        });
      });
      break;
    case 'quiz':
      quizTexts(m.quiz, [...path, 'quiz'], visit);
      break;
    case 'terminal-sim':
      terminalTexts(m.terminal, [...path, 'terminal'], visit);
      break;
    case 'practice':
      practiceTexts(m.practice, [...path, 'practice'], visit);
      break;
    case 'boss':
      visit([...path, 'creature', 'name'], m.creature.name);
      visit([...path, 'creature', 'description'], m.creature.description);
      if (m.challenge.type === 'practice')
        practiceTexts(m.challenge.practice, [...path, 'challenge', 'practice'], visit);
      else quizTexts(m.challenge.quiz, [...path, 'challenge', 'quiz'], visit);
      break;
  }
}

function rankTexts(
  rank: { title: I18nText; description?: I18nText | undefined } | undefined,
  path: readonly Segment[],
  visit: TextVisitor,
): void {
  if (rank === undefined) return;
  visit([...path, 'title'], rank.title);
  opt(rank.description, [...path, 'description'], visit);
}

function badgeTexts(badge: BadgeDefinition, path: readonly Segment[], visit: TextVisitor): void {
  visit([...path, 'name'], badge.name);
  visit([...path, 'description'], badge.description);
}

/** Calls `visit` for every I18nText of a manifest (used for locale completeness). */
export function forEachManifestText(course: CourseManifest, visit: TextVisitor): void {
  visit(['title'], course.title);
  visit(['description'], course.description);
  opt(course.theme?.narrative, ['theme', 'narrative'], visit);
  rankTexts(course.theme?.startingRank, ['theme', 'startingRank'], visit);
  course.settings?.forEach((s, i) => {
    visit(['settings', i, 'label'], s.label);
    opt(s.description, ['settings', i, 'description'], visit);
    if (s.type === 'choice')
      s.options.forEach((o, j) => {
        visit(['settings', i, 'options', j, 'label'], o.label);
        opt(o.description, ['settings', i, 'options', j, 'description'], visit);
      });
  });
  course.skills.forEach((s, i) => {
    visit(['skills', i, 'name'], s.name);
    opt(s.description, ['skills', i, 'description'], visit);
  });
  course.badges.forEach((b, i) => {
    badgeTexts(b, ['badges', i], visit);
  });
  course.levels.forEach((level, i) => {
    const p = ['levels', i];
    visit([...p, 'title'], level.title);
    opt(level.summary, [...p, 'summary'], visit);
    visit([...p, 'region', 'name'], level.region.name);
    opt(level.region.description, [...p, 'region', 'description'], visit);
    rankTexts(level.grantsRank, [...p, 'grantsRank'], visit);
    level.missions.forEach((m, j) => {
      missionTexts(m, [...p, 'missions', j], visit);
    });
    if (level.boss) missionTexts(level.boss, [...p, 'boss'], visit);
  });
}

/** Calls `visit` for every I18nText of a verifier spec. */
export function forEachVerifierText(
  spec: VerifierSpec,
  path: readonly Segment[],
  visit: TextVisitor,
): void {
  opt(spec.description, [...path, 'description'], visit);
  spec.params?.forEach((p, i) => {
    visit([...path, 'params', i, 'description'], p.description);
  });
  spec.checks.forEach((c, i) => {
    visit([...path, 'checks', i, 'title'], c.title);
    opt(c.description, [...path, 'checks', i, 'description'], visit);
    if (c.source === 'network')
      visit([...path, 'checks', i, 'request', 'target'], c.request.target);
  });
}
