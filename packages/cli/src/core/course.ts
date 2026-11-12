import {
  allMissions,
  formatShellCommand,
  parseSettingArgs,
  practiceOf,
  resolveSettings,
  settingValueProblem,
  validateCourseRuntime,
  VerifierSpecSchema,
  type LearnerSetting,
  type Mission,
  type PracticeBlock,
  type SettingConditions,
  type Verifier,
  type VerifierPurpose,
  type VerifierSpec,
} from '@reino/course-sdk';

import type { CourseRegistry, RegisteredCourse } from '../courses/types.js';
import type { Messages } from '../i18n/index.js';
import { CliError } from './errors.js';

/** The course chosen with `--course`, or the only registered one. */
export function resolveCourse(
  registry: CourseRegistry,
  courseId: string | undefined,
  m: Messages,
): RegisteredCourse {
  const ids = registry.map((course) => course.manifest.id);
  if (registry.length === 0)
    throw new CliError('no-courses', m.noCourses, { hint: m.noCoursesHint });
  if (courseId === undefined) {
    const [only] = registry;
    if (registry.length === 1 && only !== undefined) return only;
    throw new CliError('course-required', m.courseRequired(ids.join(', ')));
  }
  const course = registry.find((candidate) => candidate.manifest.id === courseId);
  if (course === undefined)
    throw new CliError('unknown-course', m.unknownCourse(courseId, ids.join(', ')));
  return course;
}

export interface ResolvedMission {
  readonly mission: Mission;
  readonly practice: PracticeBlock;
  readonly verifierId: string;
}

/** Mission and the verifier id to run (`verify`, or the teardown one with `--teardown`). */
export function resolveMission(
  course: RegisteredCourse,
  missionId: string,
  purpose: VerifierPurpose,
  m: Messages,
): ResolvedMission {
  const mission = allMissions(course.manifest).find((candidate) => candidate.id === missionId);
  if (mission === undefined)
    throw new CliError('unknown-mission', m.unknownMission(missionId, course.manifest.id), {
      hint: m.unknownMissionHint,
    });
  const practice = practiceOf(mission);
  if (practice === undefined)
    throw new CliError('mission-not-verifiable', m.missionNotVerifiable(missionId), {
      hint: m.missionNotVerifiableHint,
    });
  if (purpose === 'verify') return { mission, practice, verifierId: practice.verifierId };
  if (practice.teardown === undefined)
    throw new CliError('mission-without-teardown', m.missionWithoutTeardown(missionId), {
      hint: m.missionWithoutTeardownHint(
        formatShellCommand(['aws-quest', 'verify', missionId, '--course', course.manifest.id]),
      ),
    });
  return { mission, practice, verifierId: practice.teardown.verifierId };
}

/** Spec and executable of a verifier, or a `course-broken` error. */
export function resolveVerifier(
  course: RegisteredCourse,
  verifierId: string,
  purpose: VerifierPurpose,
  m: Messages,
): { readonly spec: VerifierSpec; readonly verifier: Verifier } {
  const spec = course.verifierSpecs.find((candidate) => candidate.id === verifierId);
  const broken = (detail: string) =>
    new CliError('course-broken', m.courseBroken(detail), { hint: m.courseBrokenHint });
  if (spec === undefined) throw broken(m.verifierMissingSpec(verifierId));
  const verifier = course.runtime.verifiers.find((candidate) => candidate.id === verifierId);
  if (verifier === undefined) throw broken(m.verifierMissingRuntime(verifierId));
  if (spec.purpose !== purpose)
    throw broken(m.verifierWrongPurpose(verifierId, purpose, spec.purpose));
  return { spec, verifier };
}

/**
 * Why a verifier is not provably read-only, or an empty list when it is safe to run:
 * - its spec is valid (`readOnly: true` is a literal of the schema) and the executable also says
 *   `readOnly: true` and has the same data as its spec;
 * - every permission it declares (verifier-wide and per check) passes the course predicate
 *   `isReadOnlyPermission`; declaring permissions without a predicate is refused.
 */
