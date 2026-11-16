import { evaluate, type EvaluateOptions } from '@mdx-js/mdx';
import type { MDXComponents } from 'mdx/types';
import type { ReactElement } from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import remarkGfm from 'remark-gfm';

import { remarkCourseContent } from './remark-course-content';

export interface CompileContentOptions {
  readonly format: 'mdx' | 'md';
  /** Components available to the content without importing them. */
  readonly components: MDXComponents;
}

/**
 * Compiles a course document (MDX or Markdown with GFM) into a React element. It runs at build
 * time, on the server side of the app: the browser never receives the MDX compiler
 * (docs/adr/0008). A component the content uses but the app does not provide is an error.
 */
export async function compileContent(
  source: string,
  options: CompileContentOptions,
): Promise<ReactElement> {
  const evaluateOptions: EvaluateOptions = {
    ...(jsxRuntime as Pick<EvaluateOptions, 'Fragment' | 'jsx' | 'jsxs'>),
    format: options.format,
    remarkPlugins: [remarkGfm, [remarkCourseContent, { format: options.format }]],
  };
  const { default: Content } = await evaluate(source, evaluateOptions);
  return <Content components={options.components} />;
}
