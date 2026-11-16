import type { CourseEntry } from '../types';
import { fixtureManifest } from './manifest';
import { fixtureVerifierSpecs } from './verifier-specs';

/** The fixture course, shaped like any other registry entry. */
export const fixtureCourse: CourseEntry = {
  manifest: fixtureManifest,
  verifierSpecs: fixtureVerifierSpecs,
  content: { kind: 'app-directory', directory: 'src/courses/fixture' },
};
