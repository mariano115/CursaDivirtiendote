/**
 * The ONLY file of the CLI allowed to import course packages (docs/adr/0007, enforced by
 * scripts/eslint-dependency-rules.mjs). The rest of the CLI receives this list by injection.
 *
 * To register a course (for example `@reino/course-aws`):
 *
 * 1. Add it to packages/cli/package.json: `"@reino/course-aws": "workspace:*"`.
 * 2. Import its three entry points here and add one entry to `courseRegistry`:
 *
 *    import { manifest, verifierSpecs, isReadOnlyPermission } from '@reino/course-aws';
 *    import * as awsRuntime from '@reino/course-aws/runtime';
 *
 *    export const courseRegistry: CourseRegistry = [
 *      { manifest, verifierSpecs, isReadOnlyPermission, runtime: awsRuntime },
 *    ];
 *
 * With a single registered course, `--course` is optional.
 */
import type { CourseRegistry } from './types.js';

export const courseRegistry: CourseRegistry = [];
