import { allMissions, type CourseManifest } from './manifest.js';
import { practiceOf, type Mission } from './mission.js';
import type { VerificationReceipt } from './receipt.js';
import type { LearnerSettingValues, SettingConditions } from './settings.js';
import {
  evaluateChecks,
  planChecks,
  type CheckOutcome,
  type CheckOutcomeInput,
  type PlannedCheck,
  type VerifierSpec,
} from './verification.js';

/**
 * Reconciliation of a decoded receipt with the course installed in the host (docs/adr/0006).
 * `decodeReceipt` only checks the shape; this checks that the receipt makes sense for THIS course
 * and THIS learner, re-planning the checks instead of trusting the receipt's own severities.
 */

/** Why a receipt is rejected. Stable codes, meant to be mapped to translated messages. */
export type ReceiptRejectionReason =
  /** `courseId` is not the id of the given manifest. */
  | 'course-mismatch'
  /** The mission does not exist in the installed course. */
  | 'unknown-mission'
  /** The mission has no verified practice (lesson, quiz, terminal or quiz boss). */
  | 'mission-not-verifiable'
  /** `kind: 'teardown'` for a mission without teardown. */
  | 'kind-mismatch'
  /** The installed course does not ship the verifier spec the mission points to. */
  | 'unknown-verifier'
  /** The receipt was issued for another MAJOR version of the course. */
  | 'major-version-mismatch'
  /** A setting used by the conditions of the mission differs from the learner's current one. */
  | 'settings-mismatch'
  /** A required, applicable check is not in the receipt. */
  | 'required-check-missing'
  /** A required, applicable check failed or was skipped for a blocking reason. */
  | 'required-check-not-passed'
  /** No check passed. */
  | 'nothing-passed';

export type ReceiptWarningCode =
  /** Same major version, different minor/patch: accepted. */
  | 'version-differs'
  /** The receipt has a check id the verifier spec does not declare: ignored. */
  | 'unknown-check-ignored'
  /** The receipt severity of a check differs from the re-planned one: the plan wins. */
  | 'severity-differs';

export interface ReceiptWarning {
  readonly code: ReceiptWarningCode;
  readonly message: string;
  readonly checkId?: string;
}

export type ReceiptReconciliation =
  | {
      readonly ok: true;
      readonly mission: Mission;
      /** The plan recomputed from the course and the receipt settings. */
      readonly plan: readonly PlannedCheck[];
      /** Outcome over the reconciled checks (plan severities, unknown checks dropped). */
      readonly outcome: CheckOutcome;
      readonly warnings: readonly ReceiptWarning[];
    }
  | {
      readonly ok: false;
      readonly reason: ReceiptRejectionReason;
      /** English, human-readable explanation (hosts translate `reason`). */
      readonly message: string;
      /** Checks involved, for `required-check-*` reasons. */
      readonly checkIds?: readonly string[];
      /** Settings involved, for `settings-mismatch`. */
      readonly settingKeys?: readonly string[];
      readonly warnings: readonly ReceiptWarning[];
    };

function majorOf(version: string): string {
  return version.split('.')[0] ?? version;
}

/** Keys of every setting used by a list of condition lists. */
function settingKeysOf(conditionLists: readonly (SettingConditions | undefined)[]): Set<string> {
  const keys = new Set<string>();
  for (const conditions of conditionLists)
    for (const condition of conditions ?? []) keys.add(condition.setting);
  return keys;
}

/**
 * Checks a decoded receipt against the installed course and the learner's current EFFECTIVE
 * settings (`resolveSettings`). Pure. Rules, in order:
 *
 * 1. `courseId` is the course id; the mission exists and has a verified practice.
 * 2. `kind` is coherent: `teardown` only if the practice defines a teardown.
 * 3. Same MAJOR course version (a different minor/patch is accepted with a warning).
 * 4. For every setting used by a condition of the mission (its variants, the checks of the
 *    verifier of that kind, its self-checks), the receipt value equals the current one.
 * 5. The checks are re-planned with `planChecks` (receipt settings, network enabled): every
 *    required applicable check must be present and `passed`; unknown ids are ignored with a
 *    warning; at least one check must have passed.
 *
 * The nonce (receipt claimed twice) is the host's job: it needs the learner's history.
 */
