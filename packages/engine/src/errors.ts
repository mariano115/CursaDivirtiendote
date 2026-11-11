/** Machine-readable reason of an {@link EngineError}. */
export type EngineErrorCode =
  | 'invalid-argument'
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
  | 'not-verifiable'
  | 'no-teardown'
  | 'receipt-wrong-course'
  | 'receipt-wrong-mission'
  | 'receipt-wrong-kind'
  | 'receipt-not-passed'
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

  constructor(code: EngineErrorCode, message: string) {
    super(message);
    this.name = 'EngineError';
    this.code = code;
  }
}
