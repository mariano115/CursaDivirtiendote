import type { ContentRef, I18nText } from '@reino/course-sdk';

/** Spanish text (the only locale of the course for now; `en` can be added per key later). */
export function t(es: string): I18nText {
  return { es };
}

/** Reference to the MDX content of a mission, relative to the package root. */
export function mdx(levelId: string, file: string): ContentRef {
  return { format: 'mdx', src: { es: `content/es/${levelId}/${file}.mdx` } };
}
