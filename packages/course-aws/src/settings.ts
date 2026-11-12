import type { LearnerSetting, SettingCondition } from '@reino/course-sdk';

import { t } from './i18n.js';

/**
 * Learner settings of the AWS course (docs/f2-integration-contract.md §5 and
 * docs/syllabus-aws.md §0.1-0.2). The keys are shared with the web and the CLI.
 */
export const ACCOUNT_KIND = 'account-kind';
export const REGION = 'region';

export const ACCOUNT_KINDS = ['A', 'B-free', 'B-paid', 'C-free', 'C-paid'] as const;
export type AccountKind = (typeof ACCOUNT_KINDS)[number];

/** Accounts with a root user and IAM users with console access (legacy and classic sign-up). */
export const ROOT_ACCOUNTS: AccountKind[] = ['A', 'B-free', 'B-paid'];
/** Accounts of the "new AWS experience": no root, region fixed by AWS, SCPs managed by AWS. */
export const NEW_EXPERIENCE: AccountKind[] = ['C-free', 'C-paid'];
/** Accounts that can be charged money (legacy or Paid plan). */
export const BILLABLE_ROOT_ACCOUNTS: AccountKind[] = ['A', 'B-paid'];
/** Accounts created since 2025-07-15 (they have credits and Free Tier activities). */
export const CREDIT_ACCOUNTS: AccountKind[] = ['B-free', 'B-paid', 'C-free', 'C-paid'];

export function accountIn(kinds: readonly AccountKind[]): SettingCondition {
  return { setting: ACCOUNT_KIND, in: [...kinds] };
}

export const DEFAULT_REGION = 'us-east-2';

export const courseSettings: LearnerSetting[] = [
  {
    type: 'choice',
    key: ACCOUNT_KIND,
    label: t('Tipo de cuenta de AWS'),
    description: t(
      'Define las variantes de cada misión. Lo declarás en la "Declaración de linaje" de la primera lección y lo podés cambiar cuando quieras.',
    ),
    required: true,
    options: [
      {
        value: 'A',
        label: t('A · Cuenta legada'),
        description: t(
          'Creada antes del 15/07/2025. Tiene el Free Tier legado y todo exceso se cobra en la tarjeta.',
        ),
      },
      {
        value: 'B-free',
        label: t('B-free · Alta clásica, Free plan'),
        description: t(
          'Creada desde el 15/07/2025 con email y contraseña (usuario root), en Free plan: créditos y cierre a los 6 meses.',
        ),
      },
      {
        value: 'B-paid',
        label: t('B-paid · Alta clásica, Paid plan'),
        description: t(
          'Creada desde el 15/07/2025 con email y contraseña (usuario root), en Paid plan: lo que excede los créditos se cobra.',
        ),
      },
      {
        value: 'C-free',
        label: t('C-free · Nueva experiencia, Free plan'),
        description: t(
          'Alta con Google, GitHub o Apple (sin usuario root, región fija), en Free plan.',
        ),
      },
      {
        value: 'C-paid',
        label: t('C-paid · Nueva experiencia, Paid plan'),
        description: t(
          'Alta con Google, GitHub o Apple (sin usuario root, región fija), en Paid plan.',
        ),
      },
    ],
  },
  {
    type: 'text',
    key: REGION,
    label: t('Región de trabajo'),
    description: t(
      'Código de la región de AWS donde vas a crear los recursos del curso. En las cuentas de la nueva experiencia es la región que AWS te asignó.',
    ),
    required: true,
    pattern: '[a-z]{2}(-gov)?-[a-z]+-[0-9]{1,2}',
    default: DEFAULT_REGION,
    placeholder: 'REGION',
    examples: [DEFAULT_REGION, 'eu-north-1', 'ap-southeast-2'],
  },
];