export function checkReceiptAgainstCourse(
  receipt: VerificationReceipt,
  manifest: CourseManifest,
  specs: readonly VerifierSpec[],
  currentSettings: LearnerSettingValues,
): ReceiptReconciliation {
  const warnings: ReceiptWarning[] = [];
  const reject = (
    reason: ReceiptRejectionReason,
    message: string,
    extra: { checkIds?: readonly string[]; settingKeys?: readonly string[] } = {},
  ): ReceiptReconciliation => ({ ok: false, reason, message, ...extra, warnings });

  if (receipt.courseId !== manifest.id)
    return reject(
      'course-mismatch',
      `The receipt is for course "${receipt.courseId}", not "${manifest.id}".`,
    );
  const mission = allMissions(manifest).find((m) => m.id === receipt.missionId);
  if (mission === undefined)
    return reject(
      'unknown-mission',
      `Mission "${receipt.missionId}" does not exist in course "${manifest.id}".`,
    );
  const practice = practiceOf(mission);
  if (practice === undefined)
    return reject('mission-not-verifiable', `Mission "${mission.id}" has no verified practice.`);
  const verifierId =
    receipt.kind === 'verify' ? practice.verifierId : practice.teardown?.verifierId;
  if (verifierId === undefined)
    return reject(
      'kind-mismatch',
      `The receipt is a teardown receipt but mission "${mission.id}" defines no teardown.`,
    );
  const spec = specs.find((s) => s.id === verifierId);
  if (spec === undefined)
    return reject(
      'unknown-verifier',
      `The installed course does not include verifier "${verifierId}".`,
    );

  if (majorOf(receipt.courseVersion) !== majorOf(manifest.version))
    return reject(
      'major-version-mismatch',
      `The receipt was issued for version ${receipt.courseVersion} of the course; the installed version is ${manifest.version}.`,
    );
  if (receipt.courseVersion !== manifest.version)
    warnings.push({
      code: 'version-differs',
      message: `The receipt was issued for version ${receipt.courseVersion}; the installed version is ${manifest.version} (same major, accepted).`,
    });

  const relevantKeys = settingKeysOf([
    ...(mission.variants ?? []).map((variant) => variant.when),
    ...spec.checks.flatMap((check) => [check.appliesWhen, check.optionalWhen]),
    ...(practice.selfChecks ?? []).map((selfCheck) => selfCheck.appliesWhen),
  ]);
  const differing = [...relevantKeys]
    .filter((key) => receipt.settings[key] !== currentSettings[key])
    .sort();
  if (differing.length > 0)
    return reject(
      'settings-mismatch',
      `The receipt was issued with different settings (${differing.map((key) => `${key}: ${receipt.settings[key] ?? '(none)'} vs ${currentSettings[key] ?? '(none)'}`).join('; ')}). Verify again with your current settings.`,
      { settingKeys: differing },
    );

  const plan = planChecks(spec, { settings: receipt.settings, networkEnabled: true });
  const planned = new Map(plan.map((p) => [p.id, p]));
  const received = new Map(receipt.checks.map((check) => [check.id, check]));
  for (const check of receipt.checks)
    if (!planned.has(check.id))
      warnings.push({
        code: 'unknown-check-ignored',
        checkId: check.id,
        message: `Check "${check.id}" is not declared by verifier "${spec.id}"; ignored.`,
      });

  const reconciled: CheckOutcomeInput[] = [];
  const missing: string[] = [];
  for (const p of plan) {
    if (p.skipReason === 'not-applicable') {
      reconciled.push({
        id: p.id,
        status: 'skipped',
        severity: p.severity,
        skipReason: 'not-applicable',
      });
      continue;
    }
    const check = received.get(p.id);
    if (check === undefined) {
      if (p.severity === 'required') missing.push(p.id);
      continue;
    }
    if (check.severity !== p.severity)
      warnings.push({
        code: 'severity-differs',
        checkId: p.id,
        message: `Check "${p.id}" is "${check.severity}" in the receipt but "${p.severity}" for these settings; the course wins.`,
      });
    reconciled.push({
      id: p.id,
      status: check.status,
      severity: p.severity,
      skipReason: check.skipReason,
    });
  }
  if (missing.length > 0)
    return reject(
      'required-check-missing',
      `Required check(s) missing from the receipt: ${missing.join(', ')}.`,
      { checkIds: missing },
    );

  const outcome = evaluateChecks(reconciled);
  const notPassed = [...outcome.failedRequired, ...outcome.blockedRequired];
  if (notPassed.length > 0)
    return reject(
      'required-check-not-passed',
      `Required check(s) did not pass: ${notPassed.join(', ')}.`,
      { checkIds: notPassed },
    );
  if (!outcome.passed) return reject('nothing-passed', 'No check of the receipt passed.');
  return { ok: true, mission, plan, outcome, warnings };
}
