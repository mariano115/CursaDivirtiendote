import { describe, expect, it } from 'vitest';

import { validateCourse } from '../src/index.js';
import { manifest, verifierSpecs } from './fixtures/readme-example.js';

describe('README example', () => {
  it('is a valid course', () => {
    expect(validateCourse(manifest, { verifiers: verifierSpecs })).toEqual([]);
  });
});
