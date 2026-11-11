/**
 * @reino/engine — gamification engine of Reino de la Nube.
 *
 * Pure TypeScript, course-agnostic, browser and Node safe. Progress is derived from events
 * (docs/adr/0002); the engine never reads the system clock nor generates ids by itself.
 */
export { EngineError, type EngineErrorCode } from './errors.js';
export type { Clock, IdGenerator, Instant } from './time.js';
export {
  DEFAULT_LEVEL_CURVE,
  levelForXp,
  levelProgress,
  xpForLevel,
  type LevelCurve,
  type LevelProgressInfo,
} from './curve.js';
export { computeStreak, type StreakOptions, type StreakState } from './streak.js';
export type { DuplicateConflict, Orphan, OrphanReason } from './normalize.js';
export type { Inconsistency, InconsistencyReason } from './facts.js';
export type {
  CourseProgress,
  EarnedBadge,
  LevelProgress,
  MissionProgress,
  MissionStatus,
  RankInfo,
  SkillProgress,
} from './course-progress.js';
export {
  deriveProgress,
  type DeriveOptions,
  type DerivedProgress,
  type GlobalProgress,
} from './derive.js';
export {
  evaluateBadges,
  type BadgeEvaluation,
  type BadgeWarning,
  type EvaluateBadgesOptions,
} from './badges.js';
export {
  createHintUsed,
  createMissionCompleted,
  createQuizAnswered,
  createSelfCheckDeclared,
  createSettingRecorded,
  createTeardownVerified,
  createTerminalStepCompleted,
  createVerifiedMissionCompleted,
  usedReceiptNonces,
  type BuilderContext,
  type CompleteMissionInput,
  type HintInput,
  type QuizAnswerInput,
  type ReceiptInput,
  type ReceiptResult,
  type SelfCheckInput,
  type SettingInput,
  type TerminalStepInput,
} from './builders.js';
export {
  MemoryProgressStore,
  type ConflictingImport,
  type MemoryImportSummary,
  type MemoryProgressStoreOptions,
} from './store.js';
