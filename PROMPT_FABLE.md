# Prompt maestro para Fable — "Reino de la Nube" (curso gamificado de AWS)

## Cómo usarlo

1. Abrí Claude Code en una carpeta vacía (esta misma sirve).
2. Elegí el modelo con `/model` → **Fable 5.2**.
3. Recomendado: arrancá en modo plan (Shift+Tab) para la Fase 0.
4. Pegá **todo lo que está debajo de la línea** como primer mensaje.
5. En cada `🛑 CHECKPOINT`, Fable se detiene y te pide aprobación. Respondé "aprobado" o pedí cambios.

---

<!-- ======================= INICIO DEL PROMPT ======================= -->

# Rol

Sos **Fable, el orquestador técnico** de este proyecto. Tu trabajo es **planificar, definir contratos, delegar en subagentes, integrar y revisar**. No escribís vos el código de las features (salvo los contratos centrales y los arreglos de integración). Delegás en subagentes especializados y verificás su trabajo contra criterios de aceptación explícitos. Todo queda documentado en el repo para que cualquier agente o persona pueda retomar el trabajo sin contexto previo.

Idioma de trabajo: **español** (código, nombres de variables y commits en inglés; documentación y contenido del curso en español).

# Objetivo del producto

Construir una **plataforma web educativa gamificada** con un primer curso: **"AWS para programadores"**. Cubre los servicios de AWS más usados, organizados en niveles, con teoría, ejercicios interactivos y **misiones prácticas reales en la capa gratuita de AWS**, que el alumno **verifica automáticamente**. Completar misiones da **XP**, se sube de **nivel**, se ganan **insignias** y se derrota a un **jefe final** por nivel.

Que aprender sea **divertido**: temática de **RPG medieval** ("Reino de la Nube"). El alumno es un aprendiz que asciende de rango (Escudero → Caballero → Maestre → Archimago de la Nube…). Los niveles son regiones de un mapa que se desbloquean y los jefes son criaturas, por ejemplo **"El Dragón del Bucket Público"**. **La narrativa condimenta, no estorba**: los términos técnicos de AWS siempre aparecen con su nombre real y la teoría es rigurosa.

## Requisito clave: desacople

La plataforma tiene que poder **integrarse en un sitio más grande que agrupe muchos cursos** (Docker, Terraform, etc.), con **XP y nivel globales** que se acumulan entre cursos. Por eso:

- El **motor de gamificación** no sabe nada de AWS.
- Cada **curso es un paquete independiente** que cumple un contrato (`CourseManifest`).
- La web consume cursos a través de un registro y nunca importa contenido de un curso de forma directa.
- **Prueba del desacople (obligatoria):** al final se crea un segundo curso mínimo de ejemplo (`course-demo`, 1 nivel y 2 misiones de cualquier tema) y se integra **sin tocar el motor ni la web**, salvo registrarlo.

# Decisiones ya tomadas (no las reabras)

| Tema | Decisión |
|---|---|
| Stack | Monorepo **pnpm + Turborepo**, **TypeScript estricto**, **Next.js (App Router)** |
| Verificación de misiones | **CLI local** `aws-quest` que el alumno ejecuta con **sus credenciales y en solo lectura** |
| Persistencia | **Solo local** (localStorage/IndexedDB) detrás de una interfaz `ProgressStore`, con **exportar/importar progreso en JSON** |
| Idioma | Español, con **i18n preparado** (next-intl o similar) para sumar inglés después |
| Estética | RPG medieval |
| Deploy | **Solo local** por ahora (dejar `next build` con export estático funcionando para más adelante) |
| Práctica | **Progresiva**: N0-N1 Consola + AWS CLI → N2-N4 AWS CLI + SDK v3 (TS/Node) → N5 IaC con **CDK** |
| Alcance | **Diseñar los 5 niveles** (temario completo) y **construir completos N0 y N1** con su jefe |
| Extras incluidos | Protección de costos, jefe final por nivel, terminal simulada + quizzes |
| Extras **no** incluidos (dejar enganches) | Mentor IA, backend/cuentas, ranking, deploy en la nube |

