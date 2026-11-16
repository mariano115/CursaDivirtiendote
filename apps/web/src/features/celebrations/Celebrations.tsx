'use client';

import { allMissions } from '@reino/course-sdk';
import { Button, Dialog, Shield, useToast } from '@reino/ui';
import { useEffect } from 'react';

import type { CourseEntry } from '@/courses/types';
import { useI18n, type I18n } from '@/i18n/I18nProvider';
import { isMajor, type Celebration } from '@/progress/celebrations';
import { useProgress } from '@/progress/ProgressProvider';

/** One line of text for a celebration. */
export function describeCelebration(
  celebration: Celebration,
  entries: readonly CourseEntry[],
  { t, tx }: Pick<I18n, 't' | 'tx'>,
): string {
  if (celebration.kind === 'level') return t('celebration.level', { level: celebration.level });
  const manifest = entries.find((entry) => entry.manifest.id === celebration.courseId)?.manifest;
  const fallback = manifest?.locales.default;
  const mission =
    'missionId' in celebration && manifest !== undefined
      ? allMissions(manifest).find((candidate) => candidate.id === celebration.missionId)
      : undefined;
  const missionTitle = mission === undefined ? '' : tx(mission.title, fallback);
  switch (celebration.kind) {
    case 'mission':
      return t('celebration.mission', { mission: missionTitle, xp: celebration.xp });
    case 'boss':
      return t('celebration.boss', {
        creature: mission?.kind === 'boss' ? tx(mission.creature.name, fallback) : missionTitle,
      });
    case 'teardown':
      return t('celebration.teardown', { mission: missionTitle, xp: celebration.bonusXp });
    case 'badge': {
      const badge = manifest?.badges.find((candidate) => candidate.id === celebration.badgeId);
      return t('celebration.badge', {
        badge: badge === undefined ? celebration.badgeId : tx(badge.name, fallback),
      });
    }
    case 'rank': {
      const rank = manifest?.levels
        .map((level) => level.grantsRank)
        .find((candidate) => candidate?.id === celebration.rankId);
      return t('celebration.rank', {
        rank: rank === undefined ? celebration.rankId : tx(rank.title, fallback),
      });
    }
  }
}

/**
 * Shows what the learner just achieved. A plain mission or cleanup is a toast; a badge, a rank, a
 * global level or a defeated boss opens a dialog with everything that happened. The entrance
 * animation is CSS only and is switched off by `prefers-reduced-motion`.
 */
export function Celebrations() {
  const i18n = useI18n();
  const { t } = i18n;
  const { celebrations, dismissCelebrations, entries } = useProgress();
  const toast = useToast();
  const major = celebrations.some(isMajor);

  useEffect(() => {
    if (celebrations.length === 0 || major) return;
    for (const celebration of celebrations)
      toast.push({
        tone: 'ok',
        title: t(celebration.kind === 'teardown' ? 'celebration.teardownToast' : 'celebration.missionToast'),
        description: describeCelebration(celebration, entries, i18n),
      });
    dismissCelebrations();
  }, [celebrations, major, toast, t, entries, i18n, dismissCelebrations]);

  return (
    <Dialog
      open={major}
      onClose={dismissCelebrations}
      title={t('celebration.title')}
      className="celebration"
      actions={
        <Button autoFocus onClick={dismissCelebrations}>
          {t('common.continue')}
        </Button>
      }
    >
      <div className="celebration__crest" aria-hidden="true">
        <Shield earned />
      </div>
      <ul className="celebration__list" aria-label={t('celebration.listLabel')}>
        {celebrations.map((celebration, index) => (
          <li key={index} className={isMajor(celebration) ? 'celebration__major' : undefined}>
            {describeCelebration(celebration, entries, i18n)}
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
