import { z } from 'zod';

import {
  I18nTextSchema,
  IdSchema,
  PlaceholderNameSchema,
  SettingValueSchema,
} from './primitives.js';

/**
 * Learner settings are course-defined facts about the learner's situation (for a cloud course:
 * the kind of account and the region). The engine and the SDK do not know what they mean: they
 * only store them (event `setting.recorded`) and evaluate conditions over them.
 */

/** Maximum length of a text setting value (same bound as the `setting.recorded` event). */
export const MAX_TEXT_SETTING_LENGTH = 256;

export const SettingOptionSchema = z.strictObject({
  value: SettingValueSchema,
  label: I18nTextSchema,
  description: I18nTextSchema.optional(),
});
export type SettingOption = z.infer<typeof SettingOptionSchema>;

const settingBase = {
  key: IdSchema,
  label: I18nTextSchema,
  description: I18nTextSchema.optional(),
  /** If true, missions that declare this setting cannot be completed until it is recorded. */
  required: z.boolean(),
  /**
   * Optional placeholder bound to this setting. Content and simulated terminals can write
   * `{{REGION}}` and hosts replace it with the learner's value. Unique among the settings of a
   * course. In a simulated terminal, a scenario fixture with the same name wins over the setting.
   */
  placeholder: PlaceholderNameSchema.optional(),
};

/** A setting whose value is one of a closed list of options (e.g. the kind of account). */
export const ChoiceSettingSchema = z.strictObject({
  ...settingBase,
  type: z.literal('choice'),
  options: z.array(SettingOptionSchema).min(1),
  default: SettingValueSchema.optional(),
});

/** A free-text setting, optionally constrained by a regular expression. */
export const TextSettingSchema = z.strictObject({
  ...settingBase,
  type: z.literal('text'),
  /** ECMAScript regular expression (without delimiters) the value must fully match. */
  pattern: z.string().min(1).optional(),
  default: z.string().min(1).max(MAX_TEXT_SETTING_LENGTH).optional(),
  examples: z.array(z.string().min(1)).optional(),
});

export const LearnerSettingSchema = z.discriminatedUnion('type', [
  ChoiceSettingSchema,
  TextSettingSchema,
]);
export type LearnerSetting = z.infer<typeof LearnerSettingSchema>;

/**
 * A condition over one learner setting. A list of conditions is a conjunction (all must hold);
 * a disjunction over one setting is expressed with several values in `in`.
 */
export const SettingConditionSchema = z.union([
  z.strictObject({ setting: IdSchema, in: z.array(SettingValueSchema).min(1) }),
  z.strictObject({ setting: IdSchema, notIn: z.array(SettingValueSchema).min(1) }),
]);
export type SettingCondition = z.infer<typeof SettingConditionSchema>;

/** Conjunction of conditions. An absent list means "always". */
export const SettingConditionsSchema = z.array(SettingConditionSchema).min(1);
export type SettingConditions = z.infer<typeof SettingConditionsSchema>;

/** Values of the learner settings of one course, by setting key. */
export type LearnerSettingValues = Readonly<Record<string, string>>;

/**
 * Optional declarative questionnaire that derives settings from simple answers (e.g. "when did
 * you create the account?" + "which plan do you see?" → account kind). Hosts render it as data.
 */
export const SettingsWizardSchema = z.strictObject({
  questions: z
    .array(
      z.strictObject({
        id: IdSchema,
        prompt: I18nTextSchema,
        options: z
          .array(z.strictObject({ value: SettingValueSchema, label: I18nTextSchema }))
          .min(2),
      }),
    )
    .min(1),
  /**
   * Evaluated in order; the first outcome whose `when` matches sets the listed settings.
   * `when` maps question ids to accepted answers (all listed questions must match).
   */
  outcomes: z
    .array(
      z.strictObject({
        when: z.record(IdSchema, z.array(SettingValueSchema).min(1)),
        set: z.record(IdSchema, z.string().min(1)),
      }),
    )
    .min(1),
});
export type SettingsWizard = z.infer<typeof SettingsWizardSchema>;

/** Declaration, inside a lesson, of the settings the learner records there. */
export const SettingsDeclarationSchema = z.strictObject({
  settings: z.array(IdSchema).min(1),
  wizard: SettingsWizardSchema.optional(),
});
export type SettingsDeclaration = z.infer<typeof SettingsDeclarationSchema>;

/**
 * Effective setting values: the recorded value, or the default declared by the course.
 * Settings without a recorded value and without a default are absent from the result.
 */
export function resolveSettings(
  definitions: readonly LearnerSetting[],
  recorded: LearnerSettingValues,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const definition of definitions) {
    const value = recorded[definition.key] ?? definition.default;
    if (value !== undefined) result[definition.key] = value;
  }
  return result;
}

/**
 * Evaluates a conjunction of conditions. `undefined` (no conditions) is always true.
 * An unknown value never satisfies `in` and always satisfies `notIn`.
 */
export function matchesConditions(
  conditions: SettingConditions | undefined,
  values: LearnerSettingValues,
): boolean {
  if (conditions === undefined) return true;
  return conditions.every((condition) => {
    const value = values[condition.setting];
    if ('in' in condition) return value !== undefined && condition.in.includes(value);
    return value === undefined || !condition.notIn.includes(value);
  });
}

