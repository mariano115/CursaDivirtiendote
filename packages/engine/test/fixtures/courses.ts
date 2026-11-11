/**
 * Test fixtures: two small, course-agnostic courses. `forja` exercises every mission kind, a level
 * with a practice boss, a level without boss, a quiz boss, settings, ranks, skills and one badge
 * per condition atom. `demo` is a minimal second course whose first mission has the SAME id as
 * one of `forja` (`intro`) to prove that courses never see each other's events.
 */
import {
  defineCourse,
  type CourseManifest,
  type I18nText,
  type VerificationReceipt,
} from '@reino/course-sdk';

const t = (es: string): I18nText => ({ es });
const md = (path: string) => ({ format: 'md' as const, src: t(path) });
const common = { estimatedMinutes: 5, skills: ['core'] };

const practice = (verifierId: string, teardownBonus?: number) => ({
  mode: 'cli' as const,
  consoleAllowed: true,
  costRisk: 'none' as const,
  freeTier: { services: ['x'], notes: t('n') },
  verifierId,
  ...(teardownBonus === undefined
    ? {}
    : {
        teardown: {
          instructions: md('teardown.md'),
          verifierId: `${verifierId}-teardown`,
          bonusXp: teardownBonus,
        },
      }),
});

export const forja: CourseManifest = defineCourse({
  schemaVersion: 1,
  id: 'forja',
  version: '1.2.0',
  locales: { default: 'es', supported: ['es'] },
  title: t('La Forja'),
  description: t('Curso de prueba.'),
  theme: { startingRank: { id: 'aprendiz', title: t('Aprendiz') } },
  settings: [
    {
      type: 'choice',
      key: 'plan',
      label: t('Plan'),
      required: true,
      options: [
        { value: 'free', label: t('Gratis') },
        { value: 'paid', label: t('Pago') },
      ],
    },
    { type: 'text', key: 'region', label: t('Región'), required: false, pattern: '[a-z]{2}-\\d' },
    { type: 'text', key: 'nick', label: t('Apodo'), required: false, default: 'anon' },
  ],
  skills: [
    { id: 'core', name: t('Base') },
    { id: 'ops', name: t('Operaciones'), parent: 'core' },
    { id: 'unused', name: t('Sin misiones') },
  ],
  badges: [
    {
      id: 'b-mission',
      name: t('m'),
      description: t('d'),
      condition: { type: 'mission-completed', missionId: 'intro' },
    },
    {
      id: 'b-level',
      name: t('m'),
      description: t('d'),
      condition: { type: 'level-completed', levelId: 'l1' },
    },
    {
      id: 'b-teardown',
      name: t('m'),
      description: t('d'),
      condition: { type: 'teardown-verified', missionId: 'taller' },
    },
    {
      id: 'b-level-teardowns',
      name: t('m'),
      description: t('d'),
      condition: { type: 'level-teardowns-verified', levelId: 'l2' },
    },
    {
      id: 'b-level-teardowns-none',
      name: t('m'),
      description: t('d'),
      condition: { type: 'level-teardowns-verified', levelId: 'l1' },
    },
    {
      id: 'b-checks-some',
      name: t('m'),
      description: t('d'),
      condition: {
        type: 'checks-passed',
        missionId: 'taller',
        purpose: 'verify',
        checkIds: ['c1', 'c2'],
      },
    },
    {
      id: 'b-checks-all',
      name: t('m'),
      description: t('d'),
      condition: { type: 'checks-passed', missionId: 'taller', purpose: 'verify' },
    },
    {
      id: 'b-verifications',
      name: t('m'),
      description: t('d'),
      condition: { type: 'verifications', minCount: 2 },
    },
    {
      id: 'b-perfect-first',
      name: t('m'),
      description: t('d'),
      condition: {
        type: 'perfect-quizzes',
        levelId: 'l1',
        firstAttempt: true,
        withoutHints: false,
      },
    },
    {
      id: 'b-perfect-any-nohints',
      name: t('m'),
      description: t('d'),
      condition: {
        type: 'perfect-quizzes',
        levelId: 'l1',
        firstAttempt: false,
        withoutHints: true,
      },
    },
    {
      id: 'b-no-hints',
      name: t('m'),
      description: t('d'),
      condition: {
        type: 'completions-without-hints',
        kinds: ['quiz', 'terminal-sim'],
        minCount: 2,
      },
    },
    { id: 'b-streak', name: t('m'), description: t('d'), condition: { type: 'streak', days: 3 } },
    {
      id: 'b-setting',
      name: t('m'),
      description: t('d'),
      condition: { type: 'setting-recorded', key: 'region' },
    },
    { id: 'b-xp', name: t('m'), description: t('d'), condition: { type: 'xp-total', minXp: 500 } },
    {
      id: 'b-all',
      name: t('m'),
      description: t('d'),
      hidden: true,
      condition: {
        type: 'all',
        of: [
          { type: 'mission-completed', missionId: 'intro' },
          { type: 'xp-total', minXp: 300 },
        ],
      },
    },
    {
      id: 'b-any',
      name: t('m'),
      description: t('d'),
      condition: {
        type: 'any',
        of: [
          { type: 'mission-completed', missionId: 'taller' },
          { type: 'setting-recorded', key: 'region' },
        ],
      },
    },
    {
      id: 'b-unknown-level',
      name: t('m'),
      description: t('d'),
      condition: { type: 'level-completed', levelId: 'nope' },
    },
    {
      id: 'b-unknown-level-quiz',
      name: t('m'),
      description: t('d'),
      condition: {
        type: 'perfect-quizzes',
        levelId: 'nope',
        firstAttempt: false,
        withoutHints: false,
      },
    },
    {
      id: 'b-unknown-level-td',
      name: t('m'),
      description: t('d'),
      condition: { type: 'level-teardowns-verified', levelId: 'nope' },
    },
    {
      id: 'b-no-quiz-level',
      name: t('m'),
      description: t('d'),
      condition: {
        type: 'perfect-quizzes',
        levelId: 'l2',
        firstAttempt: false,
        withoutHints: false,
      },
    },
  ],
  levels: [
    {
      id: 'l1',
      title: t('Nivel 1'),
      region: { id: 'r1', name: t('Región 1') },
      grantsRank: { id: 'escudero', title: t('Escudero') },
      missions: [
        {
          id: 'intro',
          kind: 'lesson',
          title: t('Intro'),
          xp: 100,
          prerequisites: [],
          ...common,
          content: md('intro.md'),
          declaresSettings: { settings: ['plan'] },
        },
        {
          id: 'trivia',
          kind: 'quiz',
          title: t('Trivia'),
          xp: 200,
          prerequisites: ['intro'],
          ...common,
          quiz: {
            passThreshold: 0.5,
            hintPolicy: { defaultXpCost: 20, xpFloor: 50 },
            questions: [
              {
                type: 'choice',
                id: 'q1',
                prompt: t('?'),
                multiple: false,
                hints: [
                  { id: 'h1', text: t('h') },
                  { id: 'h2', text: t('h'), xpCost: 100 },
                ],
                options: [
                  { id: 'a', text: t('a'), correct: true, feedback: t('f') },
                  { id: 'b', text: t('b'), correct: false, feedback: t('f') },
                ],
              },
              {
                type: 'choice',
                id: 'q2',
                prompt: t('?'),
                multiple: false,
                options: [
                  { id: 'a', text: t('a'), correct: true, feedback: t('f') },
                  { id: 'b', text: t('b'), correct: false, feedback: t('f') },
                ],
              },
            ],
          },
        },
        {
          id: 'consola',
          kind: 'terminal-sim',
          title: t('Consola'),
          xp: 150,
          prerequisites: ['intro'],
          ...common,
          terminal: {
            hintPolicy: { defaultXpCost: 10, xpFloor: 0 },
            steps: [
              {
                id: 's1',
                instruction: t('i'),
                accept: [{ type: 'exact', command: 'ls' }],
                output: { stdout: 'x' },
                hints: [{ id: 'th1', text: t('h') }],
              },
              {
                id: 's2',
                instruction: t('i'),
                accept: [{ type: 'exact', command: 'pwd' }],
                output: { stdout: 'y' },
              },
            ],
          },
        },
      ],
    },
    {
      id: 'l2',
      title: t('Nivel 2'),
      region: { id: 'r2', name: t('Región 2') },
      grantsRank: { id: 'caballero', title: t('Caballero') },
      missions: [
        {
          id: 'taller',
          kind: 'practice',
          title: t('Taller'),
          xp: 300,
          prerequisites: ['trivia'],
          skills: ['core', 'ops'],
          estimatedMinutes: 20,
          content: md('taller.md'),
          practice: {
            ...practice('taller-verify', 40),
            selfChecks: [{ id: 'no-root', label: t('No uso root') }],
          },
        },
      ],
      boss: {
        id: 'jefe',
        kind: 'boss',
        title: t('Jefe'),
        xp: 500,
        prerequisites: ['taller'],
        ...common,
        content: md('jefe.md'),
        creature: { name: t('Dragón'), description: t('Grande') },
        challenge: { type: 'practice', practice: practice('jefe-verify', 100) },
      },
    },
    {
      id: 'l3',
      title: t('Nivel 3'),
      region: { id: 'r3', name: t('Región 3') },
      missions: [
        {
          id: 'repaso',
          kind: 'lesson',
          title: t('Repaso'),
          xp: 60,
          prerequisites: [],
          ...common,
          content: md('repaso.md'),
        },
      ],
      boss: {
        id: 'guardian',
        kind: 'boss',
        title: t('Guardián'),
        xp: 400,
        prerequisites: ['repaso'],
        ...common,
        content: md('guardian.md'),
        creature: { name: t('Guardián'), description: t('Pregunta') },
        challenge: {
          type: 'quiz',
          quiz: {
            passThreshold: 1,
            hintPolicy: { defaultXpCost: 0, xpFloor: 0 },
            questions: [
              {
                type: 'choice',
                id: 'gq1',
                prompt: t('?'),
                multiple: false,
                options: [
                  { id: 'a', text: t('a'), correct: true, feedback: t('f') },
                  { id: 'b', text: t('b'), correct: false, feedback: t('f') },
                ],
              },
            ],
          },
        },
      },
    },
  ],
});

