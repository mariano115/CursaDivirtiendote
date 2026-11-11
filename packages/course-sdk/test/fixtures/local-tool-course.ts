/**
 * Test fixture: a course WITHOUT an account and WITHOUT a cloud (a local shell course). It proves
 * that the contracts work for a course whose practices only read the learner's machine:
 * no permissions, no `costNotes` (costRisk `none`), no verified subject (receipts omit
 * `subjectHash`), a first level without boss (level gating through a regular mission), settings
 * with a placeholder used by a simulated terminal, a `zh-Hant` locale and badges with `scope`.
 */
import {
  defineCourse,
  type CourseRuntimeModule,
  type I18nText,
  type VerifierSpec,
} from '../../src/index.js';

const t = (es: string, zh: string): I18nText => ({ es, 'zh-Hant': zh });
const md = (name: string) => ({
  format: 'md' as const,
  src: { es: `content/es/${name}.md`, 'zh-Hant': `content/zh-Hant/${name}.md` },
});

export const localToolCourse = defineCourse({
  schemaVersion: 1,
  id: 'shell',
  version: '2.1.0',
  locales: { default: 'es', supported: ['es', 'zh-Hant'] },
  title: t('La terminal del reino', '王國的終端機'),
  description: t('Tu shell, sin nube.', '你的 shell，不需要雲端。'),
  settings: [
    {
      type: 'choice',
      key: 'shell',
      label: t('Shell', 'Shell'),
      required: true,
      placeholder: 'SHELL',
      options: [
        { value: 'bash', label: t('bash', 'bash') },
        { value: 'zsh', label: t('zsh', 'zsh') },
        { value: 'pwsh', label: t('PowerShell', 'PowerShell') },
      ],
      default: 'bash',
    },
  ],
  skills: [{ id: 'dotfiles', name: t('Dotfiles', '設定檔') }],
  badges: [
    {
      id: 'primer-alias',
      name: t('Primer alias', '第一個別名'),
      description: t('Verificaste tu primer alias.', '你驗證了第一個別名。'),
      condition: { type: 'checks-passed', missionId: 'l0-m03', purpose: 'verify' },
    },
    {
      id: 'constancia-global',
      name: t('Constancia', '恆心'),
      description: t('Siete días seguidos en cualquier curso.', '在任何課程連續七天。'),
      condition: { type: 'streak', days: 7, scope: 'global' },
    },
    {
      id: 'mil-xp',
      name: t('Mil', '一千'),
      description: t('1000 XP en este curso.', '本課程 1000 XP。'),
      condition: { type: 'xp-total', minXp: 1000 },
    },
  ],
  levels: [
    {
      id: 'l0',
      title: t('El taller', '工作坊'),
      region: { id: 'taller', name: t('El taller', '工作坊') },
      missions: [
        {
          id: 'l0-m01',
          kind: 'lesson',
          title: t('Tu shell', '你的 shell'),
          xp: 30,
          prerequisites: [],
          skills: ['dotfiles'],
          estimatedMinutes: 5,
          content: md('l0-m01'),
          declaresSettings: { settings: ['shell'] },
        },
        {
          id: 'l0-m02',
          kind: 'terminal-sim',
          title: t('Configurá {{SHELL}}', '設定 {{SHELL}}'),
          xp: 60,
          prerequisites: ['l0-m01'],
          skills: ['dotfiles'],
          estimatedMinutes: 10,
          terminal: {
            shellPrompt: '{{USER}}@reino:~$',
            fixtures: { USER: 'aprendiz' },
            hintPolicy: { defaultXpCost: 5, xpFloor: 30 },
            steps: [
              {
                id: 'append-alias',
                instruction: t(
                  'Agregá un alias a `~/.{{SHELL}}rc`.',
                  '在 `~/.{{SHELL}}rc` 加入別名。',
                ),
                accept: [
                  {
                    type: 'regex',
                    pattern: 'echo "alias ll=\'ls -la\'" >> ~/.{{SHELL}}rc',
                    flags: 'u',
                  },
                ],
                output: { stdout: '' },
              },
              {
                id: 'reload',
                instruction: t('Recargá la configuración.', '重新載入設定。'),
                accept: [{ type: 'exact', command: 'source ~/.{{SHELL}}rc' }],
                output: { stdout: '{{USER}} listo' },
              },
            ],
          },
        },
        {
          id: 'l0-m03',
          kind: 'practice',
          title: t('Tu primer alias', '你的第一個別名'),
          xp: 120,
          prerequisites: ['l0-m02'],
          skills: ['dotfiles'],
          estimatedMinutes: 10,
          badges: ['primer-alias'],
          content: md('l0-m03'),
          variants: [
            {
              id: 'powershell',
              when: [{ setting: 'shell', in: ['pwsh'] }],
              support: 'partial',
              notes: t('En PowerShell se usa Set-Alias.', 'PowerShell 使用 Set-Alias。'),
            },
          ],
          practice: {
            mode: 'cli',
            consoleAllowed: false,
            costRisk: 'none',
            verifierId: 'alias-defined',
          },
        },
      ],
    },
    {
      id: 'l1',
      title: t('La forja', '鍛造場'),
      region: { id: 'forja', name: t('La forja', '鍛造場') },
      missions: [
        {
          id: 'l1-m01',
          kind: 'lesson',
          title: t('Funciones de shell', 'Shell 函式'),
          xp: 40,
          prerequisites: ['l0-m03'],
          skills: ['dotfiles'],
          estimatedMinutes: 10,
          content: md('l1-m01'),
        },
      ],
      boss: {
        id: 'l1-boss',
        kind: 'boss',
        title: t('El Herrero', '鐵匠'),
        xp: 200,
        prerequisites: ['l1-m01'],
        skills: ['dotfiles'],
        estimatedMinutes: 10,
        content: md('l1-boss'),
        creature: { name: t('Herrero', '鐵匠'), description: t('Pregunta.', '提問。') },
        challenge: {
          type: 'quiz',
          quiz: {
            passThreshold: 1,
            hintPolicy: { defaultXpCost: 0, xpFloor: 0 },
            questions: [
              {
                type: 'fill-command',
                id: 'reload',
                prompt: t(
                  '¿Cómo recargás la configuración?\n\n```bash\nsource ~/[[file]]\n```',
                  '如何重新載入設定？',
                ),
                template: 'source ~/[[file]]',
                blanks: [{ id: 'file', accepted: ['.bashrc'], caseSensitive: true }],
                feedback: { correct: t('Sí.', '對。'), incorrect: t('No.', '不對。') },
              },
            ],
          },
        },
      },
    },
  ],
});

