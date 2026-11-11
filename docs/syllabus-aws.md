# Temario: "AWS para programadores" — Reino de la Nube

**Estado:** propuesta para el CHECKPOINT 0 (diseño, sin lecciones ni código).
**Fecha:** 2026-11-10.
**Fuente de verdad de costos:** [`docs/free-tier.md`](free-tier.md) (consulta del 2026-11-10). Cuando este temario cita un dato de costo sin link, viene de ese archivo.
**Datos nuevos verificados para este temario** (no estaban en free-tier.md):

| Dato | Fuente oficial |
|---|---|
| Acciones IAM y nivel de acceso (Read/List/Write) de cada llamada del SDK que usan los verificadores. Se tomaron del JSON oficial de referencia de servicios (campo `Operations[].AuthorizedActions`). | [Service Reference (JSON)](https://servicereference.us-east-1.amazonaws.com/v1/service-list.json), [Service Authorization Reference](https://docs.aws.amazon.com/service-authorization/latest/reference/reference_policies_actions-resources-contextkeys.html) |
| `iam:GetAccountSummary` devuelve `AccountMFAEnabled` (MFA del root) y `AccountAccessKeysPresent` (access keys del root). | [GetAccountSummary](https://docs.aws.amazon.com/IAM/latest/APIReference/API_GetAccountSummary.html) |
| `freetier:GetAccountPlanState` devuelve `accountPlanType` (`FREE` \| `PAID`), `accountPlanStatus` (`NOT_STARTED` \| `ACTIVE` \| `EXPIRED`), créditos restantes y vencimiento. `freetier:ListAccountActivities` lista las actividades que dan créditos, con estado `NOT_STARTED` \| `IN_PROGRESS` \| `COMPLETED` \| `EXPIRING`. | [GetAccountPlanState](https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_freetier_GetAccountPlanState.html), [ListAccountActivities](https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_freetier_ListAccountActivities.html) |
| En AWS Budgets, `CostTypes.IncludeCredit` vale `true` por defecto. Un presupuesto así descuenta los créditos y en una cuenta cubierta por créditos marca casi USD 0: no avisa del consumo. | [CostTypes](https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_budgets_CostTypes.html) |
| `aws login` (AWS CLI ≥ 2.32.0) usa las credenciales de la consola y genera credenciales temporales, sin access keys de larga duración. | [What's New 19/11/2025](https://aws.amazon.com/about-aws/whats-new/2025/11/console-credentials-aws-cli-sdk-authentication), [Guía CLI](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sign-in.html) |
| Valores por defecto de un bucket nuevo: Block Public Access con las 4 opciones activas, Object Ownership en "Bucket owner enforced" (ACL deshabilitadas), cifrado SSE-S3 y versionado deshabilitado. Existe además un *account regional namespace* para nombres de bucket. | [Creating a bucket](https://docs.aws.amazon.com/AmazonS3/latest/userguide/create-bucket-overview.html) |
| Una URL prefirmada dura hasta 7 días si se firma con un usuario IAM (SigV4). Con credenciales temporales, vence junto con ellas. | [Presigned URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html) |
| Con OAC, la política del bucket da acceso al principal `cloudfront.amazonaws.com` con la condición `AWS:SourceArn` igual al ARN de la distribución. OAC no funciona con un bucket configurado como *website endpoint*. | [Restrict access to an S3 origin](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html) |
| Para borrar una distribución de CloudFront primero hay que deshabilitarla. **Una distribución suscrita a un plan de tarifa plana no se puede borrar hasta cancelar el plan y esperar al fin del ciclo de facturación.** | [Delete a distribution](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/HowToDeleteDistribution.html) |
| `aws s3 rm --recursive` no vacía un bucket versionado (solo agrega *delete markers*). El botón **Empty** de la consola borra todas las versiones y los *delete markers*. | [Emptying a bucket](https://docs.aws.amazon.com/AmazonS3/latest/userguide/empty-bucket.html) |
| Desde 2024, S3 no cobra al dueño del bucket los requests que terminan en HTTP 403 si vienen de fuera de su cuenta u Organization. | [What's New 08/2024](https://aws.amazon.com/about-aws/whats-new/2024/08/amazon-s3-no-charges-several-http-error-codes) |

---

## 0. Convenciones de todo el curso

### 0.1 Tipos de cuenta (perfil del alumno)

La misión `n0-m01` le pide al alumno declarar su tipo de cuenta. El dato queda en su perfil del curso y define las variantes de cada misión.

| Código | Situación (ver free-tier.md §1.1) | Riesgo principal |
|---|---|---|
| `A` | Cuenta legada, creada antes del 15/07/2025 | Todo exceso se cobra en la tarjeta. Es el caso de **mayor riesgo económico**. |
| `B-free` | Cuenta nueva con alta clásica, en Free plan | Consumo de créditos y cierre de la cuenta a los 6 meses |
| `B-paid` | Cuenta nueva con alta clásica, en Paid plan | Lo que excede los créditos se cobra |
| `C-free` | Cuenta nueva con la "nueva experiencia" (09/2026), en Free plan | Créditos. Además: región fija, no hay root, usuarios IAM sin consola y grupos y contraseñas IAM bloqueados por SCP |
| `C-paid` | Igual que la anterior, en Paid plan | Lo que excede los créditos se cobra. Se recomienda un *spend limit* (mínimo USD 20/mes) |

### 0.2 Región

- **El contenido no fija la región.** Las lecciones, la terminal simulada y los comandos de las misiones usan `<REGION>`, que sale del perfil del alumno.
- El perfil `aws-quest` de la AWS CLI se crea con esa misma región.
- **Valor por defecto recomendado: `us-east-2` (Ohio).** Es la región que AWS asigna a las cuentas C de América.
- Las cuentas C de Europa/África quedan fijas en `eu-north-1` y las de Asia-Pacífico en `ap-southeast-2`. El curso solo lo advierte.
- **Excepciones que el contenido nombra explícitamente:**
  - La alarma de facturación y su topic SNS van en `us-east-1`.
  - IAM, Budgets, Free Tier API y CloudFront son servicios globales. Sus llamadas van a `us-east-1` y el verificador ya lo resuelve.

### 0.3 Nombres y etiquetas de recursos

- Todo recurso que crea una misión usa el prefijo **`aq-<id-de-misión>-`** (por ejemplo, `aq-n1-m03-<sufijo-aleatorio>`).
- Además lleva la etiqueta **`aws-quest:mission=<id>`**.
- El verificador encuentra los recursos por prefijo, con llamadas `List*`, y confirma con la etiqueta. Así se evita pedirle IDs al alumno.
- Si hace falta un ID que no se puede deducir (por ejemplo, el ID de una distribución de CloudFront), el alumno lo pasa con `--param id=...`.
- La política del verificador limita los recursos a `aq-*` siempre que el servicio lo permite.

### 0.4 Reglas de costo que aplican a todas las misiones

1. **Nada de la lista negra** (free-tier.md §3). Cada nivel tiene una sección "Lo que no se toca".
2. **Retención de logs fija en cada misión que genera logs: 1 día.** El alumno crea el log group antes de la primera invocación y el verificador comprueba `retentionInDays`.
3. **DynamoDB solo en modo aprovisionado**, con clase de tabla Standard, sin auto scaling y con la suma de WCU y de RCU de todas las tablas, incluidos los GSI, en **25 o menos**.
4. **EC2 solo `t3.micro`**, con AMI *free-tier-eligible*, CPU credits en modo `standard`, IPv4 pública declarada como costo y vida máxima de 60 minutos.
5. **S3**: solo Standard, objetos de pocos KB y bucket borrado al final de cada misión. No se usan clases IA ni Glacier en la práctica, porque cobran duración mínima.
6. **CloudFront** con tarifa *pay-as-you-go*. **Prohibido suscribir la distribución a un plan de tarifa plana**: impide borrarla hasta el fin del ciclo de facturación.
7. **RDS**: solo teoría y terminal simulada.
8. **Sin Organizations**: en el Free plan, crear o unirse a una pasa la cuenta al Paid plan.
9. El curso **no ejecuta comandos de escritura por el alumno**. La CLI `aws-quest` solo lee; el alumno corre la creación y la limpieza.

### 0.5 Riesgo de costo (`costRisk`)

| Valor | Significado |
|---|---|
| `none` | Solo usa servicios gratis (IAM, Budgets) o *always free* muy por debajo de su límite. Costo 0 en los cinco tipos de cuenta. |
| `low` | Consume créditos o dinero, pero menos de USD 0,05 por misión siguiendo las instrucciones. En `A` dentro de los 12 meses suele quedar cubierto por la oferta legada. |
| `watch` | Tiene costo por hora mientras el recurso existe (EC2, IPv4). La misión fija una vida máxima y la limpieza es obligatoria. |

### 0.6 Verificadores

- Usan **solo** operaciones `Get*`, `List*`, `Describe*`, `Head*` y `SimulatePrincipalPolicy` del SDK v3.
- Cada check de este documento nombra la operación del SDK y la acción IAM que requiere. Ambas se validaron contra la referencia oficial de servicios.
- **No se usan**, aunque AWS las clasifique como "Read", porque inician procesos o generan artefactos:
  - `iam:GenerateCredentialReport`
  - `iam:GenerateServiceLastAccessedDetails`
  - `cloudformation:DetectStackDrift`
- **No se usa `cloudwatch:GetMetricData`**: queda fuera del millón de requests gratis de la API de CloudWatch. Se usa `GetMetricStatistics`.
- **Checks de red sin credenciales (`net:`):** algunos jefes hacen un HTTP GET anónimo, por ejemplo a la URL de CloudFront o a la del bucket esperando un 403. No usan credenciales de AWS ni modifican nada. Se marcan como `net:` y se pueden desactivar con `--no-network`, en cuyo caso el check queda `skipped`. Ver la decisión D5.
- **Checks `skipped`:** cuando un check no aplica al tipo de cuenta (por ejemplo, el MFA del root en una cuenta C), devuelve `skipped`, no `failed`. Esto requiere un campo `status` en `CheckResult`; ver la decisión D4.

---

## 1. Visión general

### 1.1 Niveles

| id | Nombre medieval | Tema AWS | Misiones (con jefe) | XP base | Bonus de limpieza | Rango al completarlo | Estado |
|---|---|---|---|---|---|---|---|
| `n0` | Las Murallas | Cuenta segura: planes, root, MFA, IAM, AWS CLI y perfiles, Budgets, alarma de facturación, regiones | 12 | 1.600 | — (no crea recursos con costo) | Escudero | **Se construye en el MVP** |
| `n1` | La Bóveda | S3 (buckets, objetos, clases, políticas, BPA, versionado, ciclo de vida, URLs prefirmadas) y CloudFront con OAC | 12 | 1.650 | +300 | Caballero | **Se construye en el MVP** |
| `n2` | La Forja | EC2 (`t3.micro`, security groups, key pairs, user data, IMDSv2) y Lambda (handlers, rol, logs, variables, function URL) | 10 | 1.525 | +300 | Paladín | Diseñado |
| `n3` | Los Archivos | DynamoDB (claves, Query, GSI, TTL, capacidad aprovisionada) y RDS en teoría | 10 | 1.375 | +250 | Maestre | Diseñado |
| `n4` | Los Mensajeros | SQS, SNS, EventBridge (reglas y Scheduler) y API Gateway HTTP API | 10 | 1.475 | +300 | Senescal | Diseñado |
| `n5` | La Ciudadela | CloudWatch (métricas, alarmas, logs), IAM avanzado y CDK | 10 | 1.625 | +300 | Archimago de la Nube | Diseñado |
| | | **Total** | **64** | **9.250** | **+1.450** | | |

### 1.2 Escala de rangos (por curso)

Un rango se obtiene al **vencer al jefe** del nivel. El nivel numérico global, que suma XP entre cursos, lo calcula el motor con su propia curva (ADR del `engine-dev`), así que los rangos no dependen de esa curva.

| Orden | Rango | Se obtiene al | Descripción narrativa |
|---|---|---|---|
| 0 | Aprendiz | Empezar el curso | Recién llegado al Reino de la Nube |
| 1 | Escudero | Vencer a `n0-boss` | Custodia las murallas: cuenta segura y presupuesto vigilado |
| 2 | Caballero | Vencer a `n1-boss` | Protege la Bóveda y mató al Dragón del Bucket Público |
| 3 | Paladín | Vencer a `n2-boss` | Domina la Forja: cómputo efímero y funciones |
| 4 | Maestre | Vencer a `n3-boss` | Guarda los Archivos del reino |
| 5 | Senescal | Vencer a `n4-boss` | Gobierna a los mensajeros entre servicios |
| 6 | Archimago de la Nube | Vencer a `n5-boss` | Conjura la infraestructura como código |

### 1.3 XP por tipo de misión

| Tipo | XP | Regla |
|---|---|---|
| `lesson` | 50 | Se otorga al llegar al final del pergamino y marcarlo como leído |
| `quiz` | 75 | Pasa con 70 % o más. Cada pista resta 10 XP, con un piso de 40 XP. Repetirlo no da XP extra |
| `terminal-sim` | 100 | Se otorga al completar todos los pasos de la terminal simulada. Las pistas restan 10 XP, con piso de 50 XP |
| `practice` | 200 | Se otorga al pasar todos los checks obligatorios con `aws-quest verify` |
| `boss` | 500 | Se otorga al pasar todos los checks de victoria |
| Bonus de limpieza (práctica) | +50 | Se otorga al pasar el verificador de *teardown*. Solo en misiones que crean recursos |
| Bonus de limpieza (jefe) | +150 | Igual, pero para el jefe |

- **Sin XP por velocidad.** No se premia correr en misiones que crean recursos con costo.
- Los checks opcionales (marcados *opcional*) no suman XP, pero pueden desbloquear insignias.

### 1.4 Desbloqueo

- **`n0` bloquea todo el curso.** `n1-m01` tiene como prerrequisito `n0-boss`, y el jefe de N0 exige presupuesto activo y perfil verificador funcionando.
- A partir de N1, la primera misión de cada nivel requiere el jefe del nivel anterior.
- Las misiones `lesson`, `quiz` y `terminal-sim` de N0 (`n0-m01` a `n0-m06`) no requieren el verificador, porque no tocan AWS.
- Ninguna misión anterior a `n0-m10` (presupuesto) crea recursos con costo. Por eso el orden "primero el verificador y después el presupuesto" no expone al alumno: IAM no tiene costo.

---

## 2. N0 — Las Murallas (cuenta segura)

**Objetivo de aprendizaje.** Al terminar, el alumno:
- sabe qué tipo de cuenta y plan tiene y qué le puede costar;
- no usa el usuario root para el trabajo diario y tiene MFA en el root (cuentas A y B);
- entiende usuarios, grupos, roles y políticas IAM;
- usa la AWS CLI con perfiles y región;
- tiene un presupuesto que vigila el consumo bruto, incluidos los créditos;
- tiene el perfil `aws-quest`, de solo lectura, funcionando.

**Árbol de habilidades que toca:** `account-billing`, `iam`, `cli`, `regions`, `budgets`, `cloudwatch-billing`.

**Modo de práctica:** consola + AWS CLI.

**Lo que no se toca:**
- AWS Organizations, Control Tower e IAM Identity Center. Los dos primeros pasan la cuenta al Paid plan si está en Free plan; Identity Center no existe en C.
- *Action-enabled budgets* más allá de 2, Budget Reports y la API de Cost Explorer (USD 0,01 por request).

### 2.1 Tabla de misiones

| id | Título temático / técnico | Tipo | Prerrequisitos | Min | XP | Servicios | Modo | Riesgo |
|---|---|---|---|---|---|---|---|---|
| `n0-m01` | El Censo del Reino / Tipos de cuenta, planes y capa gratuita (incluye "Declaración de linaje") | lesson | — | 15 | 50 | Billing, Free Tier | — | `none` |
| `n0-m02` | La Corona y sus Llaves / Usuario root, MFA, access keys e identidad de trabajo diario | lesson | `n0-m01` | 15 | 50 | IAM, STS | — | `none` |
| `n0-m03` | Los Sellos del Reino / IAM: usuarios, grupos, roles y políticas | lesson | `n0-m02` | 20 | 50 | IAM | — | `none` |
| `n0-m04` | Oráculo de la Muralla / Quiz de cuentas, root e IAM | quiz | `n0-m03` | 10 | 75 | — | — | `none` |
| `n0-m05` | El Mapa y el Mensajero / Regiones, AWS CLI v2, perfiles y credenciales | lesson | `n0-m02` | 15 | 50 | CLI, STS | — | `none` |
| `n0-m06` | La Torre de Práctica / Terminal simulada de AWS CLI e IAM | terminal-sim | `n0-m05`, `n0-m03` | 15 | 100 | CLI, STS, IAM | simulado | `none` |
| `n0-m07` | Forjar el Sello del Vigía / Política de solo lectura, identidad verificadora, perfil `aws-quest` y `aws-quest doctor` | practice | `n0-m06` | 25 | 200 | IAM, STS | cli (+ consola) | `none` |
| `n0-m08` | Sellar la Puerta del Rey / MFA en root, sin access keys de root, MFA en usuarios con consola | practice | `n0-m02`, `n0-m07` | 20 | 200 | IAM | consola | `none` |
| `n0-m09` | El Tesoro Vigilado / Budgets, créditos, alarma de facturación y *spend limits* | lesson | `n0-m01` | 15 | 50 | Budgets, CloudWatch, SNS | — | `none` |
| `n0-m10` | Encender las Atalayas / Presupuesto de consumo bruto y alarma de facturación (según la cuenta) | practice | `n0-m07`, `n0-m09` | 20 | 200 | Budgets, CloudWatch, SNS, Free Tier | consola | `none` |
| `n0-m11` | Oráculo del Tesoro / Quiz de regiones, CLI y facturación | quiz | `n0-m05`, `n0-m09` | 10 | 75 | — | — | `none` |
| `n0-boss` | El Gólem de la Factura Sin Fondo / Auditoría integral de la cuenta | boss | `n0-m04`, `n0-m08`, `n0-m10`, `n0-m11` | 20 | 500 | IAM, STS, Budgets, CloudWatch | cli | `none` |

XP total: 5 × 50 + 2 × 75 + 100 + 3 × 200 + 500 = **1.600**.

### 2.2 Compatibilidad por tipo de cuenta (N0)

| Misión | A | B-free | B-paid | C-free | C-paid | Variante y notas |
|---|---|---|---|---|---|---|
| `n0-m01` | ✔ | ✔ | ✔ | ✔ | ✔ | La declaración se cruza después con `GetAccountPlanState` en `n0-m07`. **A validar por el usuario en cuenta real:** qué devuelve esa API en una cuenta legada (A). |
| `n0-m02`–`n0-m06` | ✔ | ✔ | ✔ | ✔ | ✔ | Teoría y simulación. Las lecciones tienen recuadros "Si tu cuenta es C" (no hay root, IAM sin consola y sin grupos). |
| `n0-m07` | ✔ | ✔ | ✔ | ⚠ | ⚠ | **A/B:** rol `aq-verifier` asumido desde la identidad diaria (`role_arn` + `source_profile`). **C:** la SCP permite usuarios y roles IAM solo para acceso programático. Si el encadenamiento del rol desde la sesión de `aws login` del Builder ID no funciona, se usa la variante con un usuario IAM `aq-verifier` con access key y la política adjunta **directamente** (los grupos están bloqueados). **A validar por el usuario en cuenta real (C).** |
| `n0-m08` | ✔ | ✔ | ✔ | ⚠ | ⚠ | **A/B:** completa. **C:** no hay usuario root y la SCP deniega `iam:*LoginProfile*`, incluida `GetLoginProfile`, así que los checks de MFA del root y de usuarios con consola quedan `skipped`. Solo se exige "ningún usuario IAM con access keys activas, salvo `aq-verifier`". **A validar por el usuario en cuenta real:** el valor de `AccountMFAEnabled` en C. |
| `n0-m09` | ✔ | ✔ | ✔ | ✔ | ✔ | La lección explica las cuatro situaciones. |
| `n0-m10` | ✔ | ✔ | ✔ | ⚠ | ⚠ | **A y B-paid:** presupuesto **y** alarma de facturación en us-east-1, ambos obligatorios. **B-free:** presupuesto obligatorio y alarma opcional (didáctica). **C:** presupuesto obligatorio. La alarma clásica probablemente no se pueda crear por la SCP (inferencia de free-tier.md §5.8), así que queda `skipped`. En **C-paid** se recomienda además un *spend limit*, que no tiene check de lectura identificado y se autodeclara sin XP. **A validar por el usuario en cuenta real (C).** |
| `n0-m11` | ✔ | ✔ | ✔ | ✔ | ✔ | — |
| `n0-boss` | ✔ | ✔ | ✔ | ⚠ | ⚠ | Hereda las variantes de `n0-m07`, `n0-m08` y `n0-m10`. **A validar por el usuario en cuenta real (C).** |

### 2.3 Detalle de lecciones

#### `n0-m01` — El Censo del Reino (Tipos de cuenta, planes y capa gratuita)

**Cubre:**
1. Las tres situaciones de cuenta: legada (antes del 15/07/2025), alta clásica y nueva experiencia (09/2026).
2. Free plan y Paid plan:
   - créditos de USD 100 más hasta USD 100 por actividades;
   - el Free plan dura 6 meses o hasta agotar los créditos, lo que ocurra primero;
   - al terminar, la cuenta se cierra y AWS borra todo a los 90 días si no se pasa al Paid plan;
   - del Paid plan no se puede volver al Free plan.
3. "Always free" frente a "consume créditos": la lista de servicios del curso en cada grupo, para que el alumno sepa desde el día 1 qué misiones gastan créditos.
4. Por qué el curso **nunca** pide crear una Organization (pasa la cuenta al Paid plan).
5. Dónde ver el plan: el widget de Billing / Free Tier y la API `GetAccountPlanState`. El curso no ejecuta nada por el alumno.
6. **Declaración de linaje** (componente interactivo al final de la lección):
   - tres preguntas: fecha de alta, plan visible en Billing y si el login fue con Google/GitHub/Apple (C);
   - el resultado es el código de cuenta (`A`, `B-free`, `B-paid`, `C-free` o `C-paid`);
   - además se elige la región, con `us-east-2` por defecto. Si la cuenta es C, se pide la región asignada por AWS.
   - Ver la decisión D3.

**📜 Dato de examen:** el *Cloud Practitioner* (CLF-C02) evalúa los modelos de precios y las herramientas de facturación: *pay-as-you-go*, Free Tier, Budgets y Cost Explorer. Distinguir "gratis para siempre" de "gratis por un tiempo" es una pregunta clásica.

**💀 Historia de terror:** se omite. No encontré un incidente público y respaldado sobre cierres de cuentas del Free plan. La historia de facturas sorpresa va en `n0-m09`.

#### `n0-m02` — La Corona y sus Llaves (root, MFA, access keys, identidad diaria)

**Cubre:**
1. El usuario root:
   - qué puede hacer que nadie más puede;
   - por qué no se usa en el trabajo diario;
   - por qué **nunca** debe tener access keys ([buenas prácticas del root](https://docs.aws.amazon.com/IAM/latest/UserGuide/root-user-best-practices.html)).
2. MFA:
   - tipos: passkey o llave de seguridad, app TOTP;
   - activarlo en el root;
   - por qué un segundo factor detiene el robo de contraseñas.
3. Access keys:
   - qué son;
   - por qué las de larga duración son el principal vector de fugas (repos, imágenes de Docker, logs).
4. Identidad de trabajo diario según la cuenta:
   - **A/B:** un usuario IAM administrador con consola y MFA, usado en la CLI con **`aws login`** (credenciales temporales, CLI ≥ 2.32.0) en vez de access keys.
   - **C:** no hay root. El acceso es con el Builder ID y los usuarios IAM solo sirven para acceso programático.
5. `sts get-caller-identity`: el "espejo" para saber quién sos antes de ejecutar algo.

**📜 Dato de examen:** en CLF-C02 y en *Developer Associate* (DVA-C02) aparecen las tareas que solo puede hacer el root y la recomendación de habilitar MFA y no crearle access keys. En DVA-C02 aparece además la cadena de credenciales del SDK (variables de entorno, perfil, rol).

**💀 Historia de terror:** Uber (2014–2016), según la FTC.
- Los intrusos accedieron al "Amazon S3 Datastore" de Uber **varias veces usando access keys que ingenieros de Uber habían publicado en GitHub**.
- En 2014, una sola access key compartida daba privilegios administrativos completos sobre todos los datos.
- Hasta al menos noviembre de 2016, Uber no exigía MFA para el acceso programático.
- Fuente: [FTC, *Analysis of Proposed Consent Order*, In the Matter of Uber Technologies, abril de 2018](https://www.ftc.gov/system/files/documents/cases/1523054_uber_technologies_revised_analysis.pdf).

#### `n0-m03` — Los Sellos del Reino (IAM: usuarios, grupos, roles y políticas)

**Cubre:**
1. Identidades:
   - usuario: credencial de larga duración;
   - grupo: agrupa usuarios, no es una identidad;
   - rol: credenciales temporales vía STS `AssumeRole`.
   - Recuadro C: los grupos están bloqueados por SCP y los usuarios no tienen consola.
2. Anatomía de una política: `Effect`, `Action`, `Resource` y `Condition`. Políticas administradas por AWS, administradas por el cliente e *inline*.
3. Evaluación:
   - un `Deny` explícito gana;
   - si no hay `Allow`, se deniega implícitamente.
   - Mención de las SCP como "techo", por ejemplo las de la nueva experiencia.
4. Políticas basadas en identidad frente a políticas basadas en recurso. La política de confianza de un rol (*trust policy*).
5. Mínimo privilegio aplicado: la política `aq-verifier-readonly` del curso como ejemplo comentado (sección 9).
6. Herramientas sin costo: el simulador de políticas (`SimulatePrincipalPolicy`). IAM Access Analyzer tiene funciones pagas (free-tier.md), así que el curso solo usa la validación básica de políticas de la consola.

**📜 Dato de examen:** DVA-C02 pregunta a menudo cómo se evalúa la combinación Allow/Deny y cuándo usar un rol en vez de access keys, por ejemplo en EC2 o Lambda. CLF-C02 pregunta por el principio de mínimo privilegio.

**💀 Historia de terror:** Capital One (2019).
- El Departamento de Justicia de EE. UU. informó en 2022 la condena de Paige Thompson.
- Según la fiscalía, construyó una herramienta para buscar cuentas de AWS mal configuradas y descargó datos de más de 30 entidades, entre ellas Capital One.
- Fuente: [DOJ, Western District of Washington, 17/06/2022](https://www.justice.gov/usao-wdwa/pr/former-seattle-tech-worker-convicted-wire-fraud-and-computer-intrusions).
- ⚠ **El texto de la fuente no se pudo leer completo** (la página bloqueó la lectura automática; se usó el resumen de búsqueda). El `aws-content-author` debe verificar la redacción exacta antes de publicar. Si no se puede, se reemplaza por una segunda mención del caso Uber (mínimo privilegio: una key compartida con privilegios de administrador).

#### `n0-m05` — El Mapa y el Mensajero (regiones, AWS CLI v2, perfiles y credenciales)

**Cubre:**
1. Regiones y zonas de disponibilidad:
   - servicios regionales frente a globales (IAM, CloudFront, Budgets);
   - por qué el curso lee la región del perfil y recomienda `us-east-2`;
   - excepciones en `us-east-1`;
   - región fija en las cuentas C.
2. AWS CLI v2:
   - instalación y `aws --version` (≥ 2.32.0 para `aws login`);
   - estructura `aws <servicio> <operación>`;
   - `--region`, `--profile`, `--output`, `--query` (JMESPath) y `--dry-run` (EC2).
3. Perfiles: `~/.aws/config` frente a `~/.aws/credentials`, `AWS_PROFILE` y el orden de la cadena de credenciales.
4. Tres maneras de obtener credenciales, de mejor a peor:
   - `aws login`;
   - un rol asumido (`role_arn` + `source_profile`);
   - access keys de un usuario IAM, solo cuando no hay alternativa, como el verificador en cuentas C.
5. El perfil `aws-quest`: qué contiene, por qué es exclusivo para verificar y por qué la CLI del curso jamás envía credenciales a ningún lado.

**📜 Dato de examen:** DVA-C02 evalúa la configuración de credenciales y perfiles de la CLI y del SDK, y el orden de precedencia de la cadena de credenciales.

**💀 Historia de terror:** se omite. El caso Uber de `n0-m02` ya cubre las credenciales filtradas, y no encontré otro incidente público y respaldado centrado en perfiles o regiones.

#### `n0-m09` — El Tesoro Vigilado (Budgets, créditos, alarma de facturación y *spend limits*)

**Cubre:**
1. AWS Budgets:
   - monitorear y notificar es gratis;
   - presupuesto de costo mensual y umbrales `ACTUAL` y `FORECASTED`;
   - suscriptores por email;
   - Budgets se actualiza con retraso: no es un corte automático.
2. **La trampa de los créditos:** `IncludeCredit` vale `true` por defecto. En una cuenta cubierta por créditos, un presupuesto así marca casi USD 0 y nunca avisa. El curso pide `IncludeCredit = false`: un presupuesto de **consumo bruto**.
3. Alarma de facturación de CloudWatch:
   - métrica `EstimatedCharges`, que existe solo en `us-east-1`;
   - hay que activar antes "Receive CloudWatch Billing Alerts", y no se puede desactivar después;
   - entra en las 10 alarmas gratis y la notificación por SNS email entra en el free tier de SNS;
   - en C probablemente no se pueda crear.
4. Señales propias del Free plan:
   - correos al quedar 50 %, 25 % y 10 % de los créditos, y a 15, 7 y 2 días del fin;
   - el widget de créditos;
   - crear un presupuesto es una de las actividades que dan USD 20 de crédito.
5. *Spend limits* (solo C-paid): mínimo USD 20 por mes; al alcanzarlo AWS pausa el *project* en lugar de seguir cobrando.
6. Qué hacer si llega una alerta: revisar Cost Explorer en la consola, buscar recursos huérfanos (checklist de free-tier.md §4.10) y abrir un caso de facturación.

**📜 Dato de examen:** CLF-C02 compara Budgets, Cost Explorer y las alarmas de facturación de CloudWatch: qué hace cada una y cuál alerta de forma proactiva.

**💀 Historia de terror:** el bucket vacío que generó una factura de más de USD 1.300 en un día (2024).
- Un desarrollador creó un bucket S3 privado y vacío cuyo nombre coincidía con un valor por defecto de una herramienta *open source* popular.
- Recibió unos 100 millones de requests rechazados (403) en un día, y en ese momento S3 los cobraba.
- AWS le reintegró el monto como excepción y en 2024 cambió la facturación: los 403 originados fuera de la cuenta ya no se cobran.
- Moraleja para esta lección: **una factura puede aparecer en horas**, así que el presupuesto y la alarma tienen que estar antes de crear nada.
- Fuentes: [AWS What's New, 08/2024](https://aws.amazon.com/about-aws/whats-new/2024/08/amazon-s3-no-charges-several-http-error-codes) y [The Register, 01/05/2024](https://www.theregister.com/2024/05/01/aws_s3_bucket_abuse/) (cobertura del post original del autor).

### 2.4 Quizzes

| id | Temas de las preguntas (opción múltiple, ordenar pasos, completar el comando) |
|---|---|
| `n0-m04` | (1) Identificar el tipo de cuenta a partir de un escenario (fecha de alta, plan, login con GitHub). (2) Qué pasa al agotar los créditos en el Free plan y en el Paid plan. (3) Qué acción pasa la cuenta al Paid plan (unirse a Organizations). (4) Tareas que solo puede hacer el root. (5) Ordenar los pasos para proteger el root (MFA, borrar access keys, crear la identidad diaria, cerrar sesión). (6) Elegir usuario, grupo o rol para un caso dado. (7) Leer una política y decir si una acción se permite (Deny explícito, implícito y Allow). (8) Qué identidad no existe en una cuenta C. |
| `n0-m11` | (1) Servicio regional o global (S3, IAM, CloudFront, Lambda, Budgets). (2) En qué región va la alarma de facturación. (3) Completar el comando: `aws sts get-caller-identity --profile ____`. (4) Orden de precedencia de credenciales. (5) Por qué un presupuesto con `IncludeCredit=true` no avisa en el Free plan. (6) Budgets frente a la alarma de facturación frente al *spend limit* (qué protege cada uno y en qué tipo de cuenta). (7) Qué hacer primero al recibir una alerta de presupuesto. (8) Leer un `~/.aws/config` y decir qué identidad y región usa el perfil `aws-quest`. |

### 2.5 Terminal simulada

**`n0-m06` — La Torre de Práctica.** Usa fixtures; nunca llama a AWS. Comandos que se practican:

```
aws --version
aws login --profile reino                       # simulado: muestra el flujo del navegador
aws sts get-caller-identity --profile reino
aws configure list --profile reino
aws configure get region --profile reino
aws iam create-policy --policy-name aq-verifier-readonly --policy-document file://aq-verifier-readonly.json
aws iam create-role --role-name aq-verifier --assume-role-policy-document file://trust.json
aws iam attach-role-policy --role-name aq-verifier --policy-arn arn:aws:iam::<ACCOUNT>:policy/aq-verifier-readonly
aws iam list-attached-role-policies --role-name aq-verifier
aws iam get-account-summary --query 'SummaryMap.[AccountMFAEnabled,AccountAccessKeysPresent]'
aws sts get-caller-identity --profile aws-quest   # resultado: assumed-role/aq-verifier/...
aws s3 ls --profile aws-quest                     # escenario de error: AccessDenied esperado o permitido según la política
```

- Incluye un escenario de error deliberado: un perfil con la región equivocada o `ExpiredToken`.
- La pista explica cómo diagnosticarlo con `aws configure list`.

### 2.6 Misiones prácticas (detalle)

#### `n0-m07` — Forjar el Sello del Vigía

**Qué hace el alumno:**
1. Crea la política administrada `aq-verifier-readonly` con el JSON que genera el curso (sección 9).
2. Crea la identidad verificadora:
   - **A/B:** rol `aq-verifier` con *trust policy* que solo admite principales de la misma cuenta;
   - **C (variante):** usuario IAM `aq-verifier`, solo con acceso programático.
3. Le adjunta la política **directamente**, sin grupo.
4. Configura el perfil `aws-quest` en `~/.aws/config` con `role_arn` + `source_profile` (A/B) o con access key (variante C), y la región del perfil del alumno.
5. Ejecuta `npx aws-quest doctor` y después `npx aws-quest verify n0-m07 --profile aws-quest`.

**Costo:** `none`. IAM no tiene cargo adicional.

**Checks del verificador:**

| Check | Qué comprueba | Llamada SDK → acción IAM |
|---|---|---|
| `caller-resolves` | El perfil resuelve credenciales | `STS GetCallerIdentity` (no requiere permiso IAM) |
| `caller-not-root` | El ARN **no** termina en `:root` | `STS GetCallerIdentity` |
| `caller-is-verifier` | El ARN es `assumed-role/aq-verifier/*` o `user/aq-verifier` | `STS GetCallerIdentity` |
| `trust-same-account` | (solo rol) La *trust policy* no tiene `Principal: "*"` y el principal pertenece a la misma cuenta | `IAM GetRole` → `iam:GetRole` |
| `policy-attached` | `aq-verifier-readonly` está adjunta y no hay políticas *inline* | `IAM ListAttachedRolePolicies` / `ListAttachedUserPolicies` → `iam:ListAttachedRolePolicies` / `iam:ListAttachedUserPolicies`; `ListRolePolicies` / `ListUserPolicies` → `iam:ListRolePolicies` / `iam:ListUserPolicies` |
| `policy-readonly` | La versión por defecto de la política solo contiene acciones de la lista blanca del curso, sin `*` en `Action` | `IAM GetPolicy` + `GetPolicyVersion` → `iam:GetPolicy`, `iam:GetPolicyVersion` |
| `cannot-write` | La simulación devuelve `implicitDeny` para una muestra de acciones de escritura (`s3:DeleteBucket`, `iam:CreateUser`, `ec2:RunInstances`) y `allowed` para las de lectura de N0 | `IAM SimulatePrincipalPolicy` → `iam:SimulatePrincipalPolicy` |
| `region-matches` | La región del perfil `aws-quest` coincide con la del perfil del alumno | Local: lectura de `~/.aws/config`, sin llamada a AWS |
| `plan-matches` *(opcional, informativo)* | El plan declarado (FREE/PAID) coincide con la API. Si la API falla (posible en A), queda `skipped` y no se bloquea | `FreeTier GetAccountPlanState` → `freetier:GetAccountPlanState` |
| `experience-hint` *(opcional, informativo)* | Si la cuenta está en una Organization administrada por AWS, sugiere C. Si no está en ninguna (`AWSOrganizationsNotInUseException`), sugiere A/B | `Organizations DescribeOrganization` → `organizations:DescribeOrganization` |

**Lo que no se puede comprobar con lectura:** que el alumno use `aws login` para su perfil diario. El verificador solo ve su propia identidad. Se compensa en `n0-m08` con el check "ningún usuario IAM tiene access keys activas, salvo `aq-verifier`".

**Permisos IAM de lectura:** `iam:GetRole`, `iam:GetUser`, `iam:ListAttachedRolePolicies`, `iam:ListAttachedUserPolicies`, `iam:ListRolePolicies`, `iam:ListUserPolicies`, `iam:GetPolicy`, `iam:GetPolicyVersion`, `iam:SimulatePrincipalPolicy`, `freetier:GetAccountPlanState`, `organizations:DescribeOrganization`.

**Limpieza:** no aplica durante el curso. El verificador vive hasta el final. La misión `n5-m09` (Gran Inventario) incluye la instrucción opcional de borrar `aq-verifier` al terminar. Ver la decisión D6 sobre `teardown` opcional en el contrato.

**A validar por el usuario en cuenta real:** variante C (rol asumido desde la sesión de `aws login` del Builder ID, o usuario con access key); qué devuelve `GetAccountPlanState` en una cuenta A.

#### `n0-m08` — Sellar la Puerta del Rey

**Qué hace el alumno:**
- **A/B:**
  - activa MFA en el root;
  - borra las access keys del root si existieran;
  - crea su usuario administrador diario con consola y MFA y lo usa con `aws login`.
- **C:** confirma que no tiene usuarios IAM con access keys salvo `aq-verifier`.
- **Opcional (A/B):** define una política de contraseñas de la cuenta.

**Costo:** `none`.

**Checks del verificador:**

| Check | Qué comprueba | Cuentas | Llamada SDK → acción IAM |
|---|---|---|---|
| `root-mfa` | `SummaryMap.AccountMFAEnabled == 1` | A, B (C: `skipped`) | `IAM GetAccountSummary` → `iam:GetAccountSummary` |
| `root-no-keys` | `SummaryMap.AccountAccessKeysPresent == 0` | Todas | `IAM GetAccountSummary` |
| `console-users-mfa` | Todo usuario con *login profile* tiene al menos un dispositivo MFA | A, B (C: `skipped`, porque la SCP deniega `iam:*LoginProfile*`) | `IAM ListUsers` → `iam:ListUsers`; `GetLoginProfile` → `iam:GetLoginProfile` (`NoSuchEntity` = sin consola); `ListMFADevices` → `iam:ListMFADevices` |
| `no-long-lived-keys` | Ningún usuario IAM, salvo `aq-verifier`, tiene access keys con `Status = Active` | Todas | `IAM ListUsers`; `ListAccessKeys` → `iam:ListAccessKeys` |
| `password-policy` *(opcional)* | Existe política de contraseñas con longitud mínima de 14 o más | A, B | `IAM GetAccountPasswordPolicy` → `iam:GetAccountPasswordPolicy` |

**Lo que no se puede comprobar con lectura:**
- El MFA del Builder ID en cuentas C.
- Que el alumno no inicie sesión como root.

En ambos casos hay una casilla de autodeclaración en la web, sin XP.

**Permisos IAM de lectura:** `iam:GetAccountSummary`, `iam:ListUsers`, `iam:GetLoginProfile`, `iam:ListMFADevices`, `iam:ListAccessKeys`, `iam:GetAccountPasswordPolicy`.

**Limpieza:** no aplica. La configuración de seguridad es permanente.

**A validar por el usuario en cuenta real:** el valor de `AccountMFAEnabled` en C y si `GetLoginProfile` devuelve `AccessDenied` por la SCP.

#### `n0-m10` — Encender las Atalayas

**Qué hace el alumno:**
1. **Todas las cuentas:** crea en Budgets un presupuesto `aq-guardia` con estas características:
   - tipo `COST`, mensual, límite USD 5 (recomendado);
   - **`IncludeCredit = false`**;
   - notificación `ACTUAL` al 20 % (USD 1) y al 80 %, con suscriptor por email.
2. **A y B-paid (obligatorio), B-free (opcional):**
   - activa "Receive CloudWatch Billing Alerts";
   - crea en `us-east-1` un topic SNS `aq-billing` con suscripción email confirmada;
   - crea una alarma `aq-billing-alarm` sobre `AWS/Billing` `EstimatedCharges` con umbral de USD 5.
3. **C-paid (recomendado):** configura un *spend limit* (autodeclarado).

**Costo:** `none`.
- Budgets: monitorear es gratis y no se usan *actions*.
- La alarma entra en las 10 gratis, siempre que el alumno no tenga otras 9 o más en la cuenta; el check lo advierte.
- SNS email: dentro de las 1.000 entregas.
- **Bonus para B/C-free:** crear el presupuesto completa una actividad que da USD 20 de crédito.

**Checks del verificador:**

| Check | Qué comprueba | Cuentas | Llamada SDK → acción IAM |
|---|---|---|---|
| `budget-exists` | Hay al menos un presupuesto `COST` con `TimeUnit = MONTHLY` y `BudgetLimit` de USD 10 o menos | Todas | `Budgets DescribeBudgets` (AccountId de `GetCallerIdentity`) → `budgets:ViewBudget` |
| `budget-gross` | Ese presupuesto tiene `CostTypes.IncludeCredit == false` | Todas | `Budgets DescribeBudgets` → `budgets:ViewBudget` |
| `budget-notification` | Tiene al menos una notificación `ACTUAL` con umbral de 100 % o menos | Todas | `Budgets DescribeNotificationsForBudget` → `budgets:ViewBudget` |
| `budget-subscriber` | La notificación tiene al menos un suscriptor `EMAIL` | Todas | `Budgets DescribeSubscribersForNotification` → `budgets:ViewBudget` |
| `billing-metric` | Existe la métrica `AWS/Billing` `EstimatedCharges` en us-east-1, prueba de que se activaron las Billing Alerts. Puede tardar horas en aparecer y la pista lo explica | A, B-paid (B-free opcional; C `skipped`) | `CloudWatch ListMetrics` (us-east-1) → `cloudwatch:ListMetrics` |
| `billing-alarm` | Hay una alarma sobre `EstimatedCharges`, resolución estándar (`Period` de 60 s o más), con `AlarmActions` hacia un topic SNS | A, B-paid (B-free opcional; C `skipped`) | `CloudWatch DescribeAlarms` (us-east-1) → `cloudwatch:DescribeAlarms` |
| `billing-sns-confirmed` | El topic tiene al menos una suscripción `email` confirmada (`SubscriptionArn` distinto de `PendingConfirmation`) | Igual que la anterior | `SNS ListSubscriptionsByTopic` (us-east-1) → `sns:ListSubscriptionsByTopic`; `GetTopicAttributes` → `sns:GetTopicAttributes` |
| `alarm-quota` *(informativo)* | Cantidad de alarmas de métrica en la región del perfil y en us-east-1. Advierte si hay más de 10 | Todas | `CloudWatch DescribeAlarms` → `cloudwatch:DescribeAlarms` |
| `credit-activity` *(opcional)* | La actividad de crédito del presupuesto figura `COMPLETED` | B-free, B-paid, C | `FreeTier ListAccountActivities` → `freetier:ListAccountActivities` |

**Lo que no se puede comprobar con lectura:** el *spend limit* de C-paid. No identifiqué una API de lectura documentada para él; se autodeclara.

**Permisos IAM de lectura:** `budgets:ViewBudget`, `cloudwatch:ListMetrics`, `cloudwatch:DescribeAlarms`, `sns:ListSubscriptionsByTopic`, `sns:GetTopicAttributes`, `freetier:ListAccountActivities`.

**Limpieza:** **no se borra.** El presupuesto y la alarma protegen todo el curso. La lección lo dice explícitamente y la misión no da bonus de limpieza.

**A validar por el usuario en cuenta real:**
- Que la alarma de facturación no se pueda crear en C.
- El título exacto de la actividad de crédito en `ListAccountActivities`, para el check opcional.
- Que SNS email funcione en `us-east-1` en las cuentas B.

### 2.7 Jefe de N0 — El Gólem de la Factura Sin Fondo

**Criatura:** un gólem hecho de facturas impagas que crece con cada recurso olvidado y cada llave suelta. Solo se lo derrota con las murallas cerradas.

**Enunciado:** "El Gólem ronda la cuenta. Demostrá que tu reino está sellado:
- la puerta del rey con MFA y sin llaves;
- ninguna llave eterna en manos de tus súbditos;
- las atalayas encendidas;
- un vigía que mira pero no toca.

Ejecutá `aws-quest verify n0-boss` desde el perfil `aws-quest`."

**Checks de victoria** (todos de lectura; reutilizan los verificadores de N0):
1. `caller-not-root` y `caller-is-verifier` (`STS GetCallerIdentity`).
2. `cannot-write` (`IAM SimulatePrincipalPolicy`): el verificador no puede escribir.
3. `root-mfa` (A/B; C `skipped`) y `root-no-keys` (`IAM GetAccountSummary`).
4. `no-long-lived-keys` (`IAM ListUsers` + `ListAccessKeys`).
5. `console-users-mfa` (A/B; `ListUsers` + `GetLoginProfile` + `ListMFADevices`).
6. `budget-exists`, `budget-gross`, `budget-notification` y `budget-subscriber` (`Budgets DescribeBudgets`, `DescribeNotificationsForBudget`, `DescribeSubscribersForNotification`).
7. `billing-alarm` y `billing-sns-confirmed` (A y B-paid; `CloudWatch DescribeAlarms` y `SNS ListSubscriptionsByTopic` en us-east-1).
8. `region-matches` (local).

**Insignia:** `guardian-murallas` — "Guardián de las Murallas".
**Limpieza:** no aplica.
**Desbloquea:** el rango Escudero y la región N1 del mapa.

---

## 3. N1 — La Bóveda (S3 + CloudFront)

**Objetivo de aprendizaje.** Al terminar, el alumno:
- crea y borra buckets y objetos;
- entiende las clases de almacenamiento y sus costos mínimos;
- protege un bucket con Block Public Access (BPA), política de bucket, Object Ownership y cifrado;
- usa el versionado y el ciclo de vida sin dejar versiones huérfanas;
- comparte objetos con URLs prefirmadas;
- sirve un sitio estático privado con CloudFront y OAC, **sin bucket público**.

**Árbol de habilidades que toca:** `s3`, `s3-security`, `s3-lifecycle`, `cloudfront`, `iam` (políticas de recurso).

**Modo de práctica:** AWS CLI (consola permitida).

**Costo general del nivel:**
- **S3 consume créditos en cuentas nuevas.** En `A` dentro de los 12 meses lo cubren los 5 GB, 20.000 GET y 2.000 PUT.
- Todas las prácticas usan menos de 1 MB y menos de 100 requests por misión, y el bucket vive menos de un día. Se estima **menos de USD 0,01 por misión** (confirmar la tarifa regional en la [página de precios de S3](https://aws.amazon.com/s3/pricing/)).
- CloudFront *pay-as-you-go* es always free hasta 1 TB y 10 millones de requests.

**Lo que no se toca:**
- Clases Standard-IA, One Zone-IA y Glacier en objetos reales (tienen duración mínima facturable).
- Lambda@Edge.
- Planes de tarifa plana de CloudFront.
- Dominios en Route 53.
- Claves KMS administradas por el cliente (se usa SSE-S3).
- Website endpoint de S3 en el jefe (OAC no lo admite).

### 3.1 Tabla de misiones

| id | Título temático / técnico | Tipo | Prerrequisitos | Min | XP | Servicios | Modo | Riesgo (estimado) |
|---|---|---|---|---|---|---|---|---|
| `n1-m01` | Los Cimientos de la Bóveda / Buckets, objetos, claves, nombres y clases de almacenamiento | lesson | `n0-boss` | 20 | 50 | S3 | — | `none` |
| `n1-m02` | El Cofre de Ensayo / Terminal simulada de `aws s3` y `aws s3api` | terminal-sim | `n1-m01` | 15 | 100 | S3 | simulado | `none` |
| `n1-m03` | La Primera Bóveda / Crear un bucket, subir objetos, listar y borrar | practice | `n1-m02` | 20 | 200 (+50) | S3 | cli | `low`: menos de USD 0,01 en créditos (A en 12M: cubierto) |
| `n1-m04` | Los Guardianes de la Bóveda / Políticas de bucket, BPA, Object Ownership, cifrado y URLs prefirmadas | lesson | `n1-m01` | 20 | 50 | S3, IAM | — | `none` |
| `n1-m05` | Oráculo de los Guardianes / Quiz de seguridad de S3 | quiz | `n1-m04` | 10 | 75 | — | — | `none` |
| `n1-m06` | Las Runas de Acceso / BPA de cuenta y bucket, política solo-TLS y URL prefirmada | practice | `n1-m03`, `n1-m04` | 25 | 200 (+50) | S3 | cli | `low`: menos de USD 0,01 |
| `n1-m07` | El Tiempo en la Bóveda / Versionado, *delete markers*, ciclo de vida y multipart incompletos | lesson | `n1-m01` | 20 | 50 | S3 | — | `none` |
| `n1-m08` | El Cronista / Versionado y reglas de ciclo de vida sin transiciones | practice | `n1-m03`, `n1-m07` | 25 | 200 (+50) | S3 | cli | `low`: menos de USD 0,01 |
| `n1-m09` | Los Puentes de Luz / CloudFront: distribuciones, orígenes, caché, OAC y costos | lesson | `n1-m04` | 20 | 50 | CloudFront, S3 | — | `none` |
| `n1-m10` | El Taller del Puente / Terminal simulada de CloudFront + OAC | terminal-sim | `n1-m09` | 20 | 100 | CloudFront, S3 | simulado | `none` |
| `n1-m11` | Oráculo de la Bóveda / Quiz de versionado, ciclo de vida y CloudFront | quiz | `n1-m07`, `n1-m09` | 10 | 75 | — | — | `none` |
| `n1-boss` | El Dragón del Bucket Público / Sitio estático privado servido por CloudFront con OAC | boss | `n1-m06`, `n1-m08`, `n1-m10`, `n1-m11` | 45 | 500 (+150) | S3, CloudFront | cli | `low`: menos de USD 0,01 en S3; CloudFront always free |

XP total: 4 × 50 + 2 × 100 + 2 × 75 + 3 × 200 + 500 = **1.650**. Bonus de limpieza: 3 × 50 + 150 = **+300**.

**Compatibilidad por tipo de cuenta (N1):**

| Situación | Compatibilidad |
|---|---|
| A, B-free, B-paid | Todas las misiones |
| C | S3 y CloudFront están en la lista de servicios de la nueva experiencia. Las llamadas de CloudFront van a `us-east-1`, que la SCP permite para servicios globales. **A validar por el usuario en cuenta real:** que se pueda crear la distribución con OAC (`n1-boss`) y que la SCP permita `s3:PutAccountPublicAccessBlock` (`n1-m06`). Si el BPA de cuenta no se puede configurar en C, ese check queda `skipped`. |

### 3.2 Detalle de lecciones

#### `n1-m01` — Los Cimientos de la Bóveda

**Cubre:**
1. Modelo de S3:
   - bucket (regional, nombre único en la partición) y objeto (clave, valor, metadatos);
   - "carpetas" como prefijos;
   - límites de nombres;
   - el *account regional namespace* como alternativa al namespace global.
2. Nombres de bucket como dato público: no incluir información sensible ni nombres "obvios". De ahí la convención `aq-<misión>-<sufijo aleatorio>`.
3. Clases de almacenamiento: Standard, Intelligent-Tiering, Standard-IA, One Zone-IA y Glacier (Instant, Flexible, Deep Archive).
   - Para cada una: durabilidad, disponibilidad, **duración mínima facturable** y costo de recuperación.
   - Por qué el curso solo usa Standard.
4. Cómo se cobra S3: almacenamiento por GB-mes, requests, transferencia saliente y recuperación. En cuentas nuevas, todo consume créditos.
5. Herramientas: `aws s3` (alto nivel) frente a `aws s3api` (1:1 con la API), y el SDK.

**📜 Dato de examen:** CLF-C02 y DVA-C02 piden elegir la clase de almacenamiento según el patrón de acceso y la duración mínima. También aparece la durabilidad de "11 nueves" de S3 Standard.

**💀 Historia de terror:** el bucket vacío de los USD 1.300 (2024), contado desde los nombres.
- El nombre del bucket coincidía con un valor por defecto de una herramienta *open source* popular.
- Miles de instalaciones mal configuradas le enviaron requests.
- AWS cambió la facturación de los 403 en 2024 y hoy ofrece el *account regional namespace*. Aun así, la lección es elegir nombres no predecibles.
- Fuentes: [AWS What's New, 08/2024](https://aws.amazon.com/about-aws/whats-new/2024/08/amazon-s3-no-charges-several-http-error-codes) y [The Register, 01/05/2024](https://www.theregister.com/2024/05/01/aws_s3_bucket_abuse/).
- Es el mismo incidente de `n0-m09`, con otra moraleja.

#### `n1-m04` — Los Guardianes de la Bóveda

**Cubre:**
1. Quién decide el acceso: políticas IAM (identidad), política de bucket (recurso) y ACL (deshabilitadas por defecto con "Bucket owner enforced").
2. **Block Public Access:**
   - las 4 opciones;
   - nivel cuenta frente a nivel bucket;
   - "por defecto, todo bloqueado" en buckets nuevos;
   - BPA prevalece sobre políticas y ACL.
3. Política que exige TLS (`Deny` cuando `aws:SecureTransport` es `false`). Cifrado por defecto SSE-S3; SSE-KMS se menciona con su costo por clave del cliente.
4. **URLs prefirmadas:**
   - qué firman;
   - hasta 7 días con un usuario IAM (SigV4);
   - vencen junto con las credenciales temporales, así que con `aws login` o un rol duran como mucho lo que dura la sesión;
   - son *bearer tokens*: quien tiene la URL, accede.
5. Cómo leer `GetBucketPolicyStatus` (`IsPublic`) para auditar.

**📜 Dato de examen:** DVA-C02 pregunta por URLs prefirmadas (duración, quién las firma, por qué fallan con `ExpiredToken`) y por cuándo usar política de bucket o política IAM. CLF-C02 pregunta por el modelo de responsabilidad compartida aplicado a S3.

**💀 Historia de terror:** Twilio (julio de 2020).
- Twilio reconoció: *"We had not properly configured the access policy for one of our AWS S3 buckets"*.
- Un atacante reemplazó la versión 1.20 del SDK de TaskRouter JS servida desde ese bucket por una versión modificada.
- Estuvo expuesta varias horas el 19/07/2020.
- Fuente: [Twilio, *Incident Report: TaskRouter JS SDK Security Incident*](https://www.twilio.com/en-us/blog/incident-report-taskrouter-js-sdk-july-2020).

#### `n1-m07` — El Tiempo en la Bóveda

**Cubre:**
1. Versionado:
   - estados *unversioned*, *enabled* y *suspended*: una vez habilitado no se puede deshabilitar, solo suspender;
   - `VersionId`;
   - *delete markers*;
   - **cada versión vieja ocupa y se cobra**.
2. Borrar de verdad en un bucket versionado:
   - `aws s3 rm --recursive` solo agrega *delete markers*;
   - hay que borrar las versiones con `s3api delete-objects` o con el botón **Empty** de la consola.
3. Ciclo de vida:
   - expiración de versiones actuales y no actuales;
   - limpieza de *delete markers* expirados;
   - `AbortIncompleteMultipartUpload` (AWS recomienda empezar con 7 días);
   - la expiración es asíncrona.
4. Transiciones entre clases: cuándo convienen y por qué en el curso **no se configuran**, por la duración mínima y el costo por transición.
5. Multipart upload: qué es y por qué las partes huérfanas cobran almacenamiento sin verse en `ls`.

**📜 Dato de examen:** DVA-C02 y CLF-C02 piden diseñar reglas de ciclo de vida (transicionar a IA después de N días, expirar versiones no actuales) y saber que el versionado no se puede deshabilitar.

**💀 Historia de terror:** se omite. No encontré un incidente público y respaldado específico de versionado o ciclo de vida. Una opción a evaluar por el `aws-content-author` es la recomendación de la propia doc de S3 sobre partes multipart huérfanas que generan costo, presentada como "advertencia oficial", no como historia.

#### `n1-m09` — Los Puentes de Luz

**Cubre:**
1. CloudFront:
   - *edge locations*;
   - distribución, origen y comportamiento (*cache behavior*);
   - TTL y política de caché;
   - `DefaultRootObject`;
   - certificado `*.cloudfront.net` incluido;
   - `ViewerProtocolPolicy` (`redirect-to-https`).
2. **OAC frente a OAI:**
   - OAC es lo recomendado: SSE-KMS, todas las regiones, firma SigV4;
   - política del bucket con principal `cloudfront.amazonaws.com` y condición `AWS:SourceArn`;
   - OAC no funciona con el *website endpoint* de S3.
3. Costos:
   - *pay-as-you-go* always free de 1 TB y 10 millones de requests por mes;
   - invalidaciones (el curso usa como máximo una; ver precios);
   - Lambda@Edge se cobra aparte y no existe en C;
   - **los planes de tarifa plana no se usan**: la elegibilidad con Free Tier es ambigua y una distribución suscrita no se puede borrar hasta el fin del ciclo.
4. Ciclo de vida de una distribución: crear (unos minutos), actualizar, deshabilitar, esperar el despliegue y borrar. El orden de limpieza correcto es distribución, después OAC, después bucket.
5. Comprobación de privacidad: la URL de CloudFront responde 200 y la URL directa del bucket responde 403. Desde 2024, ese 403 originado fuera de la cuenta no se cobra.

**📜 Dato de examen:** DVA-C02 y CLF-C02 piden elegir CloudFront para baja latencia global, restringir el acceso al origen S3 con OAC u OAI y forzar HTTPS.

**💀 Historia de terror:** se omite. No encontré un incidente público y respaldado específico de CloudFront y OAC. El riesgo de "bucket público como origen" ya está cubierto por Twilio en `n1-m04`.

### 3.3 Quizzes

| id | Temas de las preguntas |
|---|---|
| `n1-m05` | (1) Qué gana entre BPA y una política de bucket que permite `Principal: "*"`. (2) Leer una política de bucket y decir si es pública. (3) Completar la condición que exige TLS (`aws:SecureTransport`). (4) Duración máxima de una URL prefirmada según el tipo de credencial. (5) Por qué una URL prefirmada con `aws login` vence antes de lo pedido. (6) Object Ownership "Bucket owner enforced": qué pasa con las ACL. (7) Cifrado por defecto de un bucket nuevo. (8) Ordenar los pasos para compartir un objeto privado por 1 hora. |
| `n1-m11` | (1) Qué hace `aws s3 rm --recursive` en un bucket versionado. (2) Ordenar los pasos para borrar un bucket versionado. (3) Elegir la regla de ciclo de vida para expirar versiones no actuales. (4) Por qué no conviene transicionar objetos de pocos KB a Standard-IA. (5) OAC frente a OAI. (6) Por qué OAC no funciona con un *website endpoint*. (7) Ordenar la limpieza: distribución, OAC, bucket. (8) Qué impide borrar una distribución suscrita a un plan de tarifa plana. |

### 3.4 Terminales simuladas

**`n1-m02` — El Cofre de Ensayo**

```
aws s3 mb s3://aq-n1-m03-<sufijo> --region <REGION>
aws s3api head-bucket --bucket aq-n1-m03-<sufijo>
aws s3api get-bucket-location --bucket aq-n1-m03-<sufijo>
aws s3api put-bucket-tagging --bucket ... --tagging 'TagSet=[{Key=aws-quest:mission,Value=n1-m03}]'
aws s3 cp pergamino.txt s3://aq-n1-m03-<sufijo>/pergaminos/pergamino.txt
aws s3 ls s3://aq-n1-m03-<sufijo> --recursive --human-readable
aws s3api list-objects-v2 --bucket ... --query 'Contents[].{K:Key,S:Size}'
aws s3api get-public-access-block --bucket ...
aws s3 rm s3://aq-n1-m03-<sufijo> --recursive
aws s3 rb s3://aq-n1-m03-<sufijo>
```

Escenarios de error: `BucketAlreadyExists` (nombre tomado), `IllegalLocationConstraintException` (región) y `BucketNotEmpty` al hacer `rb`.

**`n1-m10` — El Taller del Puente**

```
aws cloudfront create-origin-access-control --origin-access-control-config file://oac.json
aws cloudfront create-distribution --distribution-config file://dist.json   # PriceClass_100, DefaultRootObject index.html, redirect-to-https
aws cloudfront get-distribution --id <ID> --query 'Distribution.{S:Status,D:DomainName}'
aws cloudfront wait distribution-deployed --id <ID>
aws s3api put-bucket-policy --bucket aq-n1-boss-<sufijo> --policy file://oac-policy.json
aws s3api get-bucket-policy-status --bucket aq-n1-boss-<sufijo>
curl -I https://<dominio>.cloudfront.net/            # 200
curl -I https://aq-n1-boss-<sufijo>.s3.<REGION>.amazonaws.com/index.html   # 403
aws cloudfront get-distribution-config --id <ID> > cfg.json   # para deshabilitar (ETag → IfMatch)
aws cloudfront update-distribution --id <ID> --if-match <ETAG> --distribution-config file://cfg-disabled.json
aws cloudfront delete-distribution --id <ID> --if-match <ETAG>
aws cloudfront delete-origin-access-control --id <OAC_ID> --if-match <ETAG>
```

Escenarios de error:
- `PreconditionFailed` (ETag viejo).
- `DistributionNotDisabled` al borrar.
- `AccessDenied` en la URL de CloudFront porque falta la política OAC (la pista muestra `AWS:SourceArn`).

### 3.5 Misiones prácticas (detalle)

#### `n1-m03` — La Primera Bóveda

**Qué hace el alumno:**
1. Crea el bucket `aq-n1-m03-<sufijo>` en `<REGION>`, con la etiqueta `aws-quest:mission=n1-m03`.
2. Sube 2 o 3 archivos de texto de menos de 10 KB, uno bajo el prefijo `pergaminos/`.
3. Lista los objetos.
4. Verifica.
5. Hace la limpieza.

**Costo:** `low`. Unos 5 PUT, unos 5 LIST/GET y unos 20 KB durante menos de 1 día; menos de USD 0,01 en créditos. En A dentro de los 12 meses queda cubierto.

**Checks del verificador:**

| Check | Qué comprueba | Llamada SDK → acción IAM |
|---|---|---|
| `bucket-exists` | Existe exactamente un bucket con el prefijo `aq-n1-m03-` | `S3 ListBuckets` → `s3:ListAllMyBuckets` |
| `bucket-region` | `LocationConstraint` coincide con la región del perfil | `S3 GetBucketLocation` → `s3:GetBucketLocation` |
| `bucket-tagged` | Etiqueta `aws-quest:mission=n1-m03` | `S3 GetBucketTagging` → `s3:GetBucketTagging` |
| `objects-present` | Hay 2 o más objetos, al menos uno bajo `pergaminos/`, todos de 1 MB o menos y `StorageClass = STANDARD` | `S3 ListObjectsV2` → `s3:ListBucket` |
| `still-private` | Las 4 opciones de BPA del bucket activas e `IsPublic = false` (o sin política) | `S3 GetPublicAccessBlock` → `s3:GetBucketPublicAccessBlock`; `GetBucketPolicyStatus` → `s3:GetBucketPolicyStatus` |

**Permisos IAM de lectura:** `s3:ListAllMyBuckets`, `s3:GetBucketLocation`, `s3:GetBucketTagging`, `s3:ListBucket`, `s3:GetBucketPublicAccessBlock`, `s3:GetBucketPolicyStatus`.

**Limpieza:**
- Comandos: `aws s3 rm s3://aq-n1-m03-<sufijo> --recursive` y `aws s3 rb s3://aq-n1-m03-<sufijo>`.
- **Verificador de limpieza (`n1-m03-teardown`):** ningún bucket con el prefijo `aq-n1-m03-` en `S3 ListBuckets` (`s3:ListAllMyBuckets`). Si quedara uno, `HeadBucket` (`s3:ListBucket`) confirma el estado.
- Bonus: +50 XP.

#### `n1-m06` — Las Runas de Acceso

**Qué hace el alumno:**
1. Activa el **BPA de cuenta** (las 4 opciones).
2. Crea el bucket `aq-n1-m06-<sufijo>` y confirma Object Ownership "Bucket owner enforced" y SSE-S3 por defecto.
3. Aplica una política de bucket que deniega todo request sin TLS.
4. Sube `secreto.txt`.
5. Genera una URL prefirmada de GET con vencimiento de 3600 s o menos.
6. Pasa la URL al verificador con `--param url=...`. La CLI **no** guarda la URL en el recibo.

**Costo:** `low`. Menos de USD 0,01.

**Checks del verificador:**

| Check | Qué comprueba | Llamada SDK → acción IAM |
|---|---|---|
| `account-bpa` | BPA de cuenta con las 4 opciones en `true` (C: `skipped` si la SCP lo impide; a validar) | `S3Control GetPublicAccessBlock` (AccountId) → `s3:GetAccountPublicAccessBlock` |
| `bucket-bpa` | BPA del bucket con las 4 opciones en `true` | `S3 GetPublicAccessBlock` → `s3:GetBucketPublicAccessBlock` |
| `ownership-enforced` | `ObjectOwnership = BucketOwnerEnforced` | `S3 GetBucketOwnershipControls` → `s3:GetBucketOwnershipControls` |
| `default-encryption` | `SSEAlgorithm = AES256` (SSE-S3) | `S3 GetBucketEncryption` → `s3:GetEncryptionConfiguration` |
| `tls-only-policy` | La política tiene un `Deny` con `Condition.Bool."aws:SecureTransport" = "false"` sobre el bucket y sus objetos | `S3 GetBucketPolicy` → `s3:GetBucketPolicy` |
| `not-public` | `PolicyStatus.IsPublic = false` | `S3 GetBucketPolicyStatus` → `s3:GetBucketPolicyStatus` |
| `presigned-shape` | La URL apunta al bucket correcto, tiene `X-Amz-Expires` de 3600 o menos y está firmada con SigV4 | Local: se analiza la URL, sin llamada a AWS |
| `presigned-works` *(net:)* | HTTP GET a la URL prefirmada responde 200 | HTTP sin credenciales del verificador. Cuesta 1 GET en créditos (despreciable) |
| `anonymous-denied` *(net:)* | HTTP GET anónimo a `https://<bucket>.s3.<REGION>.amazonaws.com/secreto.txt` responde 403 | HTTP anónimo. Desde 2024, el 403 originado fuera de la cuenta no se cobra |

**Permisos IAM de lectura:** `s3:GetAccountPublicAccessBlock`, `s3:GetBucketPublicAccessBlock`, `s3:GetBucketOwnershipControls`, `s3:GetEncryptionConfiguration`, `s3:GetBucketPolicy`, `s3:GetBucketPolicyStatus`, `s3:ListAllMyBuckets`.

**Limpieza:**
- Borrar el objeto y el bucket.
- **El BPA de cuenta se deja activo**: protege el resto del curso y no tiene costo.
- **Verificador de limpieza:** ningún bucket con el prefijo `aq-n1-m06-` (`s3:ListAllMyBuckets`).
- Bonus: +50 XP.

**A validar por el usuario en cuenta real:** que el BPA de cuenta se pueda configurar en C.

#### `n1-m08` — El Cronista

**Qué hace el alumno:**
1. Crea el bucket `aq-n1-m08-<sufijo>` y habilita el versionado.
2. Sube `cronica.txt` dos veces con contenido distinto y después lo borra (se crea un *delete marker*).
3. Configura el ciclo de vida:
   - `NoncurrentVersionExpiration` a 1 día;
   - `ExpiredObjectDeleteMarker = true`;
   - `AbortIncompleteMultipartUpload` a 1 día;
   - **sin transiciones**.

**Costo:** `low`. Menos de USD 0,01.

**Checks del verificador:**

| Check | Qué comprueba | Llamada SDK → acción IAM |
|---|---|---|
| `versioning-enabled` | `Status = Enabled` | `S3 GetBucketVersioning` → `s3:GetBucketVersioning` |
| `versions-present` | `cronica.txt` tiene 2 versiones o más y al menos un *delete marker* | `S3 ListObjectVersions` → `s3:ListBucketVersions` |
| `lifecycle-noncurrent` | Hay una regla `Enabled` con `NoncurrentVersionExpiration.NoncurrentDays` de 7 o menos | `S3 GetBucketLifecycleConfiguration` → `s3:GetLifecycleConfiguration` |
| `lifecycle-mpu` | Hay una regla con `AbortIncompleteMultipartUpload.DaysAfterInitiation` de 7 o menos | Ídem |
| `no-transitions` | Ninguna regla tiene `Transitions` ni `NoncurrentVersionTransitions` (protección de costo) | Ídem |
| `no-orphan-mpu` | `ListMultipartUploads` vacío | `S3 ListMultipartUploads` → `s3:ListBucketMultipartUploads` |

**Permisos IAM de lectura:** `s3:GetBucketVersioning`, `s3:ListBucketVersions`, `s3:GetLifecycleConfiguration`, `s3:ListBucketMultipartUploads`, `s3:ListAllMyBuckets`.

**Limpieza:**
- Comandos: vaciar con el botón **Empty** de la consola, o con `aws s3api list-object-versions` + `aws s3api delete-objects` borrando versiones y *delete markers*. Después, `aws s3 rb`.
- La lección avisa que `aws s3 rm --recursive` **no alcanza**.
- **Verificador de limpieza:** ningún bucket con el prefijo `aq-n1-m08-` (`s3:ListAllMyBuckets`).
- Bonus: +50 XP.

### 3.6 Jefe de N1 — El Dragón del Bucket Público

**Criatura:** un dragón que se alimenta de buckets abiertos al mundo y escupe facturas y titulares. Solo lo vence quien sirve su tesoro al reino sin abrir la bóveda.

**Enunciado:** "Desplegá el sitio del reino (un `index.html` con la marca `<meta name="aws-quest" content="n1-boss">`) en un bucket **privado** `aq-n1-boss-<sufijo>`, servido **solo** por una distribución de CloudFront con OAC y HTTPS.
- Nada de *website endpoint*.
- Nada de `Principal: "*"`.
- Nada de plan de tarifa plana.

Ejecutá `aws-quest verify n1-boss --param distribution=<ID>`."

**Costo:** `low`.
- S3: unos pocos KB y decenas de requests, menos de USD 0,01 en créditos.
- CloudFront: decenas de requests, dentro del always free (10 millones por mes).
- **Advertencia en la misión:** si la consola ofrece un plan de tarifa plana al crear la distribución, elegir *pay-as-you-go*.

**Checks de victoria:**

| Check | Qué comprueba | Llamada SDK → acción IAM |
|---|---|---|
| `bucket-private-bpa` | BPA del bucket con las 4 opciones en `true` | `S3 GetPublicAccessBlock` → `s3:GetBucketPublicAccessBlock` |
| `account-bpa` | BPA de cuenta activo (C: `skipped` si no aplica) | `S3Control GetPublicAccessBlock` → `s3:GetAccountPublicAccessBlock` |
| `not-public` | `IsPublic = false` | `S3 GetBucketPolicyStatus` → `s3:GetBucketPolicyStatus` |
| `policy-oac-only` | Toda sentencia `Allow` tiene `Principal.Service = cloudfront.amazonaws.com`, acción `s3:GetObject` y `Condition.StringEquals."AWS:SourceArn"` igual al ARN de la distribución. No hay `Principal: "*"` con `Allow` | `S3 GetBucketPolicy` → `s3:GetBucketPolicy` |
| `ownership-enforced` | `BucketOwnerEnforced` | `S3 GetBucketOwnershipControls` → `s3:GetBucketOwnershipControls` |
| `no-website-endpoint` | `GetBucketWebsite` devuelve `NoSuchWebsiteConfiguration` | `S3 GetBucketWebsite` → `s3:GetBucketWebsite` |
| `distribution-deployed` | `Enabled = true` y `Status = Deployed` | `CloudFront GetDistribution` → `cloudfront:GetDistribution` |
| `origin-is-s3-rest` | El dominio del origen es `<bucket>.s3.<REGION>.amazonaws.com` (REST, no website) y `OriginAccessControlId` no está vacío | Ídem |
| `oac-sigv4-always` | `SigningProtocol = sigv4`, `SigningBehavior = always` y `OriginAccessControlOriginType = s3` | `CloudFront GetOriginAccessControl` → `cloudfront:GetOriginAccessControl` |
| `https-enforced` | `DefaultCacheBehavior.ViewerProtocolPolicy` es `redirect-to-https` o `https-only` | `CloudFront GetDistribution` |
| `root-object` | `DefaultRootObject = index.html` | Ídem |
| `no-edge-lambdas` | `LambdaFunctionAssociations.Quantity = 0` en todos los comportamientos (lista negra) | Ídem |
| `site-served` *(net:)* | `GET https://<dominio>.cloudfront.net/` responde 200 y contiene la marca `aws-quest` | HTTP anónimo |
| `bucket-direct-denied` *(net:)* | `GET https://<bucket>.s3.<REGION>.amazonaws.com/index.html` responde 403 | HTTP anónimo; 403 externo, no se cobra |

**Lo que no se puede comprobar con lectura:** no identifiqué en `GetDistribution` un campo documentado que indique si la distribución está suscrita a un plan de tarifa plana. Se mitiga de dos formas: una advertencia explícita en la misión, y la limpieza, que falla de forma visible si hay un plan (la distribución no se deja borrar). Lo detalla la decisión D10.

**Permisos IAM de lectura:** los de `n1-m06`, más `s3:GetBucketWebsite`, `cloudfront:GetDistribution`, `cloudfront:GetOriginAccessControl`, `cloudfront:ListDistributions` y `cloudfront:ListOriginAccessControls`.

**Limpieza** (orden obligatorio):
1. Deshabilitar la distribución.
2. Esperar `Deployed`.
3. Borrar la distribución.
4. Borrar el OAC.
5. Vaciar y borrar el bucket.

**Verificador de limpieza (`n1-boss-teardown`):**
- `CloudFront GetDistribution` con el ID devuelve `NoSuchDistribution` (`cloudfront:GetDistribution`).
- `ListDistributions` no tiene ninguna con origen `aq-n1-boss-*` (`cloudfront:ListDistributions`).
- `ListOriginAccessControls` no tiene ninguno llamado `aq-n1-boss*` (`cloudfront:ListOriginAccessControls`).
- `ListBuckets` sin el prefijo `aq-n1-boss-` (`s3:ListAllMyBuckets`).
- Bonus: +150 XP.

**Insignia:** `matadragones` — "Matadragones: venciste al Dragón del Bucket Público".

**A validar por el usuario en cuenta real (C):** que se pueda crear la distribución con OAC desde una cuenta C.

---

## 4. N2 — La Forja (cómputo)

**Objetivo:**
- Lanzar y terminar una EC2 `t3.micro` de forma segura: IMDSv2, security group mínimo, user data y créditos de CPU en modo `standard`.
- Escribir, desplegar y observar funciones Lambda en TypeScript con el SDK v3: rol de ejecución, variables, logs con retención y function URL con `AWS_IAM`.

**Árbol de habilidades:** `ec2`, `vpc-basics`, `lambda`, `iam` (roles de servicio), `cloudwatch-logs`.

**Modo de práctica:** AWS CLI + SDK v3 (TS/Node).

**Lo que no se toca:**
- Elastic IP, NAT Gateway, load balancers e instancias que no sean `t3.micro`.
- Spot y RI.
- Provisioned Concurrency.
- Function URL con `AuthType NONE`.
- Snapshots EBS.

**Costo EC2:**
- IPv4 pública: **USD 0,005 por hora** (dato verificado).
- Instancia `t3.micro`: tarifa on-demand de la región, que no está en free-tier.md; validar en la [página de precios](https://aws.amazon.com/ec2/pricing/on-demand/).
- Volumen raíz gp3 de 8 GB.
- Con una vida máxima de 60 minutos se estima **del orden de USD 0,02 en créditos por misión**; validar la tarifa regional.
- En A dentro de los 12 meses lo cubren las 750 h; en A fuera de los 12 meses **se cobra de verdad**.

| id | Título temático / técnico | Tipo | Prerreq. | Min | XP | Servicios | Modo | Riesgo | Verificador (checks → llamada) · Limpieza |
|---|---|---|---|---|---|---|---|---|---|
| `n2-m01` | El Yunque / EC2: AMI, tipos *free-tier-eligible*, EBS, IPv4 y modo Unlimited | lesson | `n1-boss` | 20 | 50 | EC2, EBS, VPC | — | `none` | — |
| `n2-m02` | El Escudo de la Forja / Security groups, key pairs frente a EC2 Instance Connect, user data e IMDSv2 | lesson | `n2-m01` | 20 | 50 | EC2 | — | `none` | — |
| `n2-m03` | Ensayo en la Fragua / Terminal simulada: `describe-images --filters free-tier-eligible`, `run-instances --dry-run`, waiters, `terminate-instances` | terminal-sim | `n2-m02` | 20 | 100 | EC2 | simulado | `none` | — |
| `n2-m04` | Oráculo del Yunque / Quiz de EC2 y costos de IPv4 y EBS | quiz | `n2-m03` | 10 | 75 | — | — | `none` | — |
| `n2-m05` | El Yunque Efímero / `t3.micro` con user data que sirve una página, IMDSv2 obligatorio, CPU credits `standard` y SG solo con 80/tcp | practice | `n2-m04` | 40 | 200 (+50) | EC2, EBS, VPC | cli + sdk | `watch`: IPv4 a USD 0,005/h + `t3.micro` + EBS; máx. 60 min, unos USD 0,02 en créditos (validar tarifa) | **Checks:** tipo `t3.micro`, `MetadataOptions.HttpTokens = required`, tags y `DeleteOnTermination = true` → `EC2 DescribeInstances` (`ec2:DescribeInstances`); `CpuCredits = standard` → `DescribeInstanceCreditSpecifications`; sin `0.0.0.0/0` en 22/tcp → `DescribeSecurityGroupRules`; user data presente → `DescribeInstanceAttribute` (userData); sin EIP → `DescribeAddresses`; *net:* GET a la IP pública responde 200 con la marca. **Limpieza:** `terminate-instances` y `delete-security-group`. El verificador comprueba instancia `terminated` (`DescribeInstances`), ningún volumen con la etiqueta (`DescribeVolumes`), ningún SG `aq-n2-m05-*` (`DescribeSecurityGroups`) y ninguna EIP (`DescribeAddresses`) |
| `n2-m06` | El Gólem de Arcilla / Lambda: handler, runtime Node LTS, rol de ejecución, variables, logs y retención | lesson | `n2-m01` | 20 | 50 | Lambda, IAM, CloudWatch Logs | — | `none` | — |
| `n2-m07` | Ensayo del Gólem / Terminal simulada: `iam create-role`, `lambda create-function`, `invoke`, `logs put-retention-policy`, `logs tail` | terminal-sim | `n2-m06` | 15 | 100 | Lambda, Logs | simulado | `none` | — |
| `n2-m08` | Despertar al Gólem / Lambda TS desplegada con SDK v3; variable `STAGE`; log group creado antes con retención de 1 día; invocada al menos una vez | practice | `n2-m07` | 35 | 200 (+50) | Lambda, IAM, Logs | sdk | `none`: Lambda y Logs always free | **Checks:** runtime `nodejs*` y rol → `Lambda GetFunctionConfiguration` (`lambda:GetFunctionConfiguration`); `Environment.Variables.STAGE` → ídem; sin Provisioned Concurrency → `ListProvisionedConcurrencyConfigs`; `retentionInDays = 1` → `Logs DescribeLogGroups` (`logs:DescribeLogGroups`); al menos 1 *log stream* → `DescribeLogStreams`; rol con solo `AWSLambdaBasicExecutionRole` → `IAM ListAttachedRolePolicies`. **Limpieza:** borrar función, log group y rol. El verificador comprueba `GetFunction` → `ResourceNotFound`, `DescribeLogGroups` sin el prefijo y `GetRole` → `NoSuchEntity` |
| `n2-m09` | La Campana del Gólem / Function URL con `AuthType = AWS_IAM`, invocada con un request firmado SigV4 desde el SDK; concurrencia reservada de 2 | practice | `n2-m08` | 30 | 200 (+50) | Lambda, IAM | sdk | `none`. En B/C completa la actividad de USD 20 de crédito "Lambda con function URL" | **Checks:** `AuthType = AWS_IAM` → `GetFunctionUrlConfig` (`lambda:GetFunctionUrlConfig`); concurrencia reservada de 5 o menos → `GetFunctionConcurrency`; la política de recurso no tiene `Principal: "*"` sin condición → `Lambda GetPolicy`; retención de logs → `DescribeLogGroups`; *(opcional)* actividad `COMPLETED` → `freetier:ListAccountActivities`. **Limpieza:** borrar la URL, la función, el rol y el log group. El verificador usa las mismas llamadas esperando `ResourceNotFound` |
| `n2-boss` | El Wyrm de Hierro / Una EC2 `t3.micro` "forja" + una Lambda "centinela" que la detiene con permisos limitados por etiqueta | boss | `n2-m05`, `n2-m09` | 60 | 500 (+150) | EC2, Lambda, IAM, Logs | sdk | `watch`: como `n2-m05` (máx. 60 min) | Ver la sección 8 |

XP: 3 × 50 + 2 × 100 + 75 + 3 × 200 + 500 = **1.525**. Bonus: +300.

**A validar por el usuario en cuenta real:**
- Que el lanzamiento de `t3.micro` no sea rechazado en el Free plan (free-tier.md §4.11.1).
- La tarifa horaria regional de `t3.micro`.

---

## 5. N3 — Los Archivos (datos)

**Objetivo:**
- Modelar datos en DynamoDB con claves de partición y de orden, Query frente a Scan, GSI, TTL y escrituras condicionales, siempre en **modo aprovisionado dentro de 25 WCU y 25 RCU totales**.
- Entender RDS (motores, Multi-AZ, snapshots y costos) **solo en teoría y con terminal simulada**.

**Árbol:** `dynamodb`, `data-modeling`, `rds-theory`.

**Modo:** CLI + SDK v3.

**Por qué RDS no tiene práctica real:**
- En cuentas nuevas, cada hora encendida consume créditos.
- En A fuera de los 12 meses se cobra.
- Los snapshots finales y Multi-AZ son trampas frecuentes.
- La actividad de crédito de RDS (USD 20) no compensa el riesgo de dejarlo encendido.
- La terminal simulada cubre el ciclo completo: crear, conectar, borrar con `--skip-final-snapshot`.

**Lo que no se toca:**
- DynamoDB on-demand, clase Standard-IA y auto scaling.
- PITR y backups.
- Global tables.
- Cualquier instancia RDS real.

| id | Título temático / técnico | Tipo | Prerreq. | Min | XP | Servicios | Modo | Riesgo | Verificador (checks → llamada) · Limpieza |
|---|---|---|---|---|---|---|---|---|---|
| `n3-m01` | Los Anaqueles / DynamoDB: tabla, ítem, PK/SK, tipos y consistencia | lesson | `n2-boss` | 20 | 50 | DynamoDB | — | `none` | — |
| `n3-m02` | La Medida del Escriba / Capacidad aprovisionada frente a on-demand, free tier de 25 WCU/RCU (incluye GSI), auto scaling y clase de tabla | lesson | `n3-m01` | 15 | 50 | DynamoDB | — | `none` | — |
| `n3-m03` | Ensayo del Escriba / Terminal simulada: `create-table --billing-mode PROVISIONED`, `put-item`, `get-item`, `query`, `scan`, `delete-table` | terminal-sim | `n3-m02` | 15 | 100 | DynamoDB | simulado | `none` | — |
| `n3-m04` | El Primer Códice / Tabla `aq-n3-m04-codice` con 5 WCU / 5 RCU, Standard; 3 ítems escritos con el SDK | practice | `n3-m03` | 30 | 200 (+50) | DynamoDB | sdk | `none` | **Checks:** `BillingModeSummary` PROVISIONED o ausente, `TableClass = STANDARD` y suma de WCU/RCU de 25 o menos en todas las tablas y GSI → `DynamoDB ListTables` + `DescribeTable` (`dynamodb:ListTables`, `dynamodb:DescribeTable`); sin auto scaling → `ApplicationAutoScaling DescribeScalableTargets` (namespace dynamodb; `application-autoscaling:DescribeScalableTargets`); ítem `quest#n3` presente → `GetItem` (`dynamodb:GetItem` limitado a `table/aq-*`; ver D7). **Limpieza:** `delete-table`. El verificador espera `ResourceNotFoundException` en `DescribeTable` |
| `n3-m05` | Los Índices Secretos / Query frente a Scan, GSI y LSI, proyecciones, TTL, escrituras condicionales e introducción a *single-table design* | lesson | `n3-m02` | 25 | 50 | DynamoDB | — | `none` | — |
| `n3-m06` | El Índice del Bibliotecario / GSI de 1/1 sobre la tabla de `n3-m04` (recreada), TTL habilitado y Query por GSI con el SDK | practice | `n3-m04`, `n3-m05` | 30 | 200 (+50) | DynamoDB | sdk | `none` | **Checks:** GSI `ACTIVE` con capacidad aprovisionada y suma total de 25 o menos → `DescribeTable`; TTL `ENABLED` → `DescribeTimeToLive` (`dynamodb:DescribeTimeToLive`); PITR deshabilitado → `DescribeContinuousBackups` (`dynamodb:DescribeContinuousBackups`). **Limpieza:** `delete-table`; mismo check |
| `n3-m07` | Oráculo de los Archivos / Quiz de modelado, capacidad y costos | quiz | `n3-m06` | 10 | 75 | — | — | `none` | — |
| `n3-m08` | Las Criptas de Piedra / RDS: motores, `db.t3.micro`/`db.t4g.micro`, Multi-AZ, snapshots, Aurora y costos en cuentas nuevas y legadas | lesson | `n3-m01` | 20 | 50 | RDS | — | `none` | — |
| `n3-m09` | Ensayo en la Cripta / Terminal simulada: `rds create-db-instance` (Single-AZ, 20 GB), `describe-db-instances`, `delete-db-instance --skip-final-snapshot`, `describe-db-snapshots` | terminal-sim | `n3-m08` | 15 | 100 | RDS | simulado | `none` | — |
| `n3-boss` | La Hidra de las Mil Consultas / Registro de misiones con *single-table design*, GSI y escritura condicional idempotente | boss | `n3-m07`, `n3-m09` | 60 | 500 (+150) | DynamoDB | sdk | `none` | Ver la sección 8 |

XP: 4 × 50 + 2 × 100 + 2 × 200 + 75 + 500 = **1.375**. Bonus: +250.

---

## 6. N4 — Los Mensajeros (serverless integrado)

**Objetivo:**
- Desacoplar servicios con SQS (DLQ, *long polling*), SNS (*fan-out* y filtros) y EventBridge (reglas y Scheduler).
- Exponer una API con API Gateway **HTTP API**, más barata que REST (free-tier.md).

**Árbol:** `sqs`, `sns`, `eventbridge`, `api-gateway`, `lambda`.

**Modo:** CLI + SDK v3.

**Lo que no se toca:**
- SNS por SMS.
- Caché de REST API.
- Archive y replay, Pipes y API destinations de EventBridge.
- SQS FIFO en prácticas: no está confirmado si consume el free tier (free-tier.md §5.12).

| id | Título temático / técnico | Tipo | Prerreq. | Min | XP | Servicios | Modo | Riesgo | Verificador (checks → llamada) · Limpieza |
|---|---|---|---|---|---|---|---|---|---|
| `n4-m01` | La Posta de Palomas / SQS: standard frente a FIFO, visibilidad, DLQ, *long polling* y costo por request de 64 KB | lesson | `n3-boss` | 20 | 50 | SQS | — | `none` | — |
| `n4-m02` | El Palomar / Cola `aq-n4-m02-cola` + DLQ (`maxReceiveCount = 3`), *long polling* de 20 s; enviar y recibir con el SDK | practice | `n4-m01` | 30 | 200 (+50) | SQS | sdk | `none` | **Checks:** `RedrivePolicy` hacia la DLQ, `ReceiveMessageWaitTimeSeconds` de 10 o más y `MessageRetentionPeriod` de 1 día o menos → `SQS ListQueues` + `GetQueueAttributes` (`sqs:ListQueues`, `sqs:GetQueueAttributes`). **Limpieza:** `delete-queue` x2; `ListQueues` (prefijo `aq-n4-m02`) vacío |
| `n4-m03` | El Pregonero / SNS: topics, suscripciones, *fan-out* a SQS y Lambda, *filter policies* y por qué no SMS | lesson | `n4-m01` | 15 | 50 | SNS | — | `none` | — |
| `n4-m04` | El Pregón Filtrado / Topic `aq-n4-m04` → 2 colas SQS con *filter policy* distinta; política de cola con `aws:SourceArn` | practice | `n4-m02`, `n4-m03` | 30 | 200 (+50) | SNS, SQS | sdk | `none` | **Checks:** 2 suscripciones `sqs` → `SNS ListSubscriptionsByTopic`; `FilterPolicy` presente → `GetSubscriptionAttributes` (`sns:GetSubscriptionAttributes`); política de cola con `aws:SourceArn` igual al topic → `SQS GetQueueAttributes` (Policy). **Limpieza:** borrar topic y colas; `ListTopics`/`ListQueues` sin el prefijo |
| `n4-m05` | El Reloj del Campanario / EventBridge: bus por defecto, patrones de eventos, Scheduler y costo de eventos custom | lesson | `n4-m03` | 15 | 50 | EventBridge | — | `none` | — |
| `n4-m06` | La Campanada / EventBridge Scheduler `rate(5 minutes)` → Lambda, con DLQ y ventana flexible; retención de logs de 1 día; se desactiva a los 30 min | practice | `n4-m05` | 40 | 200 (+50) | Scheduler, Lambda, SQS, Logs | sdk | `none`: Scheduler tiene 14 millones gratis | **Checks:** `ScheduleExpression`, `Target.Arn` de la Lambda y `DeadLetterConfig` → `Scheduler GetSchedule` (`scheduler:GetSchedule`); `retentionInDays = 1` → `DescribeLogGroups`; 2 o más *log streams* → `DescribeLogStreams`. **Limpieza:** borrar schedule, Lambda, rol, log group y DLQ; `ListSchedules` sin el prefijo y `GetFunction` → `ResourceNotFound` |
| `n4-m07` | Las Puertas del Reino / API Gateway: REST frente a HTTP API, rutas, integraciones, *stages*, *throttling*, CORS, autorización IAM/JWT y costos | lesson | `n4-m01` | 20 | 50 | API Gateway | — | `none` | — |
| `n4-m08` | Ensayo de las Puertas / Terminal simulada: `apigatewayv2 create-api`, `create-integration`, `create-route`, `create-stage`, `lambda add-permission`, `curl` | terminal-sim | `n4-m07` | 20 | 100 | API Gateway, Lambda | simulado | `none` | — |
| `n4-m09` | Oráculo de los Mensajeros / Quiz de patrones de integración y costos | quiz | `n4-m06`, `n4-m08` | 10 | 75 | — | — | `none` | — |
| `n4-boss` | La Quimera de Tres Cabezas / HTTP API `POST /pedidos` → Lambda → SQS → Lambda consumidora → DynamoDB aprovisionada | boss | `n4-m04`, `n4-m09` | 75 | 500 (+150) | API Gateway, Lambda, SQS, DynamoDB, Logs | sdk | `low`: el free tier de API Gateway en cuentas nuevas no está confirmado (free-tier.md §5.4); con menos de 100 llamadas el costo es despreciable | Ver la sección 8 |

XP: 4 × 50 + 3 × 200 + 100 + 75 + 500 = **1.475**. Bonus: +300.

**A validar por el usuario en cuenta real:**
- Cuánto crédito consume API Gateway HTTP en una cuenta nueva.
- Que SNS email funcione en la región asignada (free-tier.md §4.11).

---

## 7. N5 — La Ciudadela (operación)

**Objetivo:**
- Observar con CloudWatch (métricas, alarmas estándar, *metric filters*, Logs Insights con conciencia de costo).
- Aplicar IAM avanzado (evaluación completa, *permission boundaries*, condiciones y ABAC, políticas de recurso, SCP como concepto).
- Recrear con **CDK** lo construido.
- Cerrar el curso con un inventario de recursos huérfanos.

**Árbol:** `cloudwatch`, `iam-advanced`, `cdk`, `cloudformation`.

**Modo:** CDK (TS), con CLI para inspeccionar.

**Lo que no se toca:**
- Alarmas compuestas o de alta resolución, y más de 10 alarmas.
- Más de 3 dashboards.
- Funciones pagas de IAM Access Analyzer.
- Claves KMS del cliente: si existe un bootstrap viejo con clave, re-bootstrap con `--no-bootstrap-customer-key`.
- Organizations y SCP propias (solo teoría).

**Costo de `cdk bootstrap`:**
- Bucket S3 de assets (créditos o costo, mínimo) y repositorio ECR, que cobra almacenamiento solo si hay imágenes; el curso no usa imágenes.
- El curso usa activos de pocos KB, así que se estima **menos de USD 0,01 por mes**.
- Se limpia en `n5-m09`.

| id | Título temático / técnico | Tipo | Prerreq. | Min | XP | Servicios | Modo | Riesgo | Verificador (checks → llamada) · Limpieza |
|---|---|---|---|---|---|---|---|---|---|
| `n5-m01` | Las Torres de Vigía / CloudWatch: métricas, alarmas (estados, períodos, resolución), logs, retención, Insights, dashboards y trampas de costo | lesson | `n4-boss` | 20 | 50 | CloudWatch | — | `none` | — |
| `n5-m02` | El Cuerno de Alarma / Lambda que falla a propósito; *metric filter* `ERROR`; alarma estándar sobre `Errors` → SNS email; retención de 1 día | practice | `n5-m01` | 35 | 200 (+50) | CloudWatch, Logs, SNS, Lambda | sdk | `none` | **Checks:** alarma con `Period` de 60 s o más, sin `Metrics[]` de expresión ni compuesta, y con acción SNS → `CloudWatch DescribeAlarms`; total de alarmas en la región de 10 o menos → ídem; *metric filter* presente → `Logs DescribeMetricFilters` (`logs:DescribeMetricFilters`); historial de estado `ALARM` → `DescribeAlarmHistory` (`cloudwatch:DescribeAlarmHistory`); retención → `DescribeLogGroups`. **Limpieza:** borrar alarma, filtro, log group, Lambda, rol y topic; `DescribeAlarms` y `DescribeLogGroups` sin el prefijo |
| `n5-m03` | Las Leyes del Reino / IAM avanzado: evaluación completa, *boundaries*, condiciones, ABAC, políticas de recurso, SCP (incluidas las de la nueva experiencia) y Access Analyzer gratuito frente al pago | lesson | `n5-m01` | 25 | 50 | IAM | — | `none` | — |
| `n5-m04` | El Límite del Vasallo / Rol `aq-n5-m04-vasallo` con *permission boundary* y política con condición `aws:ResourceTag` | practice | `n5-m03` | 30 | 200 (+50) | IAM | cli + sdk | `none` | **Checks:** `PermissionsBoundary` presente → `IAM GetRole`; la simulación devuelve `allowed` para la acción dentro del *boundary* y `implicitDeny` o `explicitDeny` fuera de él → `SimulatePrincipalPolicy`; la política tiene `Condition` con `aws:ResourceTag` → `GetPolicyVersion`. **Limpieza:** borrar rol y políticas; `GetRole` → `NoSuchEntity` y `ListPolicies` (Scope Local) sin el prefijo (`iam:ListPolicies`) |
| `n5-m05` | Oráculo de las Leyes / Quiz de IAM avanzado y CloudWatch | quiz | `n5-m02`, `n5-m04` | 10 | 75 | — | — | `none` | — |
| `n5-m06` | El Grimorio / CDK: app, stack, *constructs* L1/L2/L3, `synth`, `diff`, `deploy`, `destroy`, `RemovalPolicy`, bootstrap y sus costos, *drift* | lesson | `n5-m01` | 25 | 50 | CDK, CloudFormation | — | `none` | — |
| `n5-m07` | Ensayo del Grimorio / Terminal simulada: `cdk init app --language typescript`, `cdk bootstrap`, `cdk synth`, `cdk diff`, `cdk deploy`, `cdk destroy`, `cloudformation describe-stacks` | terminal-sim | `n5-m06` | 20 | 100 | CDK | simulado | `none` | — |
| `n5-m08` | El Primer Conjuro / `cdk bootstrap` + stack `AqN5M08` con una Lambda y un `LogGroup` explícito con retención de 1 día | practice | `n5-m07` | 40 | 200 (+50) | CDK, CloudFormation, S3, ECR, SSM, Lambda | cdk | `low`: bucket de assets de pocos KB | **Checks:** stack `CDKToolkit` en `*_COMPLETE` → `CloudFormation DescribeStacks` (`cloudformation:DescribeStacks`); versión de bootstrap → `SSM GetParameter /cdk-bootstrap/hnb659fds/version` (`ssm:GetParameter`); stack `AqN5M08` `CREATE_COMPLETE` con recursos `AWS::Lambda::Function` y `AWS::Logs::LogGroup` → `ListStackResources`; retención → `DescribeLogGroups`; sin clave KMS de cliente en el bootstrap → `DescribeStackResources` sin `AWS::KMS::Key`. **Limpieza:** `cdk destroy` del stack de la app; `DescribeStacks` → "does not exist". El bootstrap se limpia en `n5-m09` |
| `n5-boss` | El Lich de la Infraestructura Olvidada / Recrear la Quimera de N4 como app CDK con alarmas, retención y mínimo privilegio | boss | `n5-m05`, `n5-m08` | 90 | 500 (+150) | CDK, todo lo anterior | cdk | `low`: como `n4-boss` | Ver la sección 8 |
| `n5-m09` | El Gran Inventario / Auditoría final de recursos huérfanos del curso y desmantelamiento del bootstrap (epílogo) | practice | `n5-boss` | 30 | 200 | Todos | cli | `none` | **Checks** (todo debe estar ausente): instancias no terminadas con `aws-quest:mission` → `EC2 DescribeInstances`; volúmenes → `DescribeVolumes`; EIP → `DescribeAddresses`; NAT → `DescribeNatGateways`; buckets `aq-*` y `cdk-hnb659fds-assets-*` → `S3 ListBuckets`; tablas `aq-*` → `DynamoDB ListTables`; funciones `aq*` → `Lambda ListFunctions`; log groups sin retención → `DescribeLogGroups`; alarmas `aq-*` salvo `aq-billing-alarm` → `DescribeAlarms`; distribuciones con origen `aq-*` → `CloudFront ListDistributions`; stacks `Aq*` y `CDKToolkit` → `DescribeStacks`; repo ECR del bootstrap → `ECR DescribeRepositories`. **Sin limpieza propia**: la misión **es** la limpieza. El presupuesto, la alarma de facturación, el BPA de cuenta y, opcionalmente, `aq-verifier` se conservan |

XP: 3 × 50 + 4 × 200 + 75 + 100 + 500 = **1.625**. Bonus: +300 (m02, m04, m08 y jefe).

**A validar por el usuario en cuenta real:**
- Que `cdk bootstrap` funcione en C (free-tier.md §4.11.3).
- Si el bucket de assets del bootstrap queda retenido al borrar el stack `CDKToolkit`. El check de `n5-m09` lo detecta igual.

---

## 8. Jefes (resumen de los seis)

| Nivel | Criatura | Desafío | Checks de victoria (llamada de lectura) | Insignia |
|---|---|---|---|---|
| N0 | **El Gólem de la Factura Sin Fondo** | Cuenta sellada: root con MFA y sin keys, sin llaves eternas, presupuesto de consumo bruto con alertas, alarma de facturación (A/B-paid) y verificador que no puede escribir | Ver la sección 2.7 (`GetCallerIdentity`, `SimulatePrincipalPolicy`, `GetAccountSummary`, `ListUsers`/`ListAccessKeys`/`GetLoginProfile`/`ListMFADevices`, `DescribeBudgets`/`DescribeNotificationsForBudget`/`DescribeSubscribersForNotification`, `DescribeAlarms`, `ListSubscriptionsByTopic`) | `guardian-murallas` |
| N1 | **El Dragón del Bucket Público** | Sitio estático privado servido por CloudFront con OAC y HTTPS, sin bucket público ni *website endpoint* | Ver la sección 3.6 (`GetPublicAccessBlock`, S3Control `GetPublicAccessBlock`, `GetBucketPolicyStatus`, `GetBucketPolicy`, `GetBucketOwnershipControls`, `GetBucketWebsite`, `GetDistribution`, `GetOriginAccessControl`, *net:* 200 y 403) | `matadragones` |
| N2 | **El Wyrm de Hierro** | Una EC2 `t3.micro` "forja" (user data, IMDSv2, CPU `standard`, etiqueta `aws-quest:mission=n2-boss`) y una Lambda "centinela" con rol que **solo** puede `ec2:DescribeInstances` y `ec2:StopInstances` con condición `aws:ResourceTag/aws-quest:mission = n2-boss`. El alumno invoca la Lambda y esta detiene la instancia | `DescribeInstances` (tipo, IMDSv2, estado `stopped`, `StateTransitionReason` de usuario); `DescribeInstanceCreditSpecifications`; `IAM GetRolePolicy`/`GetPolicyVersion` (condición `aws:ResourceTag`); `SimulatePrincipalPolicy` (`StopInstances` sobre otra instancia sin etiqueta da deny); `DescribeLogGroups` (retención de 1 día); `DescribeLogStreams` (la Lambda corrió). **Limpieza:** terminar la instancia y borrar SG, Lambda, rol y logs. Verifica `DescribeInstances` en `terminated`, `DescribeVolumes`, `GetFunction` y `GetRole` | `domador-del-wyrm` |
| N3 | **La Hidra de las Mil Consultas** | Tabla `aq-n3-boss-registro` con *single-table design* (PK `ALUMNO#`, SK `MISION#`), GSI por estado, escritura condicional idempotente y Query por GSI desde el SDK. Total de 25 WCU/RCU o menos | `ListTables` + `DescribeTable` (aprovisionada, Standard, suma de 25 o menos, GSI `ACTIVE`); `DescribeScalableTargets` (sin auto scaling); `DescribeContinuousBackups` (PITR off); `GetItem` sobre 2 claves que el alumno informa (D7). **Limpieza:** `delete-table`; `DescribeTable` → `ResourceNotFound` | `cazador-de-hidras` |
| N4 | **La Quimera de Tres Cabezas** | HTTP API `POST /pedidos` → Lambda productora → SQS (con DLQ) → Lambda consumidora (*event source mapping*) → DynamoDB aprovisionada. El **alumno** hace el POST y pasa el `pedidoId`: el verificador no escribe | `apigatewayv2 GetApis`/`GetRoutes`/`GetStages` → `apigateway:GET` (HTTP, ruta `POST /pedidos`, *throttling* `DefaultRouteSettings.ThrottlingRateLimit` de 10 o menos); `ListEventSourceMappings` (SQS → consumidora, `Enabled`); `GetQueueAttributes` (`RedrivePolicy`); `DescribeTable` (aprovisionada, de 25 o menos); `GetItem` (el pedido existe); `DescribeLogGroups` (retención de 1 día en las dos Lambdas); `ListProvisionedConcurrencyConfigs` vacío. **Limpieza:** API, Lambdas, mappings, colas, tabla, roles y logs; las mismas llamadas esperando ausencia | `domador-de-quimeras` |
| N5 | **El Lich de la Infraestructura Olvidada** | La Quimera de N4 como app CDK (TS): un stack `AqN5Boss` con alarmas estándar sobre errores de Lambda y edad del mensaje más antiguo en SQS, retención de logs en todos los log groups, roles de mínimo privilegio y tablas aprovisionadas. Antes de verificar, el alumno ejecuta `aws cloudformation detect-stack-drift` (es una operación del alumno, no del verificador) | `DescribeStacks` (`*_COMPLETE`, `DriftInformation.StackDriftStatus = IN_SYNC`); `ListStackResources` (tipos esperados presentes, ningún tipo de la lista negra: `AWS::EC2::NatGateway`, `AWS::ElasticLoadBalancingV2::LoadBalancer`, `AWS::EC2::EIP`, `AWS::KMS::Key`); `DescribeAlarms` (estándar, 10 o menos en total); `DescribeLogGroups` (toda Lambda del stack con retención); `DescribeTable` (aprovisionada, de 25 o menos). **Limpieza:** `cdk destroy`; `DescribeStacks` → inexistente. El inventario final está en `n5-m09` | `archimago` |

---

## 9. Insignias (lista inicial)

| id | Nombre | Condición |
|---|---|---|
| `primera-sangre` | Primera Sangre | Primer `aws-quest verify` exitoso de cualquier misión |
| `guardian-murallas` | Guardián de las Murallas | Vencer a `n0-boss` |
| `sin-llaves-eternas` | Sin Llaves Eternas | `n0-m08` con `no-long-lived-keys` en verde: la identidad diaria no usa access keys |
| `vigia-del-tesoro` | Vigía del Tesoro | `n0-m10` con todos los checks aplicables en verde, incluidos los opcionales de su tipo de cuenta |
| `matadragones` | Matadragones | Vencer a `n1-boss` |
| `cronista` | Cronista del Reino | `n1-m08` y su limpieza verificada |
| `domador-del-wyrm` | Domador del Wyrm | Vencer a `n2-boss` |
| `forja-relampago` | Forja Relámpago | Limpieza de `n2-m05` verificada con la instancia terminada antes de 60 minutos desde `LaunchTime`. Se toma de `DescribeInstances`, que muestra instancias terminadas durante un tiempo limitado; si ya no está visible, la insignia no se puede evaluar y no se pierde nada |
| `cazador-de-hidras` | Cazador de Hidras | Vencer a `n3-boss` |
| `domador-de-quimeras` | Domador de Quimeras | Vencer a `n4-boss` |
| `archimago` | Archimago de la Nube | Vencer a `n5-boss` |
| `austero-n1` … `austero-n5` | Austero (nivel N) | Todas las limpiezas del nivel N verificadas, incluido el jefe. N0 no tiene, porque no crea recursos con costo |
| `austero-supremo` | Austero Supremo | `n5-m09` en verde: ningún recurso huérfano del curso |
| `oraculo-perfecto` | Oráculo Perfecto | Todos los quizzes de un nivel al 100 % en el primer intento y sin pistas |
| `sin-pistas` | Mente Clara | Completar 10 quizzes o terminales simuladas sin usar pistas |
| `racha-3` | Constancia | Racha de 3 días seguidos con al menos una misión completada |
| `racha-7` | Juramento Semanal | Racha de 7 días |
| `racha-30` | Voto de la Orden | Racha de 30 días |
| `cartografo` | Cartógrafo | Completar la "Declaración de linaje" (`n0-m01`) y que el `plan-matches` de `n0-m07` coincida |

---

## 10. Política IAM del perfil verificador (`aq-verifier-readonly`)

### 10.1 Acciones consolidadas de N0 + N1

Todas son de nivel Read o List según la referencia oficial de servicios.

| Servicio | Acciones | Resource | Usada en |
|---|---|---|---|
| STS | `GetCallerIdentity` (**no requiere permiso**; se documenta igual) | — | Todos |
| IAM | `GetAccountSummary`, `GetAccountPasswordPolicy`, `ListUsers`, `GetUser`, `GetLoginProfile`, `ListMFADevices`, `ListAccessKeys`, `GetRole`, `ListAttachedRolePolicies`, `ListAttachedUserPolicies`, `ListRolePolicies`, `ListUserPolicies`, `GetPolicy`, `GetPolicyVersion`, `SimulatePrincipalPolicy` | `*` (las de cuenta) o `arn:aws:iam::<ACCOUNT>:role/aq-verifier`, `user/*` y `policy/aq-*` | `n0-m07`, `n0-m08`, `n0-boss` |
| Budgets | `budgets:ViewBudget` (autoriza `DescribeBudgets`, `DescribeNotificationsForBudget` y `DescribeSubscribersForNotification`) | `arn:aws:budgets::<ACCOUNT>:budget/*` | `n0-m10`, `n0-boss` |
| CloudWatch | `cloudwatch:DescribeAlarms`, `cloudwatch:ListMetrics` | `*` | `n0-m10`, `n0-boss` |
| SNS | `sns:GetTopicAttributes`, `sns:ListSubscriptionsByTopic` | `arn:aws:sns:us-east-1:<ACCOUNT>:aq-*` | `n0-m10`, `n0-boss` |
| Free Tier | `freetier:GetAccountPlanState`, `freetier:ListAccountActivities` | `*` | `n0-m07`, `n0-m10` |
| Organizations | `organizations:DescribeOrganization` | `*` | `n0-m07` (informativo) |
| S3 | `s3:ListAllMyBuckets`, `s3:GetAccountPublicAccessBlock` | `*` | N1 |
| S3 | `s3:ListBucket`, `s3:ListBucketVersions`, `s3:ListBucketMultipartUploads`, `s3:GetBucketLocation`, `s3:GetBucketTagging`, `s3:GetBucketPublicAccessBlock`, `s3:GetBucketPolicy`, `s3:GetBucketPolicyStatus`, `s3:GetBucketOwnershipControls`, `s3:GetEncryptionConfiguration`, `s3:GetBucketVersioning`, `s3:GetLifecycleConfiguration`, `s3:GetBucketWebsite` | `arn:aws:s3:::aq-*` | N1 |
| CloudFront | `cloudfront:ListDistributions`, `cloudfront:GetDistribution`, `cloudfront:ListOriginAccessControls`, `cloudfront:GetOriginAccessControl` | `*` | `n1-boss` |

**Notas:**
- **Sin `s3:GetObject`.** El contenido del sitio se comprueba por HTTP anónimo a CloudFront (checks `net:`).
- `budgets:ViewBudget` es la acción vigente. La referencia también lista `aws-portal:ViewBilling` como autorizada para `DescribeBudgets` (modelo de permisos anterior). Si `doctor` recibe `AccessDenied` en una cuenta que no migró a permisos detallados, se agrega esa acción. **A validar por el usuario en cuenta real (A).**
- En C, `iam:GetLoginProfile` puede devolver `AccessDenied` por la SCP (`iam:*LoginProfile*`). El verificador lo trata como `skipped`, no como error de permisos.
- `SimulatePrincipalPolicy` evalúa las políticas de la identidad. El check `cannot-write` se complementa con `policy-readonly`, que analiza el documento.

### 10.2 Cómo crece por nivel

- **Una política administrada por nivel:** `aq-verifier-readonly-n0n1`, `-n2`, `-n3`, `-n4` y `-n5`, todas adjuntas a la misma identidad.
  - Evita superar el tamaño máximo de una política administrada.
  - Deja ver qué agrega cada nivel.
  - Son 5 políticas, debajo de la cuota por defecto de políticas administradas por rol o usuario. Confirmar en [IAM quotas](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_iam-quotas.html) antes de publicar.
- **La primera misión práctica de cada nivel exige adjuntar la política nueva.** `aws-quest doctor` detecta la que falte con `SimulatePrincipalPolicy`.
- Acciones que se agregan por nivel (todas validadas como Read o List):
  - **N2:**
    - `ec2:DescribeInstances`, `DescribeInstanceAttribute`, `DescribeInstanceCreditSpecifications`, `DescribeSecurityGroups`, `DescribeSecurityGroupRules`, `DescribeVolumes`, `DescribeAddresses`, `DescribeImages`;
    - `lambda:GetFunction` (requiere además `lambda:ListTags`), `GetFunctionConfiguration`, `GetFunctionUrlConfig`, `GetFunctionConcurrency`, `GetPolicy`, `ListProvisionedConcurrencyConfigs`;
    - `logs:DescribeLogGroups`, `DescribeLogStreams`;
    - `iam:GetRolePolicy`.
  - **N3:** `dynamodb:ListTables`, `DescribeTable`, `DescribeTimeToLive`, `DescribeContinuousBackups`, `GetItem` (solo `table/aq-*`); `application-autoscaling:DescribeScalableTargets`.
  - **N4:** `sqs:ListQueues`, `GetQueueAttributes`; `sns:ListTopics`, `GetSubscriptionAttributes`; `scheduler:GetSchedule`, `ListSchedules`; `events:ListRules`, `DescribeRule`, `ListTargetsByRule`; `apigateway:GET`; `lambda:ListEventSourceMappings`.
  - **N5:** `cloudwatch:DescribeAlarmHistory`; `logs:DescribeMetricFilters`; `cloudformation:DescribeStacks`, `ListStackResources`, `DescribeStackResources`; `ssm:GetParameter` (solo `/cdk-bootstrap/*`); `ecr:DescribeRepositories`; `ec2:DescribeNatGateways`; `iam:ListPolicies`; `lambda:ListFunctions`.
- **Excluidas a propósito**, aunque AWS las clasifique como Read:
  - `iam:GenerateCredentialReport`, `iam:GenerateServiceLastAccessedDetails` y `cloudformation:DetectStackDrift`, porque inician procesos;
  - `cloudwatch:GetMetricData`, porque tiene costo fuera del free tier de la API.
- **Alternativa descartada:** las políticas administradas `ReadOnlyAccess` o `ViewOnlyAccess`. Son mucho más amplias (`ReadOnlyAccess` permite leer objetos de S3 y datos de DynamoDB de toda la cuenta) y contradicen el requisito de "política IAM mínima".

---

## 11. Validación contra los criterios de aceptación

| Criterio | Cómo se cumple |
|---|---|
| ids únicos | 64 ids con el formato `nX-mYY` o `nX-boss`, sin repetidos (ver las tablas 2.1, 3.1, 4, 5, 6 y 7) |
| Todo prerrequisito existe | Cada prerrequisito apunta a un id de la misma tabla o al jefe anterior. `n0-m01` no tiene prerrequisitos |
| Nada de la lista negra | Cada nivel tiene "Lo que no se toca" y los checks bloquean explícitamente: Lambda@Edge (`no-edge-lambdas`), transiciones de S3, EIP, Provisioned Concurrency, auto scaling y on-demand de DynamoDB, alarmas compuestas o de alta resolución, y tipos de la lista negra en CDK |
| Limpieza verificable | Toda práctica o jefe que crea recursos tiene limpieza con verificador de ausencia (`ListBuckets`, `GetDistribution` → `NoSuchDistribution`, `DescribeInstances` → `terminated`, `DescribeTable` → `ResourceNotFound`, etc.). Las misiones que no crean recursos con costo (`n0-m07`, `n0-m08`, `n0-m10`, `n0-boss`, `n5-m09`) lo declaran |
| Checks con llamada de solo lectura real | Cada check nombra la operación del SDK v3 y su acción IAM, validadas contra la referencia oficial de servicios. Los checks locales y `net:` se marcan como tales |
| N0 bloquea el resto | `n1-m01` requiere `n0-boss`, y este exige `budget-*` y `caller-is-verifier` + `cannot-write` en verde |

---

## 12. Decisiones abiertas para el usuario

| # | Decisión | Opciones | Recomendación |
|---|---|---|---|
| D1 | Identidad del verificador | (a) Rol `aq-verifier` asumido con `role_arn` + `source_profile`; (b) usuario IAM con access key | **(a) en A/B**: sin credenciales de larga duración. **(b) como variante en C** si el encadenamiento desde el Builder ID no funciona. El curso soporta ambas y `doctor` detecta cuál se usa |
| D2 | Identidad diaria para las prácticas | (a) `aws login` (CLI ≥ 2.32.0); (b) access keys de un usuario admin | **(a)**: temporal, sin keys, y habilita la insignia `sin-llaves-eternas`. La terminal simulada enseña el flujo. **A validar en C** |
| D3 | Dónde vive la "Declaración de linaje" (tipo de cuenta y región) | (a) Componente interactivo dentro de la lección `n0-m01`, que emite un evento genérico `course.settings.updated` (clave/valor por curso, sin que el motor sepa de AWS); (b) un nuevo `MissionKind` `onboarding` | **(a)**: no amplía `MissionKind` y mantiene el motor agnóstico. Requiere que el Arquitecto agregue al contrato los "ajustes del curso" leídos por la CLI y el contenido |
| D4 | Checks que no aplican a un tipo de cuenta | (a) Agregar `status: 'passed' \| 'failed' \| 'skipped'` a `CheckResult` y `appliesTo?: AccountType[]` a cada check; (b) un verificador distinto por variante | **(a)**: un solo `verifierId` por misión, variantes declarativas y menos duplicación |
| D5 | Checks HTTP sin credenciales (`net:`) | (a) Permitirlos (GET anónimo, sin firmar con credenciales del alumno) con `--no-network` para desactivarlos; (b) prohibirlos y verificar solo por API | **(a)**: es la única forma de comprobar que el sitio se sirve y que el bucket no responde. No mutan nada y su costo es despreciable o nulo (403 externo). Documentarlo en el ADR de la CLI |
| D6 | `teardown` obligatorio en el contrato `Mission.practice` | (a) Hacerlo opcional (`teardown?`) para misiones que no crean recursos con costo (`n0-m07`, `n0-m08`, `n0-m10`, `n5-m09`); (b) mantenerlo obligatorio con un teardown "no-op" | **(a)**, con una regla del validador de contenido: si `costRisk ≠ 'none'`, el `teardown` es obligatorio |
| D7 | Lecturas de plano de datos en el verificador (`dynamodb:GetItem`) | (a) Permitirlas limitadas a `table/aq-*`; (b) prohibirlas y verificar solo metadatos | **(a)**: sin `GetItem` no se puede comprobar que el SDK escribió, porque `ItemCount` se actualiza con horas de retraso. El alcance a `aq-*` evita leer datos ajenos |
| D8 | Umbral del presupuesto | (a) USD 5 mensual con alertas al 20 % y al 80 % y `IncludeCredit=false` para todos; (b) USD 1 para A/Paid y USD 5 para Free | **(a)**: una sola regla, avisa al primer dólar de consumo bruto. El check acepta cualquier límite de USD 10 o menos |
| D9 | Alarma de facturación | (a) Obligatoria en A y B-paid, opcional en B-free, `skipped` en C; (b) obligatoria en todas las cuentas donde se pueda | **(a)**: en B-free no protege (no hay factura posible) y solo agrega fricción |
| D10 | Plan de tarifa plana de CloudFront en `n1-boss` | (a) Advertencia fuerte, más la limpieza que falla de forma visible si hay plan; (b) investigar una API de lectura del plan antes de construir N1 | **(a) para el MVP**, y que el `aws-verifier-dev` investigue (b) en la Fase 3. Si existe una llamada de lectura documentada, se agrega como check |
| D11 | `mode` de una práctica que usa consola y CLI | (a) `mode` como modo principal y texto que aclara "consola permitida"; (b) cambiar el contrato a `modes: Mode[]` | **(a)**: es suficiente para la UI y no complica el contrato |
| D12 | Duración del curso frente al Free plan de 6 meses | (a) Advertencia en `n0-m01` y en el perfil, con días restantes leídos de `GetAccountPlanState` en cada `doctor`; (b) solo advertencia | **(a)**: `doctor` puede mostrar el vencimiento y los créditos sin costo y en solo lectura |
| D13 | Práctica real de RDS | (a) Solo teoría y terminal simulada; (b) misión opcional de 30 min con `db.t3.micro` | **(a)**: el riesgo de dejarla encendida o con snapshot supera el valor didáctico frente a la simulación |
| D14 | Nombres de rangos | Escudero, Caballero, Paladín, Maestre, Senescal y Archimago de la Nube | Aprobar o renombrar. No afecta la arquitectura |
| D15 | Historia de terror de Capital One (`n0-m03`) | (a) Mantenerla si el `aws-content-author` confirma la redacción en la página del DOJ; (b) reemplazarla por una segunda mención de Uber | **(a) con verificación previa**. Si no se puede confirmar, (b) |

---

## 13. Misiones marcadas "a validar por el usuario en cuenta real"

| Misión | Qué validar | Cuentas |
|---|---|---|
| `n0-m01` / `n0-m07` | Qué devuelve `freetier:GetAccountPlanState` en una cuenta legada (error, `NOT_STARTED` u otra cosa) | A |
| `n0-m07` | Que el rol `aq-verifier` se pueda asumir desde la sesión del Builder ID / `aws login`; si no, que la variante con usuario IAM y access key funcione con la política adjunta directamente | C |
| `n0-m08` | Valor de `AccountMFAEnabled` sin usuario root; si `iam:GetLoginProfile` devuelve `AccessDenied` por la SCP | C |
| `n0-m10` | Que la alarma de facturación no se pueda crear (inferencia de la SCP); título de la actividad de crédito del presupuesto en `ListAccountActivities`; SNS email en `us-east-1` | C (alarma), B y C (actividad), A y B (SNS) |
| `n0-boss` | Hereda las validaciones de `n0-m07`, `n0-m08` y `n0-m10` | C |
| Política del verificador | Si hace falta `aws-portal:ViewBilling` además de `budgets:ViewBudget` | A |
| `n1-m06` | Que la SCP permita configurar el BPA de cuenta | C |
| `n1-boss` | Que se pueda crear la distribución de CloudFront con OAC | C |
| `n2-m05` / `n2-boss` | Que el Free plan no rechace `t3.micro` con una AMI elegible; tarifa horaria regional | B-free, C-free |
| `n4-boss` | Crédito que consume API Gateway HTTP en una cuenta nueva; SNS email en la región asignada | B, C |
| `n5-m08` | Que `cdk bootstrap` funcione con la SCP de la nueva experiencia; si el bucket de assets queda retenido al borrar `CDKToolkit` | C (bootstrap), todas (retención) |