export function verifierSafetyProblems(
  course: RegisteredCourse,
  spec: VerifierSpec,
  verifier: Verifier,
  m: Messages,
): string[] {
  const problems: string[] = [];
  const parsed = VerifierSpecSchema.safeParse(spec);
  if (!parsed.success)
    problems.push(m.safetyInvalidSpec(parsed.error.issues[0]?.message ?? 'invalid'));
  if ((spec.readOnly as unknown) !== true || (verifier.readOnly as unknown) !== true)
    problems.push(m.safetyNotReadOnly);
  const mismatch = validateCourseRuntime({ ...course.runtime, verifiers: [verifier] }, [
    spec,
  ]).filter((issue) => issue.path.startsWith('runtime.verifiers'));
  if (mismatch.length > 0) problems.push(m.safetySpecMismatch(mismatch[0]?.message ?? ''));
  const permissions = new Set([
    ...spec.requiredPermissions,
    ...verifier.requiredPermissions,
    ...spec.checks.flatMap((check) => check.permissions ?? []),
    ...verifier.checks.flatMap((check) => check.permissions ?? []),
  ]);
  const predicate = course.isReadOnlyPermission;
  if (permissions.size > 0 && predicate === undefined) problems.push(m.safetyPredicateMissing);
  if (predicate !== undefined)
    for (const permission of permissions) {
      let readOnly: boolean;
      try {
        // Strict at run time: only a real `true` counts (the module is plain JS once built).
        readOnly = (predicate(permission) as unknown) === true;
      } catch {
        readOnly = false;
      }
      if (!readOnly) problems.push(m.safetyPermission(permission));
    }
  return problems;
}

/** Keys of every setting used by a list of condition lists. */
function settingKeysOf(conditionLists: readonly (SettingConditions | undefined)[]): string[] {
  const keys = new Set<string>();
  for (const conditions of conditionLists)
    for (const condition of conditions ?? []) keys.add(condition.setting);
  return [...keys];
}

/**
 * Settings a mission depends on for a verifier: those used by its variants, by the checks of the
 * verifier and by its self-checks (the same set `checkReceiptAgainstCourse` compares).
 */
export function relevantSettingKeys(
  mission: Mission,
  practice: PracticeBlock,
  spec: VerifierSpec,
): string[] {
  return settingKeysOf([
    ...(mission.variants ?? []).map((variant) => variant.when),
    ...spec.checks.flatMap((check) => [check.appliesWhen, check.optionalWhen]),
    ...(practice.selfChecks ?? []).map((selfCheck) => selfCheck.appliesWhen),
  ]).sort();
}

/** `--setting key=<...>` example for a setting, with its options or pattern. */
export function settingFlagExample(
  definition: LearnerSetting | undefined,
  key: string,
  m: Messages,
): string {
  if (definition === undefined) return `--setting ${key}=<valor>`;
  if (definition.type === 'choice')
    return `--setting ${key}=<valor>  (${m.settingOptions(definition.options.map((o) => o.value).join(', '))})`;
  const example = definition.examples?.[0];
  const pattern =
    definition.pattern !== undefined ? `  (${m.settingPattern(definition.pattern)})` : '';
  return `--setting ${key}=${example ?? '<valor>'}${pattern}`;
}

/**
 * Learner-language description of the problems of `--setting` values. `parseSettingArgs` stays
 * the authority on WHETHER they are valid; this only explains them (its messages are English).
 */
export function describeSettingProblems(
  assignments: readonly string[],
  definitions: readonly LearnerSetting[],
  m: Messages,
): string[] {
  const byKey = new Map(definitions.map((definition) => [definition.key, definition]));
  const seen = new Set<string>();
  const problems: string[] = [];
  for (const assignment of assignments) {
    const equals = assignment.indexOf('=');
    if (equals <= 0) {
      problems.push(m.settingNotPair(assignment));
      continue;
    }
    const key = assignment.slice(0, equals);
    const value = assignment.slice(equals + 1);
    const definition = byKey.get(key);
    if (definition === undefined) {
      problems.push(m.settingUnknown(key, [...byKey.keys()].join(', ') || m.none));
      continue;
    }
    if (seen.has(key)) {
      problems.push(m.settingRepeated(key));
      continue;
    }
    seen.add(key);
    if (settingValueProblem(definition, value) !== undefined)
      problems.push(
        definition.type === 'choice'
          ? m.settingNotOption(value, key, definition.options.map((o) => o.value).join(', '))
          : m.settingBadText(value, key),
      );
  }
  return problems;
}

/** Parses `--setting` values and applies defaults; throws `invalid-settings` on bad input. */
export function effectiveSettings(
  course: RegisteredCourse,
  assignments: readonly string[],
  m: Messages,
): Record<string, string> {
  const definitions = course.manifest.settings ?? [];
  const parsed = parseSettingArgs(assignments, definitions);
  if (!parsed.ok) {
    const described = describeSettingProblems(assignments, definitions, m);
    throw new CliError('invalid-settings', m.invalidSettings, {
      hint: m.invalidSettingsHint,
      details: described.length > 0 ? described : parsed.errors,
    });
  }
  return resolveSettings(definitions, parsed.values);
}
