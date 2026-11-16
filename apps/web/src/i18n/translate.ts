import type { I18nText } from '@reino/course-sdk';

import { DEFAULT_LOCALE, DICTIONARIES, type AppLocale, type Messages } from './config';

interface PluralMessage {
  readonly one: string;
  readonly other: string;
}
type Leaf = string | PluralMessage;

type KeysOf<T> = {
  [K in keyof T & string]: T[K] extends Leaf ? K : `${K}.${KeysOf<T[K]>}`;
}[keyof T & string];

/** Dotted path of a message, e.g. `quiz.progress`. Checked at compile time. */
export type MessageKey = KeysOf<Messages>;

export type MessageVars = Readonly<Record<string, string | number>>;

/** `t('quiz.progress', { current: 1, total: 3 })`. */
export type Translate = (key: MessageKey, vars?: MessageVars) => string;

function isPlural(value: unknown): value is PluralMessage {
  return typeof value === 'object' && value !== null && 'one' in value && 'other' in value;
}

function lookup(messages: Messages, key: string): Leaf | undefined {
  let node: unknown = messages;
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' || isPlural(node) ? node : undefined;
}

/** Replaces `{name}` tokens. Numbers are formatted for the locale. Unknown tokens are kept. */
export function formatMessage(template: string, vars: MessageVars, locale: string): string {
  return template.replace(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g, (match, name: string) => {
    const value = vars[name];
    if (value === undefined) return match;
    return typeof value === 'number' ? value.toLocaleString(locale) : value;
  });
}

/** Builds the translator of a locale. Missing keys fall back to the default locale, then the key. */
export function createTranslator(locale: AppLocale): Translate {
  const plural = new Intl.PluralRules(locale);
  return (key, vars = {}) => {
    const message = lookup(DICTIONARIES[locale], key) ?? lookup(DICTIONARIES[DEFAULT_LOCALE], key);
    if (message === undefined) return key;
    if (typeof message === 'string') return formatMessage(message, vars, locale);
    const count = vars.count;
    const form = typeof count === 'number' && plural.select(count) === 'one' ? 'one' : 'other';
    return formatMessage(message[form], vars, locale);
  };
}

/**
 * Text of a course in the active locale: the locale itself, then its language (`es-AR` -> `es`),
 * then the fallback locales (the course default), then whatever exists.
 */
export function localize(
  text: I18nText,
  locale: string,
  ...fallbacks: readonly (string | undefined)[]
): string {
  const candidates = [locale, locale.split('-')[0], ...fallbacks];
  for (const candidate of candidates) {
    const value = candidate === undefined ? undefined : text[candidate];
    if (value !== undefined) return value;
  }
  return Object.values(text)[0] ?? '';
}
