import { cx } from './cx.js';

/** Heraldic crest of the site (decorative: always paired with the site title). */
export function Crest({ className }: { readonly className?: string | undefined }) {
  return (
    <svg
      className={cx('rk-brand__crest', className)}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M32 3l25 8v19c0 15-10 25-25 31C17 55 7 45 7 30V11z"
        fill="var(--rk-surface)"
        stroke="var(--rk-deco)"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d="M32 3v58M7 28h50" stroke="var(--rk-deco)" strokeWidth="1.5" />
      <path d="M32 3l25 8v17H32z" fill="var(--rk-accent)" opacity=".9" />
      <path
        d="M19 49a6 6 0 0 1 1-12 8 8 0 0 1 15-2 6 6 0 0 1 2 14z"
        fill="var(--rk-bg)"
        stroke="var(--rk-deco)"
        strokeWidth="1.5"
        transform="translate(2 -3) scale(.9)"
      />
    </svg>
  );
}

/** Thin ornament drawn under section headings. */
export function Ornament() {
  return (
    <svg className="rk-orn" viewBox="0 0 200 8" aria-hidden="true" focusable="false">
      <path d="M0 4h200" stroke="var(--rk-deco)" strokeWidth="1" />
      <path d="M0 0h28v8H0z" fill="var(--rk-accent)" />
      <path d="M28 0l8 4-8 4z" fill="var(--rk-accent)" />
    </svg>
  );
}

/** Shield used by badges. `earned` paints the heraldic field. */
export function Shield({ earned }: { readonly earned: boolean }) {
  return (
    <svg className="rk-badge__shield" viewBox="0 0 96 96" aria-hidden="true" focusable="false">
      <path
        d="M48 4l38 12v28c0 22-16 38-38 48C26 82 10 66 10 44V16z"
        fill="var(--rk-bg)"
        stroke={earned ? 'var(--rk-deco)' : 'var(--rk-border-strong)'}
        strokeWidth="4"
        strokeLinejoin="round"
      />
      {earned ? <path d="M48 4l38 12v28H48z" fill="var(--rk-accent)" opacity=".85" /> : null}
      <path
        d="M48 4v88M10 44h76"
        stroke={earned ? 'var(--rk-deco)' : 'var(--rk-border-strong)'}
        strokeWidth="2"
      />
      <path
        d="M48 30l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z"
        fill={earned ? 'var(--rk-deco-2)' : 'var(--rk-border)'}
        stroke="var(--rk-bg)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
