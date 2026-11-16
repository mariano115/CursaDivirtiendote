/**
 * Course registry of the web app: the ONLY file that may import course packages (enforced by
 * ESLint, see scripts/eslint-dependency-rules.mjs). Everything else reads courses from here.
 *
 * To register a course package (apps/web/README.md has the full steps):
 *
 *   1. Add it to the dependencies of apps/web: `"@reino/course-<id>": "workspace:*"`.
 *   2. Import its browser-safe entry here, NEVER its `runtime`:
 *        import { manifest, verifierSpecs } from '@reino/course-<id>';
 *   3. Add one entry to `REAL_COURSES`:
 *        { manifest, verifierSpecs, content: { kind: 'package', packageName: '@reino/course-<id>' } }
 */
import { fixtureCourse } from './fixture/index';
import type { CourseEntry } from './types';

export type { ContentSource, CourseEntry } from './types';

/** Real courses, in the order they are shown on the map. */
const REAL_COURSES: readonly CourseEntry[] = [];

/**
 * The fixture course is for development and tests. It is registered when
 * `NEXT_PUBLIC_REINO_FIXTURE_COURSE` is `1`; never when it is `0`; and otherwise outside production
 * builds, or while no real course is registered (so the app is never empty).
 */
function includeFixture(realCourseCount: number): boolean {
  const flag = process.env.NEXT_PUBLIC_REINO_FIXTURE_COURSE;
  if (flag === '1') return true;
  if (flag === '0') return false;
  return process.env.NODE_ENV !== 'production' || realCourseCount === 0;
}

/** Every course the app loads. `deriveProgress` and `evaluateBadges` always receive all of them. */
export const courses: readonly CourseEntry[] = includeFixture(REAL_COURSES.length)
  ? [...REAL_COURSES, fixtureCourse]
  : REAL_COURSES;

export function findCourse(courseId: string): CourseEntry | undefined {
  return courses.find((course) => course.manifest.id === courseId);
}
