/**
 * Server-side loader of course content (docs/adr/0008). It reads the files a `ContentRef` points
 * to, from the directory of the course, and compiles them. It uses the file system, so it only
 * runs while the site is built (or in the dev server): never import it from a client component.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { isSafeRelativePath, type ContentRef } from '@reino/course-sdk';
import type { ReactElement } from 'react';

import type { ContentSource, CourseEntry } from '@/courses/types';

import { compileContent } from './compile-content';
import { contentComponents } from './content-components';

/** Directory that `ContentRef` paths are relative to. The build runs from the app root. */
export function contentRoot(source: ContentSource, appRoot: string = process.cwd()): string {
  return source.kind === 'package'
    ? path.join(appRoot, 'node_modules', ...source.packageName.split('/'))
    : path.join(appRoot, source.directory);
}

/** Path of the document for a locale: the locale, the course default, or the first one. */
export function contentPathFor(
  ref: ContentRef,
  locale: string,
  defaultLocale: string,
): string | undefined {
  return ref.src[locale] ?? ref.src[defaultLocale] ?? Object.values(ref.src)[0];
}

export async function readContent(source: ContentSource, relativePath: string): Promise<string> {
  if (!isSafeRelativePath(relativePath))
    throw new Error(`Content path "${relativePath}" is not a safe relative path.`);
  const file = path.join(contentRoot(source), relativePath);
  try {
    return await readFile(file, 'utf8');
  } catch (error) {
    throw new Error(
      `Could not read course content "${relativePath}" (${file}): ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
}

/** Reads and compiles the document of a `ContentRef` for a locale. */
export async function loadContent(
  entry: CourseEntry,
  ref: ContentRef | undefined,
  locale: string,
): Promise<ReactElement | undefined> {
  if (ref === undefined) return undefined;
  const relativePath = contentPathFor(ref, locale, entry.manifest.locales.default);
  if (relativePath === undefined) return undefined;
  const source = await readContent(entry.content, relativePath);
  try {
    return await compileContent(source, { format: ref.format, components: contentComponents });
  } catch (error) {
    throw new Error(
      `Could not compile "${relativePath}" of course "${entry.manifest.id}": ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
}
