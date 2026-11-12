import type { ReactNode } from 'react';

import { cx } from './cx.js';
import { Shield } from './icons.js';

export interface HeraldicBadgeProps {
  readonly name: ReactNode;
  readonly description?: ReactNode;
  readonly earned: boolean;
  /** Extra line, e.g. the date it was earned or "Pendiente". */
  readonly meta?: ReactNode;
  readonly size?: 'md' | 'lg' | undefined;
  readonly headingLevel?: 3 | 4 | undefined;
  readonly className?: string | undefined;
}

/** An achievement badge: a shield plus its name and description. */
export function HeraldicBadge({
  name,
  description,
  earned,
  meta,
  size = 'md',
  headingLevel = 3,
  className,
}: HeraldicBadgeProps) {
  const Heading = `h${headingLevel}` as const;
  return (
    <div
      className={cx(
        'rk-badge',
        size === 'lg' && 'rk-badge--lg',
        !earned && 'rk-badge--locked',
        className,
      )}
    >
      <Shield earned={earned} />
      <div>
        <Heading className="rk-badge__name">{name}</Heading>
        {description !== undefined && description !== null ? (
          <p className="rk-badge__text">{description}</p>
        ) : null}
        {meta !== undefined && meta !== null ? <p className="rk-badge__text">{meta}</p> : null}
      </div>
    </div>
  );
}
