import { practiceOf, type I18nText } from '@reino/course-sdk';

import type { CourseRegistry, RegisteredCourse } from '../courses/types.js';
import type { Messages } from '../i18n/index.js';
import { resolveCourse } from './course.js';

export interface ListedMission {
  readonly id: string;
  readonly title: I18nText;
  readonly kind: string;
  readonly verifierId: string;
  readonly teardownVerifierId?: string;
}

export interface ListReport {
  readonly course: RegisteredCourse;
  readonly levels: readonly {
    readonly id: string;
    readonly title: I18nText;
    readonly missions: readonly ListedMission[];
  }[];
}

/** Levels of the course with their verifiable missions (practices and practice bosses). */
export function runList(
  registry: CourseRegistry,
  courseId: string | undefined,
  m: Messages,
): ListReport {
  const course = resolveCourse(registry, courseId, m);
  const levels = course.manifest.levels.map((level) => {
    const missions = level.boss === undefined ? level.missions : [...level.missions, level.boss];
    return {
      id: level.id,
      title: level.title,
      missions: missions.flatMap((mission): ListedMission[] => {
        const practice = practiceOf(mission);
        if (practice === undefined) return [];
        return [
          {
            id: mission.id,
            title: mission.title,
            kind: mission.kind,
            verifierId: practice.verifierId,
            ...(practice.teardown !== undefined
              ? { teardownVerifierId: practice.teardown.verifierId }
              : {}),
          },
        ];
      }),
    };
  });
  return { course, levels };
}
