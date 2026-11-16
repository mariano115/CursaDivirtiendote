import { allMissions, type CourseManifest, type Level, type Mission } from '@reino/course-sdk';
import type { CourseProgress, MissionProgress } from '@reino/engine';
import type { ProgressStatus } from '@reino/ui';

export interface LocatedMission {
  readonly mission: Mission;
  readonly level: Level;
}

export function levelMissions(level: Level): Mission[] {
  return level.boss === undefined ? [...level.missions] : [...level.missions, level.boss];
}

export function locateMission(manifest: CourseManifest, missionId: string): LocatedMission | undefined {
  for (const level of manifest.levels) {
    const mission = levelMissions(level).find((candidate) => candidate.id === missionId);
    if (mission !== undefined) return { mission, level };
  }
  return undefined;
}

export function missionStatus(progress: MissionProgress | undefined): ProgressStatus {
  return progress?.status ?? 'locked';
}

/**
 * Status of a region of the map: completed (boss defeated, or every mission when there is no
 * boss), in progress (some mission completed), available (some mission unlocked) or locked.
 */
export function regionStatus(level: Level, course: CourseProgress | undefined): ProgressStatus {
  if (course === undefined) return 'locked';
  if (course.completedLevelIds.includes(level.id)) return 'completed';
  const statuses = levelMissions(level).map((mission) => course.missions[mission.id]?.status);
  if (statuses.includes('completed')) return 'in-progress';
  if (statuses.includes('available')) return 'available';
  return 'locked';
}

/** The recommended next mission: the first unlocked, not completed mission in map order. */
export function nextMission(
  manifest: CourseManifest,
  course: CourseProgress | undefined,
): LocatedMission | undefined {
  const id = course?.availableMissionIds[0];
  return id === undefined ? undefined : locateMission(manifest, id);
}

/** Prerequisites of a mission that are not completed yet, in map order. */
export function missingPrerequisites(
  manifest: CourseManifest,
  mission: Mission,
  course: CourseProgress | undefined,
): Mission[] {
  return allMissions(manifest).filter(
    (candidate) =>
      mission.prerequisites.includes(candidate.id) &&
      course?.missions[candidate.id]?.status !== 'completed',
  );
}
