import { z } from 'zod';

import { IdSchema, IsoDateTimeSchema, SemverSchema, XpAmountSchema } from './primitives.js';
import { VerifierPurposeSchema } from './verification.js';

/**
 * Progress is event-sourced (docs/adr/0002): hosts append immutable events and the engine
 * derives XP, levels, badges and streaks from them. Events are shared by the engine, the web
 * and any external host, so they live in the contracts package.
 */
export const PROGRESS_EVENT_SCHEMA_VERSION = 1;

const eventBase = {
  schemaVersion: z.literal(PROGRESS_EVENT_SCHEMA_VERSION),
  /** Unique id of the event (e.g. a UUID). Used to deduplicate on import. */
  id: z.string().min(1).max(128),
  courseId: IdSchema,
  /** Version of the course when the event happened (for content migrations). */
  courseVersion: SemverSchema,
  /** When it happened (ISO 8601 with timezone). */
  at: IsoDateTimeSchema,
};

/**
 * The mission was completed for the first time. Emitted ONCE per mission and course: hosts do not
 * emit it again on a re-verification or a repeated quiz. It is the ONLY event that awards the
 * mission XP. (Should an export contain two, the engine counts only the first by `at`.)
 */
export const MissionCompletedEventSchema = z.strictObject({
  ...eventBase,
  type: z.literal('mission.completed'),
  missionId: IdSchema,
  /** XP awarded (snapshot, after hint penalties). Bonuses are separate events. */
  xp: XpAmountSchema,
  /** Fraction of right answers, for quizzes. */
  score: z.number().min(0).max(1).optional(),
  hintsUsed: z.number().int().nonnegative().optional(),
  /** Encoded receipt that completed a verified mission (also recorded as `verification.recorded`). */
  receipt: z.string().min(1).optional(),
});

/**
 * The teardown of a practice was verified for the first time. Emitted ONCE per mission; it is the
 * only event that awards the teardown `bonusXp`.
 */
export const TeardownVerifiedEventSchema = z.strictObject({
  ...eventBase,
  type: z.literal('teardown.verified'),
  missionId: IdSchema,
  bonusXp: XpAmountSchema,
  receipt: z.string().min(1),
});

/**
 * A receipt was accepted (`checkReceiptAgainstCourse` + unused nonce). Emitted for EVERY accepted
 * receipt, re-verifications included, of kind `verify` or `teardown`. Awards no XP. Badge
 * conditions `checks-passed` and `verifications` are evaluated over these events. The first
 * accepted `verify` receipt of a mission is accompanied by `mission.completed`, and the first
 * `teardown` one by `teardown.verified`.
 */
export const VerificationRecordedEventSchema = z.strictObject({
  ...eventBase,
  type: z.literal('verification.recorded'),
  missionId: IdSchema,
  kind: VerifierPurposeSchema,
  /** The encoded receipt (`encodeReceipt`). */
  receipt: z.string().min(1),
});

export const QuizAnsweredEventSchema = z.strictObject({
  ...eventBase,
  type: z.literal('quiz.answered'),
  missionId: IdSchema,
  questionId: IdSchema,
  correct: z.boolean(),
  /** 1 for the first attempt of the quiz, 2 for the second... */
  attempt: z.number().int().positive(),
});

export const HintUsedEventSchema = z.strictObject({
  ...eventBase,
  type: z.literal('hint.used'),
  missionId: IdSchema,
  hintId: IdSchema,
  /** Question or terminal step the hint belongs to. */
  targetId: IdSchema.optional(),
  xpCost: XpAmountSchema,
});

export const TerminalStepCompletedEventSchema = z.strictObject({
  ...eventBase,
  type: z.literal('terminal.step-completed'),
  missionId: IdSchema,
  stepId: IdSchema,
});

export const BadgeEarnedEventSchema = z.strictObject({
  ...eventBase,
  type: z.literal('badge.earned'),
  badgeId: IdSchema,
});

