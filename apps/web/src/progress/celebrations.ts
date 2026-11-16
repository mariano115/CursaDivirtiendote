import { allMissions, type CourseManifest } from '@reino/course-sdk';
import type { DerivedProgress } from '@reino/engine';

/** Something worth celebrating that happened between two derived states. */
export type Celebration =
  | { readonly kind: 'mission'; readonly courseId: string; readonly missionId: string; readonly xp: number }
  | { readonly kind: 'boss'; readonly courseId: string; readonly missionId: string }
  | {
      readonly kind: 'teardown';
      readonly courseId: string;
      readonly missionId: string;
      readonly bonusXp: number;
    }
  | { readonly kind: 'badge'; readonly courseId: string; readonly badgeId: string }
  | { readonly kind: 'rank'; readonly courseId: string; readonly rankId: string }
  | { readonly kind: 'level'; readonly level: number };

/** Kinds that deserve the full celebration dialog; the rest are announced with a toast. */
export function isMajor(celebration: Celebration): boolean {
  return celebration.kind !== 'mission' && celebration.kind !== 'teardown';
}

/**
 * What changed between two derived states: missions completed, bosses defeated, cleanups
 * verified, badges earned, ranks obtained and global levels gained. Pure.
 */
export function diffCelebrations(
  before: DerivedProgress,
  after: DerivedProgress,
  manifests: readonly CourseManifest[],
): Celebration[] {
  const result: Celebration[] = [];
  for (const manifest of manifests) {
    const courseId = manifest.id;
    const previous = before.courses[courseId];
    const current = after.courses[courseId];
    if (current === undefined) continue;
    const missions = new Map(allMissions(manifest).map((mission) => [mission.id, mission]));

    for (const missionId of current.completedMissionIds) {
      if (previous?.completedMissionIds.includes(missionId) === true) continue;
      const xp = current.missions[missionId]?.xp ?? 0;
      result.push({ kind: 'mission', courseId, missionId, xp });
      if (missions.get(missionId)?.kind === 'boss') result.push({ kind: 'boss', courseId, missionId });
    }
    for (const missionId of current.verifiedTeardownIds) {
      if (previous?.verifiedTeardownIds.includes(missionId) === true) continue;
      const bonusXp = current.missions[missionId]?.bonusXp ?? 0;
      result.push({ kind: 'teardown', courseId, missionId, bonusXp });
    }
    const hadBadges = new Set(previous?.badges.map((badge) => badge.badgeId));
    for (const badge of current.badges)
      if (!hadBadges.has(badge.badgeId))
        result.push({ kind: 'badge', courseId, badgeId: badge.badgeId });
    const hadRanks = new Set(previous?.ranksEarned.map((rank) => rank.id));
    for (const rank of current.ranksEarned)
      if (!hadRanks.has(rank.id)) result.push({ kind: 'rank', courseId, rankId: rank.id });
  }
  if (after.global.level.level > before.global.level.level)
    result.push({ kind: 'level', level: after.global.level.level });
  return result;
}
