import type { BossMission, PracticeMission } from '@reino/course-sdk';

import { mdx, t } from '../../i18n.js';
import { accountIn, NEW_EXPERIENCE, ROOT_ACCOUNTS } from '../../settings.js';

const TO_VALIDATE_C =
  'A validar en cuenta real: esta variante sigue la documentación publicada de la nueva experiencia de AWS, pero el curso todavía no la probó en una cuenta C.';

export const n0m07: PracticeMission = {
  id: 'n0-m07',
  kind: 'practice',
  title: t('Forjar el Sello del Vigía'),
  summary: t(
    'Política de solo lectura, identidad verificadora `aq-verifier`, perfil `aws-quest` y `aws-quest doctor`.',
  ),
  xp: 200,
  prerequisites: ['n0-m06'],
  skills: ['iam', 'cli'],
  estimatedMinutes: 25,
  badges: ['primera-sangre', 'cartografo'],
  content: mdx('n0', 'n0-m07'),
  variants: [
    {
      id: 'new-experience',
      when: [accountIn(NEW_EXPERIENCE)],
      support: 'partial',
      notes: t(
        'Sin usuario root ni usuarios IAM con consola: el verificador puede ser un rol o, si el rol no se puede asumir desde tu sesión, un usuario IAM `aq-verifier` solo programático con access key. ' +
          TO_VALIDATE_C,
      ),
    },
  ],
  practice: {
    mode: 'cli',
    consoleAllowed: true,
    costRisk: 'none',
    costNotes: {
      services: ['IAM', 'AWS STS'],
      notes: t(
        'IAM se ofrece sin cargo adicional. La misión solo crea una política, un rol y un perfil local: nada que facture por hora ni por uso.',
      ),
    },
    verifierId: 'n0-m07',
    selfChecks: [
      {
        id: 'daily-uses-login',
        label: t(
          'Mi perfil diario `reino` usa `aws login` (credenciales temporales), no access keys.',
        ),
        appliesWhen: [accountIn(ROOT_ACCOUNTS)],
      },
    ],
  },
};

export const n0m08: PracticeMission = {
  id: 'n0-m08',
  kind: 'practice',
  title: t('Sellar la Puerta del Rey'),
  summary: t(
    'MFA en el root, root sin access keys, MFA en los usuarios con consola y sin llaves eternas.',
  ),
  xp: 200,
  prerequisites: ['n0-m02', 'n0-m07'],
  skills: ['iam'],
  estimatedMinutes: 20,
  badges: ['sin-llaves-eternas'],
  content: mdx('n0', 'n0-m08'),
  variants: [
    {
      id: 'new-experience',
      when: [accountIn(NEW_EXPERIENCE)],
      support: 'partial',
      notes: t(
        'No hay usuario root y una SCP deniega `iam:*LoginProfile*`: los checks de MFA del root y de usuarios con consola quedan omitidos. Se exige que ningún usuario IAM tenga access keys activas, salvo `aq-verifier`. ' +
          TO_VALIDATE_C,
      ),
    },
  ],
  practice: {
    mode: 'console',
    consoleAllowed: true,
    costRisk: 'none',
    costNotes: {
      services: ['IAM'],
      notes: t('MFA, usuarios y políticas de contraseñas de IAM no tienen costo.'),
    },
    verifierId: 'n0-m08',
    selfChecks: [
      {
        id: 'no-root-daily',
        label: t('No inicio sesión como root para el trabajo diario.'),
        appliesWhen: [accountIn(ROOT_ACCOUNTS)],
      },
      {
        id: 'builder-id-mfa',
        label: t('Activé MFA en mi AWS Builder ID.'),
        appliesWhen: [accountIn(NEW_EXPERIENCE)],
      },
    ],
  },
};

