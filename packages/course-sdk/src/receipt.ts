import { z } from 'zod';

import {
  base64UrlToBytes,
  bytesToBase64Url,
  randomBase64Url,
  sha256Hex,
  utf8Decode,
  utf8Encode,
} from './encoding.js';
import { IdSchema, IsoDateTimeSchema, SemverSchema } from './primitives.js';
import {
  CheckSeveritySchema,
  CheckStatusSchema,
  evaluateChecks,
  VerifierPurposeSchema,
  type CheckOutcome,
} from './verification.js';

/**
 * Verification receipt: what the CLI hands to the web after a verification, as base64url JSON.
 * It is NOT an anti-cheat device (everything is local and it is not signed): it only carries the
 * result in a validated, versioned shape. See docs/adr/0003.
 */
export const RECEIPT_VERSION = 1;

/** Compact check result carried by a receipt (no texts, to keep URLs short). */
export const ReceiptCheckSchema = z.strictObject({
  id: IdSchema,
  status: CheckStatusSchema,
  severity: CheckSeveritySchema,
});
export type ReceiptCheck = z.infer<typeof ReceiptCheckSchema>;

export const VerificationReceiptSchema = z.strictObject({
  v: z.literal(RECEIPT_VERSION),
  courseId: IdSchema,
  courseVersion: SemverSchema,
  missionId: IdSchema,
  kind: VerifierPurposeSchema,
  checks: z.array(ReceiptCheckSchema).min(1),
  issuedAt: IsoDateTimeSchema,
  cliVersion: SemverSchema,
  /** Lowercase hex SHA-256 of the platform account id. The id itself never leaves the machine. */
  accountHash: z.string().regex(/^[a-f0-9]{64}$/, 'must be a lowercase hex SHA-256'),
  /** Random value so that the web can reject a receipt claimed twice. */
  nonce: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/, 'must be 16-64 base64url characters'),
});
export type VerificationReceipt = z.infer<typeof VerificationReceiptSchema>;

export type DecodeReceiptResult =
  | { readonly ok: true; readonly receipt: VerificationReceipt }
  | { readonly ok: false; readonly error: string };

/** Validates and encodes a receipt as base64url JSON. Throws if the receipt is invalid. */
export function encodeReceipt(receipt: VerificationReceipt): string {
  const parsed = VerificationReceiptSchema.parse(receipt);
  return bytesToBase64Url(utf8Encode(JSON.stringify(parsed)));
}

/** Decodes and validates a receipt. Never throws. */
export function decodeReceipt(encoded: string): DecodeReceiptResult {
  let json: unknown;
  try {
    json = JSON.parse(utf8Decode(base64UrlToBytes(encoded.trim())));
  } catch {
    return { ok: false, error: 'The receipt is not valid base64url-encoded JSON.' };
  }
  const result = VerificationReceiptSchema.safeParse(json);
  if (!result.success) {
    const first = result.error.issues[0];
    const where =
      first === undefined || first.path.length === 0 ? '' : ` at ${first.path.join('.')}`;
    return {
      ok: false,
      error: `The receipt has an invalid shape${where}: ${first?.message ?? 'unknown error'}`,
    };
  }
  return { ok: true, receipt: result.data };
}

/** Hash of the account id as carried by receipts (SHA-256, lowercase hex). */
export function hashAccountId(accountId: string): Promise<string> {
  return sha256Hex(accountId.trim());
}

/** Random nonce for a new receipt. */
export function createReceiptNonce(): string {
  return randomBase64Url(16);
}

/** Outcome of the checks of a receipt (passed = no required check failed and something passed). */
export function receiptOutcome(receipt: VerificationReceipt): CheckOutcome {
  return evaluateChecks(receipt.checks);
}
