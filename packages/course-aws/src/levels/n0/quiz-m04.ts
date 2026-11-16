import type { QuizMission } from '@reino/course-sdk';

import { t } from '../../i18n.js';

export const n0m04: QuizMission = {
  id: 'n0-m04',
  kind: 'quiz',
  title: t('Oráculo de la Muralla'),
  summary: t('Quiz de tipos de cuenta, usuario root e IAM.'),
  xp: 75,
  prerequisites: ['n0-m03'],
  skills: ['account-billing', 'iam'],
  estimatedMinutes: 10,
  quiz: {
    passThreshold: 0.7,
    hintPolicy: { defaultXpCost: 10, xpFloor: 40 },
    shuffleQuestions: true,
    questions: [
      {
        type: 'choice',
        id: 'which-account-kind',
        prompt: t(
          'Valentina abrió su cuenta en marzo de 2026 con email y contraseña. Entra a la consola eligiendo **Root user** y, en Billing and Cost Management, el widget dice **Free plan** con USD 100 de créditos. ¿Qué código de cuenta tiene en el curso?',
        ),
        multiple: false,
        options: [
          {
            id: 'a',
            text: t('`A`'),
            correct: false,
            feedback: t(
              'No. `A` es para cuentas creadas antes del 15/07/2025, que siguen con el Free Tier legado y no tienen planes ni créditos.',
            ),
          },
          {
            id: 'b-free',
            text: t('`B-free`'),
            correct: true,
            feedback: t(
              'Correcto: alta posterior al 15/07/2025, con usuario root (alta clásica) y en Free plan.',
            ),
          },
          {
            id: 'b-paid',
            text: t('`B-paid`'),
            correct: false,
            feedback: t('No: el widget muestra Free plan, no Paid plan.'),
          },
          {
            id: 'c-free',
            text: t('`C-free`'),
            correct: false,
            feedback: t(
              'No. En la nueva experiencia (C) te registrás con Google, GitHub o Apple y **no hay usuario root**. Valentina entra como root.',
            ),
          },
        ],
        hints: [
          {
            id: 'hint-account-kind',
            text: t('Mirá tres cosas: la fecha de alta, si existe el usuario root y el plan.'),
          },
        ],
      },
      {
        type: 'choice',
        id: 'credits-run-out',
        prompt: t(
          'Dos cuentas nuevas agotan sus créditos el mismo día: una está en **Free plan** y la otra en **Paid plan**. ¿Qué pasa con cada una?',
        ),
        multiple: false,
        options: [
          {
            id: 'free-closes',
            text: t(
              'La del Free plan se cierra (AWS guarda el contenido 90 días por si pasás al Paid plan); la del Paid plan sigue abierta y lo que excede se cobra a precio pay-as-you-go.',
            ),
            correct: true,
            feedback: t(
              'Exacto. En el Free plan no hay cargos: el riesgo es perder la cuenta. En el Paid plan el riesgo es la factura.',
            ),
          },
          {
            id: 'both-charge',
            text: t('Las dos empiezan a cobrar en la tarjeta todo lo que excede los créditos.'),
            correct: false,
            feedback: t(
              'No. El Free plan garantiza que no hay cargos mientras lo usás; al agotarse los créditos la cuenta se cierra.',
            ),
          },
          {
            id: 'both-close',
            text: t('Las dos se cierran hasta que cargues más créditos.'),
            correct: false,
            feedback: t(
              'No. Una cuenta en Paid plan no se cierra al agotar los créditos: sigue funcionando y cobra.',
            ),
          },
          {
            id: 'free-downgrades',
            text: t('La del Paid plan vuelve automáticamente al Free plan.'),
            correct: false,
            feedback: t('No: del Paid plan no se puede volver al Free plan.'),
          },
        ],
      },
      {
        type: 'choice',
        id: 'free-to-paid',
        prompt: t(
          'Tu cuenta está en Free plan y querés que siga así hasta terminar el curso. ¿Cuál de estas acciones la pasa **automáticamente** al Paid plan?',
        ),
        multiple: false,
        options: [
          {
            id: 'join-org',
            text: t('Crear o unirse a una organización de AWS Organizations'),
            correct: true,
            feedback: t(
              'Correcto. Unirse a AWS Organizations (o configurar Control Tower) pasa la cuenta al Paid plan. Por eso el curso nunca te pide crear una organización.',
            ),
          },
          {
            id: 'create-budget',
            text: t('Crear un presupuesto en AWS Budgets'),
            correct: false,
            feedback: t(
              'No. Al contrario: crear un presupuesto es una de las actividades que dan USD 20 de crédito.',
            ),
          },
          {
            id: 'create-iam-user',
            text: t('Crear un usuario IAM administrador'),
            correct: false,
            feedback: t('No. IAM no tiene costo y no cambia el plan.'),
          },
          {
            id: 'enable-mfa',
            text: t('Activar MFA en el usuario root'),
            correct: false,
            feedback: t('No. El MFA es seguridad, no cambia el plan.'),
          },
        ],
      },
      {
        type: 'choice',
        id: 'root-only-tasks',
        prompt: t(
          'En una cuenta independiente (sin AWS Organizations), ¿cuáles de estas tareas **solo** puede hacer el usuario root? Elegí todas las que correspondan.',
        ),
        multiple: true,
        options: [
          {
            id: 'close-account',
            text: t('Cerrar la cuenta de AWS'),
            correct: true,
            feedback: t('Sí: en una cuenta independiente, cerrarla requiere credenciales de root.'),
          },
          {
            id: 'activate-billing-access',
            text: t(
              'Activar el acceso de usuarios y roles IAM a la consola de Billing and Cost Management',
            ),
            correct: true,
            feedback: t('Sí: el ajuste "Activate IAM Access" solo lo cambia el root.'),
          },
          {
            id: 'create-bucket',
            text: t('Crear un bucket de S3'),
            correct: false,
            feedback: t('No: cualquier identidad IAM con permiso `s3:CreateBucket` puede hacerlo.'),
          },
          {
            id: 'create-admin',
            text: t('Crear un usuario IAM con la política `AdministratorAccess`'),
            correct: false,
            feedback: t(
              'No: un administrador IAM también puede. El root suele crear el primero, pero no es exclusivo suyo.',
            ),
          },
          {
            id: 'change-root-email',
            text: t('Cambiar el email y la contraseña del usuario root'),
            correct: true,
            feedback: t(
              'Sí: en una cuenta independiente, el email y la contraseña del root solo los cambia el root.',
            ),
          },
        ],
        hints: [
          {
            id: 'hint-root-tasks',
            text: t('Pensá en lo que afecta a la cuenta entera o a su dueño, no a un recurso.'),
          },
        ],
      },
      {
        type: 'order',
        id: 'protect-root-order',
        prompt: t(
          'Acabás de crear una cuenta con alta clásica. Ordená los pasos para dejar de usar el root de forma segura.',
        ),
        steps: [
          { id: 'mfa', text: t('Iniciar sesión como root y activar MFA en el root') },
          {
            id: 'delete-keys',
            text: t('En Security credentials, borrar las access keys del root si existiera alguna'),
          },
          {
            id: 'daily-identity',
            text: t('Crear el usuario IAM administrador diario, con consola y MFA'),
          },
          {
            id: 'sign-out',
            text: t('Cerrar la sesión de root y seguir con la identidad diaria (`aws login`)'),
          },
        ],
        feedback: {
          correct: t(
            'Murallas firmes. Primero blindás la llave maestra (MFA), después quitás las llaves sobrantes, creás la identidad diaria y recién ahí dejás el root guardado.',
          ),
          incorrect: t(
            'Revisá el orden: el MFA del root va primero, porque es la identidad más poderosa. Cerrar la sesión de root va al final, cuando ya tenés otra identidad para trabajar.',
          ),
        },
      },
      {
        type: 'choice',
        id: 'user-group-role',
        prompt: t(
          'Tu backend corre en una instancia EC2 y necesita leer objetos de un bucket S3. ¿Qué identidad de IAM corresponde?',
        ),
        multiple: false,
        options: [
          {
            id: 'role',
            text: t('Un rol de IAM asociado a la instancia (instance profile)'),
            correct: true,
            feedback: t(
              'Correcto. La instancia obtiene credenciales temporales del rol, que se renuevan solas. No hay ninguna clave que guardar en el código.',
            ),
          },
          {
            id: 'user-keys',
            text: t(
              'Un usuario IAM con access keys guardadas en un archivo `.env` de la instancia',
            ),
            correct: false,
            feedback: t(
              'No. Son credenciales de larga duración: si el archivo se filtra, la llave sirve hasta que alguien la borre.',
            ),
          },
          {
            id: 'group',
            text: t('Un grupo de IAM con permiso de lectura sobre el bucket'),
            correct: false,
            feedback: t(
              'No. Un grupo no es una identidad: no puede autenticarse ni hacer llamadas. Solo agrupa usuarios.',
            ),
          },
          {
            id: 'root-keys',
            text: t('Las access keys del usuario root'),
            correct: false,
            feedback: t('Nunca. El root no debe tener access keys.'),
          },
        ],
      },
      {
        type: 'choice',
        id: 'read-policy-deny',
        prompt: t(
          'Esta es la única política que tiene adjunta el usuario `ana` (sin grupos ni otras políticas):\n\n```json\n{\n  "Version": "2012-10-17",\n  "Statement": [\n    {\n      "Effect": "Allow",\n      "Action": "s3:*",\n      "Resource": "*"\n    },\n    {\n      "Effect": "Deny",\n      "Action": "s3:DeleteBucket",\n      "Resource": "*"\n    }\n  ]\n}\n```\n\n¿Qué pasa cuando `ana` llama a `s3:DeleteBucket` y a `dynamodb:ListTables`?',
        ),
        multiple: false,
        options: [
          {
            id: 'deny-implicit',
            text: t(
              '`s3:DeleteBucket` se deniega (Deny explícito) y `dynamodb:ListTables` se deniega (deny implícito: nada lo permite).',
            ),
            correct: true,
            feedback: t(
              'Correcto. Un Deny explícito gana sobre cualquier Allow, y lo que ninguna política permite queda denegado por defecto.',
            ),
          },
          {
            id: 'allow-wins',
            text: t('Las dos se permiten, porque `s3:*` es más amplio que el Deny.'),
            correct: false,
            feedback: t(
              'No. En IAM no gana "el más específico" ni "el más amplio": un Deny explícito siempre gana sobre un Allow.',
            ),
          },
          {
            id: 'dynamo-allowed',
            text: t(
              '`s3:DeleteBucket` se deniega, pero `dynamodb:ListTables` se permite porque ninguna política lo prohíbe.',
            ),
            correct: false,
            feedback: t(
              'No. IAM deniega por defecto: si ninguna política permite una acción, queda denegada (deny implícito).',
            ),
          },
          {
            id: 'order-matters',
            text: t(
              'Depende del orden de los statements: como el Allow está primero, `s3:DeleteBucket` se permite.',
            ),
            correct: false,
            feedback: t(
              'No. El orden de los statements no importa: AWS evalúa todos y un Deny explícito siempre gana.',
            ),
          },
        ],
        hints: [
          {
            id: 'hint-eval',
            text: t('Recordá las dos reglas: Deny explícito gana; sin Allow, deny implícito.'),
          },
        ],
      },
      {
        type: 'choice',
        id: 'read-trust-policy',
        prompt: t(
          'Esta es la *trust policy* del rol `aq-verifier` de la cuenta `123456789012`:\n\n```json\n{\n  "Version": "2012-10-17",\n  "Statement": [\n    {\n      "Effect": "Allow",\n      "Principal": { "AWS": "arn:aws:iam::123456789012:root" },\n      "Action": "sts:AssumeRole"\n    }\n  ]\n}\n```\n\n¿Qué significa?',
        ),
        multiple: false,
        options: [
          {
            id: 'same-account',
            text: t(
              'Que las identidades IAM de la cuenta 123456789012 a las que su propia política les permita `sts:AssumeRole` pueden asumir el rol.',
            ),
            correct: true,
            feedback: t(
              'Correcto. `arn:aws:iam::<cuenta>:root` como principal representa a la cuenta entera, no solo al usuario root: la cuenta delega en sus políticas IAM quién puede asumir el rol.',
            ),
          },
          {
            id: 'only-root',
            text: t('Que solo el usuario root puede asumir el rol.'),
            correct: false,
            feedback: t(
              'No. En una trust policy, `...:root` designa a la cuenta. Cualquier identidad de esa cuenta con permiso `sts:AssumeRole` puede asumir el rol.',
            ),
          },
          {
            id: 'anyone',
            text: t('Que cualquier cuenta de AWS puede asumir el rol.'),
            correct: false,
            feedback: t(
              'No. Eso pasaría con `"Principal": "*"`, que es justo lo que el check `trust-same-account` del curso rechaza.',
            ),
          },
          {
            id: 'permissions',
            text: t('Que el rol puede leer todo lo de la cuenta.'),
            correct: false,
            feedback: t(
              'No. La trust policy dice **quién** puede asumir el rol; **qué** puede hacer el rol lo dicen sus políticas de permisos.',
            ),
          },
        ],
      },
      {
        type: 'choice',
        id: 'new-experience-identity',
        prompt: t(
          'En una cuenta de la **nueva experiencia de AWS** (código `C-free` o `C-paid`), ¿qué identidad **no existe** o no se puede usar?',
        ),
        multiple: false,
        options: [
          {
            id: 'root',
            text: t('El usuario root, y tampoco hay usuarios IAM con acceso a la consola'),
            correct: true,
            feedback: t(
              'Correcto. La cuenta pertenece a un AWS Builder ID: no hay root, y los usuarios y roles IAM solo sirven para acceso programático. Además, una SCP bloquea los grupos IAM.',
            ),
          },
          {
            id: 'roles',
            text: t('Los roles de IAM'),
            correct: false,
            feedback: t('No. Se pueden crear roles, aunque solo para acceso programático.'),
          },
          {
            id: 'policies',
            text: t('Las políticas administradas por el cliente'),
            correct: false,
            feedback: t('No. Podés crear políticas y adjuntarlas a roles o usuarios.'),
          },
          {
            id: 'programmatic-users',
            text: t('Los usuarios IAM para acceso programático'),
            correct: false,
            feedback: t(
              'No. Existen, aunque sin consola. El curso los usa como variante del verificador si el rol no se puede asumir.',
            ),
          },
        ],
      },
      {
        type: 'fill-command',
        id: 'root-mfa-query',
        prompt: t(
          'Querés ver solo si el root tiene MFA, sin leer todo el resumen de la cuenta. Completá la clave del `SummaryMap`:',
        ),
        template: 'aws iam get-account-summary --query SummaryMap.[[key]]',
        blanks: [{ id: 'key', accepted: ['AccountMFAEnabled'] }],
        feedback: {
          correct: t(
            '`AccountMFAEnabled` vale 1 si el root tiene MFA. Su hermana `AccountAccessKeysPresent` vale 0 si el root no tiene access keys: el verificador de `n0-m08` mira las dos.',
          ),
          incorrect: t(
            'La clave es `AccountMFAEnabled` (respetá mayúsculas). `GetAccountSummary` la devuelve junto con `AccountAccessKeysPresent`.',
          ),
        },
        hints: [
          {
            id: 'hint-summary-key',
            text: t(
              'Empieza con `Account`, sigue con las siglas del segundo factor y termina en `Enabled`.',
            ),
          },
        ],
      },
    ],
  },
};
