/**
 * Declarative (browser-safe) verifier specs of the AWS course. The executable part lives in
 * ./runtime.ts (TODO(F2-07)). Every check documents, in a comment, the AWS SDK for JavaScript v3
 * client and command that backs it, so the runtime can be implemented from these specs.
 *
 * Read-only rules (CLAUDE.md, docs/syllabus-aws.md §0.6):
 * - only Get*, List*, Describe*, Head* (and View* for Budgets) and iam:SimulatePrincipalPolicy;
 * - sts:GetCallerIdentity needs no IAM permission (it is listed nowhere on purpose);
 * - IAM, Budgets and Free Tier are global: their clients use `us-east-1`;
 * - the billing alarm and its SNS topic live in `us-east-1`;
 * - the AWS account id is obtained from GetCallerIdentity and never printed nor stored.
 */
import type { CheckDefinition, VerifierSpec } from '@reino/course-sdk';

import { t } from '../i18n.js';
import {
  accountIn,
  type AccountKind,
  BILLABLE_ROOT_ACCOUNTS,
  CREDIT_ACCOUNTS,
  NEW_EXPERIENCE,
  ROOT_ACCOUNTS,
} from '../settings.js';

export { isReadOnlyPermission } from './permissions.js';

/** Name of the managed policy of the verifier identity for level N0. */
export const VERIFIER_POLICY_N0 = 'aq-verifier-readonly-n0';
/** Name of the verifier role (A/B) or user (C variant). */
export const VERIFIER_NAME = 'aq-verifier';
/** Name of the course budget created in n0-m10. */
export const BUDGET_NAME = 'aq-guardia';
/** Name of the SNS topic and the CloudWatch alarm created in n0-m10 (us-east-1). */
export const BILLING_TOPIC = 'aq-billing';
export const BILLING_ALARM = 'aq-billing-alarm';

/**
 * Write actions that `cannot-write` simulates with SimulatePrincipalPolicy: every one must be
 * `implicitDeny` (or `explicitDeny`). The N0 read actions of the policy must be `allowed`.
 */
export const CANNOT_WRITE_SAMPLE = [
  's3:DeleteBucket',
  'iam:CreateUser',
  'iam:CreateAccessKey',
  'iam:AttachRolePolicy',
  'ec2:RunInstances',
  'budgets:ModifyBudget',
] as const;

// --- Shared checks (reused by n0-m07, n0-m08, n0-m10 and n0-boss) -------------------------

// STSClient (us-east-1 or the profile region) + GetCallerIdentityCommand. No IAM permission.
const callerResolves: CheckDefinition = {
  id: 'caller-resolves',
  source: 'api',
  severity: 'required',
  title: t('El perfil `aws-quest` resuelve credenciales'),
  description: t(
    '`sts get-caller-identity` responde con el perfil indicado. Si falla, revisá `aws configure list --profile aws-quest` y que tu sesión de `aws login` no haya vencido.',
  ),
};

// STSClient + GetCallerIdentityCommand: the Arn must not end with ":root".
const callerNotRoot: CheckDefinition = {
  id: 'caller-not-root',
  source: 'api',
  severity: 'required',
  title: t('El verificador no es el usuario root'),
  description: t('El ARN de la identidad no termina en `:root`.'),
};

// STSClient + GetCallerIdentityCommand: Arn matches
// `arn:aws:sts::<account>:assumed-role/aq-verifier/<session>` or `arn:aws:iam::<account>:user/aq-verifier`.
const callerIsVerifier: CheckDefinition = {
  id: 'caller-is-verifier',
  source: 'api',
  severity: 'required',
  title: t('La identidad es `aq-verifier`'),
  description: t(
    'El ARN es `assumed-role/aq-verifier/...` (rol, cuentas A y B) o `user/aq-verifier` (variante con usuario de las cuentas C).',
  ),
};

