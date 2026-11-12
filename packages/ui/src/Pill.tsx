import type { CostRisk } from '@reino/course-sdk';
import type { ReactNode } from 'react';

import { cx } from './cx.js';

export type Tone = 'default' | 'ok' | 'bad' | 'warn' | 'info' | 'muted';

export interface TagProps {
  readonly tone?: Tone | undefined;
  /** Decorative icon (hidden from assistive technology). */
  readonly icon?: ReactNode;
  readonly className?: string | undefined;
  readonly children: ReactNode;
}

/** Small uppercase label: XP, minutes, kind of mission... */
export function Tag({ tone = 'default', icon, className, children }: TagProps) {
  return (
    <span className={cx('rk-tag', tone !== 'default' && `rk-tag--${tone}`, className)}>
      {icon !== undefined && icon !== null ? <span aria-hidden="true">{icon}</span> : null}
      {children}
    </span>
  );
}

/** Progress status of a region or a mission. */
export type ProgressStatus = 'locked' | 'available' | 'in-progress' | 'completed';

const STATUS_TONE: Record<ProgressStatus, Tone> = {
  locked: 'muted',
  available: 'default',
  'in-progress': 'info',
  completed: 'ok',
};

const STATUS_ICON: Record<ProgressStatus, string> = {
  locked: '🔒',
  available: '⚔️',
  'in-progress': '🧭',
  completed: '✔',
};

export interface StatusPillProps {
  readonly status: ProgressStatus;
  /** Translated status text (the status is never conveyed by colour alone). */
  readonly label: string;
}

export function StatusPill({ status, label }: StatusPillProps) {
  return (
    <Tag tone={STATUS_TONE[status]} icon={STATUS_ICON[status]}>
      {label}
    </Tag>
  );
}

const RISK_TONE: Record<CostRisk, Tone> = { none: 'ok', low: 'warn', watch: 'bad' };

export interface CostRiskPillProps {
  readonly risk: CostRisk;
  /** Translated risk text, e.g. "Riesgo bajo". */
  readonly label: string;
}

export function CostRiskPill({ risk, label }: CostRiskPillProps) {
  return (
    <Tag tone={RISK_TONE[risk]} icon="💰">
      {label}
    </Tag>
  );
}
