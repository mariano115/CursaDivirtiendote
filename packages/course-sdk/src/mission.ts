import { z } from 'zod';

import {
  ContentRefSchema,
  I18nTextSchema,
  IdSchema,
  PositiveXpSchema,
  XpAmountSchema,
} from './primitives.js';
import { QuizDefinitionSchema, type QuizDefinition } from './quiz.js';
import {
  matchesConditions,
  SettingConditionsSchema,
  SettingsDeclarationSchema,
  type LearnerSettingValues,
} from './settings.js';
import { TerminalScenarioSchema } from './terminal.js';

export const MissionKindSchema = z.enum(['lesson', 'quiz', 'terminal-sim', 'practice', 'boss']);
export type MissionKind = z.infer<typeof MissionKindSchema>;

/**
 * Main way of working of a practice. `iac` = infrastructure as code. When a practice mainly uses
 * a CLI but the web console is also fine, use `mode: 'cli'` with `consoleAllowed: true`.
 */
export const PracticeModeSchema = z.enum(['console', 'cli', 'sdk', 'iac']);
export type PracticeMode = z.infer<typeof PracticeModeSchema>;

/**
 * - `none`: only free services, or always-free usage far below its limit.
 * - `low`: consumes credits or money, but a negligible amount following the instructions.
 * - `watch`: costs per hour while the resource exists; lifetime limit and cleanup are mandatory.
 */
export const CostRiskSchema = z.enum(['none', 'low', 'watch']);
export type CostRisk = z.infer<typeof CostRiskSchema>;

export const CostEstimateSchema = z.strictObject({
  /** Upper bound of the expected cost following the instructions. */
  maxAmount: z.number().nonnegative(),
  /** ISO 4217 code, e.g. `USD`. */
  currency: z.string().regex(/^[A-Z]{3}$/, 'must be an ISO 4217 currency code'),
  per: z.enum(['mission', 'hour', 'month']),
  notes: I18nTextSchema.optional(),
});
export type CostEstimate = z.infer<typeof CostEstimateSchema>;

/** Verified cleanup of the resources a practice creates. */
export const TeardownSchema = z.strictObject({
  instructions: ContentRefSchema,
  /** Verifier with purpose `teardown` that checks the resources no longer exist. */
  verifierId: IdSchema,
  bonusXp: XpAmountSchema,
});
export type Teardown = z.infer<typeof TeardownSchema>;

/**
 * Something the learner declares by hand because no read-only check can prove it (e.g. "I do not
 * sign in as root"). Never gives XP.
 */
export const SelfCheckSchema = z.strictObject({
  id: IdSchema,
  label: I18nTextSchema,
  appliesWhen: SettingConditionsSchema.optional(),
});
export type SelfCheck = z.infer<typeof SelfCheckSchema>;

/**
 * What a practice consumes and why it is (or is not) free. Platform-neutral: for a cloud course it
 * lists services and free-tier notes; for a local course it may just say "everything is local".
 */
export const CostNotesSchema = z.strictObject({
  /** Services/resources consumed (free text names defined by the course). */
  services: z.array(z.string().min(1)),
  notes: I18nTextSchema,
});
export type CostNotes = z.infer<typeof CostNotesSchema>;

/**
 * A hands-on task, verified by a read-only verifier run by the learner (on a real platform or on
 * the learner's machine).
 *
 * Cost rules enforced by `validateCourse`:
 * - `costNotes` is optional only when `costRisk` is `none`.
 * - `low` and `watch` require `costEstimate` and a verified `teardown`.
 * - `watch` also requires `maxLifetimeMinutes`.
 */
export const PracticeBlockSchema = z.strictObject({
  mode: PracticeModeSchema,
  consoleAllowed: z.boolean(),
  costRisk: CostRiskSchema,
  costNotes: CostNotesSchema.optional(),
  costEstimate: CostEstimateSchema.optional(),
  /** Maximum time resources may live. Required when `costRisk` is `watch`. */
  maxLifetimeMinutes: z.number().int().positive().optional(),
  /** Verifier with purpose `verify`. */
  verifierId: IdSchema,
  /** Optional in the contract; `validateCourse` requires it when `costRisk` is not `none`. */
  teardown: TeardownSchema.optional(),
  selfChecks: z.array(SelfCheckSchema).optional(),
});
export type PracticeBlock = z.infer<typeof PracticeBlockSchema>;

/**
 * Variant of a mission for some learner situations (e.g. a kind of account): support level,
 * notes and, optionally, alternative content.
 *
 * Semantics: variants are evaluated in declaration order and the FIRST variant whose `when`
 * holds for the learner settings applies (see `resolveVariant`). No matching variant means the
 * base mission applies as is (full support). Order variants from specific to general; the
 * validator warns about a variant that an earlier one fully shadows.
 */