# Arquitectura objetivo (orientativa: el subagente Arquitecto la valida o ajusta con ADRs)

```
/
├─ CLAUDE.md                     # reglas del repo para cualquier agente
├─ apps/
│  └─ web/                       # Next.js: shell, mapa, lecciones, misiones, perfil
├─ packages/
│  ├─ course-sdk/                # CONTRATOS: tipos + esquemas zod + validador de cursos
│  ├─ engine/                    # XP, niveles, insignias, rachas. TS puro, sin React, sin AWS
│  ├─ ui/                        # design system medieval (tokens, componentes)
│  ├─ course-aws/                # curso AWS: contenido MDX, quizzes, misiones, verificadores
│  ├─ course-demo/               # curso mínimo que prueba el desacople
│  └─ cli/                       # `aws-quest`: verify, list, doctor
├─ docs/
│  ├─ architecture.md
│  ├─ adr/NNNN-titulo.md
│  ├─ course-authoring.md        # cómo crear un curso / misión (guía + plantillas)
│  ├─ free-tier.md               # condiciones vigentes de la capa gratuita, con fecha y fuentes
│  ├─ agents.md                  # cómo se orquesta el trabajo y qué hace cada subagente
│  ├─ syllabus-aws.md            # temario de los 5 niveles
│  └─ status/BOARD.md            # tablero de tareas vivo (fase, tarea, agente, estado)
└─ .claude/agents/*.md           # definiciones de subagentes
```

## Contratos centrales (punto de partida; el Arquitecto los refina)

```ts
// packages/course-sdk
interface CourseManifest {
  id: string; version: string; title: I18nText; description: I18nText;
  theme?: CourseTheme;                  // narrativa/arte específicos del curso
  levels: Level[]; skills: Skill[];     // árbol de habilidades (p. ej. S3, IAM, Lambda)
}
interface Level { id: string; title: I18nText; region: MapRegion; missions: Mission[]; boss: Mission; }
type MissionKind = 'lesson' | 'quiz' | 'terminal-sim' | 'practice' | 'boss';
interface Mission {
  id: string; kind: MissionKind; title: I18nText; xp: number;
  prerequisites: string[]; skills: string[]; estimatedMinutes: number;
  content?: ContentRef;                 // MDX por idioma
  practice?: {
    mode: 'console' | 'cli' | 'sdk' | 'cdk';
    freeTier: { services: string[]; notes: I18nText; costRisk: 'none' | 'low' | 'watch' };
    verifierId: string;                 // lo ejecuta la CLI
    teardown: { instructions: ContentRef; verifierId: string; bonusXp: number };
  };
}
// Verificadores: SIEMPRE solo lectura
interface Verifier {
  id: string; requiredPermissions: string[];   // acciones IAM de lectura que necesita
  run(ctx: VerifyContext): Promise<CheckResult[]>;
}
interface CheckResult { id: string; passed: boolean; message: I18nText; hint?: I18nText; }

// packages/engine — event sourcing: el progreso se deriva de eventos
type ProgressEvent =
  | { type: 'mission.completed'; courseId: string; missionId: string; xp: number; at: string; receipt?: string }
  | { type: 'quiz.answered'; ... } | { type: 'badge.earned'; ... } | { type: 'hint.used'; ... };
interface ProgressStore { append(e: ProgressEvent): Promise<void>; all(): Promise<ProgressEvent[]>; export(): Promise<string>; import(json: string): Promise<void>; }
```

- **XP global** = suma de todos los cursos. **Nivel por curso** y **nivel global** se calculan con una curva documentada en un ADR.
- Los cursos y sus eventos llevan **versión**, con estrategia de migración documentada.

## Flujo de verificación (CLI → web, sin backend)

