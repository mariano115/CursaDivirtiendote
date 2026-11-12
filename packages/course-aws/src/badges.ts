import type { BadgeDefinition } from '@reino/course-sdk';

import { t } from './i18n.js';

/**
 * Badges of docs/syllabus-aws.md §9 that can be earned with the levels currently in the
 * manifest. Badges that reference later levels (matadragones, cronista, austero-n1...) or that
 * need more quizzes than exist (sin-pistas: 10) are added together with those levels; see
 * README.md.
 */
export const courseBadges: BadgeDefinition[] = [
  {
    id: 'primera-sangre',
    name: t('Primera Sangre'),
    description: t('Tu primer `aws-quest verify` aprobado en cualquier misión.'),
    condition: { type: 'verifications', minCount: 1 },
  },
  {
    id: 'cartografo',
    name: t('Cartógrafo'),
    description: t(
      'Completaste la Declaración de linaje y el plan que declaraste coincide con el que informa AWS (`plan-matches` de `n0-m07`).',
    ),
    condition: {
      type: 'all',
      of: [
        { type: 'setting-recorded', key: 'account-kind' },
        {
          type: 'checks-passed',
          missionId: 'n0-m07',
          purpose: 'verify',
          checkIds: ['plan-matches'],
        },
      ],
    },
  },
  {
    id: 'sin-llaves-eternas',
    name: t('Sin Llaves Eternas'),
    description: t(
      'En `n0-m08`, ningún usuario IAM salvo el verificador tiene access keys activas: tu identidad diaria usa credenciales temporales.',
    ),
    condition: {
      type: 'checks-passed',
      missionId: 'n0-m08',
      purpose: 'verify',
      checkIds: ['no-long-lived-keys'],
    },
  },
  {
    id: 'vigia-del-tesoro',
    name: t('Vigía del Tesoro'),
    description: t(
      '`n0-m10` con todos los checks que aplican a tu tipo de cuenta en verde, incluidos los opcionales.',
    ),
    condition: { type: 'checks-passed', missionId: 'n0-m10', purpose: 'verify' },
  },
  {
    id: 'guardian-murallas',
    name: t('Guardián de las Murallas'),
    description: t('Venciste al Gólem de la Factura Sin Fondo (`n0-boss`).'),
    condition: { type: 'mission-completed', missionId: 'n0-boss' },
  },
  {
    id: 'oraculo-perfecto',
    name: t('Oráculo Perfecto'),
    description: t('Todos los quizzes de un nivel al 100 %, en el primer intento y sin pistas.'),
    condition: {
      type: 'any',
      of: [{ type: 'perfect-quizzes', levelId: 'n0', firstAttempt: true, withoutHints: true }],
    },
  },
  {
    id: 'racha-3',
    name: t('Constancia'),
    description: t('Tres días seguidos con al menos una misión completada.'),
    condition: { type: 'streak', days: 3 },
  },
  {
    id: 'racha-7',
    name: t('Juramento Semanal'),
    description: t('Siete días seguidos con al menos una misión completada.'),
    condition: { type: 'streak', days: 7 },
  },
  {
    id: 'racha-30',
    name: t('Voto de la Orden'),
    description: t('Treinta días seguidos con al menos una misión completada.'),
    condition: { type: 'streak', days: 30 },
  },
];
