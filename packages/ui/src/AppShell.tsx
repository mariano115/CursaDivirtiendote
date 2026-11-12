import type { ReactNode } from 'react';

import { Crest } from './icons.js';

export interface AppShellProps {
  /** Text of the "skip to content" link. */
  readonly skipLabel: string;
  /** Brand block (see `Brand`), usually wrapped in a link to the home page. */
  readonly brand: ReactNode;
  /** Controls next to the brand, e.g. the theme toggle. */
  readonly brandActions?: ReactNode;
  /** Learner HUD: rank, XP and streak. */
  readonly hud?: ReactNode;
  readonly hudLabel?: string | undefined;
  /** Main navigation (see the `rk-nav` classes). */
  readonly nav?: ReactNode;
  readonly navLabel?: string | undefined;
  readonly mainId?: string | undefined;
  readonly children: ReactNode;
}

/**
 * Page frame of direction C: a sticky sidebar (brand, HUD, navigation) next to the content on wide
 * screens, stacked above it on narrow ones.
 */
export function AppShell({
  skipLabel,
  brand,
  brandActions,
  hud,
  hudLabel,
  nav,
  navLabel,
  mainId = 'main',
  children,
}: AppShellProps) {
  return (
    <>
      <a className="rk-skip" href={`#${mainId}`}>
        {skipLabel}
      </a>
      <div className="rk-shell">
        <div className="rk-shell__side">
          <header className="rk-box rk-box--brand">
            {brand}
            {brandActions}
          </header>
          {hud !== undefined && hud !== null ? (
            <section className="rk-box" aria-label={hudLabel}>
              {hud}
            </section>
          ) : null}
          {nav !== undefined && nav !== null ? (
            <nav className="rk-box" aria-label={navLabel}>
              {nav}
            </nav>
          ) : null}
        </div>
        <main id={mainId} className="rk-shell__main" tabIndex={-1}>
          {children}
        </main>
      </div>
    </>
  );
}

export interface BrandProps {
  readonly title: ReactNode;
  readonly subtitle?: ReactNode;
}

/** Crest plus site title. Wrap it in a link with the class `rk-brand`. */
export function Brand({ title, subtitle }: BrandProps) {
  return (
    <>
      <Crest />
      <span>
        <span className="rk-brand__title">{title}</span>
        {subtitle !== undefined && subtitle !== null ? (
          <span className="rk-brand__subtitle">{subtitle}</span>
        ) : null}
      </span>
    </>
  );
}
