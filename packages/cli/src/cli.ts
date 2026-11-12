import { parseCommandLine, wantsJson, type ParsedCommand } from './core/args.js';
import type { CliDeps } from './core/deps.js';
import { runDoctor } from './core/doctor.js';
import { CliError, describeError, ExitCode } from './core/errors.js';
import { runList } from './core/list.js';
import { runVerify } from './core/verify.js';
import { messagesFor, resolveLocale, type Messages } from './i18n/index.js';
import {
  doctorJson,
  errorJson,
  listJson,
  renderDoctor,
  renderError,
  renderList,
  renderVerify,
  verifyJson,
  type BrowserOutcome,
  type RenderContext,
} from './output/render.js';
import { createStyle, shouldUseColor } from './output/style.js';
import { CLI_VERSION } from './version.js';

/** `<web-url>/claim#r=<receipt>`; the receipt travels in the fragment, never sent to a server. */
export function claimUrl(webUrl: string, receipt: string): string {
  const base = new URL(webUrl);
  base.hash = '';
  base.search = '';
  const path = base.pathname.endsWith('/') ? base.pathname : `${base.pathname}/`;
  base.pathname = `${path}claim`;
  return `${base.toString()}#r=${receipt}`;
}

function helpText(m: Messages, command: ParsedCommand & { kind: 'help' }): string {
  switch (command.command) {
    case 'list':
      return m.helpList;
    case 'doctor':
      return m.helpDoctor;
    case 'verify':
      return m.helpVerify;
    default:
      return m.helpMain(CLI_VERSION);
  }
}

/**
 * The whole CLI as a function: parses `argv`, runs the command against the injected registry and
 * side effects, writes to the injected streams and returns the exit code. Never throws.
 */
export async function runCli(argv: readonly string[], deps: CliDeps): Promise<number> {
  const locale = resolveLocale(deps.locale);
  const m = messagesFor(locale);
  const json = wantsJson(argv);
  const textCtx: RenderContext = {
    m,
    locale,
    style: createStyle(!json && shouldUseColor(deps.stdout.isTTY, deps.env)),
  };
  const errorCtx: RenderContext = {
    m,
    locale,
    style: createStyle(!json && shouldUseColor(deps.stderr.isTTY, deps.env)),
  };
  const printJson = (value: unknown) => {
    deps.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
  };

  let commandName = 'aws-quest';
  try {
    const command = parseCommandLine(argv, m);
    commandName = command.kind;
    switch (command.kind) {
      case 'help':
        deps.stdout.write(`${helpText(m, command)}\n`);
        return ExitCode.Ok;
      case 'version':
        deps.stdout.write(`${CLI_VERSION}\n`);
        return ExitCode.Ok;
      case 'list': {
        const report = runList(deps.registry, command.course, m);
        if (command.json) printJson(listJson(textCtx, report));
        else deps.stdout.write(renderList(textCtx, report));
        return ExitCode.Ok;
      }
      case 'doctor': {
        const report = await runDoctor(command, deps, m);
        if (command.json) printJson(doctorJson(report));
        else deps.stdout.write(renderDoctor(textCtx, report));
        return report.ok ? ExitCode.Ok : ExitCode.NotPassed;
      }
      case 'verify': {
        const report = await runVerify(command, deps, locale, m);
        const url =
          report.receipt !== undefined
            ? claimUrl(command.webUrl, report.receipt.encoded)
            : undefined;
        let browser: BrowserOutcome | undefined;
        if (url !== undefined) {
          if (command.json) browser = 'json';
          else if (!command.open) browser = 'no-open';
          else if (!deps.canOpenBrowser()) browser = 'no-gui';
          else
            browser = await deps.openUrl(url).then(
              (): BrowserOutcome => 'opened',
              (): BrowserOutcome => 'failed',
            );
        }
        if (command.json) printJson(verifyJson(textCtx, report, url));
        else deps.stdout.write(renderVerify(textCtx, report, url, browser));
        return report.outcome.passed ? ExitCode.Ok : ExitCode.NotPassed;
      }
    }
  } catch (caught) {
    const error =
      caught instanceof CliError
        ? caught
        : new CliError('internal', m.internalError(describeError(caught)), {
            hint: m.internalErrorHint,
          });
    if (json) printJson(errorJson(commandName, error));
    else deps.stderr.write(renderError(errorCtx, error));
    return error.exitCode;
  }
}
