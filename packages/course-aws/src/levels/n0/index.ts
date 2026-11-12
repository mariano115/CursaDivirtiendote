import type { Level } from '@reino/course-sdk';

import { t } from '../../i18n.js';
import { n0m01, n0m02, n0m03, n0m05, n0m09 } from './lessons.js';
import { n0boss, n0m07, n0m08, n0m10 } from './practices.js';
import { n0m04 } from './quiz-m04.js';
import { n0m11 } from './quiz-m11.js';
import { n0m06 } from './terminal-m06.js';

/** N0 · Las Murallas (docs/syllabus-aws.md §2). 12 missions, 1.600 XP. */
export const levelN0: Level = {
  id: 'n0',
  title: t('Las Murallas'),
  summary: t(
    'Cuenta segura antes de construir nada: planes y créditos, root con MFA, IAM, AWS CLI con perfiles, presupuesto de consumo bruto y un vigía de solo lectura.',
  ),
  region: {
    id: 'region-murallas',
    name: t('Las Murallas'),
    description: t(
      'Las defensas del reino. Nadie cruza a la Bóveda sin antes cerrar la puerta del rey y encender las atalayas.',
    ),
    position: { x: 18, y: 72 },
  },
  grantsRank: {
    id: 'escudero',
    title: t('Escudero'),
    description: t('Custodia las murallas: cuenta segura y presupuesto vigilado.'),
  },
  missions: [n0m01, n0m02, n0m03, n0m04, n0m05, n0m06, n0m07, n0m08, n0m09, n0m10, n0m11],
  boss: n0boss,
};
