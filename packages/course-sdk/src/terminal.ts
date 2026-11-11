import { z } from 'zod';

import { HintPolicySchema, HintSchema } from './hints.js';
import { I18nTextSchema, IdSchema, PlaceholderNameSchema } from './primitives.js';
import { interpolate } from './settings.js';

/**
 * How a typed command is recognised. Before matching, hosts trim the input and collapse runs of
 * whitespace into one space. `regex` is an ECMAScript pattern (without delimiters) that must
 * match the whole normalised command.
 *
 * Both kinds may contain `{{NAME}}` placeholders (a setting placeholder or a scenario fixture);
 * see `matchesCommand` for how they are interpolated.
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
  /**
   * Fixed placeholder values of the simulation, e.g. `{ ACCOUNT: '123456789012' }`. A fixture
   * wins over a learner setting bound to the same placeholder. Every `{{NAME}}` used in the
   * scenario must be a fixture or a setting placeholder (rule `unknown-placeholder`).
   */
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

/**
 * Escapes a literal string so it can be embedded in a regular expression (outside a character
 * class). Only syntax characters are escaped, so the result is also valid with the `u` flag.
 */
export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Placeholder values of a scenario: the learner settings bound to a placeholder plus the
 * scenario `fixtures`. Precedence: a fixture wins over a setting with the same placeholder.
 */
export function terminalPlaceholderValues(
  scenario: Pick<TerminalScenario, 'fixtures'>,
  settingPlaceholders: Readonly<Record<string, string>>,
): Record<string, string> {
  return { ...settingPlaceholders, ...scenario.fixtures };
}

/**
 * Pure matcher shared by every host that renders simulated terminals. `values` are the
 * placeholder values (see `terminalPlaceholderValues`): `{{NAME}}` is replaced as is in `exact`
 * commands and regex-escaped in `regex` patterns, so a value never changes the pattern. Unknown
 * placeholders are left untouched (the validator rejects them).
 */
export function matchesCommand(
  matcher: CommandMatcher,
  input: string,
  values: Readonly<Record<string, string>>,
): boolean {
  const command = normalizeCommand(input);
  if (matcher.type === 'exact')
    return command === normalizeCommand(interpolate(matcher.command, values));
  return compileMatcherPattern(matcher, values).test(command);
}

/** The anchored RegExp of a regex matcher after interpolating (escaped) placeholder values. */
export function compileMatcherPattern(
  matcher: Extract<CommandMatcher, { type: 'regex' }>,
  values: Readonly<Record<string, string>>,
): RegExp {
  const escaped: Record<string, string> = {};
  for (const [name, value] of Object.entries(values)) escaped[name] = escapeRegExp(value);
  return new RegExp(`^(?:${interpolate(matcher.pattern, escaped)})$`, matcher.flags ?? '');
}
