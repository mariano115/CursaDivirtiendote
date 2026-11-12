import type { ReactNode } from 'react';

export interface FieldProps {
  /** Id of the control the label points to. */
  readonly htmlFor: string;
  readonly label: ReactNode;
  /** Help text; give the control `aria-describedby={hintId}`. */
  readonly hint?: ReactNode;
  readonly hintId?: string | undefined;
  /** Error text; give the control `aria-invalid` and `aria-describedby={errorId}`. */
  readonly error?: ReactNode;
  readonly errorId?: string | undefined;
  readonly children: ReactNode;
}

/** Label, control, hint and error of one form field. Style the control with `rk-input`. */
export function Field({ htmlFor, label, hint, hintId, error, errorId, children }: FieldProps) {
  return (
    <div className="rk-field">
      <label className="rk-field__label" htmlFor={htmlFor}>
        {label}
      </label>
      {hint !== undefined && hint !== null ? (
        <p className="rk-field__hint" id={hintId}>
          {hint}
        </p>
      ) : null}
      {children}
      {error !== undefined && error !== null ? (
        <p className="rk-field__error" id={errorId} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
