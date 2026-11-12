import type { CheckResult, VerifierSpec } from '@reino/course-sdk';
import { describe, expect, it } from 'vitest';

import { ExitCode } from '../src/core/errors.js';
import { forgeCourse, forgeVerifierSpecs } from './fixtures/forge-course.js';
import { run } from './helpers.js';

function withLedger(change: (spec: VerifierSpec) => VerifierSpec): VerifierSpec[] {
  return forgeVerifierSpecs.map((spec) => (spec.id === 'ledger-open' ? change(spec) : spec));
}

/** A course whose verifiers record whether they ran. */
function tracked(overrides: Parameters<typeof forgeCourse>[0]) {
  const state = { ran: false };
  const course = forgeCourse({
    ...overrides,
    run: () => {
      state.ran = true;
      return Promise.resolve<CheckResult[]>([]);
    },
  });
  return { course, state };
}

describe('read-only guarantee', () => {
  it('refuses (exit 4) a verifier with a permission that is not read-only, without running it', async () => {
    const { course, state } = tracked({
      specs: withLedger((spec) => ({
        ...spec,
        requiredPermissions: ['forge:DescribeLedger', 'forge:DeleteLedger'],
      })),
    });
    const result = await run(['verify', 't0-m03'], { registry: [course] });
    expect(result.code).toBe(ExitCode.Refused);
    expect(state.ran).toBe(false);
    expect(result.stderr).toContain('Me niego a ejecutar el verificador "ledger-open"');
    expect(result.stderr).toContain('"forge:DeleteLedger" no es de solo lectura');
  });

  it('also checks the permissions declared per check', async () => {
    const { course, state } = tracked({
      specs: withLedger((spec) => ({
        ...spec,
        checks: spec.checks.map((c) => ({ ...c, permissions: ['forge:PutPage'] })),
      })),
    });
    const result = await run(['verify', 't0-m03', '--json'], { registry: [course] });
    expect(result.code).toBe(ExitCode.Refused);
    expect(state.ran).toBe(false);
    expect(JSON.parse(result.stdout)).toMatchObject({ error: { code: 'verifier-refused' } });
  });

  it('refuses a verifier that declares permissions when the course has no read-only predicate', async () => {
    const { course, state } = tracked({ isReadOnlyPermission: null });
    const result = await run(['verify', 't0-m03'], { registry: [course] });
    expect(result.code).toBe(ExitCode.Refused);
    expect(state.ran).toBe(false);
    expect(result.stderr).toContain('no exporta isReadOnlyPermission');
  });

  it('treats a predicate that throws as "not read-only"', async () => {
    const { course } = tracked({
      isReadOnlyPermission: () => {
        throw new Error('boom');
      },
    });
    const result = await run(['verify', 't0-m03'], { registry: [course] });
    expect(result.code).toBe(ExitCode.Refused);
  });

  it('refuses a verifier whose spec or executable does not say readOnly: true', async () => {
    const notReadOnly = withLedger((spec) => ({ ...spec, readOnly: false as unknown as true }));
    const spec = tracked({ specs: notReadOnly });
    const fromSpec = await run(['verify', 't0-m03'], { registry: [spec.course] });
    expect(fromSpec.code).toBe(ExitCode.Refused);
    expect(fromSpec.stderr).toContain('readOnly: true');
    expect(spec.state.ran).toBe(false);

    const executable = tracked({ runtimeSpecs: notReadOnly });
    const fromRuntime = await run(['verify', 't0-m03'], { registry: [executable.course] });
    expect(fromRuntime.code).toBe(ExitCode.Refused);
    expect(executable.state.ran).toBe(false);
  });

  it('refuses an executable whose data differs from its spec', async () => {
    const { course, state } = tracked({
      runtimeSpecs: withLedger((spec) => ({ ...spec, requiredPermissions: [] })),
    });
    const result = await run(['verify', 't0-m03'], { registry: [course] });
    expect(result.code).toBe(ExitCode.Refused);
    expect(result.stderr).toContain('no coincide con su spec');
    expect(state.ran).toBe(false);
  });

  it('runs a verifier without permissions even if the course has no predicate', async () => {
    const specs = withLedger((spec) => ({ ...spec, requiredPermissions: [] }));
    const course = forgeCourse({ specs, isReadOnlyPermission: null });
    const result = await run(['verify', 't0-m03'], { registry: [course] });
    expect(result.code).toBe(ExitCode.Ok);
  });
});
