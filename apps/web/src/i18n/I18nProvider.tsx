'use client';

import type { I18nText } from '@reino/course-sdk';
import { usePathname } from 'next/navigation';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { DEFAULT_LOCALE, isAppLocale, LOCALE_STORAGE_KEY, type AppLocale } from './config';
import { createTranslator, localize, type Translate } from './translate';

export interface I18n {
  readonly locale: AppLocale;
  /** Interface message by key. */
  readonly t: Translate;
  /** Text of a course (`I18nText`) in the active locale, falling back to the course default. */
  readonly tx: (text: I18nText, courseDefaultLocale?: string) => string;
}

function createI18n(locale: AppLocale): I18n {
  return {
    locale,
    t: createTranslator(locale),
    tx: (text, courseDefaultLocale) => localize(text, locale, courseDefaultLocale, DEFAULT_LOCALE),
  };
}

const I18nContext = createContext<I18n>(createI18n(DEFAULT_LOCALE));

/** Locale prefix of a path (`/es/profile` -> `es`), if it is a known locale. */
export function localeOfPath(pathname: string | null): AppLocale | undefined {
  const first = pathname?.split('/')[1];
  return isAppLocale(first) ? first : undefined;
}

export interface I18nProviderProps {
  /** Forces a locale (tests). By default it comes from the URL prefix. */
  readonly locale?: AppLocale | undefined;
  readonly children: ReactNode;
}

/**
 * Active locale: the `/[locale]/` prefix of the URL. Pages without prefix (`/claim`) use the last
 * locale the learner visited, remembered in localStorage, or the default one.
 */
export function I18nProvider({ locale: forced, children }: I18nProviderProps) {
  const fromPath = localeOfPath(usePathname());
  const [remembered, setRemembered] = useState<AppLocale | undefined>(undefined);
  const locale = forced ?? fromPath ?? remembered ?? DEFAULT_LOCALE;

  useEffect(() => {
    try {
      if (fromPath !== undefined) window.localStorage.setItem(LOCALE_STORAGE_KEY, fromPath);
      else {
        const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY) ?? undefined;
        // A browser-only preference can only be read after hydration.
        if (isAppLocale(stored)) setRemembered(stored);
      }
    } catch {
      // Storage unavailable: the default locale is used.
    }
  }, [fromPath]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const value = useMemo(() => createI18n(locale), [locale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  return useContext(I18nContext);
}
