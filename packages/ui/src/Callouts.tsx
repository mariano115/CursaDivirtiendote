import type { ReactNode } from 'react';

import { cx } from './cx.js';

export type CalloutKind = 'note' | 'tip' | 'warning' | 'cost';

const CALLOUT_ICON: Record<CalloutKind, string> = {
  note: '🧾',
  tip: '🕯️',
  warning: '⚠️',
  cost: '💰',
};

interface BoxProps {
  readonly variant: string;
  readonly icon: string;
  /** Translated kind of box, e.g. "Dato de examen". */
  readonly label: string;
  readonly title?: ReactNode;
  readonly children?: ReactNode;
  readonly footer?: ReactNode;
}

function Box({ variant, icon, label, title, children, footer }: BoxProps) {
  const hasTitle = title !== undefined && title !== null && title !== '';
  return (
    <aside className={cx('rk-callout', `rk-callout--${variant}`)} role="note">
      <p className="rk-callout__title">
        <span aria-hidden="true">{icon} </span>
        {label}
        {hasTitle ? <>: {title}</> : null}
      </p>
      {children}
      {footer}
    </aside>
  );
}

export interface CalloutProps {
  readonly kind: CalloutKind;
  /** Translated name of the kind ("Nota", "Consejo", "Atención", "Costo"). */
  readonly label: string;
  readonly title?: ReactNode;
  readonly children?: ReactNode;
}

/** Generic notice. Use `kind="cost"` for anything about money or credits. */
export function Callout({ kind, label, title, children }: CalloutProps) {
  return (
    <Box variant={kind} icon={CALLOUT_ICON[kind]} label={label} title={title}>
      {children}
    </Box>
  );
}

export interface ExamTipProps {
  /** Translated "Dato de examen". */
  readonly label: string;
  readonly title?: ReactNode;
  readonly children?: ReactNode;
}

export function ExamTip({ label, title, children }: ExamTipProps) {
  return (
    <Box variant="exam" icon="📜" label={label} title={title}>
      {children}
    </Box>
  );
}

export interface SourceProps {
  readonly href: string;
  /** Text of the link. Defaults to the URL. */
  readonly label?: ReactNode;
  /** Translated prefix, e.g. "Fuente". */
  readonly prefix: string;
  /** Translated note for links that open in a new tab, announced to screen readers. */
  readonly newTabLabel?: string | undefined;
}

/** Citation of an official source. Opens in a new tab without leaking the referrer. */
export function SourceLink({ href, label, newTabLabel }: Omit<SourceProps, 'prefix'>) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {label ?? href}
      {newTabLabel !== undefined ? (
        <>
          {' '}
          <span className="rk-sr-only">({newTabLabel})</span>
        </>
      ) : null}
    </a>
  );
}

export function Source({ href, label, prefix, newTabLabel }: SourceProps) {
  return (
    <span className="rk-source">
      {prefix}: <SourceLink href={href} label={label} newTabLabel={newTabLabel} />
    </span>
  );
}

export interface HorrorStoryProps {
  /** Translated "Historia de terror". */
  readonly label: string;
  readonly title: ReactNode;
  /** URL of the source of the story. */
  readonly source: string;
  readonly sourceLabel: ReactNode;
  /** Translated prefix, e.g. "Fuente". */
  readonly sourcePrefix: string;
  readonly newTabLabel?: string | undefined;
  readonly children?: ReactNode;
}

export function HorrorStory({
  label,
  title,
  source,
  sourceLabel,
  sourcePrefix,
  newTabLabel,
  children,
}: HorrorStoryProps) {
  return (
    <Box
      variant="horror"
      icon="💀"
      label={label}
      title={title}
      footer={
        <p className="rk-callout__source">
          {sourcePrefix}: <SourceLink href={source} label={sourceLabel} newTabLabel={newTabLabel} />
        </p>
      }
    >
      {children}
    </Box>
  );
}
