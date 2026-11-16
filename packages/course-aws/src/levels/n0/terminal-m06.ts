import type { TerminalSimMission } from '@reino/course-sdk';

import { t } from '../../i18n.js';
import { verifierPolicyN0Json } from '../../verifiers/policy-n0.js';

/** Optional `--profile <name>` suffix accepted by the regex matchers. */
const optionalProfile = (name: string): string => `( --profile ${name})?`;

const trustPolicyJson = JSON.stringify(
  {
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: { AWS: 'arn:aws:iam::{{ACCOUNT}}:root' },
        Action: 'sts:AssumeRole',
      },
    ],
  },
  null,
  2,
);

/** Indents a multi-line JSON document so it can be embedded in a simulated JSON output. */
const indent = (text: string, spaces: number): string =>
  text
    .split('\n')
    .map((line, i) => (i === 0 ? line : `${' '.repeat(spaces)}${line}`))
    .join('\n');

export const n0m06: TerminalSimMission = {
  id: 'n0-m06',
  kind: 'terminal-sim',
  title: t('La Torre de Práctica'),
  summary: t(
    'Terminal simulada: `aws login`, perfiles, la identidad verificadora y un diagnóstico de región.',
  ),
  xp: 100,
  prerequisites: ['n0-m05', 'n0-m03'],
  skills: ['cli', 'iam'],
  estimatedMinutes: 15,
  terminal: {
    intro: t(
      'Esta torre es un simulacro: **nada de lo que escribas llega a AWS**. Las salidas son de ejemplo, con la cuenta ficticia `123456789012` de la documentación de AWS. Vas a ensayar los mismos comandos que después ejecutás de verdad en `n0-m07`. Podés escribir `ls` o `cat trust.json` en cualquier momento para ver los archivos de trabajo.',
    ),
    shellPrompt: 'aprendiz@reino:~/aws-quest$',
    fixtures: {
      ACCOUNT: '123456789012',
      DAILY_USER: 'reino-admin',
      WRONG_REGION: 'ap-northeast-1',
    },
    hintPolicy: { defaultXpCost: 10, xpFloor: 50 },
    unknownCommand: t(
      'La torre no reconoce ese comando en este paso. Releé la consigna o pedí una pista.',
    ),
    ambient: [
      { match: { type: 'exact', command: 'clear' }, output: {} },
      {
        match: { type: 'exact', command: 'ls' },
        output: { stdout: 'aq-verifier-readonly-n0.json  trust.json' },
      },
      { match: { type: 'exact', command: 'cat trust.json' }, output: { stdout: trustPolicyJson } },
      {
        match: { type: 'exact', command: 'cat aq-verifier-readonly-n0.json' },
        output: { stdout: verifierPolicyN0Json },
      },
    ],
    steps: [
      {
        id: 'cli-version',
        instruction: t(
          'Antes de nada, confirmá que tenés AWS CLI v2 en una versión que soporte `aws login` (2.32.0 o más).',
        ),
        accept: [{ type: 'exact', command: 'aws --version' }],
        output: { stdout: 'aws-cli/2.32.0 Python/3.13.7 Linux/6.8.0 exe/x86_64.ubuntu.24' },
        explanation: t(
          'El primer número después de `aws-cli/` es la versión. Si ves `aws-cli/1.x`, tenés la CLI v1: instalá la v2.',
        ),
        hints: [{ id: 'hint-version', text: t('Es la opción `--version` de `aws`.') }],
      },
      {
        id: 'login',
        instruction: t(
          'Iniciá sesión en la CLI con tu identidad diaria y guardala en el perfil `reino`. (Simulado: el navegador se abre "solo".)',
        ),
        accept: [{ type: 'exact', command: 'aws login --profile reino' }],
        output: {
          stdout:
            'Attempting to open the login page for `{{REGION}}` in your default browser.\nIf the browser does not open, use the following URL to complete your login:\nhttps://signin.{{REGION}}.amazonaws.com/authorize?<abreviado>\n\n# [simulación] En el navegador elegiste la sesión de {{DAILY_USER}}.\n# [simulación] El perfil reino quedó con login_session = arn:aws:iam::{{ACCOUNT}}:user/{{DAILY_USER}}',
        },
        explanation: t(
          '`aws login` usa tu sesión de la consola y genera credenciales temporales que la CLI renueva sola hasta 12 horas. No guarda ninguna access key en tu disco.',
        ),
        hints: [
          { id: 'hint-login', text: t('El comando es `aws login` con la opción `--profile`.') },
        ],
        traps: [
          {
            id: 'configure-keys',
            match: { type: 'regex', pattern: 'aws configure( --profile \\S+)?' },
            output: {
              stdout: 'AWS Access Key ID [None]: ^C',
            },
            feedback: t(
              '`aws configure` te pide access keys de larga duración. El curso no las usa para tu identidad diaria: usá `aws login --profile reino`.',
            ),
          },
        ],
      },
      {
        id: 'whoami-daily',
        instruction: t('Mirate al espejo: consultá qué identidad usa el perfil `reino`.'),
        accept: [{ type: 'exact', command: 'aws sts get-caller-identity --profile reino' }],
        output: {
          stdout:
            '{\n    "UserId": "AIDACKCEVSQ6C2EXAMPLE",\n    "Account": "{{ACCOUNT}}",\n    "Arn": "arn:aws:iam::{{ACCOUNT}}:user/{{DAILY_USER}}"\n}',
        },
        explanation: t(
          '`get-caller-identity` no necesita ningún permiso de IAM: siempre te dice quién sos. Usalo antes de cualquier comando que cree o borre algo.',
        ),
        hints: [
          {
            id: 'hint-sts',
            text: t('El servicio es STS y la operación responde a "¿quién llama?".'),
          },
        ],
        traps: [
          {
            id: 'no-profile',
            match: { type: 'exact', command: 'aws sts get-caller-identity' },
            output: {
              stderr:
                'Unable to locate credentials. You can configure credentials by running "aws configure".',
              exitCode: 253,
            },
            feedback: t(
              'Sin `--profile` ni `AWS_PROFILE`, la CLI usa el perfil `default`, que no existe. Agregá `--profile reino`.',
            ),
          },
        ],
      },
      {
        id: 'configure-list-daily',
        instruction: t(
          'Listá de dónde sale cada valor de configuración del perfil `reino` (credenciales y región).',
        ),
        accept: [{ type: 'exact', command: 'aws configure list --profile reino' }],
        output: {
          stdout:
            'NAME       : VALUE                    : TYPE             : LOCATION\nprofile    : reino                    : manual           : --profile\naccess_key : ****************MPLE     : login            :\nsecret_key : ****************MPLE     : login            :\nregion     : {{REGION}}                : config-file      : ~/.aws/config',
        },
        explanation: t(
          'La columna TYPE dice el origen: `manual` (opción del comando), `env` (variable de entorno), `config-file`... Es la primera herramienta para diagnosticar un perfil.',
        ),
        hints: [
          { id: 'hint-configure-list', text: t('Es `aws configure` con la subcomando `list`.') },
        ],
      },
      {
        id: 'configure-get-region',
        instruction: t('Mostrá solo la región configurada en el perfil `reino`.'),
        accept: [{ type: 'exact', command: 'aws configure get region --profile reino' }],
        output: { stdout: '{{REGION}}' },
        hints: [
          { id: 'hint-configure-get', text: t('`aws configure get <clave> --profile <perfil>`.') },
        ],
      },
      {
        id: 'create-policy',
        instruction: t(
          'Creá la política administrada `aq-verifier-readonly-n0` a partir del archivo `aq-verifier-readonly-n0.json`, con el perfil `reino`.',
        ),
        accept: [
          {
            type: 'regex',
            pattern: `aws iam create-policy --policy-name aq-verifier-readonly-n0 --policy-document file://(\\./)?aq-verifier-readonly-n0\\.json${optionalProfile('reino')}`,
          },
          {
            type: 'regex',
            pattern: `aws iam create-policy --policy-document file://(\\./)?aq-verifier-readonly-n0\\.json --policy-name aq-verifier-readonly-n0${optionalProfile('reino')}`,
          },
        ],
        output: {
          stdout:
            '{\n    "Policy": {\n        "PolicyName": "aq-verifier-readonly-n0",\n        "PolicyId": "ANPAWGSUGIDPEXAMPLE",\n        "Arn": "arn:aws:iam::{{ACCOUNT}}:policy/aq-verifier-readonly-n0",\n        "Path": "/",\n        "DefaultVersionId": "v1",\n        "AttachmentCount": 0,\n        "PermissionsBoundaryUsageCount": 0,\n        "IsAttachable": true,\n        "CreateDate": "2026-11-11T12:00:00+00:00",\n        "UpdateDate": "2026-11-11T12:00:00+00:00"\n    }\n}',
        },
        explanation: t(
          'Guardá el `Arn` de la salida: lo vas a necesitar para adjuntar la política. `file://` le dice a la CLI que lea el valor desde un archivo.',
        ),
        hints: [
          {
            id: 'hint-create-policy',
            text: t(
              'Necesitás `--policy-name` y `--policy-document file://...`. Escribí `ls` para ver el nombre del archivo.',
            ),
          },
        ],
        traps: [
          {
            id: 'missing-file-prefix',
            match: {
              type: 'regex',
              pattern:
                'aws iam create-policy .*--policy-document (\\./)?aq-verifier-readonly-n0\\.json.*',
            },
            output: {
              stderr:
                '\nAn error occurred (MalformedPolicyDocument) when calling the CreatePolicy operation: Syntax errors in policy.',
              exitCode: 254,
            },
            feedback: t(
              'Sin el prefijo `file://`, la CLI manda el **nombre** del archivo como si fuera el JSON de la política. Usá `file://aq-verifier-readonly-n0.json`.',
            ),
          },
        ],
      },
      {
        id: 'create-role',
        instruction: t(
          'Creá el rol `aq-verifier` con la política de confianza de `trust.json` (mirala con `cat trust.json`).',
        ),
        accept: [
          {
            type: 'regex',
            pattern: `aws iam create-role --role-name aq-verifier --assume-role-policy-document file://(\\./)?trust\\.json${optionalProfile('reino')}`,
          },
          {
            type: 'regex',
            pattern: `aws iam create-role --assume-role-policy-document file://(\\./)?trust\\.json --role-name aq-verifier${optionalProfile('reino')}`,
          },
        ],
        output: {
          stdout: `{\n    "Role": {\n        "Path": "/",\n        "RoleName": "aq-verifier",\n        "RoleId": "AROA3XFRBF535PLBIFPI4",\n        "Arn": "arn:aws:iam::{{ACCOUNT}}:role/aq-verifier",\n        "CreateDate": "2026-11-11T12:01:00+00:00",\n        "AssumeRolePolicyDocument": ${indent(trustPolicyJson, 8)}\n    }\n}`,
        },
        explanation: t(
          'La *trust policy* dice **quién** puede asumir el rol: la propia cuenta. El rol todavía no puede hacer nada, porque no tiene políticas de permisos.',
        ),
        hints: [
          {
            id: 'hint-create-role',
            text: t(
              '`aws iam create-role --role-name ... --assume-role-policy-document file://...`.',
            ),
          },
        ],
      },
      {
        id: 'attach-policy',
        instruction: t(
          'Adjuntá la política `aq-verifier-readonly-n0` **directamente** al rol `aq-verifier`, usando su ARN.',
        ),
        accept: [
          {
            type: 'regex',
            pattern: `aws iam attach-role-policy --role-name aq-verifier --policy-arn arn:aws:iam::{{ACCOUNT}}:policy/aq-verifier-readonly-n0${optionalProfile('reino')}`,
          },
          {
            type: 'regex',
            pattern: `aws iam attach-role-policy --policy-arn arn:aws:iam::{{ACCOUNT}}:policy/aq-verifier-readonly-n0 --role-name aq-verifier${optionalProfile('reino')}`,
          },
        ],
        output: {},
        explanation: t(
          'Sin salida es éxito: muchas operaciones de escritura de IAM no devuelven nada. Comprobalo en el paso siguiente.',
        ),
        hints: [
          {
            id: 'hint-attach',
            text: t(
              'El ARN de la política es `arn:aws:iam::123456789012:policy/aq-verifier-readonly-n0`.',
            ),
          },
        ],
      },
      {
        id: 'list-attached',
        instruction: t('Listá las políticas administradas adjuntas al rol `aq-verifier`.'),
        accept: [
          {
            type: 'regex',
            pattern: `aws iam list-attached-role-policies --role-name aq-verifier${optionalProfile('reino')}`,
          },
        ],
        output: {
          stdout:
            '{\n    "AttachedPolicies": [\n        {\n            "PolicyName": "aq-verifier-readonly-n0",\n            "PolicyArn": "arn:aws:iam::{{ACCOUNT}}:policy/aq-verifier-readonly-n0"\n        }\n    ]\n}',
        },
        hints: [{ id: 'hint-list-attached', text: t('Es `list-attached-role-policies`.') }],
      },
      {
        id: 'account-summary',
        instruction: t(
          'Revisá la puerta del rey: pedí a IAM solo `AccountMFAEnabled` y `AccountAccessKeysPresent` del resumen de la cuenta, con `--query`.',
        ),
        accept: [
          {
            type: 'regex',
            pattern: `aws iam get-account-summary --query '?SummaryMap\\.\\[AccountMFAEnabled, ?AccountAccessKeysPresent\\]'?${optionalProfile('reino')}`,
          },
        ],
        output: { stdout: '[\n    1,\n    0\n]' },
        explanation: t(
          '`1` = el root tiene MFA. `0` = el root no tiene access keys. Son dos checks del verificador de `n0-m08`. `--query` es JMESPath y filtra la respuesta en tu máquina.',
        ),
        hints: [
          {
            id: 'hint-query',
            text: t(
              "`aws iam get-account-summary --query 'SummaryMap.[AccountMFAEnabled,AccountAccessKeysPresent]'`",
            ),
            xpCost: 20,
          },
        ],
      },
      {
        id: 'set-role-arn',
        instruction: t(
          'Configurá el perfil `aws-quest`: primero, el ARN del rol que debe asumir (`role_arn`).',
        ),
        accept: [
          {
            type: 'exact',
            command:
              'aws configure set role_arn arn:aws:iam::{{ACCOUNT}}:role/aq-verifier --profile aws-quest',
          },
        ],
        output: {},
        hints: [
          {
            id: 'hint-set-role',
            text: t('`aws configure set <clave> <valor> --profile aws-quest`.'),
          },
        ],
      },
      {
        id: 'set-source-profile',
        instruction: t(
          'Ahora decile a `aws-quest` de qué perfil saca las credenciales para asumir el rol (`source_profile`).',
        ),
        accept: [
          { type: 'exact', command: 'aws configure set source_profile reino --profile aws-quest' },
        ],
        output: {},
        hints: [
          {
            id: 'hint-source',
            text: t('Las credenciales salen de tu identidad diaria, el perfil `reino`.'),
          },
        ],
      },
      {
        id: 'set-region',
        instruction: t('Por último, fijá en `aws-quest` la región que declaraste en el curso.'),
        accept: [
          { type: 'exact', command: 'aws configure set region {{REGION}} --profile aws-quest' },
        ],
        output: {},
        hints: [{ id: 'hint-region', text: t('Tu región del curso es `{{REGION}}`.') }],
      },
      {
        id: 'whoami-verifier',
        instruction: t('Comprobá que `aws-quest` ahora es el vigía: consultá su identidad.'),
        accept: [{ type: 'exact', command: 'aws sts get-caller-identity --profile aws-quest' }],
        output: {
          stdout:
            '{\n    "UserId": "AROA3XFRBF535PLBIFPI4:botocore-session-1762862400",\n    "Account": "{{ACCOUNT}}",\n    "Arn": "arn:aws:sts::{{ACCOUNT}}:assumed-role/aq-verifier/botocore-session-1762862400"\n}',
        },
        explanation: t(
          'El ARN cambió de `user/...` a `assumed-role/aq-verifier/...`: la CLI usó tus credenciales de `reino` para llamar a `sts:AssumeRole` y recibió credenciales temporales del rol. Es lo que comprueba el check `caller-is-verifier`.',
        ),
        traps: [
          {
            id: 'daily-profile',
            match: { type: 'exact', command: 'aws sts get-caller-identity --profile reino' },
            output: {
              stdout:
                '{\n    "UserId": "AIDACKCEVSQ6C2EXAMPLE",\n    "Account": "{{ACCOUNT}}",\n    "Arn": "arn:aws:iam::{{ACCOUNT}}:user/{{DAILY_USER}}"\n}',
            },
            feedback: t('Ese es tu perfil diario. El vigía es `--profile aws-quest`.'),
          },
        ],
      },
      {
        id: 'verifier-cannot-list',
        instruction: t(
          'Probá los límites del vigía: intentá listar tus buckets de S3 con el perfil `aws-quest`.',
        ),
        accept: [{ type: 'exact', command: 'aws s3 ls --profile aws-quest' }],
        output: {
          stderr:
            '\nAn error occurred (AccessDenied) when calling the ListBuckets operation: User: arn:aws:sts::{{ACCOUNT}}:assumed-role/aq-verifier/botocore-session-1762862400 is not authorized to perform: s3:ListAllMyBuckets because no identity-based policy allows the s3:ListAllMyBuckets action',
          exitCode: 254,
        },
        explanation: t(
          'Error esperado. La política de N0 no incluye `s3:ListAllMyBuckets`: lo que ninguna política permite queda denegado (deny implícito). Cuando llegues a N1 vas a adjuntar la política de ese nivel.',
        ),
      },
      {
        id: 'diagnose-region',
        instruction: t(
          'Abriste otra terminal y `aws-quest verify` te dice que la región del perfil no coincide, aunque recién la configuraste. Diagnosticá el perfil `aws-quest`.',
        ),
        accept: [{ type: 'exact', command: 'aws configure list --profile aws-quest' }],
        output: {
          stdout:
            'NAME       : VALUE                    : TYPE             : LOCATION\nprofile    : aws-quest                : manual           : --profile\naccess_key : ****************MPLE     : assume-role      :\nsecret_key : ****************MPLE     : assume-role      :\nregion     : {{WRONG_REGION}}           : env              : AWS_REGION',
        },
        explanation: t(
          'La región viene de la variable de entorno `AWS_REGION` (TYPE `env`), que tiene más precedencia que `~/.aws/config`. Esa terminal tenía un `export AWS_REGION=...` de otro proyecto.',
        ),
        hints: [
          {
            id: 'hint-diagnose',
            text: t('El comando que muestra de dónde sale cada valor es `aws configure list`.'),
          },
        ],
      },
      {
        id: 'unset-region',
        instruction: t('Quitá la variable de entorno que está pisando la región.'),
        accept: [{ type: 'exact', command: 'unset AWS_REGION' }],
        output: {},
        hints: [{ id: 'hint-unset', text: t('En bash y zsh, `unset NOMBRE` borra una variable.') }],
      },
      {
        id: 'confirm-region',
        instruction: t(
          'Volvé a listar la configuración de `aws-quest` y confirmá el origen de la región.',
        ),
        accept: [{ type: 'exact', command: 'aws configure list --profile aws-quest' }],
        output: {
          stdout:
            'NAME       : VALUE                    : TYPE             : LOCATION\nprofile    : aws-quest                : manual           : --profile\naccess_key : ****************MPLE     : assume-role      :\nsecret_key : ****************MPLE     : assume-role      :\nregion     : {{REGION}}                : config-file      : ~/.aws/config',
        },
        explanation: t(
          'Ahora la región sale de `~/.aws/config` y coincide con la del curso. Superaste la torre: en `n0-m07` hacés todo esto de verdad.',
        ),
      },
    ],
  },
};
