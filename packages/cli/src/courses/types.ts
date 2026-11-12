import type { CourseManifest, CourseRuntimeModule, VerifierSpec } from '@reino/course-sdk';

/**
 * Everything the CLI needs from one course (docs/adr/0007): the browser-safe manifest and
 * verifier specs, the read-only predicate exported next to the specs, and the Node-only runtime
 * module with the executable verifiers.
 *
 * The services a runtime builds are opaque to the CLI (`unknown`): it only hands them back to the
 * verifiers and to `describeSubject` of the same course.
 */
export interface RegisteredCourse {
  readonly manifest: CourseManifest;
  readonly verifierSpecs: readonly VerifierSpec[];
  /**
   * The course's own definition of a read-only permission (exported by its verifier specs module
   * as `isReadOnlyPermission`). Required as soon as any verifier declares permissions: without it
   * the CLI cannot prove the verifier is read-only and refuses to run it.
   */
  readonly isReadOnlyPermission?: (permission: string) => boolean;
  readonly runtime: CourseRuntimeModule;
}

/** The list of courses the CLI knows. Injected into the CLI core, so tests pass their own. */
export type CourseRegistry = readonly RegisteredCourse[];
