import {
  allMissions,
  encodeReceipt,
  HintUsedEventSchema,
  MissionCompletedEventSchema,
  PROGRESS_EVENT_SCHEMA_VERSION,
  practiceOf,
  QuizAnsweredEventSchema,
  receiptOutcome,
  SelfCheckDeclaredEventSchema,
  SettingRecordedEventSchema,
  TeardownVerifiedEventSchema,
  TerminalStepCompletedEventSchema,
  decodeReceipt,
  quizOf,
  xpAfterHints,
  type CourseManifest,
  type HintPolicy,
  type Mission,
  type ProgressEvent,
  type ProgressEventOf,
  type VerificationReceipt,
  type VerifierPurpose,
} from '@reino/course-sdk';

import { deriveCourse } from './course-progress.js';
import { EngineError } from './errors.js';
import type { CourseFacts } from './facts.js';
import { normalizeEvents } from './normalize.js';
import type { Clock, IdGenerator } from './time.js';

/**
 * Common input of every event builder. `events` is everything the host store holds (any course):
 * builders only read it to validate and to compute XP; they never mutate it nor store anything.
 */
export interface BuilderContext {
  readonly course: CourseManifest;
  readonly events: readonly ProgressEvent[];
  readonly clock: Clock;
  readonly newId: IdGenerator;
}

interface Parser<T> {
  safeParse(
    input: unknown,
  ): { success: true; data: T } | { success: false; error: { message: string } };
}

function base(context: BuilderContext) {
  return {
    schemaVersion: PROGRESS_EVENT_SCHEMA_VERSION,
    id: context.newId(),
    courseId: context.course.id,
    courseVersion: context.course.version,
    at: context.clock().toISOString(),
  };
}

/** Validates the built event against its schema, so hosts can never append a malformed one. */
function validated<T>(schema: Parser<T>, raw: unknown): T {
  const result = schema.safeParse(raw);
  if (!result.success) throw new EngineError('invalid-event', result.error.message);
  return result.data;
}

interface Scope {
  readonly mission: Mission;
  readonly facts: CourseFacts;
}

function scopeOf(context: BuilderContext, missionId: string): Scope {
  const mission = allMissions(context.course).find((candidate) => candidate.id === missionId);
  if (mission === undefined) {
    throw new EngineError(
      'unknown-mission',
      `Course "${context.course.id}" has no mission "${missionId}".`,
    );
  }
  const { byCourse } = normalizeEvents([context.course], context.events);
  const { facts } = deriveCourse(context.course, byCourse.get(context.course.id) ?? [], {
    // Streaks are irrelevant for validation: a fixed instant avoids reading the clock twice.
    now: new Date(0),
  });
  return { mission, facts };
}

function hintPolicyOf(mission: Mission): HintPolicy | undefined {
  if (mission.kind === 'terminal-sim') return mission.terminal.hintPolicy;
  return quizOf(mission)?.hintPolicy;
}

/** Nonces of every receipt already carried by an event (any course). */
export function usedReceiptNonces(events: readonly ProgressEvent[]): ReadonlySet<string> {
  const nonces = new Set<string>();
  for (const event of events) {
    if (
      (event.type === 'mission.completed' || event.type === 'teardown.verified') &&
      event.receipt !== undefined
    ) {
      const decoded = decodeReceipt(event.receipt);
      if (decoded.ok) nonces.add(decoded.receipt.nonce);
    }
  }
  return nonces;
}

