import type { I18nText, VerifierSpec } from '@reino/course-sdk';

const t = (es: string): I18nText => ({ es });

/** Declarative verifier specs of the fixture course. There is no executable runtime: it is data. */
export const fixtureVerifierSpecs: VerifierSpec[] = [
  {
    id: 'p0-m04-verify',
    purpose: 'verify',
    readOnly: true,
    requiredPermissions: [],
    checks: [
      {
        id: 'hogaza-existe',
        source: 'local',
        severity: 'required',
        title: t('Hay una hogaza en la bandeja'),
        description: t('Lee el registro del horno; no toca el pan.'),
      },
      {
        id: 'temperatura',
        source: 'local',
        severity: 'required',
        title: t('El horno llegó a 220 grados'),
        description: t('Con horno de leña es opcional: no tiene termómetro.'),
        optionalWhen: [{ setting: 'oven-kind', in: ['wood'] }],
      },
      {
        id: 'valvula',
        source: 'local',
        severity: 'required',
        title: t('La válvula de gas está cerrada'),
        appliesWhen: [{ setting: 'oven-kind', in: ['gas'] }],
      },
      {
        id: 'cartel',
        source: 'network',
        severity: 'optional',
        title: t('El cartel del puesto se ve desde la calle'),
        request: {
          method: 'GET',
          target: t('La página pública del puesto'),
          expect: { status: [200] },
        },
      },
    ],
  },
  {
    id: 'p0-m04-teardown',
    purpose: 'teardown',
    readOnly: true,
    requiredPermissions: [],
    checks: [
      { id: 'horno-apagado', source: 'local', severity: 'required', title: t('El horno está apagado') },
      { id: 'mesa-limpia', source: 'local', severity: 'required', title: t('La mesa está limpia') },
    ],
  },
  {
    id: 'p0-boss-verify',
    purpose: 'verify',
    readOnly: true,
    requiredPermissions: [],
    checks: [
      {
        id: 'hornada-completa',
        source: 'local',
        severity: 'required',
        title: t('Salieron doce hogazas'),
      },
      {
        id: 'golem-vencido',
        source: 'local',
        severity: 'required',
        title: t('No queda masa sin hornear'),
      },
    ],
  },
  {
    id: 'p0-boss-teardown',
    purpose: 'teardown',
    readOnly: true,
    requiredPermissions: [],
    checks: [
      {
        id: 'horno-grande-apagado',
        source: 'local',
        severity: 'required',
        title: t('El horno grande está apagado'),
      },
    ],
  },
  {
    id: 'p1-m02-verify',
    purpose: 'verify',
    readOnly: true,
    requiredPermissions: [],
    checks: [
      {
        id: 'inventario',
        source: 'local',
        severity: 'required',
        title: t('El inventario del puesto está anotado'),
      },
    ],
  },
];