export const MissionVariantSchema = z.strictObject({
  id: IdSchema,
  when: SettingConditionsSchema,
  support: z.enum(['full', 'partial', 'unsupported']),
  notes: I18nTextSchema.optional(),
  content: ContentRefSchema.optional(),
});
export type MissionVariant = z.infer<typeof MissionVariantSchema>;

const missionBase = {
  id: IdSchema,
  title: I18nTextSchema,
  summary: I18nTextSchema.optional(),
  /** Base XP of the mission. Hints and bonuses are computed from it. */
  xp: PositiveXpSchema,
  /** Mission ids that must be completed first. */
  prerequisites: z.array(IdSchema),
  /** Skill ids of the course skill tree this mission trains. */
  skills: z.array(IdSchema),
  estimatedMinutes: z.number().int().positive(),
  /** Badge ids this mission can unlock (for display; the rule lives in the badge). */
  badges: z.array(IdSchema).optional(),
  variants: z.array(MissionVariantSchema).optional(),
};

export const LessonMissionSchema = z.strictObject({
  ...missionBase,
  kind: z.literal('lesson'),
  content: ContentRefSchema,
  /** Settings the learner records in this lesson (e.g. kind of account and region). */
  declaresSettings: SettingsDeclarationSchema.optional(),
});
export type LessonMission = z.infer<typeof LessonMissionSchema>;

export const QuizMissionSchema = z.strictObject({
  ...missionBase,
  kind: z.literal('quiz'),
  content: ContentRefSchema.optional(),
  quiz: QuizDefinitionSchema,
});
export type QuizMission = z.infer<typeof QuizMissionSchema>;

export const TerminalSimMissionSchema = z.strictObject({
  ...missionBase,
  kind: z.literal('terminal-sim'),
  content: ContentRefSchema.optional(),
  terminal: TerminalScenarioSchema,
});
export type TerminalSimMission = z.infer<typeof TerminalSimMissionSchema>;

export const PracticeMissionSchema = z.strictObject({
  ...missionBase,
  kind: z.literal('practice'),
  content: ContentRefSchema,
  practice: PracticeBlockSchema,
});
export type PracticeMission = z.infer<typeof PracticeMissionSchema>;

/** The final challenge of a level: a verified practice or, for lighter courses, a quiz. */
export const BossChallengeSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('practice'), practice: PracticeBlockSchema }),
  z.strictObject({ type: z.literal('quiz'), quiz: QuizDefinitionSchema }),
]);
export type BossChallenge = z.infer<typeof BossChallengeSchema>;

export const BossMissionSchema = z.strictObject({
  ...missionBase,
  kind: z.literal('boss'),
  content: ContentRefSchema,
  creature: z.strictObject({
    name: I18nTextSchema,
    description: I18nTextSchema,
    /** Course-relative path or asset key of the creature art. */
    art: z.string().min(1).optional(),
  }),
  challenge: BossChallengeSchema,
});
export type BossMission = z.infer<typeof BossMissionSchema>;

/** Any mission. Discriminated by `kind`. */
export const MissionSchema = z.discriminatedUnion('kind', [
  LessonMissionSchema,
  QuizMissionSchema,
  TerminalSimMissionSchema,
  PracticeMissionSchema,
  BossMissionSchema,
]);
export type Mission = z.infer<typeof MissionSchema>;

/** Missions allowed in `Level.missions` (the boss has its own slot). */
export const LevelMissionSchema = z.discriminatedUnion('kind', [
  LessonMissionSchema,
  QuizMissionSchema,
  TerminalSimMissionSchema,
  PracticeMissionSchema,
]);
export type LevelMission = z.infer<typeof LevelMissionSchema>;

/** Practice block of a mission, if it has one (practice missions and practice bosses). */
export function practiceOf(mission: Mission): PracticeBlock | undefined {
  if (mission.kind === 'practice') return mission.practice;
  if (mission.kind === 'boss' && mission.challenge.type === 'practice') {
    return mission.challenge.practice;
  }
  return undefined;
}

/**
 * The variant that applies to a learner: the first one, in declaration order, whose `when`
 * conditions hold for the given (effective) settings. `undefined` = the base mission applies.
 */
export function resolveVariant(
  variants: readonly MissionVariant[] | undefined,
  settings: LearnerSettingValues,
): MissionVariant | undefined {
  return variants?.find((variant) => matchesConditions(variant.when, settings));
}

/** Quiz definition of a mission, if it has one (quiz missions and quiz bosses). */
export function quizOf(mission: Mission): QuizDefinition | undefined {
  if (mission.kind === 'quiz') return mission.quiz;
  if (mission.kind === 'boss' && mission.challenge.type === 'quiz') return mission.challenge.quiz;
  return undefined;
}
