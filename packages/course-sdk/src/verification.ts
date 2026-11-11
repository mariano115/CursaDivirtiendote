import { z } from 'zod';

import { I18nTextSchema, IdSchema } from './primitives.js';
import {
  matchesConditions,
  SettingConditionsSchema,
  type LearnerSettingValues,
} from './settings.js';

/**
 * Verification contracts. A verifier checks, in READ-ONLY mode, that the learner did a practice
 * mission (purpose `verify`) or cleaned it up (purpose `teardown`). The SDK knows nothing about
 * the platform being verified: each course narrows `VerifyContext['services']` with its own
 * clients, and the CLI that runs verifiers lives in another package.
 */

export const VerifierPurposeSchema = z.enum(['verify', 'teardown']);
export type VerifierPurpose = z.infer<typeof VerifierPurposeSchema>;

/**
 * - `required`: must pass for the mission to pass.
 * - `optional`: does not block nor give XP; may unlock badges.
 * - `informational`: only reports something to the learner.
 */
export const CheckSeveritySchema = z.enum(['required', 'optional', 'informational']);
export type CheckSeverity = z.infer<typeof CheckSeveritySchema>;

export const CheckStatusSchema = z.enum(['passed', 'failed', 'skipped']);
export type CheckStatus = z.infer<typeof CheckStatusSchema>;

/**
 * Why a check was skipped. Only `not-applicable` lets a `required` check be skipped without
 * blocking the mission (see `evaluateChecks`).
 */
export const SkipReasonSchema = z.enum([
  /** The check does not apply to the learner settings (`appliesWhen`). Does not block. */
  'not-applicable',
  /** Network check while the learner disabled network checks. */
  'network-disabled',
  /** The platform denied a read that is expected to be denied in some situations. */
  'access-denied',
  /** The data needed is not available (yet), e.g. a metric that takes hours to appear. */
  'unavailable',
  /** A previous check this one depends on did not pass. */
  'precondition-failed',
]);
export type SkipReason = z.infer<typeof SkipReasonSchema>;

/** Name of a verifier parameter, passed by the learner as `--param name=value`. */
export const VerifierParamSchema = z.strictObject({
  name: z.string().regex(/^[a-z][a-z0-9-]*$/, 'must be lowercase kebab-case'),
  description: I18nTextSchema,
  required: z.boolean(),
  example: z.string().min(1).optional(),
});
export type VerifierParam = z.infer<typeof VerifierParamSchema>;

const checkBase = {
  id: IdSchema,
  title: I18nTextSchema,
  description: I18nTextSchema.optional(),
  severity: CheckSeveritySchema,
  /** The check only applies when these conditions hold; otherwise it is `skipped`. */
  appliesWhen: SettingConditionsSchema.optional(),
  /**
   * When these conditions hold, a `required` check is downgraded to `optional`. Only allowed on
   * `required` checks (rule `optional-when-not-required`).
   */
  optionalWhen: SettingConditionsSchema.optional(),
  /** Read permissions this specific check uses (subset of the verifier's `requiredPermissions`). */
  permissions: z.array(z.string().min(1)).optional(),
};

/** A check that reads the platform API with the learner's read-only credentials. */
export const ApiCheckSchema = z.strictObject({ ...checkBase, source: z.literal('api') });

/** A check that only reads local configuration (no network). */
export const LocalCheckSchema = z.strictObject({ ...checkBase, source: z.literal('local') });

/**
 * What an anonymous HTTP response must look like. ALL listed expectations must hold:
 * - `status`: the response status code is one of these.
 * - `headers`: each listed header is present (name compared case-insensitively) and, when
 *   `includes` is given, its value contains that text (case-sensitive substring).
 * - `bodyIncludes`: the response body, decoded as UTF-8 text, contains this text
 *   (case-sensitive substring; no regular expressions, no JSON paths).
 *
 * Enforced by the CLI (with `matchesNetworkExpectation`), NOT by the course verifier: the CLI
 * performs the GET and decides `passed`/`failed`, so a verifier cannot weaken the expectation.
 */
export const NetworkExpectationSchema = z.strictObject({
  status: z.array(z.number().int().min(100).max(599)).min(1),
  headers: z
    .array(
      z.strictObject({
        name: z.string().regex(/^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/, 'must be an HTTP header name'),
        includes: z.string().min(1).optional(),
      }),
    )
    .min(1)
    .optional(),
  bodyIncludes: z.string().min(1).optional(),
});
export type NetworkExpectation = z.infer<typeof NetworkExpectationSchema>;

/**
 * An anonymous HTTP check: an unauthenticated GET, never signed with the learner's credentials.
 * Learners can disable network checks; they are then `skipped` with reason `network-disabled`
 * (which blocks a required check: see `evaluateChecks`).
 */
