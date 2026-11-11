import { z } from 'zod';

/**
 * Identifier of a course entity (course, level, mission, skill, badge, setting, region, rank,
 * verifier, question, step, hint, check...). Lowercase kebab-case, e.g. `n0-m01`, `primera-sangre`.
 */
export const IdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'must be lowercase kebab-case (a-z, 0-9 and "-")');
export type Id = z.infer<typeof IdSchema>;

/**
 * BCP 47 language tag restricted to language, optional script and optional region:
 * `es`, `en`, `es-AR`, `es-419`, `zh-Hant`, `zh-Hant-TW`, `sr-Latn`.
 */
export const LocaleSchema = z
  .string()
  .regex(
    /^[a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-(?:[A-Z]{2}|[0-9]{3}))?$/,
    'must be a locale like "es", "en", "es-AR" or "zh-Hant"',
  );
export type Locale = z.infer<typeof LocaleSchema>;

/**
 * Translatable text: one entry per locale. Values may contain inline Markdown.
 * Completeness (every locale declared by the course is present) is checked by `validateCourse`,
 * because the schema alone does not know which locales the course declares.
 */
/** A non-empty string with at least one non-whitespace character. */
export const NonBlankStringSchema = z.string().regex(/\S/, 'must not be empty or only whitespace');

export const I18nTextSchema = z
  .record(LocaleSchema, NonBlankStringSchema)
  .refine((value) => Object.keys(value).length > 0, 'must contain at least one locale');
export type I18nText = z.infer<typeof I18nTextSchema>;

/** Semantic version (semver 2.0.0), e.g. `1.4.0` or `2.0.0-beta.1`. */
export const SemverSchema = z
  .string()
  .regex(
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/,
    'must be a semantic version like "1.0.0"',
  );
export type Semver = z.infer<typeof SemverSchema>;

/** ISO 8601 date-time with timezone (`Z` or offset), e.g. `2026-11-10T12:00:00.000Z`. */
export const IsoDateTimeSchema = z.iso.datetime({ offset: true });
export type IsoDateTime = z.infer<typeof IsoDateTimeSchema>;

/**
 * Value of a learner setting option or of a condition over settings. More permissive than `Id`
 * because course-defined codes are often uppercase (`A`, `B-free`) or contain dots.
 */
export const SettingValueSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, 'must be a short code (letters, digits, ".", "_", "-")');
export type SettingValue = z.infer<typeof SettingValueSchema>;

/**
 * Name of a placeholder interpolated in content and simulated terminals as `{{NAME}}`,
 * e.g. `REGION`. Uppercase so it never collides with ids.
 */
export const PlaceholderNameSchema = z
  .string()
  .regex(/^[A-Z][A-Z0-9_]*$/, 'must be UPPER_SNAKE_CASE');
export type PlaceholderName = z.infer<typeof PlaceholderNameSchema>;

/**
 * Path of a file shipped by the course package, relative to the package root, with `/`
 * separators: `content/es/n0/m01.mdx`. Absolute paths (`/x`, `C:\\x`, `C:/x`), URLs
 * (`https://...`), backslashes and `.`/`..` segments are rejected, so content can never point
 * outside its package.
 */
export const RelativePathSchema = z
  .string()
  .min(1)
  .max(256)
  .refine((path) => isSafeRelativePath(path), {
    message: 'must be a relative path inside the package (no "..", no absolute path, no "\\")',
  });
export type RelativePath = z.infer<typeof RelativePathSchema>;

/** True for a package-relative path without `.`/`..` segments, drive letters or URL schemes. */
export function isSafeRelativePath(path: string): boolean {
  if (path.startsWith('/') || path.includes('\\') || /^[A-Za-z][A-Za-z0-9+.-]*:/.test(path))
    return false;
  return path.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');
}

/**
 * Reference to long-form content shipped by the course package (MDX or Markdown), one file per
 * locale. Paths are relative to the root of the course package (see `RelativePathSchema`).
 */
export const ContentRefSchema = z.strictObject({
  format: z.enum(['mdx', 'md']),
  src: z
    .record(LocaleSchema, RelativePathSchema)
    .refine((value) => Object.keys(value).length > 0, 'must contain at least one locale'),
});
export type ContentRef = z.infer<typeof ContentRefSchema>;

/** Non-negative integer amount of XP. */
export const XpAmountSchema = z.number().int().nonnegative();
/** Strictly positive integer amount of XP (the XP of a mission). */
export const PositiveXpSchema = z.number().int().positive();