export const localToolVerifiers: VerifierSpec[] = [
  {
    id: 'alias-defined',
    purpose: 'verify',
    readOnly: true,
    requiredPermissions: [],
    checks: [
      {
        id: 'rc-file-exists',
        source: 'local',
        severity: 'required',
        title: t('Existe el archivo de configuración', '設定檔存在'),
      },
      {
        id: 'alias-ll',
        source: 'local',
        severity: 'required',
        title: t('El alias ll está definido', '已定義別名 ll'),
        optionalWhen: [{ setting: 'shell', in: ['pwsh'] }],
      },
    ],
  },
];

/** What a local course hands to its verifiers: read-only access to the learner's files. */
export interface LocalServices {
  readFile(path: string): Promise<string | undefined>;
}

/** Runtime module of the local course (no subject: receipts carry no subjectHash). */
export const localToolRuntime: CourseRuntimeModule<LocalServices> = {
  verifiers: localToolVerifiers.map((spec) => ({
    ...spec,
    run: (ctx) =>
      Promise.resolve(
        ctx.plan
          .filter((planned) => planned.run)
          .map((planned) => ({
            id: planned.id,
            status: 'passed' as const,
            severity: planned.severity,
            message: { es: 'OK' },
          })),
      ),
  })),
  createServices: () => ({ readFile: () => Promise.resolve(undefined) }),
};
