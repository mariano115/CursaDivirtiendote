import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  CliError,
  describeError,
  ExitCode,
  isAbortError,
  isAccessDenied,
  maskIdentifier,
  redact,
} from '../src/core/errors.js';
import { withTimeout } from '../src/core/timeout.js';
import { courseRegistry } from '../src/courses/registry.js';
import { asText, messagesFor, pickText, resolveLocale } from '../src/i18n/index.js';
import { createStyle, shouldUseColor } from '../src/output/style.js';
import { CLI_VERSION } from '../src/version.js';

describe('access-denied heuristic', () => {
  it.each([
    [{ name: 'AccessDenied' }, true],
    [{ name: 'AccessDeniedException' }, true],
    [{ code: 'UnauthorizedOperation' }, true],
    [{ Code: 'Forbidden' }, true],
    [{ code: 'EACCES' }, true],
    [{ name: 'Whatever', $metadata: { httpStatusCode: 403 } }, true],
    [{ name: 'Whatever', statusCode: 403 }, true],
    [{ name: 'Whatever', status: 403 }, true],
    [{ name: 'Throttling', $metadata: { httpStatusCode: 400 } }, false],
    [{ name: 'NoSuchEntity', $metadata: { httpStatusCode: 404 } }, false],
    [new Error('denied'), false],
    ['AccessDenied', false],
    [null, false],
  ])('%j → %s', (error, expected) => {
    expect(isAccessDenied(error)).toBe(expected);
  });
});

describe('redaction and masking', () => {
  it('masks identifiers leaving the last 4 characters (or nothing when short)', () => {
    expect(maskIdentifier('123456789012')).toBe('••••••••9012');
    expect(maskIdentifier('abc')).toBe('•••');
  });

  it('hides secrets and long numbers', () => {
    expect(redact('arn:x::123456789012:user/a', [])).toBe('arn:x::••••••••9012:user/a');
    expect(redact('hola smith-a, smith-a', ['smith-a'])).toBe('hola •••••••, •••••••');
    expect(redact('12 alarmas', ['  '])).toBe('12 alarmas');
  });

  it('describes errors in one short, redacted line', () => {
    expect(describeError(new TypeError('bad\nstack'))).toBe('TypeError: bad');
    expect(describeError(new Error('plain'))).toBe('plain');
    expect(describeError({ name: 'X', message: '' })).toBe('X');
    expect(describeError('text 1234567890')).toBe('text ••••••7890');
    expect(describeError(42)).toBe('42');
    expect(describeError(new Error(''))).toBe('error');
    expect(describeError(new Error('x'.repeat(400))).length).toBeLessThan(310);
  });

  it('detects aborts', () => {
    expect(isAbortError(new DOMException('x', 'AbortError'))).toBe(true);
    expect(isAbortError(new DOMException('x', 'TimeoutError'))).toBe(true);
    expect(isAbortError(new Error('x'))).toBe(false);
  });

  it('maps error codes to exit codes', () => {
    expect(new CliError('usage', 'x').exitCode).toBe(ExitCode.Usage);
    expect(new CliError('verifier-refused', 'x').exitCode).toBe(ExitCode.Refused);
    expect(new CliError('services-failed', 'x').exitCode).toBe(ExitCode.Failure);
  });
});

describe('withTimeout', () => {
  it('resolves, rejects and times out', async () => {
    await expect(withTimeout(() => 1, 100)).resolves.toEqual({ ok: true, value: 1 });
    const failed = await withTimeout(() => Promise.reject(new Error('x')), 100);
    expect(failed).toMatchObject({ ok: false, timedOut: false });
    const slow = await withTimeout(() => new Promise(() => undefined), 5);
    expect(slow).toMatchObject({ ok: false, timedOut: true });
  });
});

describe('i18n', () => {
  it('resolves locales to a supported one', () => {
    expect(resolveLocale(undefined)).toBe('es');
    expect(resolveLocale('es')).toBe('es');
    expect(resolveLocale('es-AR')).toBe('es');
    expect(resolveLocale('fr')).toBe('es');
    expect(messagesFor('fr').statusPassed).toBe('APROBADO');
  });

  it('picks course texts with fallbacks', () => {
    expect(pickText({ es: 'hola', en: 'hi' }, 'en', 'es')).toBe('hi');
    expect(pickText({ es: 'hola' }, 'en', 'es')).toBe('hola');
    expect(pickText({ 'zh-Hant': '你好' }, 'en', 'es')).toBe('你好');
    expect(pickText({}, 'en', 'es')).toBe('');
    expect(asText('es', 'x')).toEqual({ es: 'x' });
  });
});

describe('style', () => {
  it('enables colors only on a terminal without NO_COLOR or TERM=dumb', () => {
    expect(shouldUseColor(true, {})).toBe(true);
    expect(shouldUseColor(undefined, {})).toBe(false);
    expect(shouldUseColor(true, { NO_COLOR: '1' })).toBe(false);
    expect(shouldUseColor(true, { TERM: 'dumb' })).toBe(false);
    expect(createStyle(false).red('x')).toBe('x');
    expect(createStyle(true).dim('x')).not.toBe('x');
  });
});

describe('package', () => {
  it('keeps CLI_VERSION in sync with package.json', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
      version: string;
    };
    expect(CLI_VERSION).toBe(pkg.version);
  });

  it('ships an empty course registry until a course package exists', () => {
    expect(courseRegistry).toEqual([]);
  });
});