/** Second course. Its `intro` mission shares the id of a `forja` mission on purpose. */
export const demo: CourseManifest = defineCourse({
  schemaVersion: 1,
  id: 'demo',
  version: '1.0.0',
  locales: { default: 'es', supported: ['es'] },
  title: t('Demo'),
  description: t('Curso mínimo.'),
  skills: [{ id: 'core', name: t('Base') }],
  badges: [
    {
      id: 'demo-first',
      name: t('m'),
      description: t('d'),
      condition: { type: 'mission-completed', missionId: 'intro' },
    },
  ],
  levels: [
    {
      id: 'd1',
      title: t('Nivel 1'),
      region: { id: 'dr1', name: t('Región') },
      grantsRank: { id: 'viajero', title: t('Viajero') },
      missions: [
        {
          id: 'intro',
          kind: 'lesson',
          title: t('Intro'),
          xp: 50,
          prerequisites: [],
          ...common,
          content: md('i.md'),
        },
        {
          id: 'next',
          kind: 'lesson',
          title: t('Siguiente'),
          xp: 70,
          prerequisites: ['intro'],
          ...common,
          content: md('n.md'),
        },
      ],
    },
  ],
});

export function receipt(overrides: Partial<VerificationReceipt> = {}): VerificationReceipt {
  return {
    v: 1,
    courseId: 'forja',
    courseVersion: '1.2.0',
    missionId: 'taller',
    kind: 'verify',
    checks: [
      { id: 'c1', status: 'passed', severity: 'required' },
      { id: 'c2', status: 'passed', severity: 'optional' },
    ],
    issuedAt: '2026-11-10T10:00:00.000Z',
    cliVersion: '1.0.0',
    accountHash: 'a'.repeat(64),
    nonce: 'nonce-0000000001',
    ...overrides,
  };
}
