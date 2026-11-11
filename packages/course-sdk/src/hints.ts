import { z } from 'zod';

import { I18nTextSchema, IdSchema, XpAmountSchema } from './primitives.js';

/** A hint the learner can reveal. Revealing it costs XP (see `HintPolicy`). */
export const HintSchema = z.strictObject({
  id: IdSchema,
  text: I18nTextSchema,
  /** Overrides `HintPolicy.defaultXpCost` for this hint. */
  xpCost: XpAmountSchema.optional(),
});
export type Hint = z.infer<typeof HintSchema>;

/**
 * XP economy of hints in a quiz or simulated terminal: each revealed hint subtracts its cost
 * from the mission XP, never below `xpFloor`.
 */
export const HintPolicySchema = z.strictObject({
  defaultXpCost: XpAmountSchema,
  xpFloor: XpAmountSchema,
});
export type HintPolicy = z.infer<typeof HintPolicySchema>;

/** XP awarded after revealing hints with the given costs (pure, used by engine and hosts). */
export function xpAfterHints(
  baseXp: number,
  policy: HintPolicy,
  hintCosts: readonly number[],
): number {
  const spent = hintCosts.reduce((total, cost) => total + cost, 0);
  return Math.max(Math.min(policy.xpFloor, baseXp), baseXp - spent);
}
