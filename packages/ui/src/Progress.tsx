import type { ReactNode } from 'react';

import { cx } from './cx.js';

export interface ProgressBarProps {
  readonly value: number;
  readonly max: number;
  /** Accessible name, e.g. "Progreso de la región". */
  readonly label: string;
  /** Human-readable value, e.g. "3 de 5 misiones". */
  readonly valueText?: string | undefined;
  readonly className?: string | undefined;
}

function clamp(value: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.min(Math.max(value, 0), max);
}

/** Determinate progress bar. */
export function ProgressBar({ value, max, label, valueText, className }: ProgressBarProps) {
  const safeMax = Number.isFinite(max) && max > 0 ? max : 1;
  const current = clamp(value, safeMax);
  return (
    <div
      className={cx('rk-progress', className)}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={current}
      aria-valuetext={valueText}
    >
      <span className="rk-progress__fill" style={{ width: `${(current / safeMax) * 100}%` }} />
    </div>
  );
}

export interface XpBarProps extends ProgressBarProps {
  /** Visible caption on the left, e.g. "Nivel 3". */
  readonly caption: ReactNode;
  /** Visible amount on the right, e.g. "120 / 200 XP". */
  readonly amount: ReactNode;
}

/** Progress bar with a visible caption and amount, used for XP towards the next level. */
export function XpBar({ caption, amount, ...bar }: XpBarProps) {
  return (
    <div>
      <div className="rk-meter__label">
        <span>{caption}</span>
        <span>{amount}</span>
      </div>
      <ProgressBar {...bar} />
    </div>
  );
}
