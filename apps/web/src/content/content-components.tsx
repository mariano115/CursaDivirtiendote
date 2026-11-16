'use client';

/**
 * Components that course content can use without importing them
 * (docs/f2-integration-contract.md, section 2), plus the ones the compiler generates
 * (`CodeFence`, `InlineCode`, `Placeholder`) and safer versions of some HTML elements.
 */
import { interpolate, matchesConditions } from '@reino/course-sdk';
import { Callout, CodeBlock, ExamTip, HorrorStory, Source, type CalloutKind } from '@reino/ui';
import type { MDXComponents } from 'mdx/types';
import { useEffect, useId, useState, type ReactNode } from 'react';

import { useI18n } from '@/i18n/I18nProvider';
import { useThemeName } from '@/theme/theme';

import { useContentScope } from './ContentScope';

function useInterpolate(): (text: string) => string {
  const { placeholders } = useContentScope();
  return (text) => interpolate(text, placeholders);
}

function asText(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

export function ContentExamTip({ title, children }: { title?: string; children?: ReactNode }) {
  const { t } = useI18n();
  const fill = useInterpolate();
  const text = asText(title);
  return (
    <ExamTip label={t('content.examTip')} title={text === undefined ? undefined : fill(text)}>
      {children}
    </ExamTip>
  );
}

export function ContentHorrorStory({
  title,
  source,
  sourceLabel,
  children,
}: {
  title?: string;
  source?: string;
  sourceLabel?: string;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  const fill = useInterpolate();
  const href = asText(source) ?? '#';
  return (
    <HorrorStory
      label={t('content.horror')}
      title={fill(asText(title) ?? '')}
      source={href}
      sourceLabel={asText(sourceLabel) ?? href}
      sourcePrefix={t('common.source')}
      newTabLabel={t('common.newTab')}
    >
      {children}
    </HorrorStory>
  );
}

const CALLOUT_KINDS: readonly CalloutKind[] = ['note', 'tip', 'warning', 'cost'];

export function ContentCallout({
  kind,
  title,
  children,
}: {
  kind?: string;
  title?: string;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  const fill = useInterpolate();
  const safeKind = CALLOUT_KINDS.find((candidate) => candidate === kind) ?? 'note';
  const text = asText(title);
  return (
    <Callout
      kind={safeKind}
      label={t(`content.callout.${safeKind}`)}
      title={text === undefined ? undefined : fill(text)}
    >
      {children}
    </Callout>
  );
}

export function ContentSource({ href, label }: { href?: string; label?: string }) {
  const { t } = useI18n();
  const url = asText(href);
  if (url === undefined) return null;
  return (
    <Source
      href={url}
      label={asText(label)}
      prefix={t('common.source')}
      newTabLabel={t('common.newTab')}
    />
  );
}

function asValues(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const values = value.filter((item): item is string => typeof item === 'string' && item !== '');
  return values.length > 0 ? values : undefined;
}

/** Shows its content only when the learner setting meets the condition (`in` or `notIn`). */
export function When(props: {
  setting?: string;
  in?: readonly string[];
  notIn?: readonly string[];
  children?: ReactNode;
}) {
  const { settings } = useContentScope();
  const setting = asText(props.setting);
  const included = asValues(props.in);
  const excluded = asValues(props.notIn);
  if (setting === undefined) return null;
  const conditions = [
    ...(included === undefined ? [] : [{ setting, in: included }]),
    ...(excluded === undefined ? [] : [{ setting, notIn: excluded }]),
  ];
  // A <When> without a valid condition hides its content instead of showing it to everybody.
  if (conditions.length === 0) return null;
  return matchesConditions(conditions, settings) ? <>{props.children}</> : null;
}

/** Value of a `{{NAME}}` token; an unknown name is shown as written. */
export function Placeholder({ name }: { name?: string }) {
  const { placeholders } = useContentScope();
  const key = asText(name) ?? '';
  return <>{placeholders[key] ?? `{{${key}}}`}</>;
}

export function InlineCode({ code }: { code?: string }) {
  const fill = useInterpolate();
  return <code>{fill(code ?? '')}</code>;
}

function CodeBox({ code, language }: { code: string; language?: string | undefined }) {
  const { t } = useI18n();
  return (
    <CodeBlock
      code={code}
      language={language}
      label={t('content.code')}
      copyLabel={t('common.copy')}
      copiedLabel={t('common.copied')}
      copyFailedLabel={t('common.copyFailed')}
    />
  );
}

/**
 * Diagram written in the `mermaid` language. The library is loaded in the browser only when a
 * diagram exists; until it renders (or if it fails) the diagram is shown as a block of code.
 */
export function MermaidDiagram({ code }: { code: string }) {
  const { t } = useI18n();
  const theme = useThemeName();
  const renderId = `diagram${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [rendered, setRendered] = useState<{ code: string; theme: string; svg: string }>();

  useEffect(() => {
    let cancelled = false;
    const render = async (): Promise<void> => {
      try {
        const { default: mermaid } = await import('mermaid');
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: theme === 'dark' ? 'dark' : 'neutral',
          fontFamily: 'inherit',
        });
        const { svg } = await mermaid.render(renderId, code);
        if (!cancelled) setRendered({ code, theme, svg });
      } catch {
        // The library leaves its scratch element behind when a diagram is invalid.
        document.getElementById(`d${renderId}`)?.remove();
        document.getElementById(renderId)?.remove();
        if (!cancelled) setRendered(undefined);
      }
    };
    void render();
    return () => {
      cancelled = true;
    };
  }, [code, theme, renderId]);

  if (rendered?.code !== code || rendered.theme !== theme)
    return <CodeBox code={code} language="mermaid" />;
  return (
    <figure className="content-diagram">
      <div
        className="content-diagram__svg"
        role="img"
        aria-label={t('content.diagram')}
        // The SVG comes from the diagram library in `strict` mode, which sanitises it.
        dangerouslySetInnerHTML={{ __html: rendered.svg }}
      />
      <details>
        <summary>{t('content.diagramCode')}</summary>
        <CodeBox code={code} language="mermaid" />
      </details>
    </figure>
  );
}

/** A fenced code block: interpolates placeholders and renders `mermaid` blocks as diagrams. */
export function CodeFence({ lang, code }: { lang?: string; code?: string }) {
  const fill = useInterpolate();
  const language = asText(lang);
  const text = fill(code ?? '');
  if (language === 'mermaid') return <MermaidDiagram code={text} />;
  return <CodeBox code={text} language={language} />;
}

export function ContentLink({ href, children }: { href?: string; children?: ReactNode }) {
  const { t } = useI18n();
  const fill = useInterpolate();
  const url = fill(href ?? '');
  if (!/^https?:\/\//.test(url)) return <a href={url}>{children}</a>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer">
      {children} <span className="rk-sr-only">({t('common.newTab')})</span>
    </a>
  );
}

/** Wide tables scroll inside their own focusable region instead of widening the page. */
export function ContentTable({ children }: { children?: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="rk-table-wrap" role="region" aria-label={t('content.table')} tabIndex={0}>
      <table>{children}</table>
    </div>
  );
}

/** Content must not load external images (contract): only the alternative text is shown. */
export function ContentImage({ alt }: { alt?: string }) {
  const { t } = useI18n();
  return <em>{t('content.image', { alt: alt ?? '' })}</em>;
}

/** GFM task list marker, as text: a disabled checkbox without a label is not accessible. */
export function TaskMarker({ type, checked }: { type?: string; checked?: boolean }) {
  const { t } = useI18n();
  if (type !== 'checkbox') return null;
  const done = checked === true;
  return (
    <span role="img" aria-label={t(done ? 'content.taskDone' : 'content.taskPending')}>
      {done ? '☑' : '☐'}{' '}
    </span>
  );
}

/** Component map handed to the content compiler. */
export const contentComponents: MDXComponents = {
  ExamTip: ContentExamTip,
  HorrorStory: ContentHorrorStory,
  Callout: ContentCallout,
  Source: ContentSource,
  When,
  Placeholder,
  InlineCode,
  CodeFence,
  a: ContentLink,
  table: ContentTable,
  img: ContentImage,
  input: TaskMarker,
};