// IAMClient (us-east-1) + SimulatePrincipalPolicyCommand with PolicySourceArn = the role or user
// ARN of aq-verifier (NOT the assumed-role session ARN, which the API rejects) and
// ActionNames = CANNOT_WRITE_SAMPLE + the N0 read actions. Writes: implicitDeny/explicitDeny.
// Reads: allowed.
const cannotWrite: CheckDefinition = {
  id: 'cannot-write',
  source: 'api',
  severity: 'required',
  title: t('El verificador no puede escribir'),
  description: t(
    'El simulador de políticas de IAM devuelve `implicitDeny` para una muestra de acciones de escritura (`s3:DeleteBucket`, `iam:CreateUser`, `iam:CreateAccessKey`, `iam:AttachRolePolicy`, `ec2:RunInstances`, `budgets:ModifyBudget`) y `allowed` para las lecturas de N0.',
  ),
  permissions: ['iam:SimulatePrincipalPolicy'],
};

// Local: read the `region` of profile `aws-quest` from the shared config file (the same lookup
// the SDK does: AWS_CONFIG_FILE or ~/.aws/config) and compare it with the `region` setting.
// No network call.
const regionMatches: CheckDefinition = {
  id: 'region-matches',
  source: 'local',
  severity: 'required',
  title: t('La región del perfil coincide con la declarada'),
  description: t(
    'La región del perfil `aws-quest` en `~/.aws/config` es la misma que declaraste en tu perfil del curso.',
  ),
};

// IAMClient (us-east-1) + GetAccountSummaryCommand: SummaryMap.AccountMFAEnabled === 1.
const rootMfa: CheckDefinition = {
  id: 'root-mfa',
  source: 'api',
  severity: 'required',
  title: t('El usuario root tiene MFA'),
  description: t('`SummaryMap.AccountMFAEnabled` vale 1. En las cuentas C no hay root: no aplica.'),
  appliesWhen: [accountIn(ROOT_ACCOUNTS)],
  permissions: ['iam:GetAccountSummary'],
};

// IAMClient + GetAccountSummaryCommand: SummaryMap.AccountAccessKeysPresent === 0.
const rootNoKeys: CheckDefinition = {
  id: 'root-no-keys',
  source: 'api',
  severity: 'required',
  title: t('El usuario root no tiene access keys'),
  description: t('`SummaryMap.AccountAccessKeysPresent` vale 0.'),
  permissions: ['iam:GetAccountSummary'],
};

// IAMClient + ListUsersCommand (paginated) and, per user, GetLoginProfileCommand
// (NoSuchEntityException = no console access) and ListMFADevicesCommand (>= 1 device).
// If GetLoginProfile is denied by an SCP, report skipped with reason `access-denied`.
const consoleUsersMfa: CheckDefinition = {
  id: 'console-users-mfa',
  source: 'api',
  severity: 'required',
  title: t('Todo usuario IAM con consola tiene MFA'),
  description: t(
    'Cada usuario con contraseña de consola (login profile) tiene al menos un dispositivo MFA.',
  ),
  appliesWhen: [accountIn(ROOT_ACCOUNTS)],
  permissions: ['iam:ListUsers', 'iam:GetLoginProfile', 'iam:ListMFADevices'],
};

// IAMClient + ListUsersCommand (paginated) and, per user except `aq-verifier`,
// ListAccessKeysCommand: no AccessKeyMetadata with Status === 'Active'.
const noLongLivedKeys: CheckDefinition = {
  id: 'no-long-lived-keys',
  source: 'api',
  severity: 'required',
  title: t('Ningún usuario IAM tiene access keys activas, salvo el verificador'),
  description: t(
    'Tu identidad diaria usa credenciales temporales (`aws login`). En la variante C, el usuario `aq-verifier` es la única excepción permitida.',
  ),
  permissions: ['iam:ListUsers', 'iam:ListAccessKeys'],
};

