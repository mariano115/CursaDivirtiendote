'use client';

import { AppShell, Brand, Tag, XpBar } from '@reino/ui';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { useI18n } from '@/i18n/I18nProvider';
import { routes } from '@/platform/routes';
import { useProgress } from '@/progress/ProgressProvider';
import { setTheme, useThemeName } from '@/theme/theme';

function ThemeToggle() {
  const { t } = useI18n();
  const theme = useThemeName();
  const current = t(theme === 'dark' ? 'theme.dark' : 'theme.light');
  return (
    <button
      type="button"
      className="site-theme-toggle"
      aria-label={`${current}. ${t('theme.toggle')}`}
      onClick={() => {
        setTheme(theme === 'dark' ? 'light' : 'dark');
      }}
    >
      <span aria-hidden="true">{theme === 'dark' ? '🌙' : '☀️'}</span>
      <span suppressHydrationWarning>{current}</span>
    </button>
  );
}

function Hud() {
  const { t, tx } = useI18n();
  const { progress, entries } = useProgress();
  const { level, streak } = progress.global;
  const ranked = entries.flatMap((entry) => {
    const rank = progress.courses[entry.manifest.id]?.rank;
    return rank === undefined ? [] : [{ entry, rank }];
  });
  const nextLevel = level.level + 1;
  return (
    <div className="rk-stack site-hud">
      {ranked.length === 0 ? (
        <p className="site-hud__rank">
          <span aria-hidden="true">🛡️ </span>
          {t('hud.noRank')}
        </p>
      ) : (
        ranked.map(({ entry, rank }) => (
          <p className="site-hud__rank" key={entry.manifest.id}>
            <span aria-hidden="true">🛡️ </span>
            {t('hud.rank', { rank: tx(rank.title, entry.manifest.locales.default) })}
            {ranked.length > 1 ? (
              <span className="rk-muted">
                {' '}
                · {tx(entry.manifest.title, entry.manifest.locales.default)}
              </span>
            ) : null}
          </p>
        ))
      )}
      <XpBar
        caption={t('hud.level', { level: level.level })}
        amount={
          level.nextLevelXp === undefined
            ? t('hud.xpTotal', { xp: level.xp })
            : t('hud.xpToNext', {
                current: level.xpIntoLevel,
                total: level.nextLevelXp - level.levelStartXp,
              })
        }
        value={level.fraction * 100}
        max={100}
        label={
          level.nextLevelXp === undefined ? t('hud.xpBarMax') : t('hud.xpBar', { level: nextLevel })
        }
        valueText={t('hud.xpTotal', { xp: level.xp })}
      />
      <div>
        <Tag icon="🔥">
          {streak.current > 0 ? t('hud.streak', { count: streak.current }) : t('hud.streakNone')}
        </Tag>
      </div>
    </div>
  );
}

/** Page frame: brand, theme toggle, learner HUD and main navigation around the page content. */
export function SiteShell({ children }: { readonly children: ReactNode }) {
  const { t, locale } = useI18n();
  const { storageMode } = useProgress();
  const pathname = usePathname();
  const links = [
    { href: routes.home(locale), label: t('nav.map'), icon: '🗺️' },
    { href: routes.profile(locale), label: t('nav.profile'), icon: '👤' },
    { href: routes.claim(), label: t('nav.claim'), icon: '📜' },
  ];
  const here = pathname.endsWith('/') ? pathname : `${pathname}/`;
  return (
    <AppShell
      skipLabel={t('site.skip')}
      brand={
        <Link className="rk-brand" href={routes.home(locale)}>
          <Brand title={t('site.title')} subtitle={t('site.subtitle')} />
        </Link>
      }
      brandActions={<ThemeToggle />}
      hud={<Hud />}
      hudLabel={t('hud.label')}
      navLabel={t('nav.label')}
      nav={
        <ul className="rk-nav">
          {links.map((link) => (
            <li key={link.href}>
              <Link
                className="rk-nav__link"
                href={link.href}
                aria-current={here === link.href ? 'page' : undefined}
              >
                <span aria-hidden="true">{link.icon}</span>
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      }
    >
      {storageMode === 'memory' ? (
        <p className="site-notice" role="status">
          {t('site.storageUnavailable')}
        </p>
      ) : null}
      {children}
    </AppShell>
  );
}
