/**
 * Identity policy `aq-verifier-readonly-n0` of the verifier identity (docs/syllabus-aws.md §10).
 * Same document as `policies/aq-verifier-readonly.n0.json` (a test keeps them identical and
 * checks that its actions are exactly the union of `requiredPermissions` of the N0 specs).
 *
 * Account ids are wildcards (`*`) so the same document works in any account; resources are
 * limited to the course names (`aq-*`, `aq-verifier`) wherever the service allows it.
 */
export const verifierPolicyN0 = {
  Version: '2012-10-17',
  Statement: [
    {
      Sid: 'AqAccountLevelReads',
      Effect: 'Allow',
      Action: [
        'iam:GetAccountSummary',
        'iam:GetAccountPasswordPolicy',
        'iam:ListUsers',
        'cloudwatch:DescribeAlarms',
        'cloudwatch:ListMetrics',
        'freetier:GetAccountPlanState',
        'freetier:ListAccountActivities',
        'organizations:DescribeOrganization',
      ],
      Resource: '*',
    },
    {
      Sid: 'AqUserCredentialAudit',
      Effect: 'Allow',
      Action: ['iam:GetLoginProfile', 'iam:ListMFADevices', 'iam:ListAccessKeys'],
      Resource: 'arn:aws:iam::*:user/*',
    },
    {
      Sid: 'AqVerifierIdentity',
      Effect: 'Allow',
      Action: [
        'iam:GetRole',
        'iam:ListAttachedRolePolicies',
        'iam:ListRolePolicies',
        'iam:GetUser',
        'iam:ListAttachedUserPolicies',
        'iam:ListUserPolicies',
        'iam:SimulatePrincipalPolicy',
      ],
      Resource: ['arn:aws:iam::*:role/aq-verifier', 'arn:aws:iam::*:user/aq-verifier'],
    },
    {
      Sid: 'AqCoursePolicies',
      Effect: 'Allow',
      Action: ['iam:GetPolicy', 'iam:GetPolicyVersion'],
      Resource: 'arn:aws:iam::*:policy/aq-*',
    },
    {
      Sid: 'AqBudgets',
      Effect: 'Allow',
      Action: ['budgets:ViewBudget'],
      Resource: 'arn:aws:budgets::*:budget/*',
    },
    {
      Sid: 'AqBillingTopic',
      Effect: 'Allow',
      Action: ['sns:GetTopicAttributes', 'sns:ListSubscriptionsByTopic'],
      Resource: 'arn:aws:sns:us-east-1:*:aq-*',
    },
  ],
} as const;

/** The policy as the learner saves it (`aq-verifier-readonly-n0.json`), 2-space JSON. */
export const verifierPolicyN0Json = JSON.stringify(verifierPolicyN0, null, 2);
