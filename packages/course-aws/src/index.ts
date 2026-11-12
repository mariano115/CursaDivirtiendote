/**
 * @reino/course-aws — browser-safe entry point: manifest, verifier specs and course constants.
 * The executable verifiers live in `@reino/course-aws/runtime` (CLI only) and are NEVER
 * re-exported from here.
 */
export { manifest } from './manifest.js';
export {
  BILLING_ALARM,
  BILLING_TOPIC,
  BUDGET_NAME,
  CANNOT_WRITE_SAMPLE,
  isReadOnlyPermission,
  VERIFIER_NAME,
  VERIFIER_POLICY_N0,
  verifierSpecs,
} from './verifiers/specs.js';
export { verifierPolicyN0 } from './verifiers/policy-n0.js';
export {
  ACCOUNT_KIND,
  ACCOUNT_KINDS,
  DEFAULT_REGION,
  REGION,
  type AccountKind,
} from './settings.js';
