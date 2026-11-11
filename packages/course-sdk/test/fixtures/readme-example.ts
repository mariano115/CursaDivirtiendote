// Copy of the example in README.md (kept in sync by hand; the test guards it compiles and validates).
import { defineCourse, type VerifierSpec } from '../../src/index.js';

export const manifest = defineCourse({
  schemaVersion: 1,
  id: 'git',
  version: '0.1.0',
  locales: { default: 'es', supported: ['es'] },
  title: { es: 'Git para el reino' },
  description: { es: 'Versioná tus pergaminos.' },
  settings: [
    {
      type: 'choice',
      key: 'os',
      label: { es: 'Sistema operativo' },
      required: true,
      options: [
        { value: 'linux', label: { es: 'Linux' } },
        { value: 'windows', label: { es: 'Windows' } },
      ],
      default: 'linux',
    },
  ],
  skills: [{ id: 'commits', name: { es: 'Commits' } }],
  badges: [
    {
      id: 'primer-commit',
      name: { es: 'Primer commit' },
      description: { es: 'Verificaste tu primer repositorio.' },
      condition: { type: 'mission-completed', missionId: 'g0-m02' },
    },
  ],
  levels: [
    {
      id: 'g0',
      title: { es: 'La Aldea' },
      region: { id: 'region-aldea', name: { es: 'La Aldea' } },
      missions: [
        {
          id: 'g0-m01',
          kind: 'lesson',
          title: { es: '¿Qué es un commit?' },
          xp: 50,
          prerequisites: [],
          skills: ['commits'],
          estimatedMinutes: 10,
          content: { format: 'mdx', src: { es: 'content/es/g0-m01.mdx' } },
          declaresSettings: { settings: ['os'] },
        },
        {
          id: 'g0-m02',
          kind: 'practice',
          title: { es: 'Tu primer repositorio' },
          xp: 200,
          prerequisites: ['g0-m01'],
          skills: ['commits'],
          estimatedMinutes: 15,
          content: { format: 'mdx', src: { es: 'content/es/g0-m02.mdx' } },
          practice: {
            mode: 'cli',
            consoleAllowed: false,
            costRisk: 'none',
            costNotes: { services: ['git'], notes: { es: 'Todo es local.' } },
            verifierId: 'g0-m02',
          },
        },
      ],
    },
  ],
});

// Parte declarativa del verificador (se puede importar desde la web).
export const verifierSpecs: VerifierSpec[] = [
  {
    id: 'g0-m02',
    purpose: 'verify',
    readOnly: true,
    requiredPermissions: [],
    checks: [
      {
        id: 'repo-exists',
        source: 'local',
        severity: 'required',
        title: { es: 'Existe el repositorio' },
      },
      {
        id: 'crlf-config',
        source: 'local',
        severity: 'optional',
        title: { es: 'core.autocrlf configurado' },
        appliesWhen: [{ setting: 'os', in: ['windows'] }],
      },
    ],
  },
];
