'use client';

import { useEffect, useRef, useState } from 'react';

import { cx } from './cx.js';

export interface CodeBlockProps {
  readonly code: string;
  /** Language shown in the header (purely informative). */
  readonly language?: string | undefined;
  /** Translated texts of the copy button. */
  readonly copyLabel: string;
  readonly copiedLabel: string;
  readonly copyFailedLabel: string;
  /** Accessible name of the block, e.g. "Comando de verificación". */
  readonly label?: string | undefined;
  readonly className?: string | undefined;
  /** Injected for tests; defaults to the Clipboard API. */
  readonly writeText?: ((text: string) => Promise<void>) | undefined;
}

type CopyState = 'idle' | 'copied' | 'failed';

async function writeToClipboard(text: string): Promise<void> {
  await navigator.clipboard.writeText(text);
}

/** Block of code with a "copy" button. Long lines wrap: it never scrolls horizontally. */
export function CodeBlock({
  code,
  language,
  copyLabel,
  copiedLabel,
  copyFailedLabel,
  label,
  className,
  writeText = writeToClipboard,
}: CodeBlockProps) {
  const [state, setState] = useState<CopyState>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );

  const copy = (): void => {
    clearTimeout(timer.current);
    writeText(code).then(
      () => {
        setState('copied');
      },
      () => {
        setState('failed');
      },
    );
    timer.current = setTimeout(() => {
      setState('idle');
    }, 4000);
  };

  const status = state === 'copied' ? copiedLabel : state === 'failed' ? copyFailedLabel : '';
  return (
    <div className={cx('rk-code', className)} role="group" aria-label={label}>
      <div className="rk-code__bar">
        <span>{language ?? ''}</span>
        <button type="button" className="rk-code__copy" onClick={copy}>
          {state === 'idle' ? copyLabel : status}
        </button>
      </div>
      <pre className="rk-code__pre">
        <code>{code}</code>
      </pre>
      <span className="rk-sr-only" role="status">
        {status}
      </span>
    </div>
  );
}