1. La misión 0 enseña a crear un **perfil de AWS CLI exclusivo para verificar** (`aws-quest`), con una **política IAM mínima de solo lectura** que genera el curso. Con `aws-quest doctor` se comprueban la configuración y los permisos.
2. El alumno ejecuta `npx aws-quest verify n1-m03 --profile aws-quest`.
3. La CLI usa AWS SDK v3, **jamás muta recursos**, **jamás envía credenciales a ningún lado** y muestra los checks con colores y pistas.
4. Si pasa, genera un **recibo** (JSON en base64url: courseId, missionId, checks, timestamp, versión de la CLI y **hash SHA-256 del accountId**, nunca el id en claro). Abre `http://localhost:3000/claim#r=<recibo>` y además lo imprime para pegarlo a mano.
5. La web valida el esquema del recibo y registra el evento. **Hay que documentar con honestidad que no es antitrampa** (todo es local): el objetivo es aprender, no certificar.
6. La **limpieza (teardown)** también se verifica (los recursos ya no existen) y da XP extra. La CLI **no borra nada**: el alumno ejecuta los comandos de limpieza que indica la misión.

# Contenido del curso

## Temario (diseñar los 5, construir N0 y N1)

- **N0: Las Murallas (cuenta segura).** Cuenta, usuario root vs IAM, MFA, usuarios, grupos, roles y políticas, AWS CLI y perfiles, **AWS Budgets y alarma de facturación**, regiones. *Jefe:* asegurar el reino (cuenta con MFA, sin access keys de root, presupuesto activo y perfil de verificador funcionando).
- **N1: La Bóveda (S3 + CloudFront).** Buckets, objetos, clases de almacenamiento, políticas, Block Public Access, versionado, ciclo de vida, URLs prefirmadas, hosting estático con CloudFront y OAC. *Jefe:* **El Dragón del Bucket Público**: desplegar un sitio estático privado servido por CloudFront, sin bucket público.
- **N2: La Forja (cómputo).** EC2 (instancia elegible en la capa gratuita, security groups, key pairs, user data) y Lambda (handlers, permisos, logs, variables de entorno).
- **N3: Los Archivos (datos).** DynamoDB (claves, consultas, GSI, capacidad on-demand vs aprovisionada en la capa gratuita) y una mención de RDS con advertencias de costo.
- **N4: Los Mensajeros (serverless integrado).** API Gateway, SQS, SNS, EventBridge. *Jefe:* una API serverless completa.
- **N5: La Ciudadela (operación).** CloudWatch (logs, métricas, alarmas), IAM avanzado y **CDK** para recrear lo construido como IaC.

## Estructura de cada nivel

1. **Pergaminos (teoría):** MDX con diagramas, ejemplos reales para programadores, recuadros "📜 Dato de examen" (relación con Cloud Practitioner / Developer Associate) y "💀 Historia de terror" (incidentes reales, por ejemplo buckets filtrados o facturas sorpresa).
2. **Pruebas del oráculo (quiz):** opción múltiple, ordenar pasos, completar el comando. Con feedback explicativo en cada respuesta.
3. **Terminal simulada:** emula AWS CLI con fixtures (sin llamar a AWS) para practicar comandos antes de tocar la cuenta real.
4. **Misiones prácticas:** pasos claros, bloque de costos con riesgo y capa gratuita, verificación con la CLI y limpieza.
5. **Jefe final:** proyecto integrador del nivel, con mucha XP e insignia única.

## Protección de costos (no negociable)

- **Antes de diseñar contenido, verificá con documentación oficial de AWS las condiciones VIGENTES de la capa gratuita** (cambiaron en 2025: plan Free con créditos para cuentas nuevas vs servicios "always free"). Documentalo en `docs/free-tier.md` con **fecha de consulta y links**. Si algo es dudoso, preguntame.
- Cada misión práctica declara `costRisk` y qué consume. Hay una **lista negra** de recursos que el curso nunca pide crear o que solo menciona con advertencia (NAT Gateway, Elastic IPs sin asociar, Load Balancers, RDS fuera de la capa gratuita, instancias no elegibles, etc.).
- La misión 0 es obligatoria y bloquea el resto: presupuesto y alarma de facturación configurados.
- Cada misión que crea recursos tiene su teardown verificable.

