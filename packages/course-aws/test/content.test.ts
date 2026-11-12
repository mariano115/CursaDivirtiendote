import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { allMissions, forEachManifestText, placeholdersIn, practiceOf } from '@reino/course-sdk';
import { describe, expect, it } from 'vitest';

import { manifest } from '../src/manifest.js';
import { ACCOUNT_KINDS } from '../src/settings.js';
import {
  arrayAttributes,
  fencedBlocks,
  jsxTags,
  mdxFiles,
  PACKAGE_ROOT,
  plainProse,
  proseWordCount,
  readPackageFile,
  stringAttributes,
  withoutCode,
} from './helpers.js';

/** Components the web provides (docs/f2-integration-contract.md §2) and their props. */
const COMPONENTS: Record<string, { required: string[]; allowed: string[] }> = {
  ExamTip: { required: [], allowed: ['title'] },
  HorrorStory: { required: ['title', 'source', 'sourceLabel'], allowed: [] },
  Callout: { required: ['kind'], allowed: ['title'] },
  When: { required: ['setting'], allowed: ['in', 'notIn'] },
  Source: { required: ['href'], allowed: ['label'] },
};
const CALLOUT_KINDS = ['note', 'tip', 'warning', 'cost'];
const SETTING_PLACEHOLDERS = new Set(
  (manifest.settings ?? []).flatMap((s) => (s.placeholder === undefined ? [] : [s.placeholder])),
);

/** Official AWS sources, plus the two third-party sources of horror stories (verified). */
const ALLOWED_SOURCE = /^https:\/\/(docs\.aws\.amazon\.com|aws\.amazon\.com)\//;
const ALLOWED_HORROR_SOURCE =
  /^https:\/\/(www\.ftc\.gov\/system\/files\/documents\/cases\/1523054_uber_technologies_revised_analysis\.pdf|www\.theregister\.com\/2024\/05\/01\/aws_s3_bucket_abuse\/)$/;

const LESSONS = ['n0-m01', 'n0-m02', 'n0-m03', 'n0-m05', 'n0-m09'];

function contentPaths(): string[] {
  const paths: string[] = [];
  forEachManifestText(manifest, (path, text) => {
    if (path.at(-1) === 'src') paths.push(...Object.values(text));
  });
  return paths;
}

describe('content references', () => {
  it('every ContentRef of the manifest points to an existing file', () => {
    const paths = contentPaths();
    expect(paths.length).toBeGreaterThanOrEqual(9);
    for (const path of paths) expect(existsSync(join(PACKAGE_ROOT, path)), path).toBe(true);
  });

  it('every MDX file is referenced by the manifest', () => {
    expect(mdxFiles()).toEqual([...new Set(contentPaths())].sort());
  });

  it('lessons and practices have their MDX and quizzes/terminal do not need one', () => {
    for (const mission of allMissions(manifest)) {
      if (mission.kind === 'lesson' || practiceOf(mission) !== undefined)
        expect(mission.content, mission.id).toBeDefined();
    }
  });
});

describe.each(mdxFiles())('%s', (file) => {
  const mdx = readPackageFile(file);
  const prose = withoutCode(mdx);
  const tags = jsxTags(prose);

  it('has no import/export statements', () => {
    expect(prose).not.toMatch(/^\s*(import|export)\s/m);
  });

  it('uses only the components of the contract, without raw HTML', () => {
    for (const tag of tags) expect(Object.keys(COMPONENTS), `<${tag.name}>`).toContain(tag.name);
  });

  it('opens and closes components in balance', () => {
    const stack: string[] = [];
    for (const tag of tags) {
      if (tag.closing) expect(stack.pop()).toBe(tag.name);
      else if (!tag.selfClosing) stack.push(tag.name);
    }
    expect(stack).toEqual([]);
    expect(tags.length).toBeGreaterThan(0);
  });

  it('gives every component valid props', () => {
    for (const tag of tags.filter((t) => !t.closing)) {
      const rule = COMPONENTS[tag.name];
      if (rule === undefined) continue;
      const strings = stringAttributes(tag.attributes);
      const arrays = arrayAttributes(tag.attributes);
      const names = [...Object.keys(strings), ...Object.keys(arrays)];
      for (const required of rule.required) expect(names, tag.name).toContain(required);
      for (const name of names) expect([...rule.required, ...rule.allowed], name).toContain(name);
      if (tag.name === 'Callout') expect(CALLOUT_KINDS).toContain(strings.kind);
      if (tag.name === 'Source') expect(strings.href).toMatch(ALLOWED_SOURCE);
      if (tag.name === 'HorrorStory') expect(strings.source).toMatch(ALLOWED_HORROR_SOURCE);
      if (tag.name === 'When') {
        expect(strings.setting).toBe('account-kind');
        const values = arrays.in ?? arrays.notIn ?? [];
        expect(Object.keys(arrays)).toHaveLength(1);
        expect(values.length).toBeGreaterThan(0);
        for (const value of values) expect(ACCOUNT_KINDS as readonly string[]).toContain(value);
      }
    }
  });

  it('has no braces nor angle brackets in prose (MDX would parse them as code)', () => {
    const plain = plainProse(mdx);
    expect(plain).not.toMatch(/[{}<]/);
  });

  it('uses only placeholders bound to a learner setting', () => {
    for (const name of placeholdersIn(mdx)) expect(SETTING_PLACEHOLDERS).toContain(name);
  });

  it('labels every fenced code block with a language', () => {
    for (const block of fencedBlocks(mdx)) expect(block.lang).not.toBe('');
  });

  it('never asks to create a blacklisted resource (docs/free-tier.md §3)', () => {
    expect(mdx).not.toMatch(
      /NAT Gateway|Elastic IP|load balancer|balanceador|Provisioned Concurrency|create-organization|Control Tower landing zone/i,
    );
    expect(mdx).not.toMatch(/--protocol sms|aws iam create-access-key --user-name root/i);
  });
});

describe('lessons', () => {
  it.each(LESSONS)('%s has 700-1400 words of prose, an exam tip and official sources', (id) => {
    const mdx = readPackageFile(`content/es/n0/${id}.mdx`);
    const words = proseWordCount(mdx);
    expect(words).toBeGreaterThanOrEqual(700);
    expect(words).toBeLessThanOrEqual(1400);
    expect(mdx).toContain('<ExamTip');
    expect(mdx).toContain('<Source');
  });

  it('every lesson that talks about money has a cost callout', () => {
    for (const id of ['n0-m01', 'n0-m03', 'n0-m09'])
      expect(readPackageFile(`content/es/n0/${id}.mdx`)).toContain('kind="cost"');
  });

  it('at least the lessons on accounts, IAM, CLI and billing have a mermaid diagram', () => {
    for (const id of LESSONS)
      expect(fencedBlocks(readPackageFile(`content/es/n0/${id}.mdx`)).map((b) => b.lang)).toContain(
        'mermaid',
      );
  });
});
