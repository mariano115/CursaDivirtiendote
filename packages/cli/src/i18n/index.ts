import type { I18nText } from '@reino/course-sdk';

import { es, type Messages } from './es.js';

export type { Messages } from './es.js';

/** Languages the CLI speaks. Add an entry (and its catalog file) to support another one. */
const CATALOGS: Readonly<Record<string, Messages>> = { es };

export const DEFAULT_LOCALE = 'es';

/** Supported CLI locale for a requested one (`es-AR` → `es`); falls back to the default. */
export function resolveLocale(requested: string | undefined): string {
  if (requested === undefined) return DEFAULT_LOCALE;
  if (Object.hasOwn(CATALOGS, requested)) return requested;
  const language = requested.split(/[-_]/)[0] ?? '';
  return Object.hasOwn(CATALOGS, language) ? language : DEFAULT_LOCALE;
}

export function messagesFor(locale: string): Messages {
  return CATALOGS[resolveLocale(locale)] ?? es;
}

/**
 * Text of a course `I18nText` for the learner: the requested locale, then the course default,
 * then any available translation.
 */
export function pickText(text: I18nText, locale: string, fallbackLocale: string): string {
  return text[locale] ?? text[fallbackLocale] ?? Object.values(text)[0] ?? '';
}

/** Wraps a CLI-generated text as an `I18nText` in the CLI locale. */
export function asText(locale: string, value: string): I18nText {
  return { [locale]: value };
}
