import { z } from 'zod';

import { I18nTextSchema, IdSchema } from './primitives.js';
import { VerifierPurposeSchema } from './verification.js';

/**
 * Declarative badge conditions, evaluated by the engine over progress events. They only talk
 * about generic facts (missions, levels, checks, quizzes, hints, streaks, settings, XP).
 */
export const BadgeConditionAtomSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('mission-completed'), missionId: IdSchema }),
  z.strictObject({ type: z.literal('level-completed'), levelId: IdSchema }),
  z.strictObject({ type: z.literal('teardown-verified'), missionId: IdSchema }),
  /** Every teardown of the level (boss included) verified. */
  z.strictObject({ type: z.literal('level-teardowns-verified'), levelId: IdSchema }),
  /**
   * The given checks passed in a receipt of the mission. Without `checkIds`: every applicable
   * check passed, optional ones included.
   */
  z.strictObject({
    type: z.literal('checks-passed'),
    missionId: IdSchema,
    purpose: VerifierPurposeSchema,
    checkIds: z.array(IdSchema).min(1).optional(),
  }),
  /** At least `minCount` successful verifications (receipts) in the course. */
  z.strictObject({ type: z.literal('verifications'), minCount: z.number().int().positive() }),
  /** Every quiz of the level with all answers right, optionally first try and without hints. */
  z.strictObject({
    type: z.literal('perfect-quizzes'),
    levelId: IdSchema,
    firstAttempt: z.boolean(),
    withoutHints: z.boolean(),
  }),
  /** At least `minCount` missions of the given kinds completed without revealing hints. */
  z.strictObject({
    type: z.literal('completions-without-hints'),
    kinds: z.array(z.enum(['quiz', 'terminal-sim'])).min(1),
    minCount: z.number().int().positive(),
  }),
  /** A streak of `days` consecutive days with at least one mission completed. */
  z.strictObject({ type: z.literal('streak'), days: z.number().int().positive() }),
  z.strictObject({ type: z.literal('setting-recorded'), key: IdSchema }),
  z.strictObject({ type: z.literal('xp-total'), minXp: z.number().int().positive() }),
]);
export type BadgeConditionAtom = z.infer<typeof BadgeConditionAtomSchema>;

/** An atom, or a one-level `all`/`any` combination of atoms. */
export const BadgeConditionSchema = z.union([
  BadgeConditionAtomSchema,
  z.strictObject({ type: z.literal('all'), of: z.array(BadgeConditionAtomSchema).min(1) }),
  z.strictObject({ type: z.literal('any'), of: z.array(BadgeConditionAtomSchema).min(1) }),
]);
export type BadgeCondition = z.infer<typeof BadgeConditionSchema>;

export const BadgeDefinitionSchema = z.strictObject({
  id: IdSchema,
  name: I18nTextSchema,
  description: I18nTextSchema,
  /** Course-relative path or asset key of the badge art. */
  icon: z.string().min(1).optional(),
  /** Hidden badges are shown only once earned. */
  hidden: z.boolean().optional(),
  condition: BadgeConditionSchema,
});
export type BadgeDefinition = z.infer<typeof BadgeDefinitionSchema>;

/** The atoms of a condition, flattened. */
export function conditionAtoms(condition: BadgeCondition): BadgeConditionAtom[] {
  return condition.type === 'all' || condition.type === 'any' ? [...condition.of] : [condition];
}
