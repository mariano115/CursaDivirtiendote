import {
  allMissions,
  resolveSettings,
  type CourseManifest,
  type I18nText,
  type Level,
  type Mission,
  type ProgressEvent,
} from '@reino/course-sdk';

import { collectFacts, type CourseFacts } from './facts.js';
import { computeStreak, type StreakOptions, type StreakState } from './streak.js';

export type MissionStatus = 'locked' | 'available' | 'completed';

export interface MissionProgress {
  readonly missionId: string;
  readonly levelId: string;
  readonly status: MissionStatus;
  /** XP of the first completion (the event's snapshot, capped at the manifest XP), 0 if not completed. */
  readonly xp: number;
  readonly completedAt: string | undefined;
  readonly hintsUsed: number;
  /** Accepted receipts of the mission (`verification.recorded`), re-verifications included. */
  readonly verificationCount: number;
  /** A verified cleanup (`teardown.verified`) exists for the mission. */
  readonly teardownVerified: boolean;
  readonly bonusXp: number;
  /** Required settings the mission declares that are still unknown (no value, no default). */
  readonly missingSettings: readonly string[];
  readonly selfChecksDeclared: readonly string[];
}

export interface LevelProgress {
  readonly levelId: string;
  /** Boss defeated, or every mission completed when the level has no boss. */
  readonly completed: boolean;
  readonly completedAt: string | undefined;
  readonly missionsCompleted: number;
  /** Missions of the level, boss included. */
  readonly missionsTotal: number;
}

export interface RankInfo {
  readonly id: string;
  readonly title: I18nText;
  /** Level that granted it; `undefined` for the starting rank. */
  readonly levelId: string | undefined;
}

export interface SkillProgress {
  readonly skillId: string;
  readonly parentId: string | undefined;
  readonly missionsTotal: number;
  readonly missionsCompleted: number;
  /** 0 to 1 (0 when no mission trains the skill). */
  readonly fraction: number;
}

export interface EarnedBadge {
  readonly courseId: string;
  readonly badgeId: string;
  readonly at: string;
  readonly eventId: string;
}

export interface CourseProgress {
  readonly courseId: string;
  readonly courseVersion: string;
  /** Mission XP plus teardown bonuses. */
  readonly xp: number;
  readonly missionXp: number;
  readonly bonusXp: number;
  readonly missions: Readonly<Record<string, MissionProgress>>;
  readonly completedMissionIds: readonly string[];
  /** Missions with a verified cleanup. */
  readonly verifiedTeardownIds: readonly string[];
  /** Prerequisites met and not completed yet. */
  readonly availableMissionIds: readonly string[];
  /** Some prerequisite is missing. */
  readonly lockedMissionIds: readonly string[];
  /** Completed plus available. */
  readonly unlockedMissionIds: readonly string[];
  readonly levels: readonly LevelProgress[];
  readonly completedLevelIds: readonly string[];
  /** Rank of the last completed level that grants one; else the starting rank, if any. */
  readonly rank: RankInfo | undefined;
  /** Ranks granted so far, in level order. */
  readonly ranksEarned: readonly RankInfo[];
  readonly badges: readonly EarnedBadge[];
  /** Effective learner settings (recorded value or the course default). */
  readonly settings: Readonly<Record<string, string>>;
  /** Required settings of the course without a value. */
  readonly missingRequiredSettings: readonly string[];
  readonly skills: readonly SkillProgress[];
  readonly streak: StreakState;
}

/** Instants of the activities that count for streaks: first completion of each mission. */
export function activityOf(facts: CourseFacts): string[] {
  return [...facts.completions.values()].map((fact) => fact.event.at);
}

function levelMissions(level: Level): Mission[] {
  return level.boss === undefined ? [...level.missions] : [...level.missions, level.boss];
}

