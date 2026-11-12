import type { CheckSeverity, I18nText, SkipReason } from '@reino/course-sdk';

import type { DoctorReport, DiagnosticStatus } from '../core/doctor.js';
import { redact, type CliError } from '../core/errors.js';
import type { ListReport } from '../core/list.js';
import type { CheckReport, VerifyReport } from '../core/verify.js';
import { pickText, type Messages } from '../i18n/index.js';
import type { Style } from './style.js';

/** How the browser step ended (only when a receipt was issued). */
export type BrowserOutcome = 'opened' | 'no-open' | 'no-gui' | 'json' | 'failed';

export interface RenderContext {
  readonly m: Messages;
  readonly style: Style;
  readonly locale: string;
}

function textOf(ctx: RenderContext, text: I18nText, fallback: string): string {
  return pickText(text, ctx.locale, fallback);
}

function severityLabel(m: Messages, severity: CheckSeverity): string {
  if (severity === 'required') return m.severityRequired;
  if (severity === 'optional') return m.severityOptional;
  return m.severityInformational;
}

export function skipReasonLabel(m: Messages, reason: SkipReason | undefined): string {
  switch (reason) {
    case 'not-applicable':
      return m.skipReasonNotApplicable;
    case 'network-disabled':
      return m.skipReasonNetworkDisabled;
    case 'access-denied':
      return m.skipReasonAccessDenied;
    case 'unavailable':
      return m.skipReasonUnavailable;
    case 'precondition-failed':
      return m.skipReasonPreconditionFailed;
    default:
      return m.skipReasonMissing;
  }
}

// --- errors ----------------------------------------------------------------------------------

export function renderError(ctx: RenderContext, error: CliError): string {
  const { style, m } = ctx;
  const lines = [style.red(style.bold(`✘ ${error.message}`))];
  for (const detail of error.details) lines.push(`  - ${detail}`);
  if (error.hint !== undefined) lines.push(style.yellow(`${m.hintLabel}: ${error.hint}`));
  return `${lines.join('\n')}\n`;
}

export function errorJson(command: string, error: CliError): unknown {
  return {
    command,
    ok: false,
    error: {
      code: error.code,
      message: error.message,
      ...(error.hint !== undefined ? { hint: error.hint } : {}),
      ...(error.details.length > 0 ? { details: error.details } : {}),
    },
  };
}

// --- list ------------------------------------------------------------------------------------

export function renderList(ctx: RenderContext, report: ListReport): string {
  const { style, m } = ctx;
  const { manifest } = report.course;
  const fallback = manifest.locales.default;
  const lines = [
    style.bold(m.listTitle(textOf(ctx, manifest.title, fallback), manifest.id, manifest.version)),
  ];
  for (const level of report.levels) {
    lines.push('', style.cyan(`${level.id} · ${textOf(ctx, level.title, fallback)}`));
    if (level.missions.length === 0) lines.push(style.dim(`  ${m.listNoMissions}`));
    for (const mission of level.missions) {
      const teardown =
        mission.teardownVerifierId !== undefined
          ? style.green(m.listTeardown)
          : style.dim(m.listNoTeardown);
      lines.push(
        `  ${style.bold(mission.id.padEnd(12))} ${textOf(ctx, mission.title, fallback)}  [${teardown}]`,
      );
    }
  }
  lines.push('', style.dim(m.listFooter));
  return `${lines.join('\n')}\n`;
}

export function listJson(ctx: RenderContext, report: ListReport): unknown {
  const { manifest } = report.course;
  const fallback = manifest.locales.default;
  return {
    command: 'list',
    ok: true,
    course: {
      id: manifest.id,
      version: manifest.version,
      title: textOf(ctx, manifest.title, fallback),
    },
    levels: report.levels.map((level) => ({
      id: level.id,
      title: textOf(ctx, level.title, fallback),
      missions: level.missions.map((mission) => ({
        id: mission.id,
        title: textOf(ctx, mission.title, fallback),
        kind: mission.kind,
        verifierId: mission.verifierId,
        teardown: mission.teardownVerifierId !== undefined,
        ...(mission.teardownVerifierId !== undefined
          ? { teardownVerifierId: mission.teardownVerifierId }
          : {}),
      })),
    })),
  };
}

