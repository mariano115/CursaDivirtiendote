/**
 * Manifest of the course "AWS para programadores" (browser-safe: data only, no AWS SDK).
 *
 * Only the levels with content are declared: the SDK requires at least one mission per level,
 * so N1-N5 (designed in docs/syllabus-aws.md) are added when their missions exist. See README.md.
 */
import { defineCourse } from '@reino/course-sdk';

import { courseBadges } from './badges.js';
import { t } from './i18n.js';
import { levelN0 } from './levels/n0/index.js';
import { courseSettings } from './settings.js';
import { courseSkills } from './skills.js';

export const manifest = defineCourse({
  schemaVersion: 1,
  id: 'aws',
  version: '0.1.0',
  locales: { default: 'es', supported: ['es'] },
  title: t('AWS para programadores'),
  description: t(
    'Los servicios de AWS que más usa un programador, con práctica real en tu propia cuenta y sin facturas sorpresa. Teoría alineada con Cloud Practitioner (CLF-C02) y Developer Associate (DVA-C02).',
  ),
  theme: {
    narrative: t(
      'Llegás como Aprendiz al Reino de la Nube. Antes de forjar nada vas a levantar las murallas: una cuenta sellada, un tesoro vigilado y un vigía que mira sin tocar. Cada nivel vencido te da un rango; cada recurso limpiado, la gratitud del Tesorero.',
    ),
    startingRank: {
      id: 'aprendiz',
      title: t('Aprendiz'),
      description: t('Recién llegado al Reino de la Nube.'),
    },
  },
  settings: courseSettings,
  skills: courseSkills,
  badges: courseBadges,
  levels: [levelN0],
});