/** Generic learner setting recorded for a course (e.g. kind of account). */
export const SettingRecordedEventSchema = z.strictObject({
  ...eventBase,
  type: z.literal('setting.recorded'),
  key: IdSchema,
  value: z.string().min(1).max(256),
});

/** The learner ticked a self-declaration of a practice (never gives XP). */
export const SelfCheckDeclaredEventSchema = z.strictObject({
  ...eventBase,
  type: z.literal('self-check.declared'),
  missionId: IdSchema,
  selfCheckId: IdSchema,
});

export const ProgressEventSchema = z.discriminatedUnion('type', [
  MissionCompletedEventSchema,
  TeardownVerifiedEventSchema,
  VerificationRecordedEventSchema,
  QuizAnsweredEventSchema,
  HintUsedEventSchema,
  TerminalStepCompletedEventSchema,
  BadgeEarnedEventSchema,
  SettingRecordedEventSchema,
  SelfCheckDeclaredEventSchema,
]);
export type ProgressEvent = z.infer<typeof ProgressEventSchema>;
export type ProgressEventType = ProgressEvent['type'];
export type ProgressEventOf<T extends ProgressEventType> = Extract<ProgressEvent, { type: T }>;

/** JSON document produced by "export progress" and accepted by "import progress". */
export const PROGRESS_EXPORT_FORMAT = 'reino-progress';
export const ProgressExportSchema = z.strictObject({
  format: z.literal(PROGRESS_EXPORT_FORMAT),
  version: z.literal(1),
  exportedAt: IsoDateTimeSchema,
  events: z.array(ProgressEventSchema),
});
export type ProgressExport = z.infer<typeof ProgressExportSchema>;

/** Envelope of an export, before its events are parsed one by one. */
const ProgressExportEnvelopeSchema = z.strictObject({
  format: z.literal(PROGRESS_EXPORT_FORMAT),
  version: z.literal(1),
  exportedAt: IsoDateTimeSchema,
  events: z.array(z.unknown()),
});

export type ParseResult<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: string };

// --- Event migrations ------------------------------------------------------------------------

/**
 * Upgrades a raw event of schema version N to version N+1 (it must set `schemaVersion: N + 1`).
 * Migrations receive untrusted JSON: they reshape fields, and the result is validated afterwards.
 */
export type ProgressEventMigration = (
  event: Readonly<Record<string, unknown>>,
) => Record<string, unknown>;

/** Migrations by the schema version they upgrade FROM. */
export type ProgressEventMigrations = Readonly<Record<number, ProgressEventMigration>>;

/**
 * Registry of event migrations. Empty today (only version 1 exists). When an event changes
 * shape: bump `PROGRESS_EVENT_SCHEMA_VERSION` to N+1 and add `[N]: (event) => ({ ...upgraded,
 * schemaVersion: N + 1 })`. Stored events are never rewritten: they are migrated when read.
 */
export const progressEventMigrations: ProgressEventMigrations = {};

function firstIssue(error: z.ZodError, fallback: string): string {
  const first = error.issues[0];
  if (first === undefined) return fallback;
  return first.path.length === 0 ? first.message : `${first.path.join('.')}: ${first.message}`;
}

/**
 * Parses an event of any known schema version, migrating it step by step to the current one with
 * `migrations` (default: `progressEventMigrations`), and validates the result. Never throws.
 */