// BudgetsClient (us-east-1) + DescribeBudgetsCommand({ AccountId }) with the account id from
// GetCallerIdentity: some budget with BudgetType 'COST', TimeUnit 'MONTHLY' and
// BudgetLimit.Amount <= 10 USD. Prefer the one named `aq-guardia` when there are several.
const budgetExists: CheckDefinition = {
  id: 'budget-exists',
  source: 'api',
  severity: 'required',
  title: t('Hay un presupuesto de costo mensual de USD 10 o menos'),
  description: t(
    'Un presupuesto `COST`, `MONTHLY`, con límite de USD 10 o menos. El curso recomienda `aq-guardia` con USD 5.',
  ),
  permissions: ['budgets:ViewBudget'],
};

// BudgetsClient + DescribeBudgetsCommand. The budget must NOT subtract credits. Accept either
// representation, because CostTypes is deprecated in the API in favor of FilterExpression:
// (a) CostTypes.IncludeCredit === false, or
// (b) FilterExpression excludes the RECORD_TYPE dimension value "Credit" (a `Not` node with
//     Dimensions { Key: 'RECORD_TYPE', Values: ['Credit', ...] }).
// A budget whose Metrics is NetUnblendedCost or NetAmortizedCost subtracts credits: fail.
const budgetGross: CheckDefinition = {
  id: 'budget-gross',
  source: 'api',
  severity: 'required',
  title: t('El presupuesto mide consumo bruto (no descuenta créditos)'),
  description: t(
    'El presupuesto excluye los créditos (`IncludeCredit = false`). Si los incluyera, en una cuenta cubierta por créditos marcaría casi USD 0 y nunca avisaría.',
  ),
  permissions: ['budgets:ViewBudget'],
};

// BudgetsClient + DescribeNotificationsForBudgetCommand({ AccountId, BudgetName }): at least
// one notification with NotificationType 'ACTUAL', ComparisonOperator 'GREATER_THAN' and
// (ThresholdType 'PERCENTAGE' with Threshold <= 100, or 'ABSOLUTE_VALUE' <= BudgetLimit).
const budgetNotification: CheckDefinition = {
  id: 'budget-notification',
  source: 'api',
  severity: 'required',
  title: t('El presupuesto avisa por consumo real (ACTUAL) antes del 100 %'),
  description: t('Al menos una notificación `ACTUAL` con umbral de 100 % o menos.'),
  permissions: ['budgets:ViewBudget'],
};

// BudgetsClient + DescribeSubscribersForNotificationCommand: at least one subscriber with
// SubscriptionType 'EMAIL'. The email verification status of AWS Budgets is not exposed by
// this API: it is a self-check of the mission.
const budgetSubscriber: CheckDefinition = {
  id: 'budget-subscriber',
  source: 'api',
  severity: 'required',
  title: t('La notificación tiene un destinatario por email'),
  description: t('Al menos un suscriptor de tipo `EMAIL`.'),
  permissions: ['budgets:ViewBudget'],
};

// CloudWatchClient({ region: 'us-east-1' }) + DescribeAlarmsCommand({ AlarmTypes:
// ['MetricAlarm'] }): an alarm with Namespace 'AWS/Billing', MetricName 'EstimatedCharges',
// Period >= 60 and AlarmActions containing an SNS topic ARN (prefer `aq-billing-alarm`).
function billingAlarm(
  appliesTo: readonly AccountKind[],
  optionalFor?: readonly AccountKind[],
): CheckDefinition {
  return {
    id: 'billing-alarm',
    source: 'api',
    severity: 'required',
    title: t('Hay una alarma de facturación en us-east-1 que avisa por SNS'),
    description: t(
      'Una alarma estándar (período de 60 s o más) sobre `AWS/Billing` `EstimatedCharges` con una acción hacia un topic SNS.',
    ),
    appliesWhen: [accountIn(appliesTo)],
    ...(optionalFor === undefined ? {} : { optionalWhen: [accountIn(optionalFor)] }),
    permissions: ['cloudwatch:DescribeAlarms'],
  };
}

