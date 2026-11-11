/**
 * Test fixture: a trimmed slice of the "AWS para programadores" course (docs/syllabus-aws.md),
 * written only with the SDK types. It must type-check without `any` nor casts, and it exercises
 * the five mission kinds plus the three missions required by the acceptance criteria:
 * `n0-m01` (lesson that declares settings), `n0-m10` (practice with checks conditioned on the
 * kind of account) and `n1-boss` (boss with teardown and network checks).
 *
 * AWS is mentioned here on purpose: fixtures and examples are the only place where it may be.
 */
import {
  defineCourse,
  type CourseManifest,
  type I18nText,
  type VerifierSpec,
} from '../../src/index.js';

const t = (es: string): I18nText => ({ es });
const mdx = (path: string) => ({ format: 'mdx' as const, src: t(path) });

const ACCOUNT_KINDS = ['A', 'B-free', 'B-paid', 'C-free', 'C-paid'];

export const awsSampleCourse: CourseManifest = defineCourse({
  schemaVersion: 1,
  id: 'aws',
  version: '0.1.0',
  locales: { default: 'es', supported: ['es'] },
  title: t('AWS para programadores'),
  description: t('Los servicios de AWS más usados, con práctica real en la capa gratuita.'),
  theme: {
    narrative: t('Sos un aprendiz que asciende en el Reino de la Nube.'),
    startingRank: { id: 'aprendiz', title: t('Aprendiz') },
  },
  settings: [
    {
      type: 'choice',
      key: 'account-kind',
      label: t('Tipo de cuenta'),
      required: true,
      options: [
        { value: 'A', label: t('Cuenta legada (antes del 15/07/2025)') },
        { value: 'B-free', label: t('Alta clásica, Free plan') },
        { value: 'B-paid', label: t('Alta clásica, Paid plan') },
        { value: 'C-free', label: t('Nueva experiencia, Free plan') },
        { value: 'C-paid', label: t('Nueva experiencia, Paid plan') },
      ],
    },
    {
      type: 'text',
      key: 'region',
      label: t('Región'),
      required: true,
      pattern: '[a-z]{2}(-gov)?-[a-z]+-\\d',
      default: 'us-east-2',
      placeholder: 'REGION',
      examples: ['us-east-2', 'eu-north-1'],
    },
  ],
  skills: [
    { id: 'account-billing', name: t('Cuenta y facturación') },
    { id: 'iam', name: t('IAM') },
    { id: 'cli', name: t('AWS CLI') },
    { id: 'budgets', name: t('Budgets'), parent: 'account-billing' },
    { id: 's3', name: t('S3') },
    { id: 's3-security', name: t('Seguridad de S3'), parent: 's3' },
    { id: 'cloudfront', name: t('CloudFront') },
  ],
  badges: [
    {
      id: 'primera-sangre',
      name: t('Primera Sangre'),
      description: t('Primer aws-quest verify exitoso.'),
      condition: { type: 'verifications', minCount: 1 },
    },
    {
      id: 'vigia-del-tesoro',
      name: t('Vigía del Tesoro'),
      description: t('n0-m10 con todos los checks aplicables en verde, incluidos los opcionales.'),
      condition: { type: 'checks-passed', missionId: 'n0-m10', purpose: 'verify' },
    },
    {
      id: 'guardian-murallas',
      name: t('Guardián de las Murallas'),
      description: t('Venciste al Gólem de la Factura Sin Fondo.'),
      condition: { type: 'mission-completed', missionId: 'n0-boss' },
    },
    {
      id: 'matadragones',
      name: t('Matadragones'),
      description: t('Venciste al Dragón del Bucket Público.'),
      condition: { type: 'mission-completed', missionId: 'n1-boss' },
    },
    {
      id: 'austero-n1',
      name: t('Austero (N1)'),
      description: t('Todas las limpiezas de N1 verificadas.'),
      condition: { type: 'level-teardowns-verified', levelId: 'n1' },
    },
    {
      id: 'cartografo',
      name: t('Cartógrafo'),
      description: t('Completaste la Declaración de linaje.'),
      condition: {
        type: 'all',
        of: [
          { type: 'setting-recorded', key: 'account-kind' },
          { type: 'mission-completed', missionId: 'n0-m01' },
        ],
      },
    },
    {
      id: 'racha-3',
      name: t('Constancia'),
      description: t('Tres días seguidos con al menos una misión.'),
      condition: { type: 'streak', days: 3 },
    },
  ],
  levels: [
    {
      id: 'n0',
      title: t('Las Murallas'),
      region: { id: 'region-murallas', name: t('Las Murallas'), position: { x: 20, y: 70 } },
      grantsRank: { id: 'escudero', title: t('Escudero') },
      missions: [
        {
          id: 'n0-m01',
          kind: 'lesson',
          title: t('El Censo del Reino'),
          xp: 50,
          prerequisites: [],
          skills: ['account-billing'],
          estimatedMinutes: 15,
          badges: ['cartografo'],
          content: mdx('content/es/n0/m01-censo.mdx'),
          declaresSettings: {
            settings: ['account-kind', 'region'],
            wizard: {
              questions: [
                {
                  id: 'created-before-2025-07-15',
                  prompt: t('¿Creaste la cuenta antes del 15/07/2025?'),
                  options: [
                    { value: 'yes', label: t('Sí') },
                    { value: 'no', label: t('No') },
                  ],
                },
                {
                  id: 'plan',
                  prompt: t('¿Qué plan ves en Billing?'),
                  options: [
                    { value: 'free', label: t('Free plan') },
                    { value: 'paid', label: t('Paid plan') },
                  ],
                },
                {
                  id: 'social-login',
                  prompt: t('¿Entraste con Google, GitHub o Apple?'),
                  options: [
                    { value: 'yes', label: t('Sí') },
                    { value: 'no', label: t('No') },
                  ],
                },
              ],
              outcomes: [
                { when: { 'created-before-2025-07-15': ['yes'] }, set: { 'account-kind': 'A' } },
                {
                  when: { 'social-login': ['yes'], plan: ['free'] },
                  set: { 'account-kind': 'C-free' },
                },
                {
                  when: { 'social-login': ['yes'], plan: ['paid'] },
                  set: { 'account-kind': 'C-paid' },
                },
                { when: { plan: ['free'] }, set: { 'account-kind': 'B-free' } },
                { when: { plan: ['paid'] }, set: { 'account-kind': 'B-paid' } },
              ],
            },
          },
        },
        {
          id: 'n0-m04',
          kind: 'quiz',
          title: t('Oráculo de la Muralla'),
          xp: 75,
          prerequisites: ['n0-m01'],
          skills: ['iam', 'account-billing'],
          estimatedMinutes: 10,
          quiz: {
            passThreshold: 0.7,
            hintPolicy: { defaultXpCost: 10, xpFloor: 40 },
            questions: [
              {
                type: 'choice',
                id: 'org-to-paid',
                prompt: t('¿Qué acción pasa una cuenta del Free plan al Paid plan?'),
                multiple: false,
                options: [
                  {
                    id: 'join-org',
                    text: t('Unirse a AWS Organizations'),
                    correct: true,
                    feedback: t('Correcto.'),
                  },
                  {
                    id: 'create-bucket',
                    text: t('Crear un bucket'),
                    correct: false,
                    feedback: t('No: S3 consume créditos, no cambia el plan.'),
                  },
                ],
                hints: [{ id: 'hint-org', text: t('Pensá en gobierno multi-cuenta.') }],
              },
              {
                type: 'order',
                id: 'protect-root',
                prompt: t('Ordená los pasos para proteger el root.'),
                steps: [
                  { id: 'mfa', text: t('Activar MFA') },
                  { id: 'delete-keys', text: t('Borrar access keys del root') },
                  { id: 'daily-identity', text: t('Crear la identidad diaria') },
                  { id: 'sign-out', text: t('Cerrar sesión de root') },
                ],
                feedback: { correct: t('¡Murallas firmes!'), incorrect: t('Primero el MFA.') },
              },
              {
                type: 'fill-command',
                id: 'whoami',
                prompt: t('Completá el comando para ver la identidad del perfil verificador.'),
                template: 'aws sts get-caller-identity --profile [[profile]]',
                blanks: [{ id: 'profile', accepted: ['aws-quest'] }],
                feedback: { correct: t('Exacto.'), incorrect: t('El perfil se llama aws-quest.') },
                hints: [
                  { id: 'hint-profile', text: t('Es el nombre de la CLI del curso.'), xpCost: 5 },
                ],
              },
            ],
          },
        },
        {
          id: 'n0-m06',
          kind: 'terminal-sim',
          title: t('La Torre de Práctica'),
          xp: 100,
          prerequisites: ['n0-m01'],
          skills: ['cli', 'iam'],
          estimatedMinutes: 15,
          terminal: {
            shellPrompt: 'aprendiz@reino:~$',
            fixtures: { ACCOUNT: '123456789012' },
            hintPolicy: { defaultXpCost: 10, xpFloor: 50 },
            steps: [
              {
                id: 'whoami',
                instruction: t('Mostrá la identidad del perfil `reino`.'),
                accept: [{ type: 'exact', command: 'aws sts get-caller-identity --profile reino' }],
                output: {
                  stdout:
                    '{ "Account": "{{ACCOUNT}}", "Arn": "arn:aws:iam::{{ACCOUNT}}:user/aprendiz" }',
                },
                hints: [{ id: 'hint-sts', text: t('STS responde "¿quién soy?".') }],
                traps: [
                  {
                    id: 'expired',
                    match: {
                      type: 'regex',
                      pattern: 'aws sts get-caller-identity( --profile \\S+)?',
                    },
                    output: { stderr: 'An error occurred (ExpiredToken)', exitCode: 254 },
                    feedback: t(
                      'Ese perfil tiene la sesión vencida: revisalo con `aws configure list`.',
                    ),
                  },
                ],
              },
              {
                id: 'region',
                instruction: t('Consultá la región del perfil `reino`.'),
                accept: [{ type: 'regex', pattern: 'aws configure get region --profile reino' }],
                output: { stdout: '{{REGION}}' },
              },
            ],
            ambient: [
              {
                match: { type: 'exact', command: 'aws --version' },
                output: { stdout: 'aws-cli/2.32.0' },
              },
            ],
          },
        },
        {
          id: 'n0-m10',
          kind: 'practice',
          title: t('Encender las Atalayas'),
          xp: 200,
          prerequisites: ['n0-m04', 'n0-m06'],
          skills: ['budgets'],
          estimatedMinutes: 20,
          badges: ['vigia-del-tesoro'],
          content: mdx('content/es/n0/m10-atalayas.mdx'),
          variants: [
            {
              id: 'full',
              when: [{ setting: 'account-kind', in: ['A', 'B-paid'] }],
              support: 'full',
            },
            {
              id: 'alarm-optional',
              when: [{ setting: 'account-kind', in: ['B-free'] }],
              support: 'full',
              notes: t('La alarma de facturación es opcional (didáctica).'),
            },
            {
              id: 'new-experience',
              when: [{ setting: 'account-kind', in: ['C-free', 'C-paid'] }],
              support: 'partial',
              notes: t('La alarma clásica probablemente no se pueda crear: queda omitida.'),
            },
          ],
          practice: {
            mode: 'console',
            consoleAllowed: true,
            costRisk: 'none',
            costNotes: {
              services: ['AWS Budgets', 'CloudWatch alarms', 'SNS email'],
              notes: t('Monitorear con Budgets es gratis; la alarma entra en las 10 gratuitas.'),
            },
            verifierId: 'n0-m10',
            selfChecks: [
              {
                id: 'spend-limit',
                label: t('Configuré un spend limit'),
                appliesWhen: [{ setting: 'account-kind', in: ['C-paid'] }],
              },
            ],
          },
        },
      ],
      boss: {
        id: 'n0-boss',
        kind: 'boss',
        title: t('El Gólem de la Factura Sin Fondo'),
        xp: 500,
        prerequisites: ['n0-m10'],
        skills: ['iam', 'budgets'],
        estimatedMinutes: 20,
        badges: ['guardian-murallas'],
        content: mdx('content/es/n0/boss.mdx'),
        creature: {
          name: t('Gólem de la Factura Sin Fondo'),
          description: t('Crece con cada llave suelta.'),
        },
        challenge: {
          type: 'practice',
          practice: {
            mode: 'cli',
            consoleAllowed: true,
            costRisk: 'none',
            costNotes: { services: ['IAM', 'AWS Budgets'], notes: t('Solo lecturas.') },
            verifierId: 'n0-boss',
          },
        },
      },
    },
    {
      id: 'n1',
      title: t('La Bóveda'),
      region: { id: 'region-boveda', name: t('La Bóveda'), position: { x: 45, y: 50 } },
      grantsRank: { id: 'caballero', title: t('Caballero') },
      missions: [
        {
          id: 'n1-m01',
          kind: 'lesson',
          title: t('Los Cimientos de la Bóveda'),
          xp: 50,
          prerequisites: ['n0-boss'],
          skills: ['s3'],
          estimatedMinutes: 20,
          content: mdx('content/es/n1/m01-cimientos.mdx'),
        },
      ],
      boss: {
        id: 'n1-boss',
        kind: 'boss',
        title: t('El Dragón del Bucket Público'),
        summary: t('Sitio estático privado servido por CloudFront con OAC.'),
        xp: 500,
        prerequisites: ['n1-m01'],
        skills: ['s3-security', 'cloudfront'],
        estimatedMinutes: 45,
        badges: ['matadragones', 'austero-n1'],
        content: mdx('content/es/n1/boss.mdx'),
        variants: [
          {
            id: 'new-experience',
            when: [{ setting: 'account-kind', in: ['C-free', 'C-paid'] }],
            support: 'partial',
            notes: t('A validar en cuenta real: distribución con OAC desde una cuenta C.'),
          },
        ],
        creature: {
          name: t('Dragón del Bucket Público'),
          description: t('Se alimenta de buckets abiertos al mundo.'),
          art: 'art/dragon.webp',
        },
        challenge: {
          type: 'practice',
          practice: {
            mode: 'cli',
            consoleAllowed: true,
            costRisk: 'low',
            costNotes: {
              services: ['S3 Standard', 'CloudFront pay-as-you-go'],
              notes: t('Pocos KB y decenas de requests. Nunca un plan de tarifa plana.'),
            },
            costEstimate: { maxAmount: 0.01, currency: 'USD', per: 'mission' },
            verifierId: 'n1-boss',
            teardown: {
              instructions: mdx('content/es/n1/boss-teardown.mdx'),
              verifierId: 'n1-boss-teardown',
              bonusXp: 150,
            },
          },
        },
      },
    },
  ],
});