/** Derives the progress of one course from its (sorted, deduplicated, non-orphan) events. */
export function deriveCourse(
  course: CourseManifest,
  events: readonly ProgressEvent[],
  streakOptions: StreakOptions,
): { readonly progress: CourseProgress; readonly facts: CourseFacts } {
  const facts = collectFacts(course, events);
  const settings = resolveSettings(course.settings ?? [], facts.settings);
  const missingRequiredSettings = (course.settings ?? [])
    .filter((setting) => setting.required && settings[setting.key] === undefined)
    .map((setting) => setting.key);

  const missions: Record<string, MissionProgress> = {};
  for (const level of course.levels) {
    for (const mission of levelMissions(level)) {
      const completion = facts.completions.get(mission.id);
      const teardown = facts.teardowns.get(mission.id);
      const declared = mission.kind === 'lesson' ? (mission.declaresSettings?.settings ?? []) : [];
      const unmet = mission.prerequisites.some((id) => !facts.completions.has(id));
      missions[mission.id] = {
        missionId: mission.id,
        levelId: level.id,
        status: completion !== undefined ? 'completed' : unmet ? 'locked' : 'available',
        xp: completion?.xp ?? 0,
        completedAt: completion?.event.at,
        hintsUsed: facts.hints.get(mission.id)?.size ?? 0,
        verificationCount: facts.verificationCounts.get(mission.id) ?? 0,
        teardownVerified: teardown !== undefined,
        bonusXp: teardown?.bonusXp ?? 0,
        missingSettings: declared.filter((key) => missingRequiredSettings.includes(key)),
        selfChecksDeclared: [...(facts.selfChecks.get(mission.id) ?? [])].sort(),
      };
    }
  }

  const ids = (status: MissionStatus): string[] =>
    allMissions(course)
      .map((mission) => mission.id)
      .filter((id) => missions[id]?.status === status);
  const completedMissionIds = ids('completed');
  const availableMissionIds = ids('available');

  const levels: LevelProgress[] = course.levels.map((level) => {
    const all = levelMissions(level);
    const done = all.filter((mission) => facts.completions.has(mission.id));
    const deciding = level.boss === undefined ? all : [level.boss];
    const completed = deciding.every((mission) => facts.completions.has(mission.id));
    const instants = deciding.map((mission) => facts.completions.get(mission.id)?.event.at ?? '');
    return {
      levelId: level.id,
      completed,
      completedAt: completed
        ? instants.reduce((a, b) => (Date.parse(a) > Date.parse(b) ? a : b))
        : undefined,
      missionsCompleted: done.length,
      missionsTotal: all.length,
    };
  });

  const ranksEarned: RankInfo[] = [];
  course.levels.forEach((level, index) => {
    if (level.grantsRank !== undefined && levels[index]?.completed === true) {
      ranksEarned.push({ ...level.grantsRank, levelId: level.id });
    }
  });
  const startingRank = course.theme?.startingRank;
  const rank =
    ranksEarned.at(-1) ??
    (startingRank === undefined ? undefined : { ...startingRank, levelId: undefined });

  const skills: SkillProgress[] = course.skills.map((skill) => {
    const training = allMissions(course).filter((mission) => mission.skills.includes(skill.id));
    const done = training.filter((mission) => facts.completions.has(mission.id)).length;
    return {
      skillId: skill.id,
      parentId: skill.parent,
      missionsTotal: training.length,
      missionsCompleted: done,
      fraction: training.length === 0 ? 0 : done / training.length,
    };
  });

  const missionXp = [...facts.completions.values()].reduce((sum, fact) => sum + fact.xp, 0);
  const bonusXp = [...facts.teardowns.values()].reduce((sum, fact) => sum + fact.bonusXp, 0);

  const progress: CourseProgress = {
    courseId: course.id,
    courseVersion: course.version,
    xp: missionXp + bonusXp,
    missionXp,
    bonusXp,
    missions,
    completedMissionIds,
    verifiedTeardownIds: allMissions(course)
      .map((mission) => mission.id)
      .filter((id) => facts.teardowns.has(id)),
    availableMissionIds,
    lockedMissionIds: ids('locked'),
    unlockedMissionIds: [...completedMissionIds, ...availableMissionIds],
    levels,
    completedLevelIds: levels.filter((level) => level.completed).map((level) => level.levelId),
    rank,
    ranksEarned,
    badges: [...facts.badges.values()].map((event) => ({
      courseId: course.id,
      badgeId: event.badgeId,
      at: event.at,
      eventId: event.id,
    })),
    settings,
    missingRequiredSettings,
    skills,
    streak: computeStreak(activityOf(facts), streakOptions),
  };
  return { progress, facts };
}
