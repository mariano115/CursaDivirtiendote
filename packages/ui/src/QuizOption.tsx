import type { ReactNode } from 'react';

import { cx } from './cx.js';

export type QuizOptionState = 'idle' | 'correct' | 'incorrect';

export interface QuizOptionProps {
  /** `radio` for single-answer questions, `checkbox` for multiple answers. */
  readonly type: 'radio' | 'checkbox';
  readonly name: string;
  readonly value: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  readonly disabled?: boolean | undefined;
  /** Letter shown before the text ("A", "B"...). */
  readonly optionKey?: string | undefined;
  /** Result once the question was answered. */
  readonly state?: QuizOptionState | undefined;
  /** Translated result ("Correcta", "Incorrecta"): the result is never colour alone. */
  readonly stateLabel?: string | undefined;
  /** Explanation of this option, shown under it once answered. */
  readonly feedback?: ReactNode;
  readonly children: ReactNode;
}

/** One option of a quiz question, built on a native radio or checkbox. */
export function QuizOption({
  type,
  name,
  value,
  checked,
  onChange,
  disabled = false,
  optionKey,
  state = 'idle',
  stateLabel,
  feedback,
  children,
}: QuizOptionProps) {
  const hasFeedback = feedback !== undefined && feedback !== null;
  return (
    <div>
      <label
        className={cx(
          'rk-opt',
          checked && state === 'idle' && 'rk-opt--selected',
          state !== 'idle' && `rk-opt--${state}`,
        )}
      >
        <input
          className="rk-opt__input"
          type={type}
          name={name}
          value={value}
          checked={checked}
          disabled={disabled}
          onChange={(event) => {
            onChange(event.target.checked);
          }}
        />
        {optionKey !== undefined ? (
          <span className="rk-opt__key" aria-hidden="true">
            {optionKey}
          </span>
        ) : null}
        <span className="rk-opt__body">
          {children}
          {state !== 'idle' && stateLabel !== undefined ? (
            <span className="rk-opt__state">
              <span aria-hidden="true">{state === 'correct' ? '✔ ' : '✖ '}</span>
              {stateLabel}
            </span>
          ) : null}
        </span>
      </label>
      {hasFeedback ? (
        <p className={cx('rk-opt__feedback', state !== 'idle' && `rk-opt__feedback--${state}`)}>
          {feedback}
        </p>
      ) : null}
    </div>
  );
}