function assertReceipt(
  context: BuilderContext,
  missionId: string,
  receipt: VerificationReceipt,
  kind: VerifierPurpose,
): void {
  if (receipt.courseId !== context.course.id) {
    throw new EngineError(
      'receipt-wrong-course',
      `The receipt belongs to course "${receipt.courseId}", not "${context.course.id}".`,
    );
  }
  if (receipt.missionId !== missionId) {
    throw new EngineError(
      'receipt-wrong-mission',
      `The receipt belongs to mission "${receipt.missionId}", not "${missionId}".`,
    );
  }
  if (receipt.kind !== kind) {
    throw new EngineError(
      'receipt-wrong-kind',
      `Expected a "${kind}" receipt, got "${receipt.kind}".`,
    );
  }
  if (!receiptOutcome(receipt).passed) {
    throw new EngineError(
      'receipt-not-passed',
      'The receipt does not report a passing verification.',
    );
  }
  if (usedReceiptNonces(context.events).has(receipt.nonce)) {
    throw new EngineError('receipt-replayed', 'This receipt was already used.');
  }
}

function assertCanComplete({ facts, mission }: Scope): void {
  if (facts.completions.has(mission.id)) {
    throw new EngineError('already-completed', `Mission "${mission.id}" is already completed.`);
  }
  if (mission.prerequisites.some((id) => !facts.completions.has(id))) {
    throw new EngineError('mission-locked', `Mission "${mission.id}" has unmet prerequisites.`);
  }
}

function assertSettingsKnown(context: BuilderContext, { facts, mission }: Scope): void {
  if (mission.kind !== 'lesson') return;
  const settings = context.course.settings ?? [];
  const missing = (mission.declaresSettings?.settings ?? []).filter((key) => {
    const definition = settings.find((setting) => setting.key === key);
    return (
      definition?.required === true &&
      facts.settings[key] === undefined &&
      definition.default === undefined
    );
  });
  if (missing.length > 0) {
    throw new EngineError(
      'missing-settings',
      `Record these settings first: ${missing.join(', ')}.`,
    );
  }
}

export interface CompleteMissionInput extends BuilderContext {
  readonly missionId: string;
  /** Fraction of right answers; required for quizzes. */
  readonly score?: number;
}

/**
 * `mission.completed` for lessons, quizzes, simulated terminals and quiz bosses. The XP is the
 * mission XP minus the hints revealed (`hint.used` events of the mission) under the mission's
 * `HintPolicy`, never below its floor. Rejects: unknown mission, missions that need a receipt,
 * already completed, locked, missing required settings, quiz below its pass threshold, terminal
 * with steps not completed.
 */
export function createMissionCompleted(
  input: CompleteMissionInput,
): ProgressEventOf<'mission.completed'> {
  const scope = scopeOf(input, input.missionId);
  const { mission, facts } = scope;
  if (practiceOf(mission) !== undefined) {
    throw new EngineError(
      'requires-receipt',
      `Mission "${mission.id}" is verified: use createVerifiedMissionCompleted.`,
    );
  }
  assertCanComplete(scope);
  assertSettingsKnown(input, scope);
  const quiz = quizOf(mission);
  if (quiz !== undefined && (input.score === undefined || input.score < quiz.passThreshold)) {
    throw new EngineError(
      'quiz-not-passed',
      `A score of at least ${quiz.passThreshold} is required.`,
    );
  }
  if (mission.kind === 'terminal-sim') {
    const done = facts.steps.get(mission.id) ?? new Set<string>();
    if (!mission.terminal.steps.every((step) => done.has(step.id))) {
      throw new EngineError('terminal-incomplete', 'Every terminal step must be completed first.');
    }
  }
  const policy = hintPolicyOf(mission);
  const revealed = [...(facts.hints.get(mission.id)?.values() ?? [])];
  const xp =
    policy === undefined
      ? mission.xp
      : xpAfterHints(
          mission.xp,
          policy,
          revealed.map((hint) => hint.xpCost),
        );
  return validated(MissionCompletedEventSchema, {
    ...base(input),
    type: 'mission.completed',
    missionId: mission.id,
    xp,
    ...(input.score === undefined ? {} : { score: input.score }),
    ...(policy === undefined ? {} : { hintsUsed: revealed.length }),
  });
}

export interface ReceiptInput extends BuilderContext {
  readonly missionId: string;
  /** Receipt already decoded and validated with `decodeReceipt`. */
  readonly receipt: VerificationReceipt;
}

