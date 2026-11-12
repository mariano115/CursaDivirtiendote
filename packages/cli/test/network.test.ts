import type { CheckResult, VerifierSpec } from '@reino/course-sdk';
import { describe, expect, it } from 'vitest';

import { messagesFor } from '../src/i18n/index.js';
import {
  anonymousGet,
  describeUnmet,
  isHttpUrl,
  MAX_BODY_BYTES,
  type FetchLike,
} from '../src/core/network.js';
import { ExitCode } from '../src/core/errors.js';
import { FORGE_SITE_URL, forgeCourse, forgeVerifierSpecs } from './fixtures/forge-course.js';
import { run, VERIFY_M02 } from './helpers.js';

interface JsonCheck {
  id: string;
  status: string;
  message: string;
  hint?: string;
  details?: Record<string, unknown>;
}

async function siteCheck(fetchImpl: FetchLike, registry = [forgeCourse()]) {
  const result = await run([...VERIFY_M02, '--json'], { fetch: fetchImpl, registry });
  const json = JSON.parse(result.stdout) as { checks: JsonCheck[]; ok: boolean };
  const site = json.checks.find((c) => c.id === 'forge-site');
  if (site === undefined) throw new Error('no forge-site check');
  return { result, site, json };
}

const m = messagesFor('es');

describe('network checks', () => {
  it('passes when the anonymous GET meets the expectation', async () => {
    const { result, site } = await siteCheck(() =>
      Promise.resolve(
        new Response('bienvenidos a la forja', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        }),
      ),
    );
    expect(site).toMatchObject({ status: 'passed', details: { url: FORGE_SITE_URL, status: 200 } });
    expect(result.code).toBe(ExitCode.Ok);
  });

  it('does a GET only to the declared URL: anonymous, no redirects, no cookies, no headers', async () => {
    const { result } = await siteCheck(() =>
      Promise.resolve(
        new Response('forja', { status: 200, headers: { 'content-type': 'text/html' } }),
      ),
    );
    expect(result.fetched).toHaveLength(1);
    const [call] = result.fetched;
    expect(call?.url).toBe(FORGE_SITE_URL);
    expect(call?.init).toMatchObject({
      method: 'GET',
      redirect: 'manual',
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    });
    expect(call?.init.headers).toBeUndefined();
    expect(call?.init.body).toBeUndefined();
    expect(call?.init.signal).toBeInstanceOf(AbortSignal);
  });

  it('fails with the unmet expectations (status, header, body) in Spanish', async () => {
    const notFound = await siteCheck(() =>
      // A byte body, so that Response does not add a default Content-Type.
      Promise.resolve(new Response(new TextEncoder().encode('nada'), { status: 404 })),
    );
    expect(notFound.site.status).toBe('failed');
    expect(notFound.site.message).toContain('respondió 404 y se esperaba 200');
    expect(notFound.site.message).toContain('falta el encabezado Content-Type');
    expect(notFound.site.message).toContain('el cuerpo no contiene "forja"');
    expect(notFound.site.hint).toContain('sin credenciales');
    expect(notFound.result.code).toBe(ExitCode.NotPassed);

    const wrongType = await siteCheck(() =>
      Promise.resolve(
        new Response('forja', { status: 200, headers: { 'content-type': 'application/json' } }),
      ),
    );
    expect(wrongType.site.message).toContain('no contiene "text/html"');
  });

  it('does not follow redirects: a 301 is evaluated as is', async () => {
    const { site } = await siteCheck(() =>
      Promise.resolve(
        new Response(null, { status: 301, headers: { location: 'https://x.test/' } }),
      ),
    );
    expect(site.status).toBe('failed');
    expect(site.message).toContain('respondió 301');
  });

  it('fails with a clear message on a connection error', async () => {
    const { site } = await siteCheck(() =>
      Promise.reject(
        Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }),
      ),
    );
    expect(site.status).toBe('failed');
    expect(site.message).toContain(`No pude conectar con ${FORGE_SITE_URL} (ECONNREFUSED)`);
    expect(site.hint).toContain('--no-network');
    const plain = await siteCheck(() => Promise.reject(new TypeError('fetch failed')));
    expect(plain.site.message).toContain('TypeError: fetch failed');
  });

  it('fails when the site does not answer in time', async () => {
    const { site } = await siteCheck((_url, init) =>
      Promise.reject(
        Object.assign(new Error('timed out'), {
          name: init.signal?.aborted === false ? 'TimeoutError' : 'AbortError',
        }),
      ),
    );
    expect(site.message).toContain('no respondió en 10 s');
  });

  it('fails when the verifier does not report a URL, or reports a non-http one', async () => {
    const reportUrl = (url: unknown) =>
      forgeCourse({
        run: (ctx) =>
          Promise.resolve(
            ctx.plan
              .filter((p) => p.run)
              .map((p): CheckResult => ({
                id: p.id,
                status: 'passed',
                severity: p.severity,
                message: { es: 'ok' },
                ...(p.id === 'forge-site' && url !== undefined
                  ? { details: { url: url as string } }
                  : {}),
              })),
          ),
      });
    const none = await siteCheck(() => Promise.reject(new Error('never')), [reportUrl(undefined)]);
    expect(none.site.message).toContain('no indicó la URL');
    expect(none.result.fetched).toEqual([]);
    const file = await siteCheck(
      () => Promise.reject(new Error('never')),
      [reportUrl('file:///etc/passwd')],
    );
    expect(file.site.message).toContain('no es http:// ni https://');
    expect(file.result.fetched).toEqual([]);
  });

  it('keeps a network check the verifier reported as skipped (no GET)', async () => {
    const course = forgeCourse({
      run: (ctx) =>
        Promise.resolve(
          ctx.plan
            .filter((p) => p.run)
            .map((p): CheckResult =>
              p.id === 'forge-site'
                ? {
                    id: p.id,
                    status: 'skipped',
                    skipReason: 'precondition-failed',
                    severity: p.severity,
                    message: { es: 'No hay sitio todavía.' },
                  }
                : { id: p.id, status: 'passed', severity: p.severity, message: { es: 'ok' } },
            ),
        ),
    });
    const { site, result } = await siteCheck(() => Promise.reject(new Error('never')), [course]);
    expect(site.status).toBe('skipped');
    expect(result.fetched).toEqual([]);
  });

  it('gives verifiers network access only when they have a network check to run', async () => {
    const seen: { enabled: boolean; error?: string }[] = [];
    const course = forgeCourse({
      run: async (ctx) => {
        const entry: { enabled: boolean; error?: string } = { enabled: ctx.network.enabled };
        try {
          await ctx.network.get('https://other.example.test/', { timeoutMs: 50_000 });
        } catch (error) {
          entry.error = (error as Error).message;
        }
        seen.push(entry);
        return [];
      },
    });
    const fetched = await run([...VERIFY_M02, '--json'], { registry: [course] });
    await run([...VERIFY_M02, '--json', '--no-network'], { registry: [course] });
    await run(['verify', 't0-m03', '--json'], { registry: [course] });
    expect(seen[0]).toEqual({ enabled: true });
    expect(fetched.fetched[0]?.url).toBe('https://other.example.test/');
    expect(seen[1]?.enabled).toBe(false);
    expect(seen[1]?.error).toContain('desactivados');
    expect(seen[2]?.enabled).toBe(false);
  });
});