export const NetworkCheckSchema = z.strictObject({
  ...checkBase,
  source: z.literal('network'),
  request: z.strictObject({
    method: z.literal('GET'),
    /** Human description of the target URL (it is usually only known at run time). */
    target: I18nTextSchema,
    expect: NetworkExpectationSchema,
  }),
});

export const CheckDefinitionSchema = z.discriminatedUnion('source', [
  ApiCheckSchema,
  LocalCheckSchema,
  NetworkCheckSchema,
]);
export type CheckDefinition = z.infer<typeof CheckDefinitionSchema>;

/**
 * Declarative (serialisable) part of a verifier. Browser-safe: hosts show the checks of a mission
 * from it, and `validateCourse` checks references against it. Course packages export these specs
 * from an entry point that does not import any platform SDK.
 */
export const VerifierSpecSchema = z.strictObject({
  id: IdSchema,
  purpose: VerifierPurposeSchema,
  /** Verifiers are always read-only. The literal makes the promise explicit in every spec. */
  readOnly: z.literal(true),
  description: I18nTextSchema.optional(),
  /** Read actions/permissions the verifier needs (e.g. a least-privilege policy is generated from them). */
  requiredPermissions: z.array(z.string().min(1)),
  params: z.array(VerifierParamSchema).optional(),
  checks: z.array(CheckDefinitionSchema).min(1),
});
export type VerifierSpec = z.infer<typeof VerifierSpecSchema>;

/** Result of one check, as produced by a verifier run. */
export const CheckResultSchema = z.strictObject({
  id: IdSchema,
  status: CheckStatusSchema,
  /** Effective severity for this learner (after `optionalWhen`). */
  severity: CheckSeveritySchema,
  message: I18nTextSchema,
  hint: I18nTextSchema.optional(),
  skipReason: SkipReasonSchema.optional(),
  /** Small, non-sensitive facts for the learner (never credentials nor account ids). */
  details: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]))
    .optional(),
});
export type CheckResult = z.infer<typeof CheckResultSchema>;

/** Response of an anonymous HTTP GET. Header names are lowercase. */
export interface HttpResponse {
  readonly status: number;
  readonly body: string;
  readonly headers: Readonly<Record<string, string>>;
}

/**
 * Whether a response meets a `NetworkExpectation` (pure; used by the CLI to decide the status of
 * a network check). Returns the unmet expectations, empty when the response passes.
 */
export function matchesNetworkExpectation(
  expectation: NetworkExpectation,
  response: HttpResponse,
): string[] {
  const unmet: string[] = [];
  if (!expectation.status.includes(response.status))
    unmet.push(`status ${response.status} is not one of ${expectation.status.join(', ')}`);
  const headers = new Map(
    Object.entries(response.headers).map(([name, value]) => [name.toLowerCase(), value]),
  );
  for (const header of expectation.headers ?? []) {
    const value = headers.get(header.name.toLowerCase());
    if (value === undefined) unmet.push(`header "${header.name}" is missing`);
    else if (header.includes !== undefined && !value.includes(header.includes))
      unmet.push(`header "${header.name}" does not contain "${header.includes}"`);
  }
  if (expectation.bodyIncludes !== undefined && !response.body.includes(expectation.bodyIncludes))
    unmet.push(`body does not contain "${expectation.bodyIncludes}"`);
  return unmet;
}

/** Network access offered to verifiers. Implemented by the CLI; never carries credentials. */
export interface NetworkAccess {
  readonly enabled: boolean;
  /** Anonymous GET. Rejects if `enabled` is false. */
  get(url: string, options?: { readonly timeoutMs?: number }): Promise<HttpResponse>;
}

/**
 * Everything a verifier receives. `TServices` is defined by each course (for example, a set of
 * read-only API clients). The SDK never imports a platform SDK.
 */
export interface VerifyContext<TServices = unknown> {
  readonly courseId: string;
  readonly courseVersion: string;
  readonly missionId: string;
  readonly purpose: VerifierPurpose;
  /** Locale the learner reads; results should include at least this locale. */
  readonly locale: string;
  /** Effective learner settings (recorded values or defaults). */
  readonly settings: LearnerSettingValues;
  /** `--param name=value` pairs. */
  readonly params: Readonly<Record<string, string>>;
  /** Checks the verifier must run; the rest are reported as skipped by the host. */
  readonly plan: readonly PlannedCheck[];
  readonly network: NetworkAccess;
  readonly services: TServices;
  readonly signal?: AbortSignal;
  now(): Date;
}

