import {
  allMissions,
  practiceOf,
  PROGRESS_EVENT_SCHEMA_VERSION,
  quizOf,
  receiptOutcome,
  type BadgeCondition,
  type BadgeConditionAtom,
  type CourseManifest,
  type Level,
  type Mission,
  type ProgressEvent,
  type ProgressEventOf,
} from '@reino/course-sdk';

import { deriveCourse, type CourseProgress } from './course-progress.js';
import type { CourseFacts } from './facts.js';
import { normalizeEvents } from './normalize.js';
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
  return facts.receipts.some(({ receipt }) => {
    if (receipt.missionId !== atom.missionId || receipt.kind !== atom.purpose) return false;
    if (atom.checkIds !== undefined) {
      const passed = new Set(
        receipt.checks.filter((check) => check.status === 'passed').map((check) => check.id),
      );
      return atom.checkIds.every((id) => passed.has(id));
    }
    // Every applicable check: skipped checks do not apply, optional ones must pass too.
    const applicable = receipt.checks.filter((check) => check.status !== 'skipped');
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
      const nonces = new Set(
        facts.receipts
          .filter(({ receipt }) => receiptOutcome(receipt).passed)
          .map(({ receipt }) => receipt.nonce),
      );
      return nonces.size >= atom.minCount;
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
      return progress.streak.longest >= atom.days;
    case 'setting-recorded':
      return atom.key in facts.settings;
    case 'xp-total':
      return progress.xp >= atom.minXp;
  }
}

function evaluateCondition(context: Context, condition: BadgeCondition): boolean {
  if (condition.type === 'all') return condition.of.every((atom) => evaluateAtom(context, atom));
  if (condition.type === 'any') return condition.of.some((atom) => evaluateAtom(context, atom));
  return evaluateAtom(context, condition);
}

/**
 * Badges of `course` whose condition holds now and that were not earned yet, as new
 * `badge.earned` events for the host to append. Pure: nothing is stored here. Course-scoped:
 * `xp-total` is the XP of this course and `streak` uses its mission completions. Events of
 * other courses and orphans are ignored. Never returns a badge that already has an event.
 */
export function evaluateBadges(
  course: CourseManifest,
  events: readonly ProgressEvent[],
  options: EvaluateBadgesOptions,
): ProgressEventOf<'badge.earned'>[] {
  const timeZone = options.timeZone ?? 'UTC';
  assertTimeZone(timeZone);
  const now = options.clock();
  const { byCourse } = normalizeEvents([course], events);
  const { progress, facts } = deriveCourse(course, byCourse.get(course.id) ?? [], {
    now,
    timeZone,
  });
  const context: Context = { course, facts, progress };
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
}