/**
 * `mission.completed` for practices and practice bosses, from a passing `verify` receipt of this
 * course and mission whose nonce was not used before. The receipt is stored encoded in the event.
 */
export function createVerifiedMissionCompleted(
  input: ReceiptInput,
): ProgressEventOf<'mission.completed'> {
  const scope = scopeOf(input, input.missionId);
  const { mission } = scope;
  if (practiceOf(mission) === undefined) {
    throw new EngineError('not-verifiable', `Mission "${mission.id}" has no verified practice.`);
  }
  assertReceipt(input, mission.id, input.receipt, 'verify');
  assertCanComplete(scope);
  assertSettingsKnown(input, scope);
  return validated(MissionCompletedEventSchema, {
    ...base(input),
    type: 'mission.completed',
    missionId: mission.id,
    xp: mission.xp,
    receipt: encodeReceipt(input.receipt),
  });
}

/**
 * `teardown.verified` from a passing `teardown` receipt. The mission must define a teardown, be
 * completed, and not have its cleanup verified yet. The bonus XP is the one of the manifest.
 */
export function createTeardownVerified(input: ReceiptInput): ProgressEventOf<'teardown.verified'> {
  const { mission, facts } = scopeOf(input, input.missionId);
  const teardown = practiceOf(mission)?.teardown;
  if (teardown === undefined) {
    throw new EngineError('no-teardown', `Mission "${mission.id}" has no teardown.`);
  }
  assertReceipt(input, mission.id, input.receipt, 'teardown');
  if (!facts.completions.has(mission.id)) {
    throw new EngineError(
      'mission-not-completed',
      `Complete mission "${mission.id}" before its cleanup.`,
    );
  }
  if (facts.teardowns.has(mission.id)) {
    throw new EngineError(
      'already-recorded',
      `The cleanup of "${mission.id}" is already verified.`,
    );
  }
  return validated(TeardownVerifiedEventSchema, {
    ...base(input),
    type: 'teardown.verified',
    missionId: mission.id,
    bonusXp: teardown.bonusXp,
    receipt: encodeReceipt(input.receipt),
  });
}

export interface HintInput extends BuilderContext {
  readonly missionId: string;
  readonly hintId: string;
}

/**
 * `hint.used` for a hint of a quiz question or terminal step. Its cost is the hint's own
 * `xpCost` or the policy default. Revealing the same hint twice is rejected (it is charged once).
 */
export function createHintUsed(input: HintInput): ProgressEventOf<'hint.used'> {
  const { mission, facts } = scopeOf(input, input.missionId);
  const policy = hintPolicyOf(mission);
  const targets =
    mission.kind === 'terminal-sim' ? mission.terminal.steps : (quizOf(mission)?.questions ?? []);
  const target = targets.find(
    (candidate) => candidate.hints?.some((hint) => hint.id === input.hintId) === true,
  );
  const hint = target?.hints?.find((candidate) => candidate.id === input.hintId);
  if (policy === undefined || target === undefined || hint === undefined) {
    throw new EngineError('unknown-hint', `Mission "${mission.id}" has no hint "${input.hintId}".`);
  }
  if (facts.hints.get(mission.id)?.has(hint.id) === true) {
    throw new EngineError('already-recorded', `Hint "${hint.id}" was already revealed.`);
  }
  return validated(HintUsedEventSchema, {
    ...base(input),
    type: 'hint.used',
    missionId: mission.id,
    hintId: hint.id,
    targetId: target.id,
    xpCost: hint.xpCost ?? policy.defaultXpCost,
  });
}

export interface QuizAnswerInput extends BuilderContext {
  readonly missionId: string;
  readonly questionId: string;
  readonly correct: boolean;
}