// --- doctor ----------------------------------------------------------------------------------

function diagnosticTag(ctx: RenderContext, status: DiagnosticStatus): string {
  const { style, m } = ctx;
  switch (status) {
    case 'ok':
      return style.green(`✔ ${m.doctorOk}`);
    case 'warn':
      return style.yellow(`! ${m.doctorWarn}`);
    case 'error':
      return style.red(`✘ ${m.doctorError}`);
    default:
      return style.cyan(`i ${m.doctorInfo}`);
  }
}

export function renderDoctor(ctx: RenderContext, report: DoctorReport): string {
  const { style, m } = ctx;
  const lines = [style.bold(m.doctorTitle), ''];
  for (const diagnostic of report.diagnostics) {
    lines.push(`${diagnosticTag(ctx, diagnostic.status)}  ${diagnostic.message}`);
    for (const detail of diagnostic.details ?? []) lines.push(`      ${detail}`);
    if (diagnostic.hint !== undefined)
      lines.push(style.yellow(`      ${m.hintLabel}: ${diagnostic.hint}`));
  }
  const errors = report.diagnostics.filter((d) => d.status === 'error').length;
  const warnings = report.diagnostics.filter((d) => d.status === 'warn').length;
  lines.push(
    '',
    errors > 0
      ? style.red(style.bold(m.doctorSummaryError(errors)))
      : warnings > 0
        ? style.yellow(m.doctorSummaryWarn(warnings))
        : style.green(style.bold(m.doctorSummaryOk)),
  );
  return `${lines.join('\n')}\n`;
}

export function doctorJson(report: DoctorReport): unknown {
  return {
    command: 'doctor',
    ok: report.ok,
    diagnostics: report.diagnostics.map((d) => ({
      id: d.id,
      status: d.status,
      message: d.message,
      ...(d.hint !== undefined ? { hint: d.hint } : {}),
      ...(d.details !== undefined && d.details.length > 0 ? { details: d.details } : {}),
    })),
    ...(report.subject !== undefined
      ? { subject: { masked: report.subject.masked, hashPrefix: report.subject.hashPrefix } }
      : {}),
  };
}

// --- verify ----------------------------------------------------------------------------------

function statusTag(ctx: RenderContext, check: CheckReport): string {
  const { style, m } = ctx;
  if (check.status === 'passed') return style.green(`✔ ${m.statusPassed}`);
  if (check.status === 'failed') return style.red(`✘ ${m.statusFailed}`);
  return style.yellow(`○ ${m.statusSkipped} (${skipReasonLabel(m, check.skipReason)})`);
}

function settingsText(settings: Readonly<Record<string, string>>, none: string): string {
  const entries = Object.entries(settings);
  return entries.length === 0 ? none : entries.map(([key, value]) => `${key}=${value}`).join(', ');
}

function browserLine(m: Messages, outcome: BrowserOutcome): string | undefined {
  switch (outcome) {
    case 'opened':
      return m.browserOpened;
    case 'no-open':
      return m.browserSkippedNoOpen;
    case 'no-gui':
      return m.browserSkippedNoGui;
    case 'failed':
      return m.browserFailed;
    default:
      return undefined;
  }
}

