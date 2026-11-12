import {
  checkReceiptAgainstCourse,
  CheckResultSchema,
  encodeReceipt,
  evaluateChecks,
  hashSubject,
  planChecks,
  RECEIPT_VERSION,
  type CheckDefinition,
  type CheckOutcome,
  type CheckResult,
  type CheckSeverity,
  type CheckStatus,
  type HttpResponse,
  type I18nText,
  type NetworkAccess,
  type PlannedCheck,
  type SkipReason,
  type VerificationReceipt,
  type VerifierPurpose,
  type VerifierSpec,
} from '@reino/course-sdk';

import type { RegisteredCourse } from '../courses/types.js';
import { asText, type Messages } from '../i18n/index.js';
import { platformOptions, type PlatformOptions } from './args.js';
import {
  effectiveSettings,
  relevantSettingKeys,
  resolveCourse,
  resolveMission,
  resolveVerifier,
  settingFlagExample,
  verifierSafetyProblems,
} from './course.js';
import { DEFAULT_TIMEOUTS, type CliDeps, type Timeouts } from './deps.js';
import { CliError, describeError, isAccessDenied } from './errors.js';
import { anonymousGet, NETWORK_URL_DETAIL, runNetworkCheck } from './network.js';
import { withTimeout } from './timeout.js';
import { CLI_VERSION } from '../version.js';

export interface VerifyRequest extends PlatformOptions {
  readonly course: string | undefined;
  readonly missionId: string;
  readonly teardown: boolean;
  readonly network: boolean;
}

/** One check as reported to the learner (full texts; the receipt keeps only id/status/...). */
export interface CheckReport {
  readonly id: string;
  readonly source: CheckDefinition['source'];
  readonly title: I18nText;
  readonly status: CheckStatus;
  readonly severity: CheckSeverity;
  readonly skipReason?: SkipReason;
  readonly message: I18nText;
  readonly hint?: I18nText;
  readonly details?: Readonly<Record<string, string | number | boolean | null>>;
}

export interface VerifyReport {
  readonly course: RegisteredCourse;
  readonly missionId: string;
  readonly missionTitle: I18nText;
  readonly kind: VerifierPurpose;
  readonly verifierId: string;
  readonly settings: Readonly<Record<string, string>>;
  readonly networkEnabled: boolean;
  readonly checks: readonly CheckReport[];
  readonly outcome: CheckOutcome;
  /** Present when the verification passed. */
  readonly receipt?: { readonly encoded: string; readonly value: VerificationReceipt };
  /** Values that must never be printed in clear (the verified subject). */
  readonly secrets: readonly string[];
  readonly warnings: readonly string[];
}

function timeoutsOf(deps: CliDeps): Timeouts {
  return { ...DEFAULT_TIMEOUTS, ...deps.timeouts };
}

/** Network access offered to verifiers: anonymous GET, only when they have a network check to run. */
function networkAccessFor(
  deps: CliDeps,
  plan: readonly PlannedCheck[],
  spec: VerifierSpec,
  timeoutMs: number,
  m: Messages,
): NetworkAccess {
  const networkIds = new Set(
    spec.checks.filter((check) => check.source === 'network').map((c) => c.id),
  );
  const enabled = plan.some((planned) => planned.run && networkIds.has(planned.id));
  return {
    enabled,
    get(url: string, options?: { readonly timeoutMs?: number }): Promise<HttpResponse> {
      if (!enabled) return Promise.reject(new Error(m.networkDisabledForVerifier));
      return anonymousGet(deps.fetch, url, Math.min(options?.timeoutMs ?? timeoutMs, timeoutMs));
    },
  };
}

interface RunFailure {
  readonly error: unknown;
  readonly timedOut: boolean;
}

