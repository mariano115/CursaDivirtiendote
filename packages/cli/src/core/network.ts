import {
  matchesNetworkExpectation,
  type CheckDefinition,
  type CheckResult,
  type CheckSeverity,
  type HttpResponse,
  type NetworkExpectation,
} from '@reino/course-sdk';

import { asText, type Messages } from '../i18n/index.js';
import { describeError, isAbortError } from './errors.js';

/** The subset of the WHATWG `fetch` the CLI uses. Injected, so tests never touch the network. */
export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

/** A network check of a verifier spec. */
export type NetworkCheckDefinition = Extract<CheckDefinition, { source: 'network' }>;

/**
 * Key of `CheckResult.details` where a verifier reports the URL of a network check (it is usually
 * only known at run time: e.g. the domain of a distribution). Convention documented in
 * docs/adr/0010 until the SDK offers a typed field.
 */
export const NETWORK_URL_DETAIL = 'url';

/** Maximum response body the CLI reads (enough for `bodyIncludes`; protects memory). */
export const MAX_BODY_BYTES = 1024 * 1024;

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

async function readLimited(response: Response, maxBytes: number): Promise<string> {
  if (response.body === null) return '';
  const reader = (response.body as ReadableStream<Uint8Array>).getReader();
  const decoder = new TextDecoder();
  let text = '';
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const remaining = maxBytes - total;
    total += value.byteLength;
    if (value.byteLength >= remaining) {
      text += decoder.decode(value.subarray(0, remaining), { stream: true });
      await reader.cancel();
      break;
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

/**
 * Anonymous HTTP GET: no credentials, no cookies, no referrer, no cache, no custom headers, and
 * redirects are NOT followed (a 3xx is returned as is). Only http(s) URLs. Header names are
 * lowercased. The body is read up to `MAX_BODY_BYTES`.
 */
export async function anonymousGet(
  fetchFn: FetchLike,
  url: string,
  timeoutMs: number,
): Promise<HttpResponse> {
  if (!isHttpUrl(url)) throw new TypeError(`Only http(s) URLs are allowed: ${url}`);
  const response = await fetchFn(url, {
    method: 'GET',
    redirect: 'manual',
    credentials: 'omit',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(timeoutMs),
  });
  const headers: Record<string, string> = {};
  response.headers.forEach((value, name) => {
    headers[name.toLowerCase()] = value;
  });
  return { status: response.status, headers, body: await readLimited(response, MAX_BODY_BYTES) };
}

/** Spanish (or current locale) description of the unmet expectations of a response. */
export function describeUnmet(
  expectation: NetworkExpectation,
  response: HttpResponse,
  m: Messages,
): string[] {
  const problems: string[] = [];
  if (!expectation.status.includes(response.status))
    problems.push(m.networkStatus(response.status, expectation.status.join(' o ')));
  const headers = new Map(
    Object.entries(response.headers).map(([name, value]) => [name.toLowerCase(), value]),
  );
  for (const header of expectation.headers ?? []) {
    const value = headers.get(header.name.toLowerCase());
    if (value === undefined) problems.push(m.networkHeaderMissing(header.name));
    else if (header.includes !== undefined && !value.includes(header.includes))
      problems.push(m.networkHeaderValue(header.name, header.includes));
  }
  if (expectation.bodyIncludes !== undefined && !response.body.includes(expectation.bodyIncludes))
    problems.push(m.networkBody(expectation.bodyIncludes));
  return problems;
}

function connectionDetail(error: unknown): string {
  const cause =
    typeof error === 'object' && error !== null && 'cause' in error ? error.cause : undefined;
  if (
    typeof cause === 'object' &&
    cause !== null &&
    'code' in cause &&
    typeof cause.code === 'string'
  )
    return cause.code;
  return describeError(error);
}

/**
 * Runs one network check: GET the URL the verifier reported and decide the status with
 * `matchesNetworkExpectation` (the verifier's own status is ignored, so it cannot weaken the
 * expectation).
 */
export async function runNetworkCheck(input: {
  readonly check: NetworkCheckDefinition;
  readonly severity: CheckSeverity;
  readonly url: string | undefined;
  readonly fetch: FetchLike;
  readonly timeoutMs: number;
  readonly locale: string;
  readonly messages: Messages;
}): Promise<CheckResult> {
  const { check, severity, url, locale, messages: m } = input;
  const base = { id: check.id, severity };
  const text = (value: string) => asText(locale, value);
  if (url === undefined)
    return {
      ...base,
      status: 'failed',
      message: text(m.networkNoUrl),
      hint: text(m.networkNoUrlHint),
    };
  if (!isHttpUrl(url))
    return {
      ...base,
      status: 'failed',
      message: text(m.networkBadUrl(url)),
      hint: text(m.networkNoUrlHint),
    };
  let response: HttpResponse;
  try {
    response = await anonymousGet(input.fetch, url, input.timeoutMs);
  } catch (error) {
    const message = isAbortError(error)
      ? m.networkTimeout(url, Math.round(input.timeoutMs / 1000))
      : m.networkConnection(url, connectionDetail(error));
    return {
      ...base,
      status: 'failed',
      message: text(message),
      hint: text(m.networkConnectionHint),
      details: { url },
    };
  }
  const unmet = matchesNetworkExpectation(check.request.expect, response);
  const details = { url, status: response.status };
  if (unmet.length === 0)
    return {
      ...base,
      status: 'passed',
      message: text(m.networkPassed(url, response.status)),
      details,
    };
  const described = describeUnmet(check.request.expect, response, m);
  return {
    ...base,
    status: 'failed',
    message: text(m.networkFailed(url, (described.length > 0 ? described : unmet).join('; '))),
    hint: text(m.networkFailedHint),
    details,
  };
}
