'use client';

import { placeholderValues, resolveSettings } from '@reino/course-sdk';
import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { useProgress } from '@/progress/ProgressProvider';

export interface ContentScopeValue {
  /** Effective learner settings of the course (recorded value or default). */
  readonly settings: Readonly<Record<string, string>>;
  /** Values of the `{{PLACEHOLDER}}` tokens the course settings define. */
  readonly placeholders: Readonly<Record<string, string>>;
}

const EMPTY: ContentScopeValue = { settings: {}, placeholders: {} };
const ContentScopeContext = createContext<ContentScopeValue>(EMPTY);

/**
 * Gives course content (MDX, quiz prompts, terminal texts) access to the learner settings of its
 * course, for `<When>` and for `{{PLACEHOLDER}}` interpolation.
 */
export function ContentScope({
  courseId,
  children,
}: {
  readonly courseId: string;
  readonly children: ReactNode;
}) {
  const { entries, progress } = useProgress();
  const definitions = entries.find((entry) => entry.manifest.id === courseId)?.manifest.settings;
  const recorded = progress.courses[courseId]?.settings;
  const value = useMemo<ContentScopeValue>(() => {
    const settings = recorded ?? resolveSettings(definitions ?? [], {});
    return { settings, placeholders: placeholderValues(definitions ?? [], settings) };
  }, [definitions, recorded]);
  return <ContentScopeContext.Provider value={value}>{children}</ContentScopeContext.Provider>;
}

export function useContentScope(): ContentScopeValue {
  return useContext(ContentScopeContext);
}
