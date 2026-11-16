/**
 * Fixture course of the web app: "La Panadería del Reino". It is NOT a real course: it exists so
 * the app can be developed and tested end to end before real course packages are integrated, and
 * its theme (baking with an imaginary `horno` command) is deliberately unrelated to any real
 * platform, to prove the app is course-agnostic.
 *
 * It exercises: the five kinds of mission, both kinds of boss, learner settings with a wizard and
 * a placeholder, variants, cost blocks (`none`, `low`, `watch`), verified cleanups, self-checks
 * and every kind of badge condition the interface shows.
 */
import { defineCourse, type ContentRef, type I18nText } from '@reino/course-sdk';

const t = (es: string): I18nText => ({ es });
const mdx = (path: string): ContentRef => ({
  format: 'mdx',
  src: { es: `content/es/${path}.mdx` },
});

export const fixtureManifest = defineCourse({
  schemaVersion: 1,
  id: 'panaderia',
  version: '1.2.0',
  locales: { default: 'es', supported: ['es'] },
  title: t('La Panadería del Reino'),
  description: t('Curso de prueba: aprendé a hornear con el comando imaginario «horno».'),
  theme: {
    narrative: t('El reino se quedó sin pan. Alguien tiene que encender el horno.'),
    startingRank: { id: 'mozo-de-harina', title: t('Mozo de harina') },
  },
  settings: [
    {
      type: 'choice',
      key: 'oven-kind',
      label: t('Tipo de horno'),
      description: t('Las misiones prácticas cambian según el horno que tengas.'),
      required: true,
      options: [
        { value: 'wood', label: t('Horno de leña'), description: t('El clásico del reino.') },
        { value: 'electric', label: t('Horno eléctrico') },
        { value: 'gas', label: t('Horno a gas'), description: t('Tiene una válvula que revisar.') },
      ],
    },
    {
      type: 'text',
      key: 'city',
      label: t('Ciudad de tu panadería'),
      description: t('Se usa en los comandos de ejemplo. Minúsculas y guiones.'),
      required: true,
      placeholder: 'CIUDAD',
      pattern: '[a-z][a-z0-9-]{1,30}',
      default: 'villa-harina',
      examples: ['villa-harina', 'puerto-miga'],
    },
  ],
  skills: [
    { id: 'masas', name: t('Masas'), description: t('Harina, agua y paciencia.') },
    { id: 'fermentacion', name: t('Fermentación'), parent: 'masas' },
    { id: 'horno', name: t('Horno'), description: t('Fuego bajo control.') },
    { id: 'orden', name: t('Orden del obrador'), parent: 'horno' },
  ],
  badges: [
    {
      id: 'primera-hornada',
      name: t('Primera hornada'),
      description: t('Verificaste tu primera hogaza.'),
      condition: { type: 'checks-passed', missionId: 'p0-m04', purpose: 'verify' },
    },
    {
      id: 'obrador-impecable',
      name: t('Obrador impecable'),
      description: t('Verificaste la limpieza de todas las prácticas de El Obrador.'),
      condition: { type: 'level-teardowns-verified', levelId: 'p0' },
    },
    {
      id: 'oraculo-perfecto',
      name: t('Oráculo perfecto'),
      description: t('Respondiste bien todas las pruebas de El Obrador al primer intento.'),
      condition: { type: 'perfect-quizzes', levelId: 'p0', firstAttempt: true, withoutHints: false },
    },
    {
      id: 'domador-del-golem',
      name: t('Domador del Gólem'),
      description: t('Venciste al Gólem de Masa y completaste El Obrador.'),
      condition: { type: 'level-completed', levelId: 'p0' },
    },
    {
      id: 'constancia',
      name: t('Constancia'),
      description: t('Tres días seguidos completando misiones, en cualquier curso.'),
      condition: { type: 'streak', days: 3, scope: 'global' },
    },
    {
      id: 'sin-ayuda',
      name: t('Sin ayuda'),
      description: t('Completaste dos pruebas o terminales sin pedir pistas.'),
      hidden: true,
      condition: { type: 'completions-without-hints', kinds: ['quiz', 'terminal-sim'], minCount: 2 },
    },
  ],
  levels: [
    {
      id: 'p0',
      title: t('El Obrador'),
      summary: t('Lo básico: masa, horno y limpieza.'),
      region: {
        id: 'region-obrador',
        name: t('El Obrador'),
        description: t('Donde se amasa antes de que cante el gallo.'),
      },
      grantsRank: { id: 'oficial-panadero', title: t('Oficial panadero') },
      missions: [
        {
          id: 'p0-m01',
          kind: 'lesson',
          title: t('La masa madre'),
          summary: t('Qué es, cómo se alimenta y qué horno tenés.'),
          xp: 40,
          prerequisites: [],
          skills: ['masas', 'fermentacion'],
          estimatedMinutes: 5,
          content: mdx('p0/p0-m01'),
          declaresSettings: {
            settings: ['oven-kind', 'city'],
            wizard: {
              questions: [
                {
                  id: 'fuel',
                  prompt: t('¿Con qué se calienta tu horno?'),
                  options: [
                    { value: 'firewood', label: t('Con leña') },
                    { value: 'plug', label: t('Se enchufa') },
                    { value: 'pipe', label: t('Tiene un caño de gas') },
                  ],
                },
                {
                  id: 'place',
                  prompt: t('¿Dónde está tu panadería?'),
                  options: [
                    { value: 'village', label: t('En una villa') },
                    { value: 'port', label: t('En un puerto') },
                  ],
                },
              ],
              outcomes: [
                {
                  when: { fuel: ['firewood'], place: ['port'] },
                  set: { 'oven-kind': 'wood', city: 'puerto-miga' },
                },
                { when: { fuel: ['firewood'] }, set: { 'oven-kind': 'wood' } },
                { when: { fuel: ['plug'] }, set: { 'oven-kind': 'electric' } },
                { when: { fuel: ['pipe'] }, set: { 'oven-kind': 'gas' } },
              ],
            },
          },
        },
        {
          id: 'p0-m02',
          kind: 'quiz',
          title: t('Prueba de los ingredientes'),
          summary: t('Tres preguntas, una de cada tipo.'),
          xp: 60,
          prerequisites: ['p0-m01'],
          skills: ['masas'],
          estimatedMinutes: 5,
          quiz: {
            passThreshold: 0.66,
            hintPolicy: { defaultXpCost: 5, xpFloor: 30 },
            questions: [
              {
                type: 'choice',
                id: 'q-levadura',
                multiple: false,
                prompt: t('¿Qué hace **crecer** la masa?'),
                explanation: t('La levadura fermenta los azúcares y libera gas.'),
                hints: [{ id: 'q-levadura-h1', text: t('Es un hongo diminuto.') }],
                options: [
                  {
                    id: 'sal',
                    text: t('La sal'),
                    correct: false,
                    feedback: t('La sal da sabor y frena la fermentación.'),
                  },
                  {
                    id: 'levadura',
                    text: t('La levadura'),
                    correct: true,
                    feedback: t('Exacto: produce el gas que infla la masa.'),
                  },
                  {
                    id: 'horno-caliente',
                    text: t('El calor del horno, únicamente'),
                    correct: false,
                    feedback: t('El calor fija la miga, pero sin gas no hay nada que inflar.'),
                  },
                ],
              },
              {
                type: 'order',
                id: 'q-pasos',
                prompt: t('Ordená los pasos para hacer pan.'),
                steps: [
                  { id: 'amasar', text: t('Amasar') },
                  { id: 'leudar', text: t('Dejar leudar') },
                  { id: 'hornear', text: t('Hornear') },
                ],
                feedback: {
                  correct: t('Ese es el orden.'),
                  incorrect: t('Primero se amasa, después se deja leudar y al final se hornea.'),
                },
              },
              {
                type: 'fill-command',
                id: 'q-comando',
                prompt: t(
                  'Completá el comando que enciende el horno a 220 grados:\n\n```bash\nhorno encender --grados 220\n```\n\nTe lo mostramos una vez; ahora escribilo vos.',
                ),
                template: 'horno [[accion]] --grados [[grados]]',
                blanks: [
                  { id: 'accion', accepted: ['encender'] },
                  { id: 'grados', accepted: ['220'] },
                ],
                hints: [
                  { id: 'q-comando-h1', text: t('La acción es un verbo en infinitivo.'), xpCost: 10 },
                ],
                feedback: {
                  correct: t('El horno ya está calentando.'),
                  incorrect: t('El comando era `horno encender --grados 220`.'),
                },
              },
            ],
          },
        },
        {
          id: 'p0-m03',
          kind: 'terminal-sim',
          title: t('El horno simulado'),
          summary: t('Practicá los comandos sin quemar nada.'),
          xp: 80,
          prerequisites: ['p0-m02'],
          skills: ['horno'],
          estimatedMinutes: 10,
          terminal: {
            intro: t('Esta terminal imita al comando `horno` en la panadería de **{{CIUDAD}}**.'),
            shellPrompt: '{{USUARIO}}@{{CIUDAD}}:~$',
            fixtures: { USUARIO: 'aprendiz' },
            hintPolicy: { defaultXpCost: 10, xpFloor: 40 },
            unknownCommand: t('horno: no entiendo ese comando. Probá con `horno ayuda`.'),
            ambient: [
              {
                match: { type: 'exact', command: 'horno ayuda' },
                output: { stdout: 'Comandos: estado, encender --grados N, hornear <pieza>, apagar' },
              },
            ],
            steps: [
              {
                id: 'ver-estado',
                instruction: t('Consultá el estado del horno con `horno estado`.'),
                accept: [{ type: 'exact', command: 'horno estado' }],
                output: { stdout: 'Horno de {{CIUDAD}}: apagado, 18 grados' },
                explanation: t('Siempre mirá el estado antes de encender.'),
                hints: [{ id: 'ver-estado-h1', text: t('El comando es `horno estado`.') }],
              },
              {
                id: 'encender',
                instruction: t('Encendé el horno a **220** grados.'),
                accept: [
                  { type: 'regex', pattern: 'horno encender --grados[ =]220' },
                  { type: 'exact', command: 'horno encender -g 220' },
                ],
                output: { stdout: 'Encendiendo... 220 grados alcanzados.' },
                hints: [
                  { id: 'encender-h1', text: t('Usá la opción `--grados`.') },
                  { id: 'encender-h2', text: t('`horno encender --grados 220`'), xpCost: 20 },
                ],
                traps: [
                  {
                    id: 'demasiado-calor',
                    match: { type: 'regex', pattern: 'horno encender --grados[ =](?:[3-9]\\d\\d|\\d{4,})' },
                    output: { stderr: 'horno: demasiado calor, el pan se carboniza', exitCode: 2 },
                    feedback: t('Más de 300 grados quema la corteza: la receta pide 220.'),
                  },
                ],
              },
              {
                id: 'hornear',
                instruction: t('Horneá una hogaza con `horno hornear hogaza`.'),
                accept: [{ type: 'exact', command: 'horno hornear hogaza' }],
                output: { stdout: 'Hogaza lista. Corteza dorada.\nUsuario: {{USUARIO}}' },
              },
            ],
          },
        },
        {
          id: 'p0-m04',
          kind: 'practice',
          title: t('Tu primera hogaza'),
          summary: t('Horneá de verdad y verificá el resultado.'),
          xp: 150,
          prerequisites: ['p0-m03'],
          skills: ['masas', 'horno'],
          estimatedMinutes: 20,
          badges: ['primera-hornada'],
          content: mdx('p0/p0-m04'),
          variants: [
            {
              id: 'gas',
              when: [{ setting: 'oven-kind', in: ['gas'] }],
              support: 'partial',
              notes: t('Con horno a gas hay un paso extra: revisar la válvula.'),
              content: mdx('p0/p0-m04-gas'),
            },
          ],
          practice: {
            mode: 'cli',
            consoleAllowed: true,
            costRisk: 'low',
            costNotes: {
              services: ['Harina', 'Leña o electricidad'],
              notes: t('Una hogaza gasta muy poca harina; apagá el horno al terminar.'),
            },
            costEstimate: {
              maxAmount: 0.5,
              currency: 'USD',
              per: 'mission',
              notes: t('Medio dólar de harina, como mucho.'),
            },
            verifierId: 'p0-m04-verify',
            teardown: {
              instructions: mdx('p0/p0-m04-limpieza'),
              verifierId: 'p0-m04-teardown',
              bonusXp: 30,
            },
            selfChecks: [
              { id: 'manos-limpias', label: t('Me lavé las manos antes de amasar.') },
              {
                id: 'valvula-cerrada',
                label: t('Cerré la válvula de gas al terminar.'),
                appliesWhen: [{ setting: 'oven-kind', in: ['gas'] }],
              },
            ],
          },
        },
      ],
      boss: {
        id: 'p0-boss',
        kind: 'boss',
        title: t('El Gólem de Masa'),
        summary: t('Una hornada completa para todo el reino.'),
        xp: 300,
        prerequisites: ['p0-m04'],
        skills: ['horno', 'orden'],
        estimatedMinutes: 30,
        badges: ['domador-del-golem'],
        content: mdx('p0/p0-boss'),
        creature: {
          name: t('el Gólem de Masa'),
          description: t('Una masa olvidada que fermentó de más y ahora camina sola.'),
        },
        challenge: {
          type: 'practice',
          practice: {
            mode: 'cli',
            consoleAllowed: false,
            costRisk: 'watch',
            costNotes: {
              services: ['Horno grande'],
              notes: t('El horno grande consume mientras esté encendido.'),
            },
            costEstimate: { maxAmount: 2, currency: 'USD', per: 'hour' },
            maxLifetimeMinutes: 90,
            verifierId: 'p0-boss-verify',
            teardown: {
              instructions: mdx('p0/p0-boss-limpieza'),
              verifierId: 'p0-boss-teardown',
              bonusXp: 50,
            },
          },
        },
      },
    },
    {
      id: 'p1',
      title: t('El Mercado'),
      summary: t('Vender el pan también es un oficio.'),
      region: {
        id: 'region-mercado',
        name: t('El Mercado'),
        description: t('Puestos, pregones y precios.'),
      },
      grantsRank: { id: 'maestro-panadero', title: t('Maestro panadero') },
      missions: [
        {
          id: 'p1-m01',
          kind: 'lesson',
          title: t('El puesto del mercado'),
          xp: 40,
          prerequisites: ['p0-boss'],
          skills: ['orden'],
          estimatedMinutes: 5,
          content: mdx('p1/p1-m01'),
        },
        {
          id: 'p1-m02',
          kind: 'practice',
          title: t('Inventario del puesto'),
          summary: t('Una práctica sin costo ni limpieza.'),
          xp: 100,
          prerequisites: ['p1-m01'],
          skills: ['orden'],
          estimatedMinutes: 10,
          content: mdx('p1/p1-m02'),
          practice: {
            mode: 'console',
            consoleAllowed: true,
            costRisk: 'none',
            verifierId: 'p1-m02-verify',
          },
        },
      ],
      boss: {
        id: 'p1-boss',
        kind: 'boss',
        title: t('La Urraca del Mercado'),
        xp: 200,
        prerequisites: ['p1-m02'],
        skills: ['orden'],
        estimatedMinutes: 10,
        content: mdx('p1/p1-boss'),
        creature: {
          name: t('la Urraca del Mercado'),
          description: t('Roba las monedas de quien no sabe sacar cuentas.'),
        },
        challenge: {
          type: 'quiz',
          quiz: {
            passThreshold: 1,
            hintPolicy: { defaultXpCost: 20, xpFloor: 100 },
            questions: [
              {
                type: 'choice',
                id: 'q-urraca',
                multiple: true,
                prompt: t('¿Qué hace falta para abrir el puesto? Marcá todas las correctas.'),
                hints: [{ id: 'q-urraca-h1', text: t('Son dos.') }],
                options: [
                  {
                    id: 'pan',
                    text: t('Pan recién horneado'),
                    correct: true,
                    feedback: t('Sin pan no hay puesto.'),
                  },
                  {
                    id: 'balanza',
                    text: t('Una balanza'),
                    correct: true,
                    feedback: t('Se vende por peso.'),
                  },
                  {
                    id: 'dragon',
                    text: t('Un dragón'),
                    correct: false,
                    feedback: t('Espanta a la clientela.'),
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
