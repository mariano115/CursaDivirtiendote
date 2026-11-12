import { parseArgs } from 'node:util';

import type { Messages } from '../i18n/index.js';
import { CliError } from './errors.js';
import { isHttpUrl } from './network.js';

export const COMMANDS = ['list', 'doctor', 'verify'] as const;
export type CommandName = (typeof COMMANDS)[number];

export const DEFAULT_WEB_URL = 'http://localhost:3000';

/** Options of `node:util` parseArgs for every command (each command accepts a subset). */
const OPTIONS = {
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
  course: { type: 'string' },
  setting: { type: 'string', multiple: true },
  profile: { type: 'string' },
  region: { type: 'string' },
  'web-url': { type: 'string' },
  'no-open': { type: 'boolean' },
  'no-network': { type: 'boolean' },
  json: { type: 'boolean' },
  teardown: { type: 'boolean' },
} as const;

type OptionName = keyof typeof OPTIONS;

const ALLOWED: Readonly<Record<CommandName, readonly OptionName[]>> = {
  list: ['help', 'course', 'json'],
  doctor: ['help', 'course', 'setting', 'profile', 'region', 'json'],
  verify: [
    'help',
    'course',
    'setting',
    'profile',
    'region',
    'web-url',
    'no-open',
    'no-network',
    'json',
    'teardown',
  ],
};

export interface CommonOptions {
  readonly course: string | undefined;
  readonly json: boolean;
}

export interface PlatformOptions {
  readonly settings: readonly string[];
  readonly profile: string | undefined;
  readonly region: string | undefined;
}

export type ParsedCommand =
  | { readonly kind: 'help'; readonly command?: CommandName }
  | { readonly kind: 'version' }
  | ({ readonly kind: 'list' } & CommonOptions)
  | ({ readonly kind: 'doctor' } & CommonOptions & PlatformOptions)
  | ({
      readonly kind: 'verify';
      readonly missionId: string;
      readonly teardown: boolean;
      readonly webUrl: string;
      readonly open: boolean;
      readonly network: boolean;
    } & CommonOptions &
      PlatformOptions);

function isCommand(value: string | undefined): value is CommandName {
  return (COMMANDS as readonly string[]).includes(value ?? '');
}

function quotedOption(message: string): string {
  return /'(-[^'\s]*)/.exec(message)?.[1] ?? message;
}

/** Whether the raw arguments ask for JSON output (used to format errors of parsing itself). */
export function wantsJson(argv: readonly string[]): boolean {
  return argv.includes('--json');
}

/** Parses the command line. Throws `CliError('usage')` with a translated message. */
export function parseCommandLine(argv: readonly string[], m: Messages): ParsedCommand {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...argv],
      options: OPTIONS,
      allowPositionals: true,
      strict: true,
    });
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
    const message = error instanceof Error ? error.message : String(error);
    const text =
      code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION'
        ? m.unknownOption(quotedOption(message))
        : code === 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE'
          ? m.optionNeedsValue(quotedOption(message))
          : m.invalidArguments(message);
    throw new CliError('usage', text, { hint: m.unknownCommandHint });
  }
  const { values, positionals } = parsed;
  const [first, ...rest] = positionals;

  if (first === 'help') {
    const target = rest[0];
    return isCommand(target) ? { kind: 'help', command: target } : { kind: 'help' };
  }
  if (first === undefined) {
    if (values.version === true) return { kind: 'version' };
    return { kind: 'help' };
  }
  if (!isCommand(first))
    throw new CliError('usage', m.unknownCommand(first), { hint: m.unknownCommandHint });
  if (values.help === true) return { kind: 'help', command: first };

  for (const name of Object.keys(values) as OptionName[])
    if (!ALLOWED[first].includes(name))
      throw new CliError('usage', m.optionNotForCommand(name, first), {
        hint: m.seeCommandHelp(first),
      });

  const common: CommonOptions = { course: values.course, json: values.json === true };
  const platform: PlatformOptions = {
    settings: values.setting ?? [],
    profile: values.profile,
    region: values.region,
  };
  const expectPositionals = first === 'verify' ? 1 : 0;
  if (rest.length > expectPositionals)
    throw new CliError('usage', m.tooManyArguments(rest.slice(expectPositionals).join(' ')), {
      hint: m.seeCommandHelp(first),
    });

  if (first === 'list') return { kind: 'list', ...common };
  if (first === 'doctor') return { kind: 'doctor', ...common, ...platform };

  const missionId = rest[0];
  if (missionId === undefined)
    throw new CliError('usage', m.missingMissionId, { hint: m.missingMissionIdHint });
  const webUrl = values['web-url'] ?? DEFAULT_WEB_URL;
  if (!isHttpUrl(webUrl)) throw new CliError('usage', m.invalidWebUrl(webUrl));
  return {
    kind: 'verify',
    ...common,
    ...platform,
    missionId,
    teardown: values.teardown === true,
    webUrl,
    open: values['no-open'] !== true,
    network: values['no-network'] !== true,
  };
}

/** `--profile`/`--region` as the platform options passed to the course's `createServices`. */
export function platformOptions(options: PlatformOptions): Record<string, string> {
  const result: Record<string, string> = {};
  if (options.profile !== undefined) result.profile = options.profile;
  if (options.region !== undefined) result.region = options.region;
  return result;
}
