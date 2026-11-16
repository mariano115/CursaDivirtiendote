'use client';

import { useSyncExternalStore } from 'react';

export type ThemeName = 'dark' | 'light';

/** localStorage key of the theme the learner chose. Also read by the inline script of the layout. */
export const THEME_STORAGE_KEY = 'reino:theme';

/**
 * Inline script that applies the stored theme before the first paint (no flash). Dark is the
 * default: the attribute is only set for the light theme.
 */
export const THEME_INIT_SCRIPT = `try{if(localStorage.getItem('${THEME_STORAGE_KEY}')==='light')document.documentElement.setAttribute('data-theme','light')}catch(e){}`;

function readTheme(): ThemeName {
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => {
    observer.disconnect();
  };
}

/** Current theme, kept in sync with the `data-theme` attribute of the root element. */
export function useThemeName(): ThemeName {
  return useSyncExternalStore(subscribe, readTheme, () => 'dark');
}

/** Switches the theme and remembers the choice. */
export function setTheme(theme: ThemeName): void {
  if (theme === 'light') document.documentElement.setAttribute('data-theme', 'light');
  else document.documentElement.removeAttribute('data-theme');
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Storage unavailable: the theme still changes for this visit.
  }
}