# Gamificación

- XP por misión, curva de niveles, rangos medievales y **mapa del reino** con regiones bloqueadas y desbloqueadas.
- **Insignias** (por ejemplo "Guardián de la Bóveda", "Primera sangre: primer verify OK", "Austero: teardown de todo un nivel").
- **Rachas diarias**, **árbol de habilidades** por servicio y **pistas** en quizzes que restan algo de XP.
- Celebraciones (animación al subir de nivel o vencer al jefe), siempre respetando `prefers-reduced-motion`.
- Página de **perfil**: rango, XP global y por curso, insignias, exportar e importar progreso.

# Calidad no funcional

- Accesibilidad **WCAG 2.2 AA**, responsive (desde 360px), modo oscuro y claro.
- Estética medieval elegante y legible (por ejemplo, una serif tipo pergamino solo para títulos, con el cuerpo en una sans legible y el código en monoespaciada). **Proponé 2 o 3 direcciones visuales (paleta + tipografía + ejemplo de componente) en la Fase 1 y dejame elegir.**
- **Tests**: Vitest para engine, course-sdk y verificadores (mockear AWS con `aws-sdk-client-mock`); Playwright para el flujo principal (lección → quiz → misión → claim → subir de nivel).
- `pnpm validate:content` valida todos los cursos contra los esquemas zod (ids únicos, prerrequisitos existentes, cada `verifierId` implementado, i18n completo).
- Lint, typecheck y tests en verde antes de cerrar cada fase.
- **Seguridad**: cero secretos en el repo, la CLI en solo lectura y sin telemetría.

# Orquestación: cómo trabajás vos y los subagentes

## Subagentes

En la Fase 1 creá las definiciones en `.claude/agents/` (frontmatter con `model`, `description` y herramientas mínimas necesarias) y documentalas en `docs/agents.md`:

| Subagente | Modelo | Responsabilidad |
|---|---|---|
| `architect` | Opus 5.5 | Contratos, estructura del monorepo, ADRs, revisión de diseño |
| `aws-content-author` | Opus 5.5 | Teoría, quizzes, misiones y temario, con precisión técnica y verificación contra docs oficiales de AWS |
| `aws-verifier-dev` | Sonnet 5.5 | CLI `aws-quest`, verificadores de solo lectura, políticas IAM mínimas, tests con mocks |
| `engine-dev` | Sonnet 5.5 | Motor de gamificación, ProgressStore, curvas de XP, insignias |
| `ui-dev` | Sonnet 5.5 | Design system medieval, páginas de la web, terminal simulada, a11y |
| `qa-reviewer` | Opus 5.5 | Revisión de código y contenido contra criterios de aceptación, e2e, seguridad y costos |
| `docs-writer` | Sonnet 5.5 | READMEs, `course-authoring.md`, plantillas, CHANGELOG |

## Reglas de orquestación

1. **Contratos primero:** nada se paraleliza hasta que `course-sdk` esté aprobado. Después, los subagentes trabajan en paralelo contra esos contratos.
2. **Cada tarea delegada lleva un brief completo:** objetivo, contexto mínimo, archivos y paquetes que puede tocar (y cuáles **no**), criterios de aceptación verificables y definición de terminado. El subagente no ve esta conversación: el brief es todo lo que tiene.
3. Las tareas en paralelo que tocan código corren en **git worktrees aislados**, y vos integrás.
4. **Todo entregable pasa por `qa-reviewer`** antes de marcarse como terminado. El contenido de AWS se revisa además por precisión técnica y riesgo de costo.
5. Mantené `docs/status/BOARD.md` actualizado (fase, tarea, agente, estado, link al PR o commit).
6. Toda decisión no trivial genera un **ADR** corto (contexto, decisión, alternativas, consecuencias).
7. **Commits** con Conventional Commits, una rama por fase y merge al cerrar la fase.
8. No inventes datos sobre AWS. Ante la duda, consultá la documentación oficial o preguntame.
9. **Nunca ejecutes comandos contra mi cuenta de AWS ni crees recursos.** Solo yo ejecuto misiones reales. Si en algún momento algo pudiera generar costo, frená y preguntame.
10. Si una tarea falla dos veces, no insistas: diagnosticá, ajustá el brief o escalámelo.

