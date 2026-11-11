import { z } from 'zod';

import { IdSchema, IsoDateTimeSchema, SemverSchema, XpAmountSchema } from './primitives.js';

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

export const MissionCompletedEventSchema = z.strictObject({
  ...eventBase,
  type: z.literal('mission.completed'),
  missionId: IdSchema,
  /** XP awarded (snapshot, after hint penalties). Bonuses are separate events. */
  xp: XpAmountSchema,
  /** Fraction of right answers, for quizzes. */
  score: z.number().min(0).max(1).optional(),
  hintsUsed: z.number().int().nonnegative().optional(),
  /** Encoded verification receipt, for verified missions. */
  receipt: z.string().min(1).optional(),
});

export const TeardownVerifiedEventSchema = z.strictObject({
  ...eventBase,
  type: z.literal('teardown.verified'),
  missionId: IdSchema,
  bonusXp: XpAmountSchema,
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

export type ParseResult<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: string };

/**
 * Parses an event of any known schema version, migrating it to the current one.
 * Today only version 1 exists; future versions add a migration step here.
 */
export function parseProgressEvent(raw: unknown): ParseResult<ProgressEvent> {
  const result = ProgressEventSchema.safeParse(raw);
  if (result.success) return { ok: true, value: result.data };
  const first = result.error.issues[0];
  return {
    ok: false,
    error: `${first?.path.join('.') ?? ''}: ${first?.message ?? 'invalid progress event'}`,
  };
}

/** Parses an export document (JSON text). */
export function parseProgressExport(json: string): ParseResult<ProgressExport> {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: 'The progress file is not valid JSON.' };
  }
  const result = ProgressExportSchema.safeParse(raw);
  if (result.success) return { ok: true, value: result.data };
  const first = result.error.issues[0];
  return {
    ok: false,
    error: `${first?.path.join('.') ?? ''}: ${first?.message ?? 'invalid progress export'}`,
  };
}

export interface ImportOptions {
  /** `merge` (default) keeps existing events and adds new ones by id; `replace` drops them. */
  readonly mode?: 'merge' | 'replace';
}

export interface ImportSummary {
  readonly added: number;
  readonly skippedDuplicates: number;
}

/**
 * Append-only storage of progress events. Implementations: in memory (engine, tests),
 * localStorage/IndexedDB (web), or whatever a bigger host site uses.
 */
export interface ProgressStore {
  /** Appends one event. Must ignore an event whose `id` is already stored. */
  append(event: ProgressEvent): Promise<void>;
  /** All events in append order. */
  all(): Promise<readonly ProgressEvent[]>;
  /** A `ProgressExport` document as JSON text. */
  export(): Promise<string>;
  /** Imports a `ProgressExport` document. Rejects with a readable error if it is invalid. */
  import(json: string, options?: ImportOptions): Promise<ImportSummary>;
  /** Optional change notification for reactive hosts. Returns an unsubscribe function. */
  subscribe?(listener: (event: ProgressEvent) => void): () => void;
}
