import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import {
  base64UrlToBytes,
  bytesToBase64Url,
  createReceiptNonce,
  decodeReceipt,
  encodeReceipt,
  hashAccountId,
  receiptOutcome,
  type VerificationReceipt,
} from '../src/index.js';

const receipt: VerificationReceipt = {
  v: 1,
  courseId: 'aws',
  courseVersion: '0.1.0',
  missionId: 'n1-boss',
  kind: 'verify',
  checks: [
    { id: 'bucket-private-bpa', status: 'passed', severity: 'required' },
    { id: 'site-served', status: 'skipped', severity: 'required' },
  ],
  issuedAt: '2026-11-10T12:00:00.000Z',
  cliVersion: '0.1.0',
  accountHash: 'a'.repeat(64),
  nonce: 'abcdefghijklmnop_-12',
};

describe('verification receipt', () => {
  it('round-trips through encode/decode', () => {
    const encoded = encodeReceipt(receipt);
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeReceipt(encoded)).toEqual({ ok: true, receipt });
  });

  it('is URL-safe and fits a fragment', () => {
    const encoded = encodeReceipt(receipt);
    expect(encodeURIComponent(encoded)).toBe(encoded);
  });

  it('rejects garbage, bad JSON and bad shapes without throwing', () => {
    expect(decodeReceipt('***').ok).toBe(false);
    expect(decodeReceipt(bytesToBase64Url(new TextEncoder().encode('{nope'))).ok).toBe(false);
    const wrong = bytesToBase64Url(
      new TextEncoder().encode(JSON.stringify({ ...receipt, accountHash: '123456789012' })),
    );
    const result = decodeReceipt(wrong);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('accountHash');
  });

  it('refuses to encode an invalid receipt', () => {
    expect(() => encodeReceipt({ ...receipt, checks: [] })).toThrow();
  });

  it('evaluates the outcome of its checks', () => {
    expect(receiptOutcome(receipt).passed).toBe(true);
  });

  it('hashes the account id with SHA-256 (Web Crypto)', async () => {
    const expected = createHash('sha256').update('123456789012').digest('hex');
    await expect(hashAccountId('123456789012')).resolves.toBe(expected);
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
