import type { QuizMission } from '@reino/course-sdk';

import { t } from '../../i18n.js';

export const n0m11: QuizMission = {
  id: 'n0-m11',
  kind: 'quiz',
  title: t('Oráculo del Tesoro'),
  summary: t('Quiz de regiones, AWS CLI, perfiles y facturación.'),
  xp: 75,
  prerequisites: ['n0-m05', 'n0-m09'],
  skills: ['regions', 'cli', 'budgets', 'cloudwatch-billing'],
  estimatedMinutes: 10,
  quiz: {
    passThreshold: 0.7,
    hintPolicy: { defaultXpCost: 10, xpFloor: 40 },
    shuffleQuestions: true,
    questions: [
      {
        type: 'choice',
        id: 'regional-or-global',
        prompt: t(
          'Corrés `aws <servicio> ... --region us-east-2` y después lo mismo con `--region eu-north-1`. ¿Con cuáles de estos servicios **verías los mismos recursos** en las dos regiones, porque sus recursos no pertenecen a una región? Elegí todas las que correspondan.',
        ),
        multiple: true,
        options: [
          {
            id: 'iam',
            text: t('IAM (usuarios, roles, políticas)'),
            correct: true,
            feedback: t(
              'Sí. IAM es global: un rol existe en toda la cuenta. Su plano de control vive en us-east-1.',
            ),
          },
          {
            id: 'cloudfront',
            text: t('CloudFront (distribuciones)'),
            correct: true,
            feedback: t(
              'Sí. CloudFront es global: sus distribuciones sirven desde la red de puntos de presencia, con el plano de control en us-east-1.',
            ),
          },
          {
            id: 'lambda',
            text: t('Lambda (funciones)'),
            correct: false,
            feedback: t(
              'No. Una función Lambda vive en una región: con otra `--region` no la ves.',
            ),
          },
          {
            id: 's3',
            text: t('S3 (buckets)'),
            correct: false,
            feedback: t(
              'No. Aunque el nombre de un bucket es único en todo AWS, cada bucket se crea en una región y sus datos quedan ahí.',
            ),
          },
        ],
        hints: [
          {
            id: 'hint-global',
            text: t('Pensá qué servicios administran identidades o una red mundial de entrega.'),
          },
        ],
      },
      {
        type: 'choice',
        id: 'billing-alarm-region',
        prompt: t(
          'Tu perfil usa `us-east-2` y querés crear la alarma de facturación sobre `EstimatedCharges`. ¿En qué región la creás?',
        ),
        multiple: false,
        options: [
          {
            id: 'us-east-1',
            text: t('En `us-east-1` (Virginia del Norte), siempre'),
            correct: true,
            feedback: t(
              'Correcto. Los datos de facturación se guardan en us-east-1 y representan el gasto de todas las regiones: la métrica solo existe ahí.',
            ),
          },
          {
            id: 'profile-region',
            text: t('En la región de tu perfil (`us-east-2`)'),
            correct: false,
            feedback: t(
              'No. En `us-east-2` no vas a encontrar la métrica `EstimatedCharges`: hay que cambiar a us-east-1.',
            ),
          },
          {
            id: 'each-region',
            text: t('Una alarma en cada región donde tengas recursos'),
            correct: false,
            feedback: t(
              'No. La métrica de us-east-1 ya suma todas las regiones. Además, cada alarma de más consume la cuota de 10 alarmas gratis.',
            ),
          },
        ],
      },
      {
        type: 'fill-command',
        id: 'whoami-verifier',
        prompt: t(
          'Antes de verificar una misión querés confirmar que el perfil del verificador resuelve la identidad correcta. Completá el comando:',
        ),
        template: 'aws sts get-caller-identity --profile [[profile]]',
        blanks: [{ id: 'profile', accepted: ['aws-quest'] }],
        feedback: {
          correct: t(
            'Exacto. Si todo está bien, el ARN termina en `assumed-role/aq-verifier/...` (o `user/aq-verifier` en la variante C).',
          ),
          incorrect: t('El perfil del verificador del curso se llama `aws-quest`.'),
        },
        hints: [
          {
            id: 'hint-profile-name',
            text: t('Es el mismo nombre que la CLI de verificación del curso.'),
          },
        ],
      },
      {
        type: 'order',
        id: 'credential-precedence',
        prompt: t(
          'La AWS CLI encuentra la misma opción configurada en cuatro lugares. Ordená de **mayor a menor** precedencia (el primero gana):',
        ),
        steps: [
          {
            id: 'cli-options',
            text: t('Opciones de la línea de comandos (`--region`, `--profile`)'),
          },
          { id: 'env-vars', text: t('Variables de entorno (`AWS_PROFILE`, `AWS_REGION`)') },
          { id: 'credentials-file', text: t('Archivo `~/.aws/credentials`') },
          { id: 'config-file', text: t('Archivo `~/.aws/config`') },
        ],
        feedback: {
          correct: t(
            'Correcto: lo que escribís en el comando gana, después el entorno, y al final los archivos (`credentials` antes que `config` para las claves de un mismo perfil).',
          ),
          incorrect: t(
            'Pista: lo más "cercano" al comando gana. Las opciones del comando pisan las variables de entorno, y estas pisan los archivos.',
          ),
        },
      },
      {
        type: 'choice',
        id: 'include-credit-trap',
        prompt: t(
          'Tu cuenta está en Free plan y gastó USD 3 en una semana, todos cubiertos por créditos. Tenés un presupuesto de USD 5 con alerta al 20 % creado con los valores por defecto de la API (`IncludeCredit = true`). ¿Por qué no te llegó ninguna alerta?',
        ),
        multiple: false,
        options: [
          {
            id: 'credits-subtracted',
            text: t(
              'Porque el presupuesto descuenta los créditos: para él, el costo neto es casi USD 0 y nunca llega al umbral.',
            ),
            correct: true,
            feedback: t(
              'Correcto. Por eso el curso pide un presupuesto de **consumo bruto** (`IncludeCredit = false`): avisa cuando gastás créditos, que en el Free plan son tu único margen.',
            ),
          },
          {
            id: 'free-no-budgets',
            text: t('Porque en el Free plan AWS Budgets no envía alertas.'),
            correct: false,
            feedback: t(
              'No. Budgets funciona en el Free plan; el problema es qué cuenta como costo.',
            ),
          },
          {
            id: 'realtime',
            text: t('Porque Budgets solo avisa en tiempo real y el gasto fue hace una semana.'),
            correct: false,
            feedback: t(
              'No. Budgets no es en tiempo real (se actualiza hasta tres veces por día), pero una semana alcanza de sobra para que avise.',
            ),
          },
          {
            id: 'forecasted',
            text: t('Porque las alertas de tipo `ACTUAL` solo se envían a fin de mes.'),
            correct: false,
            feedback: t(
              'No. Una alerta `ACTUAL` se dispara cuando el costo real supera el umbral, en cualquier momento del mes.',
            ),
          },
        ],
        hints: [
          {
            id: 'hint-credits',
            text: t('¿Qué le pasa al costo cuando se le restan los créditos que lo cubren?'),
          },
        ],
      },
      {
        type: 'choice',
        id: 'which-guard',
        prompt: t(
          'Tenés una cuenta `C-paid` y te preocupa que un recurso olvidado siga gastando. ¿Cuál de estas herramientas **frena** el gasto en lugar de solo avisar?',
        ),
        multiple: false,
        options: [
          {
            id: 'spend-limit',
            text: t('Un *spend limit* del project (mínimo USD 20 por mes)'),
            correct: true,
            feedback: t(
              'Correcto. Al alcanzar el límite, AWS pausa el project en lugar de seguir acumulando cargos. Existe solo en el Paid plan de la nueva experiencia.',
            ),
          },
          {
            id: 'budget',
            text: t('Un presupuesto de AWS Budgets con alerta por email'),
            correct: false,
            feedback: t(
              'No. Un presupuesto (sin *actions*) solo avisa, y con retraso. No apaga nada.',
            ),
          },
          {
            id: 'billing-alarm',
            text: t('Una alarma de facturación de CloudWatch'),
            correct: false,
            feedback: t(
              'No. La alarma avisa por SNS cuando el cargo estimado supera el umbral; no detiene recursos. Además, en las cuentas C probablemente no se pueda crear.',
            ),
          },
          {
            id: 'free-tier-email',
            text: t('Los correos automáticos de créditos del Free plan'),
            correct: false,
            feedback: t('No. Son avisos, y además tu cuenta está en Paid plan.'),
          },
        ],
      },
      {
        type: 'order',
        id: 'budget-alert-response',
        prompt: t(
          'Te llega un email de AWS Budgets: tu presupuesto `aq-guardia` superó el 80 %. Ordená lo que hacés:',
        ),
        steps: [
          {
            id: 'cost-explorer',
            text: t(
              'Abrir Cost Explorer en la consola y ver qué servicio y qué región generan el gasto',
            ),
          },
          {
            id: 'find-orphans',
            text: t(
              'Buscar recursos huérfanos en esa región (instancias, volúmenes, IPs públicas, buckets) y borrarlos',
            ),
          },
          {
            id: 'confirm',
            text: t('Confirmar al día siguiente que el gasto diario dejó de crecer'),
          },
          {
            id: 'support-case',
            text: t(
              'Si aparece un cargo que no reconocés, abrir un caso de facturación en AWS Support',
            ),
          },
        ],
        feedback: {
          correct: t(
            'Bien: primero diagnosticás (Cost Explorer en la consola, sin la API paga), después cortás la fuente y recién entonces confirmás o escalás.',
          ),
          incorrect: t(
            'Primero hay que saber qué gasta: sin diagnóstico no sabés qué borrar. El caso de soporte es para lo que no podés explicar.',
          ),
        },
      },
      {
        type: 'choice',
        id: 'read-aws-config',
        prompt: t(
          'Este es tu `~/.aws/config`:\n\n```ini\n[profile reino]\nlogin_session = arn:aws:iam::123456789012:user/reino-admin\nregion = us-east-2\n\n[profile aws-quest]\nrole_arn = arn:aws:iam::123456789012:role/aq-verifier\nsource_profile = reino\nregion = eu-north-1\n```\n\n¿Qué identidad y qué región usa `aws s3 ls --profile aws-quest` si no hay variables de entorno de AWS?',
        ),
        multiple: false,
        options: [
          {
            id: 'role-eu',
            text: t(
              'El rol `aq-verifier`, asumido con las credenciales de `reino`, en `eu-north-1`',
            ),
            correct: true,
            feedback: t(
              'Correcto. `source_profile` solo aporta las credenciales para asumir el rol; la región sale del propio perfil `aws-quest`. Ojo: si tu región del curso es `us-east-2`, el check `region-matches` fallaría.',
            ),
          },
          {
            id: 'user-us',
            text: t('El usuario `reino-admin`, en `us-east-2`'),
            correct: false,
            feedback: t(
              'No. El perfil `aws-quest` asume el rol: la identidad efectiva es `assumed-role/aq-verifier/...`.',
            ),
          },
          {
            id: 'role-us',
            text: t('El rol `aq-verifier`, en `us-east-2` (heredada de `reino`)'),
            correct: false,
            feedback: t(
              'No. La región no se hereda del `source_profile`: cada perfil usa su propia `region`.',
            ),
          },
        ],
        hints: [
          {
            id: 'hint-source-profile',
            text: t('`source_profile` presta credenciales, no configuración.'),
          },
        ],
      },
      {
        type: 'choice',
        id: 'diagnose-configure-list',
        prompt: t(
          'Tu perfil `aws-quest` tiene `region = us-east-2`, pero los comandos van a otra región. Corrés:\n\n```text\n$ aws configure list --profile aws-quest\nNAME       : VALUE                : TYPE         : LOCATION\nprofile    : aws-quest            : manual       : --profile\naccess_key : ****************WXYZ : assume-role  :\nsecret_key : ****************WXYZ : assume-role  :\nregion     : eu-west-1            : env          : AWS_REGION\n```\n\n¿Qué está pasando?',
        ),
        multiple: false,
        options: [
          {
            id: 'env-wins',
            text: t(
              'La variable de entorno `AWS_REGION` pisa la región del perfil. Hay que borrarla (`unset AWS_REGION`) o corregirla.',
            ),
            correct: true,
            feedback: t(
              'Correcto. La columna TYPE dice `env`: el valor viene del entorno, que tiene más precedencia que `~/.aws/config`.',
            ),
          },
          {
            id: 'corrupt',
            text: t('El archivo `~/.aws/config` está dañado y la CLI usa una región por defecto.'),
            correct: false,
            feedback: t('No. La salida dice de dónde sale el valor: la variable `AWS_REGION`.'),
          },
          {
            id: 'role-region',
            text: t('El rol `aq-verifier` fue creado en `eu-west-1` y obliga a usar esa región.'),
            correct: false,
            feedback: t('No. IAM es global: los roles no pertenecen a ninguna región.'),
          },
        ],
      },
    ],
  },
};
