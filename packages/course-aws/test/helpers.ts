import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PACKAGE_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export function readPackageFile(relativePath: string): string {
  return readFileSync(join(PACKAGE_ROOT, relativePath), 'utf8');
}

/** Every MDX file under content/, as package-relative paths. */
export function mdxFiles(): string[] {
  const found: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(join(PACKAGE_ROOT, dir), { withFileTypes: true })) {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.mdx')) found.push(path);
    }
  };
  walk('content');
  return found.sort();
}

export interface FencedBlock {
  readonly lang: string;
  readonly body: string;
}

const FENCE = /^```([^\n`]*)\n([\s\S]*?)^```[ \t]*$/gm;

export function fencedBlocks(mdx: string): FencedBlock[] {
  return [...mdx.matchAll(FENCE)].map((m) => ({ lang: (m[1] ?? '').trim(), body: m[2] ?? '' }));
}

/** The MDX without fenced code blocks nor inline code spans. */
export function withoutCode(mdx: string): string {
  return mdx.replace(FENCE, '').replace(/`[^`\n]*`/g, '');
}

export interface JsxTag {
  readonly name: string;
  readonly closing: boolean;
  readonly attributes: string;
  readonly selfClosing: boolean;
}

const TAG = /<(\/?)([A-Za-z][\w.]*)((?:\s[^<>]*?)?)\s*(\/?)>/g;

export function jsxTags(prose: string): JsxTag[] {
  return [...prose.matchAll(TAG)].map((m) => ({
    closing: m[1] === '/',
    name: m[2] ?? '',
    attributes: m[3] ?? '',
    selfClosing: m[4] === '/',
  }));
}

/** Prose without code, JSX tags and their attributes. */
export function plainProse(mdx: string): string {
  return withoutCode(mdx).replace(TAG, ' ');
}

/** `name="value"` attributes of a tag. */
export function stringAttributes(attributes: string): Record<string, string> {
  return Object.fromEntries(
    [...attributes.matchAll(/([A-Za-z]+)="([^"]*)"/g)].map((m) => [m[1] ?? '', m[2] ?? '']),
  );
}

/** `name={['a', 'b']}` array attributes of a tag. */
export function arrayAttributes(attributes: string): Record<string, string[]> {
  return Object.fromEntries(
    [...attributes.matchAll(/([A-Za-z]+)=\{\[([^\]]*)\]\}/g)].map((m) => [
      m[1] ?? '',
      [...(m[2] ?? '').matchAll(/'([^']*)'/g)].map((v) => v[1] ?? ''),
    ]),
  );
}

/** Words of prose (code blocks, tags and table separators excluded). */
export function proseWordCount(mdx: string): number {
  return plainProse(mdx)
    .replace(/^\|?[\s|:-]+\|?$/gm, ' ')
    .replace(/\|/g, ' ')
    .split(/\s+/)
    .filter((word) => /\p{L}|\p{N}/u.test(word)).length;
}