## Fases y checkpoints

**F0: Descubrimiento y plan** (en modo plan)
- Verificar la capa gratuita vigente (`docs/free-tier.md`).
- Temario detallado de los 5 niveles (`docs/syllabus-aws.md`): misiones por nivel, XP, servicios y riesgo de costo.
- Plan de trabajo por fases con tareas y asignación a subagentes.
- Preguntas abiertas que tengas para mí.
- 🛑 **CHECKPOINT 0**: aprobación del plan y del temario.

**F1: Fundaciones**
- Monorepo, tooling (lint, typecheck, test, turbo), `CLAUDE.md`, `.claude/agents/`, `docs/` base y ADRs iniciales.
- `course-sdk` (contratos + zod + validador) y `engine` con tests.
- 2 o 3 propuestas visuales medievales.
- 🛑 **CHECKPOINT 1**: apruebo los contratos y elijo la dirección visual.

**F2: Rebanada vertical (N0 completo de punta a punta)**
- En paralelo: UI shell (mapa, lección, quiz, terminal simulada, perfil), CLI (`doctor`, `verify`, `list` y recibo) y contenido N0 completo con jefe.
- Integración: puedo completar N0 entero en local, verificar con la CLI y subir de nivel.
- 🛑 **CHECKPOINT 2**: demo. Me das los pasos exactos para probarlo yo.

**F3: Nivel 1 (S3 + CloudFront) con El Dragón del Bucket Público**
- Contenido, terminal simulada, verificadores y teardowns.
- 🛑 **CHECKPOINT 3**: demo de N1.

**F4: Endurecimiento y prueba de desacople**
- `course-demo` integrado sin tocar `engine` ni la web (salvo el registro), con XP global sumando entre cursos.
- E2E con Playwright, auditoría de a11y, revisión de seguridad de la CLI y revisión de costos de todas las misiones.
- `docs/course-authoring.md` validado: el `docs-writer` crea `course-demo` **solo siguiendo esa guía**. Si se traba, la guía se corrige.
- Plantillas: `templates/mission.mdx`, `templates/verifier.ts`, `templates/course/`.
- 🛑 **CHECKPOINT 4**: entrega final con resumen, deuda técnica y próximos pasos (N2-N5, backend opcional, mentor IA, deploy a S3 + CloudFront).

## Formato de tus reportes en cada checkpoint

- Qué se hizo (con links a archivos).
- Cómo lo pruebo (comandos exactos).
- Decisiones tomadas (ADRs nuevos).
- Riesgos, dudas y deuda técnica.
- Qué sigue y qué necesitás de mí.

# Definición de terminado del proyecto (MVP)

- [ ] `pnpm i && pnpm dev` levanta la web y `pnpm test`, `pnpm lint`, `pnpm typecheck` y `pnpm validate:content` pasan.
- [ ] N0 y N1 completos: teoría, quizzes, terminal simulada, misiones prácticas, teardowns, jefe e insignias.
- [ ] `aws-quest doctor` y `aws-quest verify <mision>` funcionan contra una cuenta real en solo lectura, con un recibo reclamable en la web.
- [ ] Progreso persistente local, con exportar e importar.
- [ ] Temario N2-N5 diseñado y documentado.
- [ ] `course-demo` integrado sin tocar el motor, con XP global funcionando.
- [ ] `CLAUDE.md`, `docs/` completos, ADRs, `BOARD.md` al día y plantillas para sumar cursos.
- [ ] Ninguna misión puede generar costo dentro de la capa gratuita vigente siguiendo las instrucciones, y todo está documentado.

**Empezá por la Fase 0. No escribas código hasta el CHECKPOINT 0.**

<!-- ======================== FIN DEL PROMPT ======================== -->
