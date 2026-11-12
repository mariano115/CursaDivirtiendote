import type { LessonMission, SettingsWizard } from '@reino/course-sdk';

import { mdx, t } from '../../i18n.js';
import { ACCOUNT_KIND, REGION } from '../../settings.js';

/**
 * "Declaración de linaje" (docs/syllabus-aws.md §2.3, decision D3): derives the kind of account
 * and, for new-experience accounts, the region AWS assigned. For A and B the region keeps its
 * default (`us-east-2`) unless the learner changes it in the region field the host shows,
 * because `region` is also declared by the lesson.
 */
const lineageWizard: SettingsWizard = {
  questions: [
    {
      id: 'created',
      prompt: t('¿Cuándo creaste tu cuenta de AWS?'),
      options: [
        { value: 'before-2025-07-15', label: t('Antes del 15 de julio de 2025') },
        { value: 'since-2025-07-15', label: t('El 15 de julio de 2025 o después') },
      ],
    },
    {
      id: 'signup',
      prompt: t('¿Cómo te registraste?'),
      options: [
        {
          value: 'classic',
          label: t(
            'Con email y contraseña: entro como "Root user" (alta clásica, "Sign up for AWS (advanced)")',
          ),
        },
        {
          value: 'new-experience',
          label: t(
            'Con Google, GitHub o Apple, sin usuario root (nueva experiencia, "Sign up for AWS")',
          ),
        },
      ],
    },
    {
      id: 'plan',
      prompt: t(
        '¿Qué plan muestra la consola de Billing and Cost Management (widget de créditos o página Free Tier)?',
      ),
      options: [
        { value: 'free', label: t('Free plan') },
        { value: 'paid', label: t('Paid plan') },
        { value: 'none', label: t('No veo ningún plan ni créditos') },
      ],
    },
    {
      id: 'assigned-region',
      prompt: t(
        'Solo si te registraste con Google, GitHub o Apple: ¿qué región te asignó AWS? Si no, elegí "No aplica".',
      ),
      options: [
        { value: 'us-east-2', label: t('us-east-2 (Ohio): América') },
        { value: 'eu-north-1', label: t('eu-north-1 (Estocolmo): Europa y África') },
        { value: 'ap-southeast-2', label: t('ap-southeast-2 (Sídney): Asia-Pacífico') },
        { value: 'not-applicable', label: t('No aplica') },
      ],
    },
  ],
  outcomes: [
    { when: { created: ['before-2025-07-15'] }, set: { [ACCOUNT_KIND]: 'A' } },
    { when: { plan: ['none'] }, set: { [ACCOUNT_KIND]: 'A' } },
    ...(['free', 'paid'] as const).flatMap((plan) =>
      (['us-east-2', 'eu-north-1', 'ap-southeast-2'] as const).map((region) => ({
        when: { signup: ['new-experience'], plan: [plan], 'assigned-region': [region] },
        set: { [ACCOUNT_KIND]: plan === 'free' ? 'C-free' : 'C-paid', [REGION]: region },
      })),
    ),
    { when: { signup: ['new-experience'], plan: ['free'] }, set: { [ACCOUNT_KIND]: 'C-free' } },
    { when: { signup: ['new-experience'], plan: ['paid'] }, set: { [ACCOUNT_KIND]: 'C-paid' } },
    { when: { plan: ['free'] }, set: { [ACCOUNT_KIND]: 'B-free' } },
    { when: { plan: ['paid'] }, set: { [ACCOUNT_KIND]: 'B-paid' } },
  ],
};

export const n0m01: LessonMission = {
  id: 'n0-m01',
  kind: 'lesson',
  title: t('El Censo del Reino'),
  summary: t(
    'Tipos de cuenta, Free plan y Paid plan, créditos y capa gratuita. Termina con la Declaración de linaje.',
  ),
  xp: 50,
  prerequisites: [],
  skills: ['account-billing'],
  estimatedMinutes: 15,
  badges: ['cartografo'],
  content: mdx('n0', 'n0-m01'),
  declaresSettings: { settings: [ACCOUNT_KIND, REGION], wizard: lineageWizard },
};

export const n0m02: LessonMission = {
  id: 'n0-m02',
  kind: 'lesson',
  title: t('La Corona y sus Llaves'),
  summary: t('Usuario root, MFA, access keys, identidad de trabajo diario y `aws login`.'),
  xp: 50,
  prerequisites: ['n0-m01'],
  skills: ['iam'],
  estimatedMinutes: 15,
  content: mdx('n0', 'n0-m02'),
};

export const n0m03: LessonMission = {
  id: 'n0-m03',
  kind: 'lesson',
  title: t('Los Sellos del Reino'),
  summary: t('IAM: usuarios, grupos, roles, políticas y cómo se evalúan.'),
  xp: 50,
  prerequisites: ['n0-m02'],
  skills: ['iam'],
  estimatedMinutes: 20,
  content: mdx('n0', 'n0-m03'),
};

export const n0m05: LessonMission = {
  id: 'n0-m05',
  kind: 'lesson',
  title: t('El Mapa y el Mensajero'),
  summary: t('Regiones, AWS CLI v2, perfiles y la cadena de credenciales.'),
  xp: 50,
  prerequisites: ['n0-m02'],
  skills: ['regions', 'cli'],
  estimatedMinutes: 15,
  content: mdx('n0', 'n0-m05'),
};

export const n0m09: LessonMission = {
  id: 'n0-m09',
  kind: 'lesson',
  title: t('El Tesoro Vigilado'),
  summary: t(
    'AWS Budgets, la trampa de los créditos, la alarma de facturación y los spend limits.',
  ),
  xp: 50,
  prerequisites: ['n0-m01'],
  skills: ['budgets', 'cloudwatch-billing'],
  estimatedMinutes: 15,
  content: mdx('n0', 'n0-m09'),
};
