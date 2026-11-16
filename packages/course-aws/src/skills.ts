import type { Skill } from '@reino/course-sdk';

import { t } from './i18n.js';

/** Skill tree of the levels currently in the manifest (docs/syllabus-aws.md §2). */
export const courseSkills: Skill[] = [
  {
    id: 'account-billing',
    name: t('Cuenta y facturación'),
    description: t('Tipos de cuenta, planes Free y Paid, créditos y capa gratuita.'),
  },
  {
    id: 'budgets',
    name: t('AWS Budgets'),
    description: t('Presupuestos de consumo bruto con alertas por email.'),
    parent: 'account-billing',
  },
  {
    id: 'cloudwatch-billing',
    name: t('Alarma de facturación'),
    description: t('Métrica EstimatedCharges, alarma de CloudWatch y aviso por SNS.'),
    parent: 'account-billing',
  },
  {
    id: 'iam',
    name: t('IAM'),
    description: t('Root, MFA, usuarios, grupos, roles y políticas de mínimo privilegio.'),
  },
  {
    id: 'cli',
    name: t('AWS CLI'),
    description: t('AWS CLI v2, perfiles, credenciales temporales y `aws login`.'),
  },
  {
    id: 'regions',
    name: t('Regiones'),
    description: t('Regiones, zonas de disponibilidad y servicios globales.'),
  },
];