export function renderVerify(
  ctx: RenderContext,
  report: VerifyReport,
  claimUrl: string | undefined,
  browser: BrowserOutcome | undefined,
): string {
  const { style, m } = ctx;
  const { manifest } = report.course;
  const fallback = manifest.locales.default;
  const safe = (text: string) => redact(text, report.secrets);
  const missionTitle = textOf(ctx, report.missionTitle, fallback);
  const lines = [
    style.bold(
      report.kind === 'teardown'
        ? m.teardownTitle(missionTitle, report.missionId)
        : m.verifyTitle(missionTitle, report.missionId),
    ),
    style.dim(m.courseLine(textOf(ctx, manifest.title, fallback), manifest.id, manifest.version)),
    style.dim(m.settingsLine(settingsText(report.settings, m.none))),
    '',
  ];
  for (const check of report.checks) {
    lines.push(
      `${statusTag(ctx, check)}  ${style.bold(textOf(ctx, check.title, fallback))} ${style.dim(`(${check.id}, ${severityLabel(m, check.severity)})`)}`,
    );
    lines.push(`    ${safe(textOf(ctx, check.message, fallback))}`);
    if (check.hint !== undefined && check.status !== 'passed')
      lines.push(style.yellow(`    ${m.hintLabel}: ${safe(textOf(ctx, check.hint, fallback))}`));
  }
  const count = (status: CheckReport['status']) =>
    report.checks.filter((check) => check.status === status).length;
  lines.push('', m.summary(count('passed'), count('failed'), count('skipped')));
  for (const warning of report.warnings) lines.push(style.yellow(`! ${safe(warning)}`));

  const { outcome } = report;
  if (!outcome.passed) {
    lines.push(style.red(style.bold(m.resultFailed)));
    const blocking = [...outcome.failedRequired, ...outcome.blockedRequired];
    if (blocking.length > 0) lines.push(m.blockingChecks(blocking.join(', ')));
    else if (outcome.passedIds.length === 0) lines.push(m.nothingPassed);
    lines.push(style.dim(m.noReceipt));
    return `${lines.join('\n')}\n`;
  }
  lines.push(
    style.green(style.bold(report.kind === 'teardown' ? m.resultTeardownPassed : m.resultPassed)),
  );
  if (report.receipt !== undefined && claimUrl !== undefined) {
    lines.push(
      '',
      m.receiptLabel,
      report.receipt.encoded,
      '',
      m.claimUrlLabel,
      style.cyan(claimUrl),
    );
    const line = browser !== undefined ? browserLine(m, browser) : undefined;
    if (line !== undefined) lines.push(style.dim(line));
  }
  return `${lines.join('\n')}\n`;
}

/** Stable JSON of a verification. Never contains the verified subject in clear. */
export function verifyJson(
  ctx: RenderContext,
  report: VerifyReport,
  claimUrl: string | undefined,
): unknown {
  const { manifest } = report.course;
  const fallback = manifest.locales.default;
  const safe = (text: string) => redact(text, report.secrets);
  return {
    command: 'verify',
    ok: report.outcome.passed,
    course: { id: manifest.id, version: manifest.version },
    missionId: report.missionId,
    kind: report.kind,
    verifierId: report.verifierId,
    settings: report.settings,
    network: report.networkEnabled,
    checks: report.checks.map((check) => ({
      id: check.id,
      source: check.source,
      status: check.status,
      severity: check.severity,
      ...(check.skipReason !== undefined ? { skipReason: check.skipReason } : {}),
      title: textOf(ctx, check.title, fallback),
      message: safe(textOf(ctx, check.message, fallback)),
      ...(check.hint !== undefined ? { hint: safe(textOf(ctx, check.hint, fallback)) } : {}),
      ...(check.details !== undefined
        ? {
            details: Object.fromEntries(
              Object.entries(check.details).map(([key, value]) => [
                key,
                typeof value === 'string' ? safe(value) : value,
              ]),
            ),
          }
        : {}),
    })),
    outcome: {
      passed: report.outcome.passed,
      failedRequired: report.outcome.failedRequired,
      blockedRequired: report.outcome.blockedRequired,
    },
    warnings: report.warnings.map(safe),
    ...(report.receipt !== undefined && claimUrl !== undefined
      ? { receipt: report.receipt.encoded, claimUrl }
      : {}),
  };
}
