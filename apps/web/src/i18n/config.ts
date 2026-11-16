import { es } from './messages/es';

/** Shape every locale dictionary must have (plural entries are `{ one, other }`). */
export type Messages = typeof es;

/**
 * Interface locales. To add one: write `messages/<locale>.ts` with the `Messages` shape and add it
 * here. Every page under `/[locale]/` is then exported for it too.
 */
export const DICTIONARIES = { es } satisfies Record<string, Messages>;

export type AppLocale = keyof typeof DICTIONARIES;

export const LOCALES = Object.keys(DICTIONARIES) as AppLocale[];

export const DEFAULT_LOCALE: AppLocale = 'es';

export function isAppLocale(value: string | undefined): value is AppLocale {
  return value !== undefined && Object.hasOwn(DICTIONARIES, value);
}

/** localStorage key of the last locale the learner used (for pages without a locale prefix). */
export const LOCALE_STORAGE_KEY = 'reino:locale';
