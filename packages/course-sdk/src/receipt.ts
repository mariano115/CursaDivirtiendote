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
import { MAX_TEXT_SETTING_LENGTH } from './settings.js';
import {
  CheckSeveritySchema,
  CheckStatusSchema,
  evaluateChecks,
  SkipReasonSchema,
  VerifierPurposeSchema,
  type CheckOutcome,
} from './verification.js';

/**
 * Verification receipt: what the CLI hands to the web after a verification, as base64url JSON.
 * It is NOT an anti-cheat device (everything is local and it is not signed): it only carries the
 * result in a validated, versioned shape. See docs/adr/0003 and docs/adr/0006.
 *
 * Version history:
 * - 1: first format (`accountHash` required, no settings, no skip reasons). No longer accepted.
 * - 2: `settings` (effective learner settings used to plan the checks), `skipReason` per check,
 *   optional `subjectHash` instead of `accountHash`, unique check ids.
 */
export const RECEIPT_VERSION = 2;

/** Compact check result carried by a receipt (no texts, to keep URLs short). */
export const ReceiptCheckSchema = z.strictObject({
  id: IdSchema,
  status: CheckStatusSchema,
  /** Effective severity the CLI planned (after `optionalWhen`). */
  severity: CheckSeveritySchema,
  /** Why the check was skipped; present when `status` is `skipped`. */
  skipReason: SkipReasonSchema.optional(),
});
export type ReceiptCheck = z.infer<typeof ReceiptCheckSchema>;

export const VerificationReceiptSchema = z.strictObject({
  v: z.literal(RECEIPT_VERSION),
  courseId: IdSchema,
  courseVersion: SemverSchema,
  missionId: IdSchema,
  kind: VerifierPurposeSchema,
  /**
   * Effective learner settings (recorded values plus defaults) with which the CLI planned the
   * checks. The web compares them with the learner's current settings
   * (`checkReceiptAgainstCourse`).
   */
  settings: z.record(IdSchema, z.string().min(1).max(MAX_TEXT_SETTING_LENGTH)),
  checks: z
    .array(ReceiptCheckSchema)
    .min(1)
    .superRefine((checks, ctx) => {
      const seen = new Set<string>();
      checks.forEach((check, index) => {
        if (seen.has(check.id))
          ctx.addIssue({
            code: 'custom',
            message: `duplicate check id "${check.id}"`,
            path: [index, 'id'],
          });
        seen.add(check.id);
      });
    }),
  issuedAt: IsoDateTimeSchema,
  cliVersion: SemverSchema,
  /**
   * Lowercase hex SHA-256 of what the course considers the "verified subject" (for a cloud
   * course, the account id). The subject itself never leaves the machine. Courses without a
   * subject (e.g. a local tool) omit it. A pseudonym, not anonymity (see ADR-0003).
   */
  subjectHash: z
    .string()
    .regex(/^[a-f0-9]{64}$/, 'must be a lowercase hex SHA-256')
    .optional(),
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

/**
 * Decodes and validates the SHAPE of a receipt. Never throws. It does not know the course: to
 * accept a receipt, hosts must also call `checkReceiptAgainstCourse` and check the nonce.
 */
export function decodeReceipt(encoded: string): DecodeReceiptResult {
  let json: unknown;
  try {
    json = JSON.parse(utf8Decode(base64UrlToBytes(encoded.trim())));
  } catch {
    return { ok: false, error: 'The receipt is not valid base64url-encoded JSON.' };
  }
  if (typeof json === 'object' && json !== null && 'v' in json && json.v !== RECEIPT_VERSION) {
    const version = typeof json.v === 'number' ? String(json.v) : 'unknown';
    return {
      ok: false,
      error: `Receipt format version ${version} is not supported (expected ${RECEIPT_VERSION}). Update the CLI and verify again.`,
    };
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

/** Hash of the verified subject as carried by receipts (SHA-256 of the trimmed text, hex). */
export function hashSubject(subject: string): Promise<string> {
  return sha256Hex(subject.trim());
}

/** Random nonce for a new receipt. */
export function createReceiptNonce(): string {
  return randomBase64Url(16);
}

/**
 * Outcome of the checks of a receipt, as the receipt reports them (see `evaluateChecks`). It does
 * not re-plan the checks against the course: use `checkReceiptAgainstCourse` for that.
 */
export function receiptOutcome(receipt: VerificationReceipt): CheckOutcome {
  return evaluateChecks(receipt.checks);
}
