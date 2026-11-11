import { z } from 'zod';

import { HintPolicySchema, HintSchema } from './hints.js';
import { I18nTextSchema, IdSchema } from './primitives.js';

const AnswerFeedbackSchema = z.strictObject({
  correct: I18nTextSchema,
  incorrect: I18nTextSchema,
});

const questionBase = {
  id: IdSchema,
  /**
   * Statement of the question. Markdown, including fenced code blocks (```` ```bash ````), so a
   * question can show a command, a policy or a log excerpt. Hosts render it as Markdown.
   */
  prompt: I18nTextSchema,
  /** Shown after answering, whatever the result. */
  explanation: I18nTextSchema.optional(),
  hints: z.array(HintSchema).optional(),
};

/** Multiple choice (single or multiple answers) with feedback for every option. */
export const ChoiceQuestionSchema = z.strictObject({
  ...questionBase,
  type: z.literal('choice'),
  /** `false`: exactly one option is correct. `true`: one or more options are correct. */
  multiple: z.boolean(),
  options: z
    .array(
      z.strictObject({
        id: IdSchema,
        text: I18nTextSchema,
        correct: z.boolean(),
        feedback: I18nTextSchema,
      }),
    )
    .min(2),
});
export type ChoiceQuestion = z.infer<typeof ChoiceQuestionSchema>;

/** Put the steps in order. The declared order is the correct one; hosts shuffle them. */
export const OrderQuestionSchema = z.strictObject({
  ...questionBase,
  type: z.literal('order'),
  steps: z.array(z.strictObject({ id: IdSchema, text: I18nTextSchema })).min(2),
  feedback: AnswerFeedbackSchema,
});
export type OrderQuestion = z.infer<typeof OrderQuestionSchema>;

/**
 * Complete the command. `template` is the command with blanks written as `[[blank-id]]`, e.g.
 * `git commit -m [[message]]`. Commands are not translated.
 */
export const FillCommandQuestionSchema = z.strictObject({
  ...questionBase,
  type: z.literal('fill-command'),
  template: z.string().min(1),
  blanks: z
    .array(
      z.strictObject({
        id: IdSchema,
        /** Accepted answers, compared after trimming the learner input and collapsing spaces. */
        accepted: z.array(z.string().min(1)).min(1),
        /** Whether letter case matters. Default `true` (commands and flags are case-sensitive). */
        caseSensitive: z.boolean().optional(),
      }),
    )
    .min(1),
  feedback: AnswerFeedbackSchema,
});
export type FillCommandQuestion = z.infer<typeof FillCommandQuestionSchema>;

export const QuizQuestionSchema = z.discriminatedUnion('type', [
  ChoiceQuestionSchema,
  OrderQuestionSchema,
  FillCommandQuestionSchema,
]);
export type QuizQuestion = z.infer<typeof QuizQuestionSchema>;

export const QuizDefinitionSchema = z.strictObject({
  /** Fraction of correct questions needed to pass, in (0, 1]. */
  passThreshold: z.number().gt(0).lte(1),
  questions: z.array(QuizQuestionSchema).min(1),
  hintPolicy: HintPolicySchema,
  shuffleQuestions: z.boolean().optional(),
});
export type QuizDefinition = z.infer<typeof QuizDefinitionSchema>;

/** Blank ids referenced by a fill-command template, in order of appearance. */
export function templateBlankIds(template: string): string[] {
  return [...template.matchAll(/\[\[([a-z0-9]+(?:-[a-z0-9]+)*)\]\]/g)].map(
    (match) => match[1] ?? '',
  );
}
