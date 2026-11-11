import {
  allMissions,
  badgeScope,
  practiceOf,
  PROGRESS_EVENT_SCHEMA_VERSION,
  quizOf,
  type BadgeCondition,
  type BadgeConditionAtom,
  type CourseManifest,
  type Level,
  type Mission,
  type ProgressEvent,
  type ProgressEventOf,
} from '@reino/course-sdk';

import { activityOf, deriveCourse, type CourseProgress } from './course-progress.js';
import type { CourseFacts } from './facts.js';
import { normalizeEvents } from './normalize.js';
import { computeStreak, type StreakState } from './streak.js';
import { assertTimeZone, type Clock, type IdGenerator } from './time.js';

export interface EvaluateBadgesOptions {
  readonly clock: Clock;
  readonly newId: IdGenerator;
  /** IANA zone that cuts days for `streak` conditions. Default `UTC`. */
  readonly timeZone?: string;
}

interface Context {
  readonly course: CourseManifest;
  readonly facts: CourseFacts;
  readonly progress: CourseProgress;
  /** XP and streak over every loaded course, for atoms with `scope: 'global'`. */
  readonly global: { readonly xp: number; readonly streak: StreakState };
}

function levelMissions(level: Level): Mission[] {
  return level.boss === undefined ? [...level.missions] : [...level.missions, level.boss];
}

function levelById(course: CourseManifest, levelId: string): Level | undefined {
  return course.levels.find((level) => level.id === levelId);
}

function hasChecksPassed(
  { facts }: Context,
  atom: Extract<BadgeConditionAtom, { type: 'checks-passed' }>,
): boolean {
  return facts.verifications.some(({ event, receipt }) => {
    if (event.missionId !== atom.missionId || event.kind !== atom.purpose) return false;
    if (atom.checkIds !== undefined) {
      const passed = new Set(
        receipt.checks.filter((check) => check.status === 'passed').map((check) => check.id),
      );
      return atom.checkIds.every((id) => passed.has(id));
    }
    // Every check that applied to the learner (not skipped as not-applicable) must have passed,
    // optional ones included.
    const applicable = receipt.checks.filter(
      (check) => !(check.status === 'skipped' && check.skipReason === 'not-applicable'),
    );
    return applicable.length > 0 && applicable.every((check) => check.status === 'passed');
  });
}

function hasPerfectQuizzes(
  context: Context,
  atom: Extract<BadgeConditionAtom, { type: 'perfect-quizzes' }>,
): boolean {
  const level = levelById(context.course, atom.levelId);
  if (level === undefined) return false;
  const quizzes = levelMissions(level).flatMap((mission) => {
    const quiz = quizOf(mission);
    return quiz === undefined ? [] : [{ mission, quiz }];
  });
  if (quizzes.length === 0) return false;
  return quizzes.every(({ mission, quiz }) => {
    if (!context.facts.completions.has(mission.id)) return false;
    if (atom.withoutHints && (context.facts.hints.get(mission.id)?.size ?? 0) > 0) return false;
    const answers = context.facts.answers.get(mission.id) ?? [];
    // Perfect = one attempt (the first one when asked) where every question was answered right.
    const attempts = atom.firstAttempt ? [1] : [...new Set(answers.map((a) => a.attempt))];
    return attempts.some((attempt) =>
      quiz.questions.every((question) =>
        answers.some((a) => a.questionId === question.id && a.attempt === attempt && a.correct),
      ),
    );
  });
}

function evaluateAtom(context: Context, atom: BadgeConditionAtom): boolean {
  const { course, facts, progress } = context;
  switch (atom.type) {
    case 'mission-completed':
      return facts.completions.has(atom.missionId);
    case 'level-completed':
      return progress.completedLevelIds.includes(atom.levelId);
    case 'teardown-verified':
      return facts.teardowns.has(atom.missionId);
    case 'level-teardowns-verified': {
      const level = levelById(course, atom.levelId);
      if (level === undefined) return false;
      const required = levelMissions(level).filter(
        (mission) => practiceOf(mission)?.teardown !== undefined,
      );
      // A level without teardowns cannot satisfy "all its teardowns are verified".
      return required.length > 0 && required.every((mission) => facts.teardowns.has(mission.id));
    }
    case 'checks-passed':
      return hasChecksPassed(context, atom);
    case 'verifications': {
      // Every `verification.recorded` is an accepted receipt, re-verifications included.
      let total = 0;
      for (const count of facts.verificationCounts.values()) total += count;
      return total >= atom.minCount;
    }
    case 'perfect-quizzes':
      return hasPerfectQuizzes(context, atom);
    case 'completions-without-hints': {
      const count = allMissions(course).filter(
        (mission) =>
          atom.kinds.some((kind) => kind === mission.kind) &&
          facts.completions.get(mission.id)?.withoutHints === true,
      ).length;
      return count >= atom.minCount;
    }
    case 'streak':
      return (
        (badgeScope(atom) === 'global' ? context.global.streak : progress.streak).longest >=
        atom.days
      );
    case 'setting-recorded':
      return atom.key in facts.settings;
    case 'xp-total':
      return (badgeScope(atom) === 'global' ? context.global.xp : progress.xp) >= atom.minXp;
  }
}

function evaluateCondition(context: Context, condition: BadgeCondition): boolean {
  if (condition.type === 'all') return condition.of.every((atom) => evaluateAtom(context, atom));
  if (condition.type === 'any') return condition.of.some((atom) => evaluateAtom(context, atom));
  return evaluateAtom(context, condition);
}

/**
 * Badges of every course in `courses` whose condition holds now and that were not earned yet, as
 * new `badge.earned` events (each with the `courseId` of the course that declares the badge) for
 * the host to append. Pure: nothing is stored here.
 *
 * `streak` and `xp-total` atoms are course-scoped unless they say `scope: 'global'`: the global
 * ones use the XP and the streak over ALL the courses passed in, so pass every loaded course and
 * every event (not just one course). Events of unknown courses and orphans are ignored. Never
 * returns a badge that already has an event.
 */
export function evaluateBadges(
  courses: readonly CourseManifest[],
  events: readonly ProgressEvent[],
  options: EvaluateBadgesOptions,
): ProgressEventOf<'badge.earned'>[] {
  const timeZone = options.timeZone ?? 'UTC';
  assertTimeZone(timeZone);
  const now = options.clock();
  const { byCourse } = normalizeEvents(courses, events);
  const derived = courses.map((course) => ({
    course,
    ...deriveCourse(course, byCourse.get(course.id) ?? [], { now, timeZone }),
  }));
  const global = {
    xp: derived.reduce((sum, { progress }) => sum + progress.xp, 0),
    streak: computeStreak(
      derived.flatMap(({ facts }) => activityOf(facts)),
      { now, timeZone },
    ),
  };
  return derived.flatMap(({ course, facts, progress }) => {
    const context: Context = { course, facts, progress, global };
    return course.badges
      .filter((badge) => !facts.badges.has(badge.id) && evaluateCondition(context, badge.condition))
      .map((badge) => ({
        schemaVersion: PROGRESS_EVENT_SCHEMA_VERSION,
        id: options.newId(),
        courseId: course.id,
        courseVersion: course.version,
        at: now.toISOString(),
        type: 'badge.earned' as const,
        badgeId: badge.id,
      }));
  });
}