const ACCOUNTS_A_B = ['A', 'B-free', 'B-paid'];

export const awsSampleVerifiers: VerifierSpec[] = [
  {
    id: 'n0-m10',
    purpose: 'verify',
    readOnly: true,
    requiredPermissions: [
      'budgets:ViewBudget',
      'cloudwatch:ListMetrics',
      'cloudwatch:DescribeAlarms',
      'sns:ListSubscriptionsByTopic',
      'sns:GetTopicAttributes',
      'freetier:ListAccountActivities',
    ],
    checks: [
      {
        id: 'budget-exists',
        source: 'api',
        severity: 'required',
        title: t('Hay un presupuesto mensual de USD 10 o menos'),
        permissions: ['budgets:ViewBudget'],
      },
      {
        id: 'budget-gross',
        source: 'api',
        severity: 'required',
        title: t('El presupuesto no descuenta créditos'),
      },
      {
        id: 'budget-notification',
        source: 'api',
        severity: 'required',
        title: t('Notificación ACTUAL al 100 % o menos'),
      },
      {
        id: 'budget-subscriber',
        source: 'api',
        severity: 'required',
        title: t('La notificación tiene un suscriptor email'),
      },
      {
        id: 'billing-metric',
        source: 'api',
        severity: 'required',
        title: t('Existe la métrica EstimatedCharges en us-east-1'),
        appliesWhen: [{ setting: 'account-kind', in: ACCOUNTS_A_B }],
        optionalWhen: [{ setting: 'account-kind', in: ['B-free'] }],
      },
      {
        id: 'billing-alarm',
        source: 'api',
        severity: 'required',
        title: t('Hay una alarma sobre EstimatedCharges hacia SNS'),
        appliesWhen: [{ setting: 'account-kind', notIn: ['C-free', 'C-paid'] }],
        optionalWhen: [{ setting: 'account-kind', in: ['B-free'] }],
      },
      {
        id: 'billing-sns-confirmed',
        source: 'api',
        severity: 'required',
        title: t('La suscripción email del topic está confirmada'),
        appliesWhen: [{ setting: 'account-kind', in: ACCOUNTS_A_B }],
        optionalWhen: [{ setting: 'account-kind', in: ['B-free'] }],
      },
      {
        id: 'alarm-quota',
        source: 'api',
        severity: 'informational',
        title: t('Cantidad de alarmas (cuota gratuita de 10)'),
      },
      {
        id: 'credit-activity',
        source: 'api',
        severity: 'optional',
        title: t('La actividad de crédito del presupuesto figura COMPLETED'),
        appliesWhen: [{ setting: 'account-kind', in: ['B-free', 'B-paid', 'C-free', 'C-paid'] }],
      },
    ],
  },
  {
    id: 'n0-boss',
    purpose: 'verify',
    readOnly: true,
    requiredPermissions: [
      'iam:GetAccountSummary',
      'iam:SimulatePrincipalPolicy',
      'budgets:ViewBudget',
    ],
    checks: [
      {
        id: 'caller-not-root',
        source: 'api',
        severity: 'required',
        title: t('El perfil no es root'),
      },
      {
        id: 'cannot-write',
        source: 'api',
        severity: 'required',
        title: t('El verificador no puede escribir'),
      },
      {
        id: 'root-mfa',
        source: 'api',
        severity: 'required',
        title: t('El root tiene MFA'),
        appliesWhen: [{ setting: 'account-kind', in: ACCOUNTS_A_B }],
      },
      { id: 'budget-exists', source: 'api', severity: 'required', title: t('Presupuesto activo') },
      {
        id: 'region-matches',
        source: 'local',
        severity: 'required',
        title: t('La región del perfil coincide con la declarada'),
      },
    ],
  },
  {
    id: 'n1-boss',
    purpose: 'verify',
    readOnly: true,
    requiredPermissions: [
      's3:GetBucketPublicAccessBlock',
      's3:GetAccountPublicAccessBlock',
      's3:GetBucketPolicyStatus',
      's3:GetBucketPolicy',
      's3:GetBucketOwnershipControls',
      's3:GetBucketWebsite',
      'cloudfront:GetDistribution',
      'cloudfront:GetOriginAccessControl',
    ],
    params: [
      {
        name: 'distribution',
        description: t('ID de la distribución de CloudFront'),
        required: true,
        example: 'E2EXAMPLE',
      },
    ],
    checks: [
      {
        id: 'bucket-private-bpa',
        source: 'api',
        severity: 'required',
        title: t('BPA del bucket con las 4 opciones'),
      },
      {
        id: 'account-bpa',
        source: 'api',
        severity: 'required',
        title: t('BPA de cuenta activo'),
        optionalWhen: [{ setting: 'account-kind', in: ['C-free', 'C-paid'] }],
      },
      {
        id: 'policy-oac-only',
        source: 'api',
        severity: 'required',
        title: t('La política solo admite CloudFront con OAC'),
      },
      {
        id: 'no-website-endpoint',
        source: 'api',
        severity: 'required',
        title: t('Sin website endpoint'),
      },
      { id: 'https-enforced', source: 'api', severity: 'required', title: t('HTTPS obligatorio') },
      {
        id: 'site-served',
        source: 'network',
        severity: 'required',
        title: t('El sitio responde por CloudFront'),
        request: {
          method: 'GET',
          target: t('https://<dominio>.cloudfront.net/'),
          expect: { status: [200], bodyIncludes: 'aws-quest' },
        },
      },
      {
        id: 'bucket-direct-denied',
        source: 'network',
        severity: 'required',
        title: t('El bucket no responde directo'),
        request: {
          method: 'GET',
          target: t('https://<bucket>.s3.{{REGION}}.amazonaws.com/index.html'),
          expect: { status: [403] },
        },
      },
    ],
  },
  {
    id: 'n1-boss-teardown',
    purpose: 'teardown',
    readOnly: true,
    requiredPermissions: [
      'cloudfront:GetDistribution',
      'cloudfront:ListDistributions',
      'cloudfront:ListOriginAccessControls',
      's3:ListAllMyBuckets',
    ],
    checks: [
      {
        id: 'distribution-gone',
        source: 'api',
        severity: 'required',
        title: t('La distribución ya no existe'),
      },
      { id: 'oac-gone', source: 'api', severity: 'required', title: t('El OAC ya no existe') },
      {
        id: 'bucket-gone',
        source: 'api',
        severity: 'required',
        title: t('El bucket ya no existe'),
      },
    ],
  },
];

/** Example read-only predicate a course could export (AWS-style `service:Action`). */
export function isReadOnlyAwsPermission(permission: string): boolean {
  const action = permission.split(':')[1] ?? '';
  return /^(Get|List|Describe|Head|View|SimulatePrincipalPolicy)/.test(action);
}

export { ACCOUNT_KINDS };