export function parseProgressEvent(
  raw: unknown,
  migrations: ProgressEventMigrations = progressEventMigrations,
): ParseResult<ProgressEvent> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw))
    return { ok: false, error: 'The event is not an object.' };
  let event = raw as Readonly<Record<string, unknown>>;
  const declared = event.schemaVersion;
  if (typeof declared !== 'number' || !Number.isInteger(declared))
    return { ok: false, error: 'schemaVersion: must be an integer.' };
  let version: number = declared;
  if (version > PROGRESS_EVENT_SCHEMA_VERSION)
    return {
      ok: false,
      error: `schemaVersion: version ${version} is newer than this app understands (${PROGRESS_EVENT_SCHEMA_VERSION}).`,
    };
  while (version < PROGRESS_EVENT_SCHEMA_VERSION) {
    const migrate = migrations[version];
    if (migrate === undefined)
      return { ok: false, error: `schemaVersion: no migration from version ${version}.` };
    try {
      event = migrate(event);
    } catch (error) {
      return {
        ok: false,
        error: `Migration from version ${version} failed: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
    const next: unknown = event.schemaVersion;
    if (next !== version + 1)
      return {
        ok: false,
        error: `Migration from version ${version} did not produce version ${version + 1}.`,
      };
    version = next;
  }
  const result = ProgressEventSchema.safeParse(event);
  if (result.success) return { ok: true, value: result.data };
  return { ok: false, error: firstIssue(result.error, 'invalid progress event') };
}

/** An event of an export that could not be imported. */
export interface RejectedProgressEvent {
  /** Position in the `events` array of the document. */
  readonly index: number;
  /** The event id, when the raw event has a string one. */
  readonly id?: string;
  readonly error: string;
}

export type ParseProgressExportResult =
  | {
      readonly ok: true;
      /** The document with only the accepted (and migrated) events. */
      readonly value: ProgressExport;
      readonly rejected: readonly RejectedProgressEvent[];
    }
  | { readonly ok: false; readonly error: string };

/**
 * Parses an export document (JSON text). The envelope must be valid; then every event goes
 * through `parseProgressEvent` (migrations included). An invalid event does NOT reject the whole
 * import: it is listed in `rejected` with its reason, and the rest are accepted.
 */
export function parseProgressExport(
  json: string,
  migrations: ProgressEventMigrations = progressEventMigrations,
): ParseProgressExportResult {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: 'The progress file is not valid JSON.' };
  }
  const envelope = ProgressExportEnvelopeSchema.safeParse(raw);
  if (!envelope.success)
    return { ok: false, error: firstIssue(envelope.error, 'invalid progress export') };
  const events: ProgressEvent[] = [];
  const rejected: RejectedProgressEvent[] = [];
  envelope.data.events.forEach((rawEvent, index) => {
    const parsed = parseProgressEvent(rawEvent, migrations);
    if (parsed.ok) {
      events.push(parsed.value);
      return;
    }
    const id =
      typeof rawEvent === 'object' &&
      rawEvent !== null &&
      'id' in rawEvent &&
      typeof rawEvent.id === 'string'
        ? rawEvent.id
        : undefined;
    rejected.push({ index, ...(id !== undefined ? { id } : {}), error: parsed.error });
  });
  return { ok: true, value: { ...envelope.data, events }, rejected };
}

export interface ImportOptions {
  /** `merge` (default) keeps existing events and adds new ones by id; `replace` drops them. */
  readonly mode?: 'merge' | 'replace';
}

export interface ImportSummary {
  readonly added: number;
  readonly skippedDuplicates: number;
  /** Events of the document that were invalid and not imported (see `parseProgressExport`). */
  readonly rejected: readonly RejectedProgressEvent[];
}

/**
 * Append-only storage of progress events. Implementations: in memory (engine, tests),
 * localStorage/IndexedDB (web), or whatever a bigger host site uses.
 */
export interface ProgressStore {
  /**
   * Appends one event. An event whose `id` is already stored is ignored when it is
   * identical; when its content differs the store must keep the stored one and may
   * either ignore or reject the new one, never replace.
   */
  append(event: ProgressEvent): Promise<void>;
  /** All events in append order. */
  all(): Promise<readonly ProgressEvent[]>;
  /** A `ProgressExport` document as JSON text. */
  export(): Promise<string>;
  /**
   * Imports a `ProgressExport` document with `parseProgressExport`. Rejects with a readable error
   * only if the document itself is invalid; invalid events are skipped and listed in
   * `ImportSummary.rejected`.
   */
  import(json: string, options?: ImportOptions): Promise<ImportSummary>;
  /** Optional change notification for reactive hosts. Returns an unsubscribe function. */
  subscribe?(listener: (event: ProgressEvent) => void): () => void;
}
