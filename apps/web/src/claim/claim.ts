import {
  allMissions,
  base64UrlToBytes,
  decodeReceipt,
  RECEIPT_VERSION,
  type ProgressEvent,
  type ReceiptWarning,
  type VerificationReceipt,
  type VerifierPurpose,
} from '@reino/course-sdk';
import {
  createTeardownVerified,
  createVerifiedMissionCompleted,
  EngineError,
  type EngineErrorCode,
} from '@reino/engine';

import type { CourseEntry } from '@/courses/types';
import type { CommitContext } from '@/progress/commit';

/** Why a receipt was not accepted. Each reason has its own message in the interface. */
export type ClaimRejectionReason =
  | 'invalid-receipt'
  | 'unsupported-version'
  | 'unknown-course'
  | 'other-mission'
  | 'unknown-mission'
  | 'not-verifiable'
  | 'kind-mismatch'
  | 'wrong-kind'
  | 'settings-mismatch'
  | 'version-mismatch'
  | 'check-not-passed'
  | 'check-missing'
  | 'nothing-passed'
  | 'replayed'
  | 'mission-locked'
  | 'mission-not-completed'
  | 'unknown-verifier'
  | 'unexpected';

export interface ClaimRejected {
  readonly ok: false;
  readonly reason: ClaimRejectionReason;
  /** The decoded receipt, when it could be decoded. */
  readonly receipt?: VerificationReceipt;
  readonly entry?: CourseEntry;
  readonly checkIds?: readonly string[];
  readonly settingKeys?: readonly string[];
  /** Technical detail (English), for `invalid-receipt` and `unexpected`. */
  readonly detail?: string;
}

export interface ClaimAccepted {
  readonly ok: true;
  readonly receipt: VerificationReceipt;
  readonly entry: CourseEntry;
  readonly kind: VerifierPurpose;
  /** Events to append: `verification.recorded` and, the first time, the completion or cleanup. */
  readonly events: readonly ProgressEvent[];
  readonly warnings: readonly ReceiptWarning[];
  /** False for a re-verification: the receipt is recorded but gives no XP. */
  readonly firstTime: boolean;
  /** XP (or cleanup bonus) this receipt awards; 0 for a re-verification. */
  readonly xp: number;
}

export type ClaimResult = ClaimAccepted | ClaimRejected;

/** The mission the learner is claiming from, when the receipt is pasted in a mission page. */
export interface ExpectedMission {
  readonly courseId: string;
  readonly missionId: string;
}

const ENGINE_REASONS: Partial<Record<EngineErrorCode, ClaimRejectionReason>> = {
  'unknown-mission': 'unknown-mission',
  'mission-not-verifiable': 'not-verifiable',
  'kind-mismatch': 'kind-mismatch',
  'wrong-receipt-kind': 'wrong-kind',
  'mission-mismatch': 'other-mission',
  'course-mismatch': 'unknown-course',
  'unknown-verifier': 'unknown-verifier',
  'major-version-mismatch': 'version-mismatch',
  'settings-mismatch': 'settings-mismatch',
  'required-check-missing': 'check-missing',
  'required-check-not-passed': 'check-not-passed',
  'nothing-passed': 'nothing-passed',
  'receipt-replayed': 'replayed',
  'mission-locked': 'mission-locked',
  'mission-not-completed': 'mission-not-completed',
};

/** True when the text decodes to JSON that declares a receipt format other than ours. */
function hasOtherFormatVersion(encoded: string): boolean {
  try {
    const json: unknown = JSON.parse(new TextDecoder().decode(base64UrlToBytes(encoded.trim())));
    return typeof json === 'object' && json !== null && 'v' in json && json.v !== RECEIPT_VERSION;
  } catch {
    return false;
  }
}

/**
 * Decides whether a receipt is accepted, without writing anything: decodes it, finds its course in
 * the registry, and lets the engine constructors reconcile it with the course
 * (`checkReceiptAgainstCourse`), the learner settings and the receipts already used. Pure given
 * the context; call it inside a commit so it sees the current events.
 */
export function evaluateClaim(
  encoded: string,
  context: CommitContext & {
    readonly entries: readonly CourseEntry[];
    readonly expected?: ExpectedMission | undefined;
  },
): ClaimResult {
  const decoded = decodeReceipt(encoded);
  if (!decoded.ok)
    return {
      ok: false,
      reason: hasOtherFormatVersion(encoded) ? 'unsupported-version' : 'invalid-receipt',
      detail: decoded.error,
    };
  const receipt = decoded.receipt;
  const entry = context.entries.find((candidate) => candidate.manifest.id === receipt.courseId);
  if (entry === undefined) return { ok: false, reason: 'unknown-course', receipt };
  const { expected } = context;
  if (
    expected !== undefined &&
    (expected.courseId !== receipt.courseId || expected.missionId !== receipt.missionId)
  )
    return { ok: false, reason: 'other-mission', receipt, entry };

  const input = {
    course: entry.manifest,
    events: context.events,
    clock: context.clock,
    newId: context.newId,
    missionId: receipt.missionId,
    receipt,
    verifiers: entry.verifierSpecs,
  };
  try {
    const built =
      receipt.kind === 'verify'
        ? createVerifiedMissionCompleted(input)
        : createTeardownVerified(input);
    let xp = 0;
    for (const event of built.events) {
      if (event.type === 'mission.completed') xp = event.xp;
      if (event.type === 'teardown.verified') xp = event.bonusXp;
    }
    return {
      ok: true,
      receipt,
      entry,
      kind: receipt.kind,
      events: built.events,
      warnings: built.warnings,
      firstTime: built.events.length > 1,
      xp,
    };
  } catch (error) {
    if (!(error instanceof EngineError))
      return {
        ok: false,
        reason: 'unexpected',
        receipt,
        entry,
        detail: error instanceof Error ? error.message : String(error),
      };
    const reason = ENGINE_REASONS[error.code];
    return {
      ok: false,
      reason: reason ?? 'unexpected',
      receipt,
      entry,
      ...(error.checkIds === undefined ? {} : { checkIds: error.checkIds }),
      ...(error.settingKeys === undefined ? {} : { settingKeys: error.settingKeys }),
      ...(reason === undefined ? { detail: error.message } : {}),
    };
  }
}

/** Reads the receipt from a URL fragment of the form `#r=<receipt>`. */
export function receiptFromHash(hash: string): string | undefined {
  const fragment = hash.startsWith('#') ? hash.slice(1) : hash;
  const value = new URLSearchParams(fragment).get('r')?.trim();
  return value === undefined || value === '' ? undefined : value;
}

/** Title lookup helper for messages about a receipt. */
export function receiptMission(entry: CourseEntry, missionId: string) {
  return allMissions(entry.manifest).find((mission) => mission.id === missionId);
}