// SNSClient({ region: 'us-east-1' }) + GetTopicAttributesCommand({ TopicArn }) for the topic of
// the alarm action (must be named `aq-*`) and ListSubscriptionsByTopicCommand: at least one
// subscription with Protocol 'email' whose SubscriptionArn is not 'PendingConfirmation'.
function billingSnsConfirmed(
  appliesTo: readonly AccountKind[],
  optionalFor?: readonly AccountKind[],
): CheckDefinition {
  return {
    id: 'billing-sns-confirmed',
    source: 'api',
    severity: 'required',
    title: t('La suscripción por email del topic de la alarma está confirmada'),
    description: t(
      'El topic `aq-billing` (us-east-1) tiene al menos una suscripción `email` confirmada (no `PendingConfirmation`).',
    ),
    appliesWhen: [accountIn(appliesTo)],
    ...(optionalFor === undefined ? {} : { optionalWhen: [accountIn(optionalFor)] }),
    permissions: ['sns:GetTopicAttributes', 'sns:ListSubscriptionsByTopic'],
  };
}

// --- n0-m07 · Forjar el Sello del Vigía ----------------------------------------------------

const n0m07: VerifierSpec = {
  id: 'n0-m07',
  purpose: 'verify',
  readOnly: true,
  description: t(
    'Comprueba que el perfil `aws-quest` usa la identidad verificadora `aq-verifier`, con la política de solo lectura del curso y sin poder escribir.',
  ),
  requiredPermissions: [
    'iam:GetRole',
    'iam:GetUser',
    'iam:ListAttachedRolePolicies',
    'iam:ListAttachedUserPolicies',
    'iam:ListRolePolicies',
    'iam:ListUserPolicies',
    'iam:GetPolicy',
    'iam:GetPolicyVersion',
    'iam:SimulatePrincipalPolicy',
    'freetier:GetAccountPlanState',
    'organizations:DescribeOrganization',
  ],
  checks: [
    callerResolves,
    callerNotRoot,
    callerIsVerifier,
    // IAMClient + GetRoleCommand({ RoleName: 'aq-verifier' }): decode
    // AssumeRolePolicyDocument (URL-encoded JSON). No statement may have Principal "*" or
    // { AWS: "*" }, and every AWS principal must belong to the caller's account. When the
    // verifier is the user variant (C), report skipped with reason `not-applicable`.
    {
      id: 'trust-same-account',
      source: 'api',
      severity: 'required',
      title: t('La política de confianza del rol solo admite tu propia cuenta'),
      description: t(
        'La trust policy de `aq-verifier` no tiene `Principal: "*"` y todos sus principales son de tu cuenta. Solo aplica si el verificador es un rol.',
      ),
      optionalWhen: [accountIn(NEW_EXPERIENCE)],
      permissions: ['iam:GetRole'],
    },
    // IAMClient + ListAttachedRolePoliciesCommand / ListAttachedUserPoliciesCommand: the
    // customer managed policy `aq-verifier-readonly-n0` is attached; and
    // ListRolePoliciesCommand / ListUserPoliciesCommand: PolicyNames is empty (no inline).
    {
      id: 'policy-attached',
      source: 'api',
      severity: 'required',
      title: t('La política `aq-verifier-readonly-n0` está adjunta, sin políticas inline'),
      description: t(
        'La política administrada del curso está adjunta directamente al rol o usuario `aq-verifier` y no hay políticas inline.',
      ),
      permissions: [
        'iam:ListAttachedRolePolicies',
        'iam:ListAttachedUserPolicies',
        'iam:ListRolePolicies',
        'iam:ListUserPolicies',
        'iam:GetUser',
      ],
    },
    // IAMClient + GetPolicyCommand (DefaultVersionId) + GetPolicyVersionCommand: decode the
    // URL-encoded document. Every Allow statement lists explicit actions (no "*" nor
    // "service:*" in Action, no NotAction) and every action is in the course allow-list
    // (union of requiredPermissions of all specs, isReadOnlyPermission === true).
    {
      id: 'policy-readonly',
      source: 'api',
      severity: 'required',
      title: t('La política adjunta solo tiene acciones de lectura del curso'),
      description: t(
        'La versión por defecto de cada política `aq-verifier-readonly-*` adjunta solo contiene acciones de la lista del curso, sin comodines en `Action`.',
      ),
      permissions: ['iam:GetPolicy', 'iam:GetPolicyVersion'],
    },
    cannotWrite,
    regionMatches,
    // FreeTierClient({ region: 'us-east-1' }) + GetAccountPlanStateCommand: accountPlanType
    // FREE/PAID matches the `-free`/`-paid` suffix of the account-kind setting. Any error
    // (possible in legacy accounts) => skipped with reason `unavailable`. Never blocks.
    {
      id: 'plan-matches',
      source: 'api',
      severity: 'optional',
      title: t('El plan que declaraste coincide con el que informa AWS'),
      description: t(
        'Compara Free/Paid con `freetier:GetAccountPlanState`. En una cuenta legada (A) la API puede no responder: en ese caso queda omitido.',
      ),
      permissions: ['freetier:GetAccountPlanState'],
    },
    // OrganizationsClient + DescribeOrganizationCommand: AWSOrganizationsNotInUseException =>
    // "not in an organization" (suggests A/B); an organization => suggests C. Only reports.
    {
      id: 'experience-hint',
      source: 'api',
      severity: 'informational',
      title: t('Pista sobre el tipo de cuenta'),
      description: t(
        'Si la cuenta pertenece a una organización administrada por AWS, sugiere la nueva experiencia (C). Si no pertenece a ninguna, sugiere A o B.',
      ),
      permissions: ['organizations:DescribeOrganization'],
    },
  ],
};

