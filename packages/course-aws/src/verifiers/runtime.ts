/**
 * Runtime module of the AWS course (`reinoCourse.runtime`, docs/adr/0007). Only the CLI loads it.
 *
 * TODO(F2-07): implement the read-only verifiers from ./specs.ts with the AWS SDK for
 * JavaScript v3 (the client and command of every check are documented next to each check),
 * `createServices` (credentials of the `--profile` option, `--region`, global clients in
 * us-east-1) and `describeSubject` (the account id from GetCallerIdentity, hashed by the CLI).
 *
 * Until then, every verifier is a stub that reports each check it is asked to run as FAILED
 * with the message "verificador aún no implementado". A stub never approves a mission.
 */
import type { CheckResult, CourseRuntimeModule, Verifier, VerifyContext } from '@reino/course-sdk';

import { verifierSpecs } from './specs.js';

/** Read-only services the verifiers receive. Empty until F2-07 adds the AWS SDK clients. */
export type AwsCourseServices = Readonly<Record<string, never>>;

export const NOT_IMPLEMENTED_MESSAGE = 'Verificador aún no implementado (TODO F2-07).';

async function notImplemented(ctx: VerifyContext<AwsCourseServices>): Promise<CheckResult[]> {
  return Promise.resolve(
    ctx.plan
      .filter((planned) => planned.run)
      .map(
        (planned): CheckResult => ({
          id: planned.id,
          status: 'failed',
          severity: planned.severity,
          message: { es: NOT_IMPLEMENTED_MESSAGE },
          hint: {
            es: 'Este verificador todavía no está disponible: tu misión no se puede comprobar por ahora.',
          },
        }),
      ),
  );
}

export const verifiers: readonly Verifier<AwsCourseServices>[] = verifierSpecs.map(
  (spec): Verifier<AwsCourseServices> => ({ ...spec, run: notImplemented }),
);

export function createServices(): AwsCourseServices {
  return {};
}

const runtime: CourseRuntimeModule<AwsCourseServices> = { verifiers, createServices };
export default runtime;
