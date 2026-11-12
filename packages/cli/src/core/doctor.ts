import {
  CourseManifestSchema,
  hashSubject,
  validateCourseRuntime,
  VerifierSpecSchema,
} from '@reino/course-sdk';

import type { Messages } from '../i18n/index.js';
import { MIN_NODE_MAJOR } from '../version.js';
import { platformOptions, type PlatformOptions } from './args.js';
import {
  effectiveSettings,
  resolveCourse,
  settingFlagExample,
  verifierSafetyProblems,
} from './course.js';
import { DEFAULT_TIMEOUTS, type CliDeps } from './deps.js';
import { CliError, describeError, maskIdentifier } from './errors.js';
import { withTimeout } from './timeout.js';

export type DiagnosticStatus = 'ok' | 'warn' | 'error' | 'info';

export interface Diagnostic {
  /** Stable id, e.g. `node-version`, `services`, `verifier:<id>`. */
  readonly id: string;
  readonly status: DiagnosticStatus;
  readonly message: string;
  readonly hint?: string;
  readonly details?: readonly string[];
}

export interface DoctorReport {
  readonly ok: boolean;
  readonly diagnostics: readonly Diagnostic[];
  /** Masked subject and the prefix of its hash (never the subject in clear). */
  readonly subject?: { readonly masked: string; readonly hashPrefix: string };
}

export interface DoctorRequest extends PlatformOptions {
  readonly course: string | undefined;
}

function nodeMajor(version: string): number {
  return Number.parseInt(version.replace(/^v/, '').split('.')[0] ?? '0', 10);
}

/**
 * `aws-quest doctor`: Node version, course integrity, settings, services, verified subject and
 * read-only verifiers. Never throws for a problem it can report; course resolution errors
 * (no course, unknown course) are thrown as `CliError`.
 */
export async function runDoctor(
  request: DoctorRequest,
  deps: CliDeps,
  m: Messages,
): Promise<DoctorReport> {
  const timeouts = { ...DEFAULT_TIMEOUTS, ...deps.timeouts };
  const diagnostics: Diagnostic[] = [];
  const add = (diagnostic: Diagnostic) => diagnostics.push(diagnostic);

  const version = deps.nodeVersion.replace(/^v/, '');
  add(
    nodeMajor(version) >= MIN_NODE_MAJOR
      ? { id: 'node-version', status: 'ok', message: m.doctorNode(version) }
      : {
          id: 'node-version',
          status: 'error',
          message: m.doctorNodeOld(version, MIN_NODE_MAJOR),
          hint: m.doctorNodeOldHint,
        },
  );

  const course = resolveCourse(deps.registry, request.course, m);
  const { manifest } = course;
  const integrity: string[] = [];
  const parsed = CourseManifestSchema.safeParse(manifest);
  if (!parsed.success)
    integrity.push(
      `manifest: ${parsed.error.issues[0]?.path.join('.') ?? ''} ${parsed.error.issues[0]?.message ?? ''}`.trim(),
    );
  course.verifierSpecs.forEach((spec, index) => {
    const result = VerifierSpecSchema.safeParse(spec);
    if (!result.success)
      integrity.push(`verifierSpecs[${index}]: ${result.error.issues[0]?.message ?? 'invalid'}`);
  });
  for (const issue of validateCourseRuntime(course.runtime, course.verifierSpecs))
    integrity.push(`${issue.path}: ${issue.message}`);
  add(
    integrity.length === 0
      ? {
          id: 'course',
          status: 'ok',
          message: m.doctorCourse(
            manifest.title[manifest.locales.default] ?? manifest.id,
            manifest.id,
            manifest.version,
          ),
        }
      : {
          id: 'course',
          status: 'error',
          message: m.doctorCourseInvalid(integrity[0] ?? ''),
          hint: m.courseBrokenHint,
          details: integrity,
        },
  );

  let settings: Record<string, string> | undefined;
  try {
    settings = effectiveSettings(course, request.settings, m);
  } catch (error) {
    if (!(error instanceof CliError)) throw error;
    add({
      id: 'settings',
      status: 'error',
      message: error.message,
      ...(error.hint !== undefined ? { hint: error.hint } : {}),
      details: error.details,
    });
  }
  if (settings !== undefined) {
    const values = settings;
    const definitions = manifest.settings ?? [];
    const missing = definitions.filter((d) => values[d.key] === undefined);
    const shown = Object.entries(values)
      .map(([key, value]) => `${key}=${value}`)
      .join(', ');
    add({ id: 'settings', status: 'ok', message: m.doctorSettingsOk(shown || m.none) });
    if (missing.length > 0)
      add({
        id: 'settings-missing',
        status: 'warn',
        message: m.doctorSettingsMissing(missing.map((d) => d.key).join(', ')),
        hint: m.doctorSettingsMissingHint,
        details: missing.map((d) => settingFlagExample(d, d.key, m)),
      });
  }

  let subject: DoctorReport['subject'];
  const effective = settings;
  const services =
    effective === undefined
      ? undefined
      : await withTimeout(
          (signal) =>
            course.runtime.createServices({
              settings: effective,
              options: platformOptions(request),
              signal,
            }),
          timeouts.services,
        );
  if (services === undefined) {
    add({ id: 'services', status: 'info', message: m.doctorServicesSkipped });
  } else if (!services.ok) {
    add({
      id: 'services',
      status: 'error',
      message: services.timedOut
        ? m.servicesTimedOut(Math.round(timeouts.services / 1000))
        : m.servicesFailed(describeError(services.error)),
      hint: m.servicesFailedHint,
    });
  } else {
    add({ id: 'services', status: 'ok', message: m.doctorServicesOk });
  }

  const { runtime } = course;
  if (runtime.describeSubject === undefined)
    add({ id: 'subject', status: 'info', message: m.doctorNoSubject });
  else if (!services?.ok) add({ id: 'subject', status: 'info', message: m.doctorSubjectSkipped });
  else {
    const built = services.value;
    const described = await withTimeout(() => runtime.describeSubject?.(built), timeouts.subject);
    const value = described.ok ? described.value?.trim() : undefined;
    if (!described.ok)
      add({
        id: 'subject',
        status: 'error',
        message: m.doctorSubjectFailed(describeError(described.error)),
        hint: m.servicesFailedHint,
      });
    else if (value === undefined || value === '')
      add({ id: 'subject', status: 'info', message: m.doctorNoSubject });
    else {
      subject = {
        masked: maskIdentifier(value),
        hashPrefix: (await hashSubject(value)).slice(0, 12),
      };
      add({
        id: 'subject',
        status: 'ok',
        message: m.doctorSubject(subject.masked, subject.hashPrefix),
      });
    }
  }

  for (const verifier of course.runtime.verifiers) {
    const spec = course.verifierSpecs.find((candidate) => candidate.id === verifier.id);
    const problems =
      spec === undefined
        ? [m.verifierMissingSpec(verifier.id)]
        : verifierSafetyProblems(course, spec, verifier, m);
    add(
      problems.length === 0
        ? {
            id: `verifier:${verifier.id}`,
            status: 'ok',
            message: m.doctorVerifierOk(verifier.id, verifier.requiredPermissions.length),
          }
        : {
            id: `verifier:${verifier.id}`,
            status: 'error',
            message: m.doctorVerifierBad(verifier.id, problems.join(' ')),
            hint: m.refusedVerifierHint,
          },
    );
  }

  return {
    ok: diagnostics.every((d) => d.status !== 'error'),
    diagnostics,
    ...(subject !== undefined ? { subject } : {}),
  };
}
