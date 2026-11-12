/**
 * Exit codes of aws-quest (documented in the README and in docs/adr/0010).
 */
export const ExitCode = {
  /** Command succeeded (verification passed, doctor found no error, list printed). */
  Ok: 0,
  /** The verification did not pass, or doctor found at least one error. */
  NotPassed: 1,
  /** Usage error: arguments, unknown course or mission, mission not verifiable, settings. */
  Usage: 2,
  /** Could not run: broken course, the course could not build its services, internal error. */
  Failure: 3,
  /** Refused: the verifier is not provably read-only. */
  Refused: 4,
} as const;
export type ExitCode = (typeof ExitCode)[keyof typeof ExitCode];

/** Stable error codes of the `--json` output. */
export type CliErrorCode =
  | 'usage'
  | 'no-courses'
  | 'course-required'
  | 'unknown-course'
  | 'unknown-mission'
  | 'mission-not-verifiable'
  | 'mission-without-teardown'
  | 'invalid-settings'
  | 'missing-settings'
  | 'course-broken'
  | 'verifier-refused'
  | 'services-failed'
  | 'internal';

const EXIT_BY_CODE: Readonly<Record<CliErrorCode, ExitCode>> = {
  usage: ExitCode.Usage,
  'no-courses': ExitCode.Usage,
  'course-required': ExitCode.Usage,
  'unknown-course': ExitCode.Usage,
  'unknown-mission': ExitCode.Usage,
  'mission-not-verifiable': ExitCode.Usage,
  'mission-without-teardown': ExitCode.Usage,
  'invalid-settings': ExitCode.Usage,
  'missing-settings': ExitCode.Usage,
  'course-broken': ExitCode.Failure,
  'verifier-refused': ExitCode.Refused,
  'services-failed': ExitCode.Failure,
  internal: ExitCode.Failure,
};

/** An error the CLI explains to the learner (message and hint already translated). */
export class CliError extends Error {
  readonly code: CliErrorCode;
  readonly hint: string | undefined;
  /** Extra lines (e.g. one per invalid setting). */
  readonly details: readonly string[];

  constructor(
    code: CliErrorCode,
    message: string,
    options: { hint?: string | undefined; details?: readonly string[] } = {},
  ) {
    super(message);
    this.name = 'CliError';
    this.code = code;
    this.hint = options.hint;
    this.details = options.details ?? [];
  }

  get exitCode(): ExitCode {
    return EXIT_BY_CODE[this.code];
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

const ACCESS_DENIED_NAMES =
  /^(?:AccessDenied(?:Exception)?|UnauthorizedOperation|Unauthorized(?:Access|Exception)?|Forbidden(?:Exception)?|AuthorizationError|NotAuthorized|EACCES|EPERM)$/i;

/**
 * Whether an error thrown by a verifier means "the platform denied a read". Course-agnostic
 * heuristic (docs/adr/0010): the error `name`/`code` is one of the usual access-denied names, or
 * it carries an HTTP status 403 (`status`, `statusCode` or `$metadata.httpStatusCode`).
 */
export function isAccessDenied(error: unknown): boolean {
  if (!isRecord(error)) return false;
  const names = [error.name, error.code, error.Code].filter(
    (value): value is string => typeof value === 'string',
  );
  if (names.some((name) => ACCESS_DENIED_NAMES.test(name))) return true;
  const metadata = isRecord(error.$metadata) ? error.$metadata.httpStatusCode : undefined;
  return [error.status, error.statusCode, metadata].includes(403);
}

/** Whether an error is an abort or timeout (DOM `AbortError` / `TimeoutError`). */
export function isAbortError(error: unknown): boolean {
  return isRecord(error) && (error.name === 'AbortError' || error.name === 'TimeoutError');
}

/** Masks an identifier, leaving at most its last 4 characters visible: `••••••••9012`. */
export function maskIdentifier(value: string): string {
  const visible = value.length >= 8 ? 4 : 0;
  return '•'.repeat(value.length - visible) + value.slice(value.length - visible);
}

const LONG_NUMBER = /\d{10,}/g;

/**
 * Hides sensitive identifiers in a text: every occurrence of the given secrets (e.g. the
 * verified subject) and every run of 10 or more digits (account ids inside ARNs or messages).
 */
export function redact(text: string, secrets: readonly string[] = []): string {
  let out = text;
  for (const secret of secrets)
    if (secret.trim().length > 0) out = out.split(secret).join(maskIdentifier(secret));
  return out.replace(LONG_NUMBER, (digits) => maskIdentifier(digits));
}

const MAX_ERROR_TEXT = 300;

/**
 * Short, redacted, single-line description of an unknown error for the learner: `Name: message`.
 * Never includes stack traces.
 */
export function describeError(error: unknown, secrets: readonly string[] = []): string {
  let text: string;
  if (error instanceof Error || (isRecord(error) && typeof error.message === 'string')) {
    const name = typeof error.name === 'string' && error.name !== 'Error' ? error.name : '';
    const message = typeof error.message === 'string' ? error.message : '';
    text = name !== '' && message !== '' ? `${name}: ${message}` : name || message;
  } else if (typeof error === 'string') text = error;
  else text = String(error);
  const firstLine = (text.split('\n')[0] ?? '').trim() || 'error';
  const short =
    firstLine.length > MAX_ERROR_TEXT ? `${firstLine.slice(0, MAX_ERROR_TEXT)}…` : firstLine;
  return redact(short, secrets);
}
