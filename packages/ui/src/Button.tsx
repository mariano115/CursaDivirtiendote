import type { ButtonHTMLAttributes } from 'react';

import { cx } from './cx.js';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export interface ButtonStyleOptions {
  readonly variant?: ButtonVariant | undefined;
  readonly size?: 'md' | 'sm' | undefined;
  /** Full width. */
  readonly block?: boolean | undefined;
  readonly className?: string | undefined;
}

/**
 * Class names of a button. Use it to style links (for example a router link) as buttons without
 * nesting interactive elements.
 */
export function buttonClassName(options: ButtonStyleOptions = {}): string {
  const { variant = 'primary', size = 'md', block = false, className } = options;
  return cx(
    'rk-btn',
    variant !== 'primary' && `rk-btn--${variant}`,
    size === 'sm' && 'rk-btn--sm',
    block && 'rk-btn--block',
    className,
  );
}

export type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> &
  ButtonStyleOptions;

/** Cut-corner button. Defaults to `type="button"` so it never submits a form by accident. */
export function Button({ variant, size, block, className, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClassName({ variant, size, block, className })}
      {...rest}
    />
  );
}
