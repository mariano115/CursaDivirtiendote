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
   * `{{REGION}}` and hosts replace it with the learner's value.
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
  default: z.string().min(1).max(256).optional(),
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

/** Replaces `{{NAME}}` placeholders. Unknown placeholders are left untouched. */
export function interpolate(text: string, values: Readonly<Record<string, string>>): string {
  return text.replace(/\{\{([A-Z][A-Z0-9_]*)\}\}/g, (match, name: string) => values[name] ?? match);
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
