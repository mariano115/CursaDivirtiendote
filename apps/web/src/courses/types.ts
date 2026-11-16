import type { CourseManifest, VerifierSpec } from '@reino/course-sdk';

/**
 * Where the long-form content (MDX/Markdown) of a course lives. `ContentRef` paths of the manifest
 * are relative to this root. The files are read and compiled at build time, on the server side of
 * the app (see docs/adr/0008 and src/content/load-content.ts); nothing here runs in the browser.
 */
export type ContentSource =
  /** A course package of the workspace: the root is the package directory. */
  | { readonly kind: 'package'; readonly packageName: string }
  /** A directory of this app (the fixture course): relative to the app root. */
  | { readonly kind: 'app-directory'; readonly directory: string };

/** One course as the web consumes it: browser-safe data plus where to load its content from. */
export interface CourseEntry {
  readonly manifest: CourseManifest;
  /** Declarative verifier specs (never the executable runtime of the course). */
  readonly verifierSpecs: readonly VerifierSpec[];
  readonly content: ContentSource;
}