/** Final result of a check the verifier was asked to run. */
async function resolveRunCheck(input: {
  readonly check: CheckDefinition;
  readonly planned: PlannedCheck;
  readonly spec: VerifierSpec;
  readonly reported: CheckResult | undefined;
  readonly invalid: string | undefined;
  readonly failure: RunFailure | undefined;
  readonly deps: CliDeps;
  readonly timeouts: Timeouts;
  readonly locale: string;
  readonly m: Messages;
}): Promise<CheckResult> {
  const { check, planned, spec, reported, failure, locale, m } = input;
  const text = (value: string) => asText(locale, value);
  const base = { id: check.id, severity: planned.severity };
  const permissions = check.permissions ?? spec.requiredPermissions;
  const accessDeniedHint = text(
    permissions.length > 0 ? m.checkAccessDeniedHint(permissions) : m.checkAccessDeniedHintUnknown,
  );

  if (failure !== undefined) {
    if (failure.timedOut)
      return {
        ...base,
        status: 'failed',
        message: text(m.checkTimedOut(Math.round(input.timeouts.verifier / 1000))),
        hint: text(m.checkTimedOutHint),
      };
    if (isAccessDenied(failure.error))
      return {
        ...base,
        status: 'skipped',
        skipReason: 'access-denied',
        message: text(m.checkAccessDenied),
        hint: accessDeniedHint,
      };
    return {
      ...base,
      status: 'failed',
      message: text(m.checkVerifierError(describeError(failure.error))),
      hint: text(m.checkVerifierErrorHint),
    };
  }
  if (input.invalid !== undefined)
    return {
      ...base,
      status: 'failed',
      message: text(m.checkInvalidResult(input.invalid)),
      hint: text(m.checkNotReportedHint),
    };

  if (check.source === 'network' && reported?.status !== 'skipped') {
    const url = reported?.details?.[NETWORK_URL_DETAIL];
    return runNetworkCheck({
      check,
      severity: planned.severity,
      url: typeof url === 'string' ? url : undefined,
      fetch: input.deps.fetch,
      timeoutMs: input.timeouts.network,
      locale,
      messages: m,
    });
  }
  if (reported === undefined)
    return {
      ...base,
      status: 'failed',
      message: text(m.checkNotReported),
      hint: text(m.checkNotReportedHint),
    };
  // The plan decides the severity, not the verifier.
  const result: CheckResult = { ...reported, severity: planned.severity };
  if (result.status === 'skipped' && result.skipReason === 'access-denied' && !result.hint)
    return { ...result, hint: accessDeniedHint };
  if (result.status !== 'skipped' && result.skipReason !== undefined) {
    const { skipReason: _ignored, ...rest } = result;
    return rest;
  }
  return result;
}

/** Result of a check the host decided not to run (not applicable, or network disabled). */
function skippedByPlan(planned: PlannedCheck, locale: string, m: Messages): CheckResult {
  const text = (value: string) => asText(locale, value);
  const reason = planned.skipReason ?? 'not-applicable';
  return reason === 'network-disabled'
    ? {
        id: planned.id,
        status: 'skipped',
        severity: planned.severity,
        skipReason: reason,
        message: text(m.checkNetworkDisabled),
        hint: text(m.checkNetworkDisabledHint),
      }
    : {
        id: planned.id,
        status: 'skipped',
        severity: planned.severity,
        skipReason: reason,
        message: text(m.checkNotApplicable),
      };
}

/** Validates what a verifier returned; keeps the first valid result per id. */
function indexResults(raw: unknown): {
  readonly byId: Map<string, CheckResult>;
  readonly invalid: Map<string, string>;
} {
  const byId = new Map<string, CheckResult>();
  const invalid = new Map<string, string>();
  if (!Array.isArray(raw)) return { byId, invalid };
  for (const item of raw as unknown[]) {
    const parsed = CheckResultSchema.safeParse(item);
    if (parsed.success) {
      if (!byId.has(parsed.data.id)) byId.set(parsed.data.id, parsed.data);
      continue;
    }
    const id =
      typeof item === 'object' && item !== null && 'id' in item && typeof item.id === 'string'
        ? item.id
        : undefined;
    if (id !== undefined && !invalid.has(id))
      invalid.set(id, parsed.error.issues[0]?.message ?? 'invalid');
  }
  return { byId, invalid };
}

/**
 * Runs `aws-quest verify` up to the outcome and the receipt. Pure orchestration over `deps`:
 * throws `CliError` for usage, course and safety problems; never prints.
 */
