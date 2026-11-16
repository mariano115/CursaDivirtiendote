'use client';

import { interpolate } from '@reino/course-sdk';
import { isValidElement, type ReactNode } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

import { CodeFence, ContentImage, ContentLink, ContentTable, TaskMarker } from './content-components';
import { useContentScope } from './ContentScope';

/** `<pre><code class="language-x">` of the Markdown renderer, as our code block. */
function MarkdownPre({ children }: { children?: ReactNode }) {
  if (!isValidElement<{ className?: string; children?: ReactNode }>(children)) {
    return <pre>{children}</pre>;
  }
  const { className, children: code } = children.props;
  const lang = /language-([\w-]+)/.exec(className ?? '')?.[1];
  const text = typeof code === 'string' ? code.replace(/\n$/, '') : '';
  // Placeholders were interpolated in the source already.
  return <CodeFence lang={lang ?? ''} code={text} />;
}

const BLOCK: Components = {
  pre: MarkdownPre,
  a: ({ href, children }) => <ContentLink href={href ?? ''}>{children}</ContentLink>,
  table: ({ children }) => <ContentTable>{children}</ContentTable>,
  img: ({ alt }) => <ContentImage alt={alt ?? ''} />,
  input: ({ type, checked }) => <TaskMarker type={type ?? ''} checked={checked === true} />,
};

const INLINE: Components = {
  ...BLOCK,
  p: ({ children }) => <>{children}</>,
};

export interface MarkdownProps {
  /** Markdown source (a resolved `I18nText`). `{{PLACEHOLDER}}` tokens are interpolated. */
  readonly text: string;
  /** Renders paragraphs inline, for short texts inside labels and list items. */
  readonly inline?: boolean;
  /** Extra placeholder values (terminal fixtures); they win over the learner settings. */
  readonly values?: Readonly<Record<string, string>>;
}

/**
 * Renders the Markdown of course data (quiz prompts, feedback, terminal instructions). These are
 * `I18nText` values of the manifest, not MDX files, so they are rendered in the browser. Raw HTML
 * is never rendered.
 */
export function Markdown({ text, inline = false, values }: MarkdownProps) {
  const { placeholders } = useContentScope();
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={inline ? INLINE : BLOCK}>
      {interpolate(text, { ...placeholders, ...values })}
    </ReactMarkdown>
  );
}
