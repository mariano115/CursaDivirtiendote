import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import {
  base64UrlToBytes,
  bytesToBase64Url,
  createReceiptNonce,
  decodeReceipt,
  encodeReceipt,
  hashSubject,
  receiptOutcome,
  RECEIPT_VERSION,
  type VerificationReceipt,
} from '../src/index.js';

const receipt: VerificationReceipt = {
  v: 2,
  courseId: 'aws',
  courseVersion: '0.1.0',
  missionId: 'n1-boss',
  kind: 'verify',
  settings: { 'account-kind': 'A', region: 'us-east-2' },
  checks: [
    { id: 'bucket-private-bpa', status: 'passed', severity: 'required' },
    { id: 'site-served', status: 'passed', severity: 'required' },
    { id: 'root-mfa', status: 'skipped', severity: 'required', skipReason: 'not-applicable' },
  ],
  issuedAt: '2026-11-10T12:00:00.000Z',
  cliVersion: '0.1.0',
  subjectHash: 'a'.repeat(64),
  nonce: 'abcdefghijklmnop_-12',
};

function encodeRaw(value: unknown): string {
  return bytesToBase64Url(new TextEncoder().encode(JSON.stringify(value)));
}

describe('verification receipt (format v2)', () => {
  it('is version 2', () => {
    expect(RECEIPT_VERSION).toBe(2);
  });

  it('round-trips through encode/decode', () => {
    const encoded = encodeReceipt(receipt);
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeReceipt(encoded)).toEqual({ ok: true, receipt });
  });

  it('is URL-safe and fits a fragment', () => {
    const encoded = encodeReceipt(receipt);
    expect(encodeURIComponent(encoded)).toBe(encoded);
  });

  it('accepts a receipt without subjectHash (a course without a verified subject)', () => {
    const { subjectHash: _omitted, ...withoutSubject } = receipt;
    expect(decodeReceipt(encodeRaw(withoutSubject)).ok).toBe(true);
  });

  it('carries the settings and the skip reason of each check', () => {
    const decoded = decodeReceipt(encodeReceipt(receipt));
    expect(decoded.ok && decoded.receipt.settings).toEqual({
      'account-kind': 'A',
      region: 'us-east-2',
    });
    expect(decoded.ok && decoded.receipt.checks[2]?.skipReason).toBe('not-applicable');
  });

  it('requires settings (v2)', () => {
    const { settings: _omitted, ...withoutSettings } = receipt;
    expect(decodeReceipt(encodeRaw(withoutSettings)).ok).toBe(false);
  });

  it('rejects duplicate check ids', () => {
    const result = decodeReceipt(
      encodeRaw({
        ...receipt,
        checks: [
          { id: 'a', status: 'passed', severity: 'required' },
          { id: 'a', status: 'failed', severity: 'required' },
        ],
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('duplicate check id "a"');
  });

  it('rejects v1 receipts with a readable message', () => {
    const result = decodeReceipt(encodeRaw({ ...receipt, v: 1, accountHash: 'a'.repeat(64) }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('version 1 is not supported');
  });

  it('rejects garbage, bad JSON and bad shapes without throwing', () => {
    expect(decodeReceipt('***').ok).toBe(false);
    expect(decodeReceipt(bytesToBase64Url(new TextEncoder().encode('{nope'))).ok).toBe(false);
    const result = decodeReceipt(encodeRaw({ ...receipt, subjectHash: '123456789012' }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('subjectHash');
    expect(decodeReceipt(encodeRaw({ ...receipt, accountHash: 'a'.repeat(64) })).ok).toBe(false);
  });

  it('refuses to encode an invalid receipt', () => {
    expect(() => encodeReceipt({ ...receipt, checks: [] })).toThrow();
  });

  it('evaluates the outcome of its checks (not-applicable does not block)', () => {
    expect(receiptOutcome(receipt).passed).toBe(true);
  });

  it('a required check skipped because the network was disabled blocks the outcome', () => {
    const outcome = receiptOutcome({
      ...receipt,
      checks: [
        { id: 'bucket-private-bpa', status: 'passed', severity: 'required' },
        {
          id: 'site-served',
          status: 'skipped',
          severity: 'required',
          skipReason: 'network-disabled',
        },
      ],
    });
    expect(outcome.passed).toBe(false);
    expect(outcome.blockedRequired).toEqual(['site-served']);
  });

  it('hashes the subject with SHA-256 (Web Crypto)', async () => {
    const expected = createHash('sha256').update('123456789012').digest('hex');
    await expect(hashSubject(' 123456789012 ')).resolves.toBe(expected);
  });

  it('creates base64url nonces accepted by the schema', () => {
    const nonce = createReceiptNonce();
    expect(nonce).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(decodeReceipt(encodeReceipt({ ...receipt, nonce })).ok).toBe(true);
  });
});

describe('base64url codec', () => {
  it('matches Node for every length modulo 3 and non-ASCII text', () => {
    for (const text of ['', 'a', 'ab', 'abc', 'Dragón 🐉 ñandú', '\u0000ÿ']) {
      const bytes = new TextEncoder().encode(text);
      const encoded = bytesToBase64Url(bytes);
      expect(encoded).toBe(Buffer.from(bytes).toString('base64url'));
      expect(new TextDecoder().decode(base64UrlToBytes(encoded))).toBe(text);
    }
  });

  it('accepts padding and rejects foreign characters', () => {
    expect(new TextDecoder().decode(base64UrlToBytes('YQ=='))).toBe('a');
    expect(() => base64UrlToBytes('a+b/')).toThrow();
  });
});
