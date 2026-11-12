import type { ReactNode } from 'react';

import { cx } from './cx.js';
import type { ProgressStatus } from './Pill.js';

export interface RegionBannerProps {
  readonly status: ProgressStatus;
  /** Decorative glyph inside the hexagon (an emoji or a number). */
  readonly icon: ReactNode;
  /**
   * Title of the region. Pass a link with the class `rk-banner__link` to make the whole banner
   * clickable.
   */
  readonly title: ReactNode;
  readonly headingLevel?: 2 | 3 | 4 | undefined;
  /** Marks the region the learner is currently in (`aria-current="step"`). */
  readonly current?: boolean | undefined;
  readonly className?: string | undefined;
  readonly children?: ReactNode;
}

/** A region of the kingdom map drawn as a hanging banner. Render it inside `RegionBannerList`. */
export function RegionBanner({
  status,
  icon,
  title,
  headingLevel = 3,
  current = false,
  className,
  children,
}: RegionBannerProps) {
  const Heading = `h${headingLevel}` as const;
  return (
    <li
      className={cx('rk-banner', `rk-banner--${status}`, className)}
      aria-current={current ? 'step' : undefined}
    >
      <div className="rk-banner__node" aria-hidden="true">
        {icon}
      </div>
      <div className="rk-banner__body">
        <Heading className="rk-banner__title">{title}</Heading>
        {children}
      </div>
    </li>
  );
}

export function RegionBannerList({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <ol className="rk-banners" aria-label={label}>
      {children}
    </ol>
  );
}