// --- n0-m08 · Sellar la Puerta del Rey -----------------------------------------------------

const n0m08: VerifierSpec = {
  id: 'n0-m08',
  purpose: 'verify',
  readOnly: true,
  description: t(
    'Audita el usuario root y las credenciales de los usuarios IAM: MFA, sin access keys de root y sin llaves eternas.',
  ),
  requiredPermissions: [
    'iam:GetAccountSummary',
    'iam:ListUsers',
    'iam:GetLoginProfile',
    'iam:ListMFADevices',
    'iam:ListAccessKeys',
    'iam:GetAccountPasswordPolicy',
  ],
  checks: [
    rootMfa,
    rootNoKeys,
    consoleUsersMfa,
    noLongLivedKeys,
    // IAMClient + GetAccountPasswordPolicyCommand: PasswordPolicy.MinimumPasswordLength >= 14.
    // NoSuchEntityException (no custom policy) => failed (optional, never blocks).
    {
      id: 'password-policy',
      source: 'api',
      severity: 'optional',
      title: t('Hay una política de contraseñas de 14 caracteres o más'),
      description: t('La política de contraseñas de la cuenta exige al menos 14 caracteres.'),
      appliesWhen: [accountIn(ROOT_ACCOUNTS)],
      permissions: ['iam:GetAccountPasswordPolicy'],
    },
  ],
};

// --- n0-m10 · Encender las Atalayas --------------------------------------------------------