/** `quiz.answered`. The attempt number is 1 plus the earlier answers to the same question. */
export function createQuizAnswered(input: QuizAnswerInput): ProgressEventOf<'quiz.answered'> {
  const { mission, facts } = scopeOf(input, input.missionId);
  const question = quizOf(mission)?.questions.find(
    (candidate) => candidate.id === input.questionId,
  );
  if (question === undefined) {
    throw new EngineError(
      'unknown-question',
      `Mission "${mission.id}" has no question "${input.questionId}".`,
    );
  }
  const previous = (facts.answers.get(mission.id) ?? []).filter(
    (a) => a.questionId === question.id,
  );
  return validated(QuizAnsweredEventSchema, {
    ...base(input),
    type: 'quiz.answered',
    missionId: mission.id,
    questionId: question.id,
    correct: input.correct,
    attempt: previous.length + 1,
  });
}

export interface TerminalStepInput extends BuilderContext {
  readonly missionId: string;
  readonly stepId: string;
}

/** `terminal.step-completed`. Rejects unknown steps and steps already completed. */
export function createTerminalStepCompleted(
  input: TerminalStepInput,
): ProgressEventOf<'terminal.step-completed'> {
  const { mission, facts } = scopeOf(input, input.missionId);
  const step =
    mission.kind === 'terminal-sim'
      ? mission.terminal.steps.find((candidate) => candidate.id === input.stepId)
      : undefined;
  if (step === undefined) {
    throw new EngineError(
      'unknown-step',
      `Mission "${mission.id}" has no terminal step "${input.stepId}".`,
    );
  }
  if (facts.steps.get(mission.id)?.has(step.id) === true) {
    throw new EngineError('already-recorded', `Step "${step.id}" is already completed.`);
  }
  return validated(TerminalStepCompletedEventSchema, {
    ...base(input),
    type: 'terminal.step-completed',
    missionId: mission.id,
    stepId: step.id,
  });
}

export interface SettingInput extends BuilderContext {
  readonly key: string;
  readonly value: string;
}

/** `setting.recorded`. The value must be an option of a `choice` setting or match a `text` pattern. */
export function createSettingRecorded(input: SettingInput): ProgressEventOf<'setting.recorded'> {
  const definition = (input.course.settings ?? []).find((setting) => setting.key === input.key);
  if (definition === undefined) {
    throw new EngineError(
      'unknown-setting',
      `Course "${input.course.id}" has no setting "${input.key}".`,
    );
  }
  const valid =
    definition.type === 'choice'
      ? definition.options.some((option) => option.value === input.value)
      : definition.pattern === undefined ||
        new RegExp(`^(?:${definition.pattern})$`).test(input.value);
  if (!valid) {
    throw new EngineError(
      'invalid-setting-value',
      `"${input.value}" is not valid for setting "${input.key}".`,
    );
  }
  return validated(SettingRecordedEventSchema, {
    ...base(input),
    type: 'setting.recorded',
    key: input.key,
    value: input.value,
  });
}

export interface SelfCheckInput extends BuilderContext {
  readonly missionId: string;
  readonly selfCheckId: string;
}

/** `self-check.declared` (never gives XP). Rejects unknown self-checks and repeats. */
export function createSelfCheckDeclared(
  input: SelfCheckInput,
): ProgressEventOf<'self-check.declared'> {
  const { mission, facts } = scopeOf(input, input.missionId);
  const selfCheck = practiceOf(mission)?.selfChecks?.find(
    (candidate) => candidate.id === input.selfCheckId,
  );
  if (selfCheck === undefined) {
    throw new EngineError(
      'unknown-self-check',
      `Mission "${mission.id}" has no self-check "${input.selfCheckId}".`,
    );
  }
  if (facts.selfChecks.get(mission.id)?.has(selfCheck.id) === true) {
    throw new EngineError('already-recorded', `Self-check "${selfCheck.id}" is already declared.`);
  }
  return validated(SelfCheckDeclaredEventSchema, {
    ...base(input),
    type: 'self-check.declared',
    missionId: mission.id,
    selfCheckId: selfCheck.id,
  });
}