/** Matches `{{NAME}}` placeholders (global regex: use with `replace` / `matchAll`). */
export const PLACEHOLDER_PATTERN = /\{\{([A-Z][A-Z0-9_]*)\}\}/g;

/** Placeholder names used in a text, in order of appearance (repeated names included). */
export function placeholdersIn(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER_PATTERN)].map((match) => match[1] ?? '');
}

/** Replaces `{{NAME}}` placeholders. Unknown placeholders are left untouched. */
export function interpolate(text: string, values: Readonly<Record<string, string>>): string {
  return text.replace(PLACEHOLDER_PATTERN, (match, name: string) => values[name] ?? match);
}

/** Placeholder values (`{ REGION: 'us-east-2' }`) from the settings that declare a placeholder. */
export function placeholderValues(
  definitions: readonly LearnerSetting[],
  values: LearnerSettingValues,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const definition of definitions) {
    const value = values[definition.key];
    if (definition.placeholder !== undefined && value !== undefined) {
      result[definition.placeholder] = value;
    }
  }
  return result;
}

/**
 * Why a value is not acceptable for a setting, or `undefined` when it is. Choice settings accept
 * only their option values; text settings accept 1-256 characters fully matching `pattern`.
 */
export function settingValueProblem(definition: LearnerSetting, value: string): string | undefined {
  if (definition.type === 'choice') {
    const options = definition.options.map((option) => option.value);
    return options.includes(value)
      ? undefined
      : `"${value}" is not an option of setting "${definition.key}" (options: ${options.join(', ')}).`;
  }
  if (value.length === 0 || value.length > MAX_TEXT_SETTING_LENGTH)
    return `The value of setting "${definition.key}" must have 1-${MAX_TEXT_SETTING_LENGTH} characters.`;
  if (definition.pattern !== undefined) {
    let regex: RegExp;
    try {
      regex = new RegExp(`^(?:${definition.pattern})$`);
    } catch {
      return `Setting "${definition.key}" has an invalid pattern.`;
    }
    if (!regex.test(value))
      return `"${value}" does not match the pattern of setting "${definition.key}".`;
  }
  return undefined;
}

// --- Settings channel web -> CLI (docs/adr/0006) ---------------------------------------------

/** Name of the CLI flag that carries one learner setting: `--setting key=value`. */
export const SETTING_FLAG = '--setting';

/**
 * CLI arguments that carry the learner settings to the verifier CLI: one `--setting key=value`
 * pair per setting the course declares and that has a value, in declaration order. Pass the
 * effective values (`resolveSettings`). Hosts show them as part of the full command (see
 * `formatShellCommand`). Pure.
 */
export function buildSettingArgs(
  definitions: readonly LearnerSetting[],
  values: LearnerSettingValues,
): string[] {
  const args: string[] = [];
  for (const definition of definitions) {
    const value = values[definition.key];
    if (value !== undefined) args.push(SETTING_FLAG, `${definition.key}=${value}`);
  }
  return args;
}

export type ParseSettingArgsResult =
  | { readonly ok: true; readonly values: Record<string, string> }
  | { readonly ok: false; readonly errors: readonly string[] };

/**
 * Parses and validates the values of the `--setting` flags (each one `key=value`, as collected by
 * the CLI argument parser) against the settings the course declares. Rejects malformed pairs,
 * unknown keys, repeated keys and invalid values. Settings not given are absent from the result:
 * combine with `resolveSettings` to apply defaults. Pure.
 */
export function parseSettingArgs(
  assignments: readonly string[],
  definitions: readonly LearnerSetting[],
): ParseSettingArgsResult {
  const byKey = new Map(definitions.map((definition) => [definition.key, definition]));
  const values: Record<string, string> = {};
  const errors: string[] = [];
  for (const assignment of assignments) {
    const equals = assignment.indexOf('=');
    if (equals <= 0) {
      errors.push(`"${assignment}" is not a key=value pair.`);
      continue;
    }
    const key = assignment.slice(0, equals);
    const value = assignment.slice(equals + 1);
    const definition = byKey.get(key);
    if (definition === undefined) {
      const known = [...byKey.keys()].join(', ');
      errors.push(`Unknown setting "${key}" (known: ${known === '' ? 'none' : known}).`);
      continue;
    }
    if (Object.hasOwn(values, key)) {
      errors.push(`Setting "${key}" was given more than once.`);
      continue;
    }
    const problem = settingValueProblem(definition, value);
    if (problem !== undefined) errors.push(problem);
    else values[key] = value;
  }
  return errors.length === 0 ? { ok: true, values } : { ok: false, errors };
}

/**
 * Joins command tokens for display, quoting with POSIX single quotes only the tokens that need
 * it, e.g. `aws-quest verify n0-m10 --setting account-kind=B-free`.
 */
export function formatShellCommand(tokens: readonly string[]): string {
  return tokens
    .map((token) =>
      /^[A-Za-z0-9_@%+=:,./-]+$/.test(token) ? token : `'${token.replace(/'/g, `'\\''`)}'`,
    )
    .join(' ');
}