const n0m10: VerifierSpec = {
  id: 'n0-m10',
  purpose: 'verify',
  readOnly: true,
  description: t(
    'Comprueba el presupuesto de consumo bruto y, según el tipo de cuenta, la alarma de facturación en us-east-1.',
  ),
  requiredPermissions: [
    'budgets:ViewBudget',
    'cloudwatch:ListMetrics',
    'cloudwatch:DescribeAlarms',
    'sns:GetTopicAttributes',
    'sns:ListSubscriptionsByTopic',
    'freetier:ListAccountActivities',
  ],
  checks: [
    budgetExists,
    budgetGross,
    budgetNotification,
    budgetSubscriber,
    // CloudWatchClient({ region: 'us-east-1' }) + ListMetricsCommand({ Namespace:
    // 'AWS/Billing', MetricName: 'EstimatedCharges' }): at least one metric. It can take hours
    // after enabling billing alerts: when absent, the hint says so.
    {
      id: 'billing-metric',
      source: 'api',
      severity: 'required',
      title: t('Existe la métrica `EstimatedCharges` en us-east-1'),
      description: t(
        'Prueba de que activaste "Receive CloudWatch Billing Alerts". La métrica puede tardar en aparecer después de activarlas.',
      ),
      appliesWhen: [accountIn(ROOT_ACCOUNTS)],
      optionalWhen: [accountIn(['B-free'])],
      permissions: ['cloudwatch:ListMetrics'],
    },
    billingAlarm(ROOT_ACCOUNTS, ['B-free']),
    billingSnsConfirmed(ROOT_ACCOUNTS, ['B-free']),
    // CloudWatchClient + DescribeAlarmsCommand({ AlarmTypes: ['MetricAlarm'] }) in the profile
    // region and in us-east-1: report the counts; warn when the total is above 10 (the always
    // free quota of standard-resolution alarm metrics).
    {
      id: 'alarm-quota',
      source: 'api',
      severity: 'informational',
      title: t('Cantidad de alarmas de CloudWatch (10 gratis)'),
      description: t(
        'Cuenta tus alarmas de métrica en tu región y en us-east-1 y avisa si superan las 10 que entran en la capa gratuita.',
      ),
      permissions: ['cloudwatch:DescribeAlarms'],
    },
    // FreeTierClient({ region: 'us-east-1' }) + ListAccountActivitiesCommand (paginated): the
    // activity about AWS Budgets has status 'COMPLETED'. The exact title is to be validated in a
    // real account (docs/syllabus-aws.md §13): match case-insensitively on "budget".
    {
      id: 'credit-activity',
      source: 'api',
      severity: 'optional',
      title: t('La actividad de crédito del presupuesto figura como completada'),
      description: t(
        'En las cuentas creadas desde el 15/07/2025, crear un presupuesto es una de las actividades que dan USD 20 de crédito.',
      ),
      appliesWhen: [accountIn(CREDIT_ACCOUNTS)],
      permissions: ['freetier:ListAccountActivities'],
    },
  ],
};

// --- n0-boss · El Gólem de la Factura Sin Fondo --------------------------------------------

const n0boss: VerifierSpec = {
  id: 'n0-boss',
  purpose: 'verify',
  readOnly: true,
  description: t(
    'Auditoría integral de N0: verificador que no escribe, puerta del rey sellada, sin llaves eternas, presupuesto de consumo bruto y, en A y B-paid, alarma de facturación.',
  ),
  requiredPermissions: [
    'iam:SimulatePrincipalPolicy',
    'iam:GetAccountSummary',
    'iam:ListUsers',
    'iam:GetLoginProfile',
    'iam:ListMFADevices',
    'iam:ListAccessKeys',
    'budgets:ViewBudget',
    'cloudwatch:DescribeAlarms',
    'sns:GetTopicAttributes',
    'sns:ListSubscriptionsByTopic',
  ],
  checks: [
    callerNotRoot,
    callerIsVerifier,
    cannotWrite,
    rootMfa,
    rootNoKeys,
    noLongLivedKeys,
    consoleUsersMfa,
    budgetExists,
    budgetGross,
    budgetNotification,
    budgetSubscriber,
    billingAlarm(BILLABLE_ROOT_ACCOUNTS),
    billingSnsConfirmed(BILLABLE_ROOT_ACCOUNTS),
    regionMatches,
  ],
};

export const verifierSpecs: VerifierSpec[] = [n0m07, n0m08, n0m10, n0boss];