export async function runVerify(
  request: VerifyRequest,
  deps: CliDeps,
  locale: string,
  m: Messages,
): Promise<VerifyReport> {
  const timeouts = timeoutsOf(deps);
  const kind: VerifierPurpose = request.teardown ? 'teardown' : 'verify';
  const course = resolveCourse(deps.registry, request.course, m);
  const { mission, practice, verifierId } = resolveMission(course, request.missionId, kind, m);
  const { spec, verifier } = resolveVerifier(course, verifierId, kind, m);

  const problems = verifierSafetyProblems(course, spec, verifier, m);
  if (problems.length > 0)
    throw new CliError('verifier-refused', m.refusedVerifier(verifierId), {
      hint: m.refusedVerifierHint,
      details: problems,
    });

  const settings = effectiveSettings(course, request.settings, m);
  const definitions = course.manifest.settings ?? [];
  const missing = relevantSettingKeys(mission, practice, spec).filter(
    (key) => settings[key] === undefined,
  );
  if (missing.length > 0)
    throw new CliError('missing-settings', m.missingSettings(missing.join(', ')), {
      hint: m.missingSettingsHint,
      details: missing.map((key) =>
        settingFlagExample(
          definitions.find((d) => d.key === key),
          key,
          m,
        ),
      ),
    });

  const plan = planChecks(spec, { settings, networkEnabled: request.network });
  const options = platformOptions(request);

  const services = await withTimeout(
    (signal) => course.runtime.createServices({ settings, options, signal }),
    timeouts.services,
  );
  if (!services.ok)
    throw new CliError(
      'services-failed',
      services.timedOut
        ? m.servicesTimedOut(Math.round(timeouts.services / 1000))
        : m.servicesFailed(describeError(services.error)),
      { hint: m.servicesFailedHint },
    );

  const toRun = plan.filter((planned) => planned.run);
  let raw: unknown = [];
  let failure: RunFailure | undefined;
  if (toRun.length > 0) {
    const network = networkAccessFor(deps, plan, spec, timeouts.network, m);
    const outcome = await withTimeout(
      (signal) =>
        verifier.run({
          courseId: course.manifest.id,
          courseVersion: course.manifest.version,
          missionId: mission.id,
          purpose: kind,
          locale,
          settings,
          params: {},
          plan,
          network,
          services: services.value,
          signal,
          now: () => deps.now(),
        }),
      timeouts.verifier,
    );
    if (outcome.ok) raw = outcome.value;
    else failure = { error: outcome.error, timedOut: outcome.timedOut };
  }
  const { byId, invalid } = indexResults(raw);

  const checksById = new Map(spec.checks.map((check) => [check.id, check]));
  const results: CheckResult[] = [];
  for (const planned of plan) {
    const check = checksById.get(planned.id);
    if (check === undefined) continue;
    results.push(
      planned.run
        ? await resolveRunCheck({
            check,
            planned,
            spec,
            reported: byId.get(planned.id),
            invalid: invalid.get(planned.id),
            failure,
            deps,
            timeouts,
            locale,
            m,
          })
        : skippedByPlan(planned, locale, m),
    );
  }

  const outcome = evaluateChecks(results);
  const warnings: string[] = [];
  const secrets: string[] = [];

  let subject: string | undefined;
  const { runtime } = course;
  if (runtime.describeSubject !== undefined) {
    const described = await withTimeout(
      () => runtime.describeSubject?.(services.value),
      timeouts.subject,
    );
    if (described.ok) {
      const trimmed = described.value?.trim();
      subject = trimmed === '' ? undefined : trimmed;
    } else warnings.push(m.subjectFailed(describeError(described.error)));
  }
  if (subject !== undefined) secrets.push(subject);

  const reports: CheckReport[] = results.map((result) => {
    const check = checksById.get(result.id);
    return {
      id: result.id,
      source: check?.source ?? 'api',
      title: check?.title ?? asText(locale, result.id),
      status: result.status,
      severity: result.severity,
      ...(result.status === 'skipped' && result.skipReason !== undefined
        ? { skipReason: result.skipReason }
        : {}),
      message: result.message,
      ...(result.hint !== undefined ? { hint: result.hint } : {}),
      ...(result.details !== undefined ? { details: result.details } : {}),
    };
  });

  const report = {
    course,
    missionId: mission.id,
    missionTitle: mission.title,
    kind,
    verifierId,
    settings,
    networkEnabled: request.network,
    checks: reports,
    outcome,
    secrets,
    warnings,
  };
  if (!outcome.passed) return report;

  const receipt: VerificationReceipt = {
    v: RECEIPT_VERSION,
    courseId: course.manifest.id,
    courseVersion: course.manifest.version,
    missionId: mission.id,
    kind,
    settings,
    checks: results.map((result) => ({
      id: result.id,
      status: result.status,
      severity: result.severity,
      ...(result.status === 'skipped' && result.skipReason !== undefined
        ? { skipReason: result.skipReason }
        : {}),
    })),
    issuedAt: deps.now().toISOString(),
    cliVersion: CLI_VERSION,
    nonce: deps.nonce(),
    ...(subject !== undefined ? { subjectHash: await hashSubject(subject) } : {}),
  };
  // Defensive self-check: the receipt must reconcile with the same course and settings, exactly
  // as the web will check it.
  const reconciled = checkReceiptAgainstCourse(
    receipt,
    course.manifest,
    course.verifierSpecs,
    settings,
  );
  if (!reconciled.ok)
    throw new CliError(
      'internal',
      m.receiptSelfCheckFailed(`${reconciled.reason}: ${reconciled.message}`),
      { hint: m.courseBrokenHint },
    );
  return { ...report, receipt: { value: receipt, encoded: encodeReceipt(receipt) } };
}
