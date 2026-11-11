import { z } from 'zod';

import { HintPolicySchema, HintSchema } from './hints.js';
import { I18nTextSchema, IdSchema, PlaceholderNameSchema } from './primitives.js';

/**
 * How a typed command is recognised. Before matching, hosts trim the input and collapse runs of
 * whitespace into one space. `regex` is an ECMAScript pattern (without delimiters) that must
 * match the whole normalised command.
 */
export const CommandMatcherSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('exact'), command: z.string().min(1) }),
  z.strictObject({
    type: z.literal('regex'),
    pattern: z.string().min(1),
    flags: z
      .string()
      .regex(/^[imsu]*$/, 'only the i, m, s and u flags are allowed')
      .optional(),
  }),
]);
export type CommandMatcher = z.infer<typeof CommandMatcherSchema>;

/** Simulated output. Text may contain `{{PLACEHOLDER}}` tokens. */
export const SimulatedOutputSchema = z.strictObject({
  stdout: z.string().optional(),
  stderr: z.string().optional(),
  exitCode: z.number().int().min(0).max(255).optional(),
});
export type SimulatedOutput = z.infer<typeof SimulatedOutputSchema>;

export const TerminalStepSchema = z.strictObject({
  id: IdSchema,
  instruction: I18nTextSchema,
  /** Any of these matchers completes the step. */
  accept: z.array(CommandMatcherSchema).min(1),
  output: SimulatedOutputSchema,
  explanation: I18nTextSchema.optional(),
  hints: z.array(HintSchema).optional(),
  /** Plausible mistakes with a tailored simulated output and feedback (deliberate error cases). */
  traps: z
    .array(
      z.strictObject({
        id: IdSchema,
        match: CommandMatcherSchema,
        output: SimulatedOutputSchema,
        feedback: I18nTextSchema,
      }),
    )
    .optional(),
});
export type TerminalStep = z.infer<typeof TerminalStepSchema>;

/**
 * A simulated terminal scenario, entirely described as data: the host never executes anything.
 */
export const TerminalScenarioSchema = z.strictObject({
  intro: I18nTextSchema.optional(),
  /** Prompt shown before the cursor, e.g. `aprendiz@reino:~$`. */
  shellPrompt: z.string().min(1).optional(),
  /** Fixed placeholder values of the simulation, e.g. `{ ACCOUNT: '123456789012' }`. */
  fixtures: z.record(PlaceholderNameSchema, z.string()).optional(),
  steps: z.array(TerminalStepSchema).min(1),
  /** Commands accepted at any time without advancing (e.g. `clear`, `tool --version`). */
  ambient: z
    .array(z.strictObject({ match: CommandMatcherSchema, output: SimulatedOutputSchema }))
    .optional(),
  /** Message for commands that match nothing. */
  unknownCommand: I18nTextSchema.optional(),
  hintPolicy: HintPolicySchema,
});
export type TerminalScenario = z.infer<typeof TerminalScenarioSchema>;

/** Normalises a typed command the way matchers expect it. */
export function normalizeCommand(input: string): string {
  return input.trim().replace(/\s+/g, ' ');
}

/** Pure matcher shared by every host that renders simulated terminals. */
export function matchesCommand(matcher: CommandMatcher, input: string): boolean {
  const command = normalizeCommand(input);
  if (matcher.type === 'exact') return command === normalizeCommand(matcher.command);
  return new RegExp(`^(?:${matcher.pattern})$`, matcher.flags ?? '').test(command);
}
