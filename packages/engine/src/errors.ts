import type { ReceiptRejectionReason } from '@reino/course-sdk';

/** Machine-readable reason of an {@link EngineError}. */
export type EngineErrorCode =
  | 'invalid-argument'
  | 'duplicate-event-id'
  | 'invalid-curve'
  | 'invalid-time-zone'
  | 'duplicate-course'
  | 'invalid-event'
  | 'invalid-import'
  | 'unknown-mission'
  | 'unknown-question'
  | 'unknown-step'
  | 'unknown-hint'
  | 'unknown-setting'
  | 'unknown-self-check'
  | 'requires-receipt'
  // Receipt rejections: the first group repeats the stable reasons of `checkReceiptAgainstCourse`.
  | ReceiptRejectionReason
  // Receipt rejections that only the engine can detect.
  | 'mission-mismatch'
  | 'wrong-receipt-kind'
  | 'receipt-replayed'
  | 'already-completed'
  | 'already-recorded'
  | 'mission-locked'
  | 'mission-not-completed'
  | 'missing-settings'
  | 'quiz-not-passed'
  | 'terminal-incomplete'
  | 'invalid-setting-value';

/**
 * Typed error thrown by the engine when an event builder rejects its input, when a store
 * rejects an import, or when an argument is invalid. Branch on `code`, show `message`.
 */
export class EngineError extends Error {
  readonly code: EngineErrorCode;
  /** Checks involved (`required-check-*` rejections). */
  readonly checkIds: readonly string[] | undefined;
  /** Settings involved (`settings-mismatch` rejection). */
  readonly settingKeys: readonly string[] | undefined;

  constructor(
    code: EngineErrorCode,
    message: string,
    details: {
      checkIds?: readonly string[] | undefined;
      settingKeys?: readonly string[] | undefined;
    } = {},
  ) {
    super(message);
    this.name = 'EngineError';
    this.code = code;
    this.checkIds = details.checkIds;
    this.settingKeys = details.settingKeys;
  }
}
