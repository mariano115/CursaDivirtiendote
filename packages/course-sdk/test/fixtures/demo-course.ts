/**
 * Test fixture: a minimal non-AWS course (1 level, 2 missions, a quiz boss, no settings),
 * proving the contracts do not assume anything about AWS.
 */
import { defineCourse, type CourseManifest } from '../../src/index.js';

export const demoCourse: CourseManifest = defineCourse({
  schemaVersion: 1,
  id: 'demo',
  version: '1.0.0',
  locales: { default: 'es', supported: ['es', 'en'] },
  title: { es: 'Curso demo', en: 'Demo course' },
  description: { es: 'Un curso mínimo.', en: 'A minimal course.' },
  skills: [{ id: 'basics', name: { es: 'Bases', en: 'Basics' } }],
  badges: [],
  levels: [
    {
      id: 'l1',
      title: { es: 'Nivel 1', en: 'Level 1' },
      region: { id: 'meadow', name: { es: 'La Pradera', en: 'The Meadow' } },
      missions: [
        {
          id: 'intro',
          kind: 'lesson',
          title: { es: 'Introducción', en: 'Introduction' },
          xp: 50,
          prerequisites: [],
          skills: ['basics'],
          estimatedMinutes: 5,
          content: { format: 'md', src: { es: 'content/es/intro.md', en: 'content/en/intro.md' } },
        },
      ],
      boss: {
        id: 'final',
        kind: 'boss',
        title: { es: 'El Guardián', en: 'The Guardian' },
        xp: 100,
        prerequisites: ['intro'],
        skills: ['basics'],
        estimatedMinutes: 5,
        content: { format: 'md', src: { es: 'content/es/final.md', en: 'content/en/final.md' } },
        creature: {
          name: { es: 'Guardián', en: 'Guardian' },
          description: { es: 'Pregunta.', en: 'Asks.' },
        },
        challenge: {
          type: 'quiz',
          quiz: {
            passThreshold: 1,
            hintPolicy: { defaultXpCost: 0, xpFloor: 0 },
            questions: [
              {
                type: 'choice',
                id: 'q1',
                prompt: { es: '¿2 + 2?', en: '2 + 2?' },
                multiple: false,
                options: [
                  {
                    id: 'four',
                    text: { es: '4', en: '4' },
                    correct: true,
                    feedback: { es: 'Sí.', en: 'Yes.' },
                  },
                  {
                    id: 'five',
                    text: { es: '5', en: '5' },
                    correct: false,
                    feedback: { es: 'No.', en: 'No.' },
                  },
                ],
              },
            ],
          },
        },
      },
    },
  ],
});
