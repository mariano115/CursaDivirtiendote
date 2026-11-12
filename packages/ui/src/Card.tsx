import type { HTMLAttributes, ReactNode } from 'react';

import { cx } from './cx.js';
import { Ornament } from './icons.js';

export type CardTone = 'default' | 'tip' | 'ok' | 'bad' | 'boss';

export interface CardProps extends HTMLAttributes<HTMLElement> {
  /** Element to render. `section` cards should have an `eyebrow` or an accessible name. */
  readonly as?: 'section' | 'div' | 'article' | 'aside' | undefined;
  readonly tone?: CardTone | undefined;
  /** Small uppercase heading with the ornament under it. */
  readonly eyebrow?: ReactNode;
  /** Heading level of the eyebrow. Default 2. */
  readonly eyebrowLevel?: 2 | 3 | undefined;
  /** Id of the eyebrow heading; the card is labelled by it. */
  readonly eyebrowId?: string | undefined;
}

/** Cut-corner panel with a coloured edge: the basic surface of the design system. */
export function Card({
  as: Element = 'div',
  tone = 'default',
  eyebrow,
  eyebrowLevel = 2,
  eyebrowId,
  className,
  children,
  ...rest
}: CardProps) {
  const Heading = eyebrowLevel === 2 ? 'h2' : 'h3';
  const hasEyebrow = eyebrow !== undefined && eyebrow !== null;
  return (
    <Element
      className={cx('rk-panel', tone !== 'default' && `rk-panel--${tone}`, className)}
      aria-labelledby={hasEyebrow ? eyebrowId : undefined}
      {...rest}
    >
      {hasEyebrow ? (
        <>
          <Heading className="rk-panel__eyebrow" id={eyebrowId}>
            {eyebrow}
          </Heading>
          <Ornament />
        </>
      ) : null}
      {children}
    </Element>
  );
}
