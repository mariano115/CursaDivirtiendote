'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';

import { cx } from './cx.js';

export interface DialogProps {
  readonly open: boolean;
  /** Called when the dialog asks to close (Escape key or a close action). */
  readonly onClose: () => void;
  readonly title: ReactNode;
  readonly children?: ReactNode;
  /** Buttons, right-aligned at the bottom. */
  readonly actions?: ReactNode;
  readonly className?: string | undefined;
}

/**
 * Modal dialog on top of the native `<dialog>`: the browser traps focus, closes on Escape and
 * returns focus to the element that opened it.
 */
export function Dialog({ open, onClose, title, children, actions, className }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={cx('rk-dialog', className)}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (open) onClose();
      }}
    >
      {open ? (
        <>
          <h2 className="rk-dialog__title" id={titleId}>
            {title}
          </h2>
          {children}
          {actions !== undefined && actions !== null ? (
            <div className="rk-dialog__actions">{actions}</div>
          ) : null}
        </>
      ) : null}
    </dialog>
  );
}
