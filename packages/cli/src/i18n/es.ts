/**
 * Spanish messages of the CLI (the default and, for now, only language). To add a language,
 * create a sibling file that implements `Messages` and register it in ./index.ts.
 */
export const es = {
  // --- Generic ------------------------------------------------------------------------------
  yes: 'sí',
  no: 'no',
  none: '(ninguno)',

  // --- Usage errors ---------------------------------------------------------------------------
  unknownCommand: (command: string) => `Comando desconocido: "${command}".`,
  unknownCommandHint: 'Comandos disponibles: list, doctor, verify. Ayuda: aws-quest --help',
  unknownOption: (option: string) => `Opción desconocida: ${option}.`,
  optionNeedsValue: (option: string) => `La opción ${option} necesita un valor.`,
  optionNotForCommand: (option: string, command: string) =>
    `La opción --${option} no se usa con "aws-quest ${command}".`,
  invalidArguments: (detail: string) => `Argumentos inválidos: ${detail}`,
  seeCommandHelp: (command: string) => `Ayuda: aws-quest ${command} --help`,
  missingMissionId: 'Falta el id de la misión.',
  missingMissionIdHint: 'Uso: aws-quest verify <missionId>. Las misiones están en: aws-quest list',
  tooManyArguments: (extra: string) => `Sobran argumentos: ${extra}.`,
  invalidWebUrl: (value: string) =>
    `--web-url debe ser una URL http:// o https:// (recibí "${value}").`,

  // --- Course resolution ----------------------------------------------------------------------
  noCourses: 'No hay ningún curso registrado en esta CLI.',
  noCoursesHint:
    'Los cursos se registran en packages/cli/src/courses/registry.ts (ver el README de la CLI).',
  courseRequired: (ids: string) =>
    `Hay varios cursos registrados (${ids}): elegí uno con --course.`,
  unknownCourse: (id: string, ids: string) =>
    `El curso "${id}" no está registrado (cursos disponibles: ${ids}).`,

  // --- Mission resolution ---------------------------------------------------------------------
  unknownMission: (id: string, course: string) =>
    `La misión "${id}" no existe en el curso "${course}".`,
  unknownMissionHint: 'Mirá las misiones verificables con: aws-quest list',
  missionNotVerifiable: (id: string) =>
    `La misión "${id}" no tiene práctica verificable: se completa en la web.`,
  missionNotVerifiableHint:
    'Solo las misiones prácticas se verifican con aws-quest (aws-quest list).',
  missionWithoutTeardown: (id: string) =>
    `La misión "${id}" no tiene limpieza verificable: no uses --teardown.`,
  missionWithoutTeardownHint: (command: string) => `Para verificar la misión: ${command}`,

  // --- Settings -------------------------------------------------------------------------------
  invalidSettings: 'Los ajustes pasados con --setting no son válidos:',
  invalidSettingsHint: 'Formato: --setting clave=valor (una bandera por ajuste).',
  missingSettings: (keys: string) =>
    `Esta misión necesita ajustes que no pasaste y que no tienen valor por defecto: ${keys}.`,
  missingSettingsHint:
    'Copiá el comando completo que muestra la web en la misión, o agregá las banderas de arriba.',
  settingNotPair: (value: string) => `"${value}" no tiene la forma clave=valor.`,
  settingUnknown: (key: string, known: string) =>
    `El ajuste "${key}" no existe en este curso (ajustes: ${known}).`,
  settingRepeated: (key: string) => `Pasaste el ajuste "${key}" más de una vez.`,
  settingNotOption: (value: string, key: string, options: string) =>
    `"${value}" no es un valor válido de "${key}" (valores posibles: ${options}).`,
  settingBadText: (value: string, key: string) =>
    `"${value}" no tiene el formato que espera el ajuste "${key}".`,
  settingOptions: (options: string) => `valores posibles: ${options}`,
  settingPattern: (pattern: string) => `formato: ${pattern}`,

  // --- Course and verifier problems -----------------------------------------------------------
  courseBroken: (detail: string) => `El curso está mal armado: ${detail}`,
  courseBrokenHint:
    'Es un problema del curso, no tuyo. Corré "aws-quest doctor" y reportalo a quien mantiene el curso.',
  verifierMissingSpec: (id: string) => `no hay spec para el verificador "${id}".`,
  verifierMissingRuntime: (id: string) => `el runtime no implementa el verificador "${id}".`,
  verifierWrongPurpose: (id: string, expected: string, actual: string) =>
    `el verificador "${id}" tiene propósito "${actual}" y se esperaba "${expected}".`,
  refusedVerifier: (id: string) =>
    `Me niego a ejecutar el verificador "${id}": no puedo comprobar que sea de solo lectura.`,
  refusedVerifierHint:
    'aws-quest solo ejecuta verificadores de solo lectura. Es un problema del curso: reportalo.',
  safetyNotReadOnly: 'no declara readOnly: true.',
  safetyPermission: (permission: string) =>
    `el permiso "${permission}" no es de solo lectura según el curso.`,
  safetyPredicateMissing:
    'declara permisos, pero el curso no exporta isReadOnlyPermission para comprobarlos.',
  safetyInvalidSpec: (detail: string) => `su spec no es válida (${detail}).`,
  safetySpecMismatch: (detail: string) => `el ejecutable no coincide con su spec (${detail}).`,

  // --- Services / credentials -----------------------------------------------------------------
  servicesFailed: (detail: string) =>
    `No pude preparar el acceso de solo lectura del curso: ${detail}`,
  servicesFailedHint:
    'Revisá el perfil (--profile) y la región (--region), y corré "aws-quest doctor" para más detalle.',
  servicesTimedOut: (seconds: number) =>
    `El curso tardó más de ${seconds} s en preparar el acceso de solo lectura.`,
  internalError: (detail: string) => `Error inesperado de aws-quest: ${detail}`,
  internalErrorHint: 'Volvé a intentar; si se repite, reportalo con la salida de aws-quest doctor.',

  // --- Check statuses -------------------------------------------------------------------------
  statusPassed: 'APROBADO',
  statusFailed: 'FALLADO',
  statusSkipped: 'OMITIDO',
  severityRequired: 'obligatorio',
  severityOptional: 'opcional',
  severityInformational: 'informativo',
  skipReasonNotApplicable: 'no aplica a tus ajustes',
  skipReasonNetworkDisabled: 'checks de red desactivados con --no-network',
  skipReasonAccessDenied: 'acceso denegado',
  skipReasonUnavailable: 'dato no disponible todavía',
  skipReasonPreconditionFailed: 'no pasó un check previo',
  skipReasonMissing: 'sin motivo',
  hintLabel: 'Pista',

  // --- Messages for checks the CLI decides ----------------------------------------------------
  checkNotApplicable: 'Este check no aplica a tus ajustes.',
  checkNetworkDisabled: 'Omitido porque pasaste --no-network.',
  checkNetworkDisabledHint:
    'Los checks de red obligatorios bloquean la misión: verificá de nuevo sin --no-network para aprobarla.',
  checkAccessDenied: 'La plataforma denegó una lectura que este check necesita.',
  checkAccessDeniedHint: (permissions: readonly string[]) =>
    permissions.length === 1
      ? `Al perfil verificador le falta el permiso de lectura ${permissions.join('')}. Agregalo a su política y verificá de nuevo.`
      : `Al perfil verificador le falta alguno de estos permisos de lectura: ${permissions.join(', ')}. Revisá su política y verificá de nuevo.`,
  checkAccessDeniedHintUnknown:
    'Al perfil verificador le falta algún permiso de lectura. Revisá su política y verificá de nuevo.',
  checkVerifierError: (detail: string) => `El verificador falló con un error inesperado: ${detail}`,
  checkVerifierErrorHint:
    'Puede ser un problema transitorio (reintentá) o del curso. Si se repite, corré aws-quest doctor.',
  checkTimedOut: (seconds: number) => `El verificador no terminó en ${seconds} s.`,
  checkTimedOutHint:
    'Puede ser la red o un servicio lento (o un límite de peticiones). Esperá un momento y reintentá.',
  checkNotReported: 'El verificador no informó el resultado de este check.',
  checkNotReportedHint: 'Es un problema del curso: reportalo.',
  checkInvalidResult: (detail: string) =>
    `El verificador devolvió un resultado inválido: ${detail}`,

  // --- Network checks -------------------------------------------------------------------------
  networkNoUrl: 'El verificador no indicó la URL del check de red (details.url).',
  networkNoUrlHint: 'Es un problema del curso: reportalo.',
  networkBadUrl: (url: string) => `La URL del check de red no es http:// ni https://: ${url}`,
  networkPassed: (url: string, status: number) =>
    `GET ${url} respondió ${status}, como se esperaba.`,
  networkFailed: (url: string, problems: string) => `GET ${url}: ${problems}.`,
  networkFailedHint:
    'Revisá que el recurso esté publicado y accesible sin credenciales. Los cambios pueden tardar unos minutos en propagarse.',
  networkStatus: (status: number, expected: string) =>
    `respondió ${status} y se esperaba ${expected}`,
  networkHeaderMissing: (name: string) => `falta el encabezado ${name}`,
  networkHeaderValue: (name: string, text: string) => `el encabezado ${name} no contiene "${text}"`,
  networkBody: (text: string) => `el cuerpo no contiene "${text}"`,
  networkTimeout: (url: string, seconds: number) => `GET ${url} no respondió en ${seconds} s.`,
  networkConnection: (url: string, detail: string) => `No pude conectar con ${url} (${detail}).`,
  networkConnectionHint:
    'Revisá tu conexión y que la URL exista. Si estás sin red, podés diagnosticar con --no-network (no aprueba la misión).',
  networkDisabledForVerifier: 'Los checks de red están desactivados para este verificador.',

  // --- verify output --------------------------------------------------------------------------
  verifyTitle: (mission: string, id: string) => `Verificación de «${mission}» (${id})`,
  teardownTitle: (mission: string, id: string) =>
    `Verificación de limpieza de «${mission}» (${id})`,
  courseLine: (title: string, id: string, version: string) => `Curso: ${title} (${id} ${version})`,
  settingsLine: (settings: string) => `Ajustes: ${settings}`,
  summary: (passed: number, failed: number, skipped: number) =>
    `Resumen: ${passed} aprobado(s), ${failed} fallado(s), ${skipped} omitido(s).`,
  resultPassed: 'Resultado: MISIÓN APROBADA',
  resultTeardownPassed: 'Resultado: LIMPIEZA VERIFICADA',
  resultFailed: 'Resultado: NO APROBADA',
  blockingChecks: (ids: string) => `Bloquean la aprobación: ${ids}`,
  nothingPassed: 'Ningún check aprobó.',
  noReceipt: 'No se generó recibo. Corregí lo que falta y volvé a verificar.',
  receiptLabel: 'Recibo (también podés pegarlo a mano en la página de reclamo):',
  claimUrlLabel: 'Reclamalo en la web:',
  browserOpened: 'Abrí el navegador en la página de reclamo.',
  browserSkippedNoOpen: 'No abrí el navegador (--no-open): copiá la URL.',
  browserSkippedNoGui: 'No detecté un entorno gráfico: copiá la URL en tu navegador.',
  browserFailed: 'No pude abrir el navegador: copiá la URL en tu navegador.',
  subjectFailed: (detail: string) =>
    `No pude identificar el sujeto verificado (${detail}); el recibo va sin subjectHash.`,
  receiptSelfCheckFailed: (detail: string) =>
    `El recibo generado no concilia con el curso: ${detail}`,

  // --- list output ----------------------------------------------------------------------------
  listTitle: (title: string, id: string, version: string) =>
    `Misiones verificables de ${title} (${id} ${version})`,
  listNoMissions: '(este nivel no tiene misiones verificables)',
  listTeardown: 'con limpieza',
  listNoTeardown: 'sin limpieza',
  listFooter: 'Verificá una misión con: aws-quest verify <missionId>',

  // --- doctor output --------------------------------------------------------------------------
  doctorTitle: 'Diagnóstico de aws-quest',
  doctorOk: 'OK',
  doctorWarn: 'AVISO',
  doctorError: 'ERROR',
  doctorInfo: 'INFO',
  doctorNode: (version: string) => `Node ${version}`,
  doctorNodeOld: (version: string, min: number) =>
    `Node ${version} es muy viejo: aws-quest necesita Node ${min} o más nuevo.`,
  doctorNodeOldHint: 'Instalá una versión LTS de Node desde https://nodejs.org/',
  doctorCourse: (title: string, id: string, version: string) =>
    `Curso cargado: ${title} (${id} ${version})`,
  doctorCourseInvalid: (detail: string) => `El curso no pasa la validación: ${detail}`,
  doctorSettingsOk: (settings: string) => `Ajustes efectivos: ${settings}`,
  doctorSettingsMissing: (keys: string) => `Ajustes sin valor (algunas misiones los usan): ${keys}`,
  doctorSettingsMissingHint:
    'Pasalos con --setting clave=valor; la web muestra el comando completo.',
  doctorServicesOk: 'El curso preparó el acceso de solo lectura.',
  doctorServicesSkipped: 'No probé el acceso de solo lectura porque los ajustes no son válidos.',
  doctorSubject: (masked: string, hash: string) =>
    `Sujeto verificado: ${masked} (huella sha256 ${hash}…)`,
  doctorNoSubject:
    'El curso no identifica un sujeto verificado (sus recibos no llevan subjectHash).',
  doctorSubjectSkipped: 'No comprobé el sujeto verificado porque falló el paso anterior.',
  doctorSubjectFailed: (detail: string) => `No pude identificar el sujeto verificado: ${detail}`,
  doctorVerifierOk: (id: string, permissions: number) =>
    `Verificador ${id}: solo lectura (${permissions} permiso(s) declarado(s)).`,
  doctorVerifierBad: (id: string, problems: string) => `Verificador ${id}: ${problems}`,
  doctorSummaryOk: 'Todo en orden.',
  doctorSummaryWarn: (warnings: number) => `Sin errores, con ${warnings} aviso(s).`,
  doctorSummaryError: (errors: number) => `Hay ${errors} problema(s) para resolver.`,

  // --- Help -----------------------------------------------------------------------------------
  helpMain: (version: string) =>
    [
      `aws-quest ${version} — verificá tus misiones prácticas del Reino de la Nube, en solo lectura.`,
      '',
      'Uso:',
      '  aws-quest <comando> [opciones]',
      '',
      'Comandos:',
      '  list      Lista los niveles y las misiones verificables del curso.',
      '  doctor    Diagnostica tu entorno: Node, curso, ajustes, acceso y verificadores.',
      '  verify    Verifica una misión y, si aprueba, genera el recibo para la web.',
      '',
      'Opciones:',
      '  -h, --help       Muestra la ayuda (también por comando: aws-quest verify --help).',
      '  -v, --version    Muestra la versión.',
      '',
      'Códigos de salida:',
      '  0  todo bien (misión aprobada, diagnóstico sin errores)',
      '  1  la verificación no aprobó, o doctor encontró errores',
      '  2  uso incorrecto: argumentos, curso o misión inexistente, ajustes inválidos o faltantes',
      '  3  no se pudo ejecutar: curso mal armado, acceso de solo lectura no disponible, error interno',
      '  4  verificador rechazado: no se puede comprobar que sea de solo lectura',
      '',
      'aws-quest no guarda nada en disco, no envía tus datos a ningún servidor y no tiene telemetría.',
      'Solo hace las lecturas que declara cada verificador y, en los checks de red, un GET anónimo.',
    ].join('\n'),
  helpList: [
    'Uso: aws-quest list [--course <id>] [--json]',
    '',
    'Lista los niveles del curso y sus misiones verificables, con su id, título y si tienen',
    'verificación de limpieza (--teardown).',
    '',
    'Opciones:',
    '  --course <id>   Curso (por defecto, el único registrado).',
    '  --json          Salida JSON estable, sin colores.',
  ].join('\n'),
  helpDoctor: [
    'Uso: aws-quest doctor [--course <id>] [--setting clave=valor …] [--profile <nombre>]',
    '                      [--region <región>] [--json]',
    '',
    'Comprueba la versión de Node, que el curso carga y está bien armado, los ajustes, que el',
    'curso puede preparar su acceso de solo lectura, quién es el sujeto verificado (enmascarado)',
    'y que cada verificador declara solo permisos de lectura.',
    '',
    'Opciones:',
    '  --course <id>            Curso (por defecto, el único registrado).',
    '  --setting clave=valor    Ajuste del alumno; repetible. La web muestra el comando completo.',
    '  --profile <nombre>       Perfil de credenciales que usa el curso (lo interpreta el curso).',
    '  --region <región>        Región que usa el curso (la interpreta el curso).',
    '  --json                   Salida JSON estable, sin colores.',
  ].join('\n'),
  helpVerify: [
    'Uso: aws-quest verify <missionId> [--teardown] [--course <id>] [--setting clave=valor …]',
    '                      [--profile <nombre>] [--region <región>] [--web-url <url>]',
    '                      [--no-open] [--no-network] [--json]',
    '',
    'Ejecuta el verificador de solo lectura de la misión, muestra cada check con su estado y su',
    'pista y, si la misión aprueba, genera el recibo y abre <web-url>/claim#r=<recibo>.',
    '',
    'Opciones:',
    '  --teardown               Verifica la limpieza de la misión en lugar de la misión.',
    '  --course <id>            Curso (por defecto, el único registrado).',
    '  --setting clave=valor    Ajuste del alumno; repetible. La web muestra el comando completo.',
    '  --profile <nombre>       Perfil de credenciales que usa el curso (lo interpreta el curso).',
    '  --region <región>        Región que usa el curso (la interpreta el curso).',
    `  --web-url <url>          URL de la web (por defecto http://localhost:3000).`,
    '  --no-open                No abre el navegador; solo imprime el recibo y la URL.',
    '  --no-network             Omite los checks de red (diagnóstico: un check de red',
    '                           obligatorio omitido no aprueba la misión).',
    '  --json                   Salida JSON estable, sin colores (no abre el navegador).',
  ].join('\n'),
};

export type Messages = typeof es;
