/** Same code as the "End to end" section of the README, kept executable. */
import {
  decodeReceipt,
  defineCourse,
  encodeReceipt,
  validateCourse,
  validationErrors,
  type VerifierSpec,
} from '@reino/course-sdk';
import { expect, it } from 'vitest';

import {
  createMissionCompleted,
  createVerifiedMissionCompleted,
  deriveProgress,
  evaluateBadges,
  MemoryProgressStore,
} from '../src/index.js';
import { receipt } from './fixtures/courses.js';

const text = (es: string) => ({ es });
const content = { format: 'md' as const, src: text('x.md') };

const course = defineCourse({
  schemaVersion: 1,
  id: 'forja',
  version: '1.0.0',
  locales: { default: 'es', supported: ['es'] },
  title: text('La Forja'),
  description: text('Curso de ejemplo'),
  theme: { startingRank: { id: 'aprendiz', title: text('Aprendiz') } },
  skills: [{ id: 'base', name: text('Base') }],
  badges: [
    {
      id: 'primer-paso',
      name: text('Primer paso'),
      description: text('Completaste la primera misión'),
      condition: { type: 'mission-completed', missionId: 'intro' },
    },
  ],
  levels: [
    {
      id: 'n1',
      title: text('Nivel 1'),
      region: { id: 'pradera', name: text('Pradera') },
      grantsRank: { id: 'escudero', title: text('Escudero') },
      missions: [
        {
          id: 'intro',
          kind: 'lesson',
          title: text('Intro'),
          xp: 100,
          prerequisites: [],
          skills: ['base'],
          estimatedMinutes: 5,
          content,
        },
        {
          id: 'taller',
          kind: 'practice',
          title: text('Taller'),
          xp: 300,
          prerequisites: ['intro'],
          skills: ['base'],
          estimatedMinutes: 20,
          content,
          practice: {
            mode: 'cli',
            consoleAllowed: false,
            costRisk: 'none',
            verifierId: 'taller-verify',
          },
        },
      ],
    },
  ],
});

const verifiers: VerifierSpec[] = [
  {
    id: 'taller-verify',
    purpose: 'verify',
    readOnly: true,
    requiredPermissions: [],
    checks: [
      { id: 'c1', source: 'local', severity: 'required', title: text('Primera') },
      { id: 'c2', source: 'local', severity: 'optional', title: text('Segunda') },
    ],
  },
];

it('the README course is valid', () => {
  expect(validationErrors(validateCourse(course, { verifiers }))).toEqual([]);
});

it('runs the README example', async () => {
  // Host side: clock, id generator and store are injected.
  const clock = () => new Date('2026-11-10T15:00:00.000Z');
  const newId = () => crypto.randomUUID(); // unique ids, as the README asks
  const store = new MemoryProgressStore({ clock });

  const build = async () => ({ course, events: await store.all(), clock, newId });

  // 1. A lesson.
  await store.append(createMissionCompleted({ ...(await build()), missionId: 'intro' }));

  // 2. A practice: the host decodes the receipt the CLI produced.
  const decoded = decodeReceipt(
    encodeReceipt(receipt({ courseId: 'forja', courseVersion: '1.0.0' })),
  );
  if (!decoded.ok) throw new Error(decoded.error);
  const verified = createVerifiedMissionCompleted({
    ...(await build()),
    verifiers,
    missionId: 'taller',
    receipt: decoded.receipt,
  });
  for (const event of verified.events) await store.append(event);

  // 3. Badges: the engine returns NEW events; the host appends them.
  for (const badge of evaluateBadges([course], await store.all(), { clock, newId }).events) {
    await store.append(badge);
  }

  // 4. Derive everything from the events.
  const progress = deriveProgress([course], await store.all(), { now: clock(), timeZone: 'UTC' });
  expect(progress.courses.forja).toMatchObject({
    xp: 400,
    rank: { id: 'escudero' },
    badges: [{ badgeId: 'primer-paso' }],
  });
  expect(progress.global).toMatchObject({ xp: 400 });
  expect(progress.global.level.level).toBe(3);
});