/** A runnable verifier: its declarative spec plus the read-only implementation. */
export interface Verifier<TServices = unknown> extends VerifierSpec {
  run(ctx: VerifyContext<TServices>): Promise<CheckResult[]>;
}

/** What the host decided about one check before running the verifier. */
export interface PlannedCheck {
  readonly id: string;
  readonly severity: CheckSeverity;
  readonly run: boolean;
  readonly skipReason?: SkipReason;
}

/**
 * Decides, for a learner, which checks of a verifier apply, which are skipped and with which
 * effective severity. Pure: shared by the CLI (before running) and the web (to show the plan).
 */
export function planChecks(
  spec: Pick<VerifierSpec, 'checks'>,
  options: { readonly settings: LearnerSettingValues; readonly networkEnabled: boolean },
): PlannedCheck[] {
  return spec.checks.map((check): PlannedCheck => {
    const severity: CheckSeverity =
      check.severity === 'required' &&
      check.optionalWhen !== undefined &&
      matchesConditions(check.optionalWhen, options.settings)
        ? 'optional'
        : check.severity;
    if (!matchesConditions(check.appliesWhen, options.settings)) {
      return { id: check.id, severity, run: false, skipReason: 'not-applicable' };
    }
    if (check.source === 'network' && !options.networkEnabled) {
      return { id: check.id, severity, run: false, skipReason: 'network-disabled' };
    }
    return { id: check.id, severity, run: true };
  });
}

/** Minimal shape needed to evaluate an outcome (full results and receipt checks both fit). */
export interface CheckOutcomeInput {
  readonly id: string;
  readonly status: CheckStatus;
  readonly severity: CheckSeverity;
  readonly skipReason?: SkipReason | undefined;
}

export interface CheckOutcome {
  /**
   * True when no required check failed, no required check was skipped for a reason other than
   * `not-applicable`, and at least one check passed.
   */
  readonly passed: boolean;
  readonly failedRequired: readonly string[];
  /** Required checks skipped for a blocking reason (anything but `not-applicable`). */
  readonly blockedRequired: readonly string[];
  readonly passedIds: readonly string[];
  readonly skippedIds: readonly string[];
}

/**
 * Pure evaluation of a set of check results (docs/adr/0006):
 * - a `required` check that `failed` blocks;
 * - a `required` check that was `skipped` blocks, UNLESS its `skipReason` is `not-applicable`
 *   (so `network-disabled`, `access-denied`, `unavailable`, `precondition-failed` and a missing
 *   reason all block: the mission was not proven);
 * - at least one check must have passed.
 * `optional` and `informational` checks never block.
 */
export function evaluateChecks(results: readonly CheckOutcomeInput[]): CheckOutcome {
  const required = results.filter((r) => r.severity === 'required');
  const failedRequired = required.filter((r) => r.status === 'failed').map((r) => r.id);
  const blockedRequired = required
    .filter((r) => r.status === 'skipped' && r.skipReason !== 'not-applicable')
    .map((r) => r.id);
  const passedIds = results.filter((r) => r.status === 'passed').map((r) => r.id);
  const skippedIds = results.filter((r) => r.status === 'skipped').map((r) => r.id);
  return {
    passed: failedRequired.length === 0 && blockedRequired.length === 0 && passedIds.length > 0,
    failedRequired,
    blockedRequired,
    passedIds,
    skippedIds,
  };
}

// --- Course runtime module (docs/adr/0007) ---------------------------------------------------

/** What the CLI passes to `createServices`. */
export interface CreateServicesInput {
  /** Effective learner settings (from `--setting` flags plus course defaults). */
  readonly settings: LearnerSettingValues;
  /**
   * Platform options the CLI collected for the course (e.g. `{ profile: 'aws-quest' }`).
   * Their meaning belongs to the course; the SDK does not interpret them.
   */
  readonly options: Readonly<Record<string, string>>;
  readonly signal?: AbortSignal;
}

/**
 * Shape of the module a course points to with `reinoCourse.runtime` (Node only; it may import a
 * platform SDK). Only the CLI loads it, through its course registry; the web never does.
 *
 * - `verifiers`: every executable verifier of the course; their specs must equal the browser-safe
 *   `verifierSpecs` (checked by `reino-validate-content`).
 * - `createServices`: builds the read-only clients that verifiers receive as `ctx.services`.
 * - `describeSubject` (optional): the "verified subject" (e.g. an account id). The CLI hashes it
 *   into the receipt `subjectHash`; courses without such a subject omit it.
 */
export interface CourseRuntimeModule<TServices = unknown> {
  readonly verifiers: readonly Verifier<TServices>[];
  createServices(input: CreateServicesInput): TServices | Promise<TServices>;
  describeSubject?(services: TServices): Promise<string | undefined>;
}