describe('network helpers', () => {
  it('accepts only http(s) URLs', () => {
    expect(isHttpUrl('https://a.test/')).toBe(true);
    expect(isHttpUrl('http://a.test')).toBe(true);
    expect(isHttpUrl('ftp://a.test')).toBe(false);
    expect(isHttpUrl('not a url')).toBe(false);
  });

  it('refuses non-http URLs before calling fetch', async () => {
    let called = false;
    await expect(
      anonymousGet(
        () => {
          called = true;
          return Promise.resolve(new Response(''));
        },
        'data:text/plain,hi',
        1000,
      ),
    ).rejects.toThrow(/http/);
    expect(called).toBe(false);
  });

  it('lowercases header names and caps the body size', async () => {
    const big = 'x'.repeat(MAX_BODY_BYTES + 10);
    const response = await anonymousGet(
      () => Promise.resolve(new Response(big, { headers: { 'X-Custom': 'A' } })),
      'https://a.test/',
      1000,
    );
    expect(response.headers['x-custom']).toBe('A');
    expect(response.body.length).toBe(MAX_BODY_BYTES);
    const empty = await anonymousGet(
      () => Promise.resolve(new Response(null, { status: 204 })),
      'https://a.test/',
      1000,
    );
    expect(empty.body).toBe('');
  });

  it('describes unmet expectations, and nothing when they hold', () => {
    const expectation = {
      status: [403],
      headers: [{ name: 'Server' }, { name: 'X-Cache', includes: 'Hit' }],
      bodyIncludes: 'AccessDenied',
    };
    expect(
      describeUnmet(
        expectation,
        { status: 403, headers: { server: 'x', 'x-cache': 'Hit from' }, body: 'AccessDenied' },
        m,
      ),
    ).toEqual([]);
    expect(describeUnmet(expectation, { status: 200, headers: {}, body: '' }, m)).toHaveLength(4);
  });

  it('evaluates a status-only expectation', async () => {
    const specs: VerifierSpec[] = forgeVerifierSpecs.map((spec) =>
      spec.id === 'anvil-ready'
        ? {
            ...spec,
            checks: spec.checks.map((c) =>
              c.source === 'network'
                ? { ...c, request: { ...c.request, expect: { status: [204] } } }
                : c,
            ),
          }
        : spec,
    );
    const { site } = await siteCheck(
      () => Promise.resolve(new Response('forja', { status: 200 })),
      [forgeCourse({ specs })],
    );
    expect(site.message).toContain('se esperaba 204');
  });
});
