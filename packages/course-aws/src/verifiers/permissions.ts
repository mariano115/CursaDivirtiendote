/**
 * Read-only predicate of the AWS course (required by `reino-validate-content`).
 *
 * A permission is an IAM action `service:Action`. It is read-only when the action starts with
 * Get, List, Describe, Head or View, or is exactly `iam:SimulatePrincipalPolicy`
 * (docs/syllabus-aws.md §0.6, CLAUDE.md rule 2). Some actions match those prefixes but are
 * excluded on purpose because they start processes or cost money.
 */
const READ_PREFIXES = ['Get', 'List', 'Describe', 'Head', 'View'] as const;

const ALWAYS_READ = new Set(['iam:SimulatePrincipalPolicy']);

/** Read by name, but excluded: they start processes or are outside the free API requests. */
const EXCLUDED = new Set([
  'cloudwatch:GetMetricData',
  'cloudwatch:GetMetricWidgetImage',
  'cloudwatch:GetInsightRuleReport',
]);

const PERMISSION_PATTERN = /^[a-z0-9-]+:[A-Za-z0-9]+$/;

export function isReadOnlyPermission(permission: string): boolean {
  if (!PERMISSION_PATTERN.test(permission)) return false;
  if (EXCLUDED.has(permission)) return false;
  if (ALWAYS_READ.has(permission)) return true;
  const action = permission.slice(permission.indexOf(':') + 1);
  return READ_PREFIXES.some((prefix) => action.startsWith(prefix));
}