export const n0m10: PracticeMission = {
  id: 'n0-m10',
  kind: 'practice',
  title: t('Encender las Atalayas'),
  summary: t(
    'Presupuesto de consumo bruto de USD 5 y, según tu cuenta, alarma de facturación en us-east-1.',
  ),
  xp: 200,
  prerequisites: ['n0-m07', 'n0-m09'],
  skills: ['budgets', 'cloudwatch-billing'],
  estimatedMinutes: 20,
  badges: ['vigia-del-tesoro'],
  content: mdx('n0', 'n0-m10'),
  variants: [
    {
      id: 'billable',
      when: [accountIn(['A', 'B-paid'])],
      support: 'full',
      notes: t(
        'Presupuesto y alarma de facturación, ambos obligatorios: tu cuenta puede facturar.',
      ),
    },
    {
      id: 'free-plan',
      when: [accountIn(['B-free'])],
      support: 'full',
      notes: t(
        'Presupuesto obligatorio. La alarma de facturación es opcional (didáctica): en el Free plan no hay factura posible.',
      ),
    },
    {
      id: 'new-experience',
      when: [accountIn(NEW_EXPERIENCE)],
      support: 'partial',
      notes: t(
        'Presupuesto obligatorio. La alarma clásica de facturación probablemente no se pueda crear por la SCP de la nueva experiencia: queda omitida. En C-paid se recomienda además un spend limit. ' +
          TO_VALIDATE_C,
      ),
    },
  ],
  practice: {
    mode: 'cli',
    consoleAllowed: true,
    costRisk: 'none',
    costNotes: {
      services: ['AWS Budgets', 'Amazon CloudWatch (alarma estándar)', 'Amazon SNS (email)'],
      notes: t(
        'Monitorear con AWS Budgets es gratis (no se usan budget actions). La alarma entra en las 10 alarmas estándar gratis de CloudWatch si no tenés otras 10. Las notificaciones de SNS por email entran en su capa gratuita. Nunca SMS.',
      ),
    },
    verifierId: 'n0-m10',
    selfChecks: [
      {
        id: 'budget-email-verified',
        label: t(
          'Verifiqué mi email en AWS Budgets: el destinatario figura como Active en el detalle del presupuesto.',
        ),
      },
      {
        id: 'spend-limit',
        label: t('Configuré un spend limit en mi project (mínimo USD 20 por mes).'),
        appliesWhen: [accountIn(['C-paid'])],
      },
    ],
  },
};

export const n0boss: BossMission = {
  id: 'n0-boss',
  kind: 'boss',
  title: t('El Gólem de la Factura Sin Fondo'),
  summary: t('Auditoría integral de la cuenta: demostrá que tus murallas están cerradas.'),
  xp: 500,
  prerequisites: ['n0-m04', 'n0-m08', 'n0-m10', 'n0-m11'],
  skills: ['iam', 'cli', 'budgets', 'cloudwatch-billing'],
  estimatedMinutes: 20,
  badges: ['guardian-murallas'],
  content: mdx('n0', 'n0-boss'),
  variants: [
    {
      id: 'new-experience',
      when: [accountIn(NEW_EXPERIENCE)],
      support: 'partial',
      notes: t(
        'Hereda las variantes de `n0-m07`, `n0-m08` y `n0-m10`: sin checks de root ni de alarma de facturación. ' +
          TO_VALIDATE_C,
      ),
    },
  ],
  creature: {
    name: t('Gólem de la Factura Sin Fondo'),
    description: t(
      'Un gólem hecho de facturas impagas que crece con cada recurso olvidado y cada llave suelta. Solo se lo derrota con las murallas cerradas.',
    ),
  },
  challenge: {
    type: 'practice',
    practice: {
      mode: 'cli',
      consoleAllowed: false,
      costRisk: 'none',
      costNotes: {
        services: ['IAM', 'AWS STS', 'AWS Budgets', 'Amazon CloudWatch', 'Amazon SNS'],
        notes: t(
          'El jefe no crea nada: solo ejecuta lecturas con el perfil `aws-quest` sobre lo que configuraste en el nivel.',
        ),
      },
      verifierId: 'n0-boss',
    },
  },
};
