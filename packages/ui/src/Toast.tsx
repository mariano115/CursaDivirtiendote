'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { cx } from './cx.js';

export type ToastTone = 'default' | 'ok' | 'bad' | 'warn';

export interface ToastInput {
  readonly title: string;
  readonly description?: string | undefined;
  readonly tone?: ToastTone | undefined;
  /** Milliseconds before it closes by itself. `null` keeps it until dismissed. Default 8000. */
  readonly durationMs?: number | null | undefined;
}

interface ToastItem extends ToastInput {
  readonly key: number;
}

export interface ToastApi {
  /** Shows a toast and returns its key. */
  push(toast: ToastInput): number;
  dismiss(key: number): void;
}

const ToastContext = createContext<ToastApi | undefined>(undefined);

const MAX_VISIBLE = 4;

export interface ToastProviderProps {
  /** Accessible name of the "close" button of a toast. */
  readonly closeLabel: string;
  readonly children: ReactNode;
}

/**
 * Provides `useToast()` and renders the toasts in a polite live region, so screen readers announce
 * them without moving focus.
 */
export function ToastProvider({ closeLabel, children }: ToastProviderProps) {
  const [toasts, setToasts] = useState<readonly ToastItem[]>([]);
  const nextKey = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((key: number) => {
    clearTimeout(timers.current.get(key));
    timers.current.delete(key);
    setToasts((current) => current.filter((toast) => toast.key !== key));
  }, []);

  const push = useCallback(
    (toast: ToastInput) => {
      const key = nextKey.current;
      nextKey.current += 1;
      setToasts((current) => [...current, { ...toast, key }].slice(-MAX_VISIBLE));
      const duration = toast.durationMs === undefined ? 8000 : toast.durationMs;
      if (duration !== null) {
        timers.current.set(
          key,
          setTimeout(() => {
            dismiss(key);
          }, duration),
        );
      }
      return key;
    },
    [dismiss],
  );

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending.values()) clearTimeout(timer);
      pending.clear();
    };
  }, []);

  const api = useMemo(() => ({ push, dismiss }), [push, dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="rk-toasts" aria-live="polite" aria-relevant="additions">
        {toasts.map((toast) => (
          <div
            key={toast.key}
            className={cx(
              'rk-toast',
              toast.tone !== undefined && toast.tone !== 'default' && `rk-toast--${toast.tone}`,
            )}
          >
            <div className="rk-toast__body">
              <p className="rk-toast__title">{toast.title}</p>
              {toast.description !== undefined ? (
                <p className="rk-toast__text">{toast.description}</p>
              ) : null}
            </div>
            <button
              type="button"
              className="rk-toast__close"
              aria-label={closeLabel}
              onClick={() => {
                dismiss(toast.key);
              }}
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** Toast API of the nearest `ToastProvider`. */
export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (api === undefined) throw new Error('useToast must be used inside a ToastProvider.');
  return api;
}
