# Capa gratuita de AWS: condiciones vigentes para el curso

**Fecha de consulta:** 2026-11-10
**Alcance:** condiciones de la capa gratuita (AWS Free Tier) que afectan a las misiones del curso "AWS para programadores". Las misiones se ejecutan en la cuenta del alumno y no deben generarle costo.
**Método:** se leyeron solo páginas oficiales de AWS: aws.amazon.com/free, docs.aws.amazon.com, páginas de precios de cada servicio y blogs oficiales de AWS. Las fuentes de terceros sirvieron solo para encontrar la página oficial y no se citan como evidencia.

> **Advertencia general:** AWS cambia estas condiciones con frecuencia. En 2025 y 2026 hubo dos cambios grandes:
> 1. El 15/07/2025 llegaron el Free plan y el Paid plan con créditos.
> 2. El 16/09/2026 se anunció la "nueva experiencia de AWS" con *projects* y *spend limits*, que se está habilitando de a poco.
>
> Conviene revisar este documento antes de cada edición del curso.

---

## 1. Resumen del esquema vigente

### 1.1 Hoy conviven tres situaciones de cuenta

| Situación | Cómo se llega | Qué capa gratuita tiene |
|---|---|---|
| **A. Cuenta legada** | Cuenta creada **antes del 15/07/2025** | Free Tier legado: ofertas de 12 meses, "always free" y pruebas cortas ([FAQ legado](https://aws.amazon.com/free/legacy/free-tier-faqs/), [blog 15/07/2025](https://aws.amazon.com/blogs/aws/aws-free-tier-update-new-customers-can-get-started-and-explore-aws-with-up-to-200-in-credits)) |
| **B. Cuenta nueva, alta "clásica/avanzada"** | Cuenta creada desde el 15/07/2025 con el alta tradicional, llamada ahora "Sign up for AWS (advanced)" | Se elige **Free plan** o **Paid plan**. Incluye créditos y "always free" ([Choosing a plan](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html)) |
| **C. Cuenta nueva, "nueva experiencia de AWS"** | Alta por "Sign up for AWS (new)", con login de Google, GitHub o Apple | Igual que B (Free o Paid plan), pero con *projects*, región fija, SCP administradas por AWS y *spend limits*. **Se habilita gradualmente y solo para clientes nuevos** ([blog 16/09/2026](https://aws.amazon.com/blogs/aws/aws-reimagines-the-getting-started-experience/), [aviso de despliegue limitado](https://docs.aws.amazon.com/cost-management/latest/userguide/bcm-lite-cost-management.html)) |

### 1.2 Free plan y Paid plan (cuentas creadas desde el 15/07/2025)

**Créditos**
- Al crear la cuenta se reciben **USD 100**, con cualquiera de los dos planes. Completando actividades se pueden ganar **hasta USD 100 más** ([Choosing a plan](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html)).
- El [blog del 15/07/2025](https://aws.amazon.com/blogs/aws/aws-free-tier-update-new-customers-can-get-started-and-explore-aws-with-up-to-200-in-credits) lista cinco actividades de USD 20 cada una:
  - lanzar y terminar una instancia EC2;
  - una actividad de RDS;
  - una Lambda con function URL;
  - un prompt en Bedrock;
  - **crear un presupuesto en AWS Budgets**.
- En la nueva experiencia (C), el blog de 09/2026 menciona USD 20 extra por desplegar una Lambda ([blog 16/09/2026](https://aws.amazon.com/blogs/aws/aws-reimagines-the-getting-started-experience/)).

**Duración del Free plan**
- Termina a los **6 meses** o al agotarse los créditos, lo que ocurra primero. No se puede extender ([Choosing a plan](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html), [FAQ](https://aws.amazon.com/free/free-tier-faqs/)).

**Qué pasa al vencer o agotarse los créditos (Free plan)**
- La cuenta **se cierra automáticamente** y se pierde el acceso a los recursos y datos.
- AWS conserva el contenido **90 días**. Si en ese plazo no se pasa al Paid plan, borra la cuenta y todos sus recursos ([Choosing a plan](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html), [Términos](https://aws.amazon.com/free/terms/)).
- Si se pasa al Paid plan, los créditos sobrantes se aplican a facturas futuras.

**¿Puede haber cargos en el Free plan?**
- Según la documentación, no: *"No charges incur during usage"* ([tabla comparativa](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html)).
- La página /free precisa: *"Charges incurred only if you upgrade or activate paid-only services"* ([aws.amazon.com/free](https://aws.amazon.com/free/)).
- La guía de EC2 lo dice así: *"You can't exceed your Free Tier limits"* ([EC2 Free Tier](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-free-tier-usage.html)).
- **El riesgo real no es una factura, sino que el uso consuma créditos y la cuenta se cierre** antes de terminar el curso.

**Uso por encima de los límites "always free"**
- En el Free plan se descuenta de los créditos. Cuando se acaban, hay que pasar al Paid plan para seguir usando la cuenta ([FAQ](https://aws.amazon.com/free/free-tier-faqs/)).

**Restricciones del Free plan**
- Quedan afuera los servicios y funciones que podrían agotar rápido los créditos y las compras de hardware. Por ejemplo: Savings Plans, Reserved Instances y ciertas ofertas de Marketplace ([Choosing a plan](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html)).
- No es elegible para otros créditos promocionales.
- Solo tiene activas las ofertas *Always Free*. Las *short-term trials* son solo del Paid plan ([Free Tier, Billing guide](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier.html)).
- La página /free marca como "Paid plan exclusive", por ejemplo, Bedrock AgentCore ([aws.amazon.com/free](https://aws.amazon.com/free/)).

**Pase automático al Paid plan**
- Ocurre si la cuenta se une a **AWS Organizations**, si se configura Control Tower, si entra en APN, si contrata un Enterprise Agreement o si se marca como HIPAA o SEC, entre otros casos ([Choosing a plan](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html)).
- **El curso no debe pedir crear una Organization.**

**Paid plan**
- Da acceso a todos los servicios.
- Lo que excede los créditos, o lo que usa servicios donde los créditos no aplican, se cobra a tarifa *pay-as-you-go*.
- La cuenta no se cierra al agotarse los créditos ([Choosing a plan](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html)).
- No se puede volver del Paid plan al Free plan ([FAQ](https://aws.amazon.com/free/free-tier-faqs/)).

**Alertas**
- AWS manda correos cuando queda 50 %, 25 % o 10 % de los créditos, y cuando faltan 15, 7 y 2 días para el fin del período ([blog 15/07/2025](https://aws.amazon.com/blogs/aws/aws-free-tier-update-new-customers-can-get-started-and-explore-aws-with-up-to-200-in-credits)).

**Vencimiento de los créditos**
- Las fuentes oficiales no coinciden; ver la sección 5.
- Los [Términos](https://aws.amazon.com/free/terms/) dicen 12 meses desde la apertura de la cuenta.
- La [FAQ](https://aws.amazon.com/free/free-tier-faqs/) dice 6 meses en un lugar y 12 meses en otro.

### 1.3 Nueva experiencia de AWS (situación C)

Fuente principal: anuncio del 16/09/2026 en el [blog de AWS](https://aws.amazon.com/blogs/aws/aws-reimagines-the-getting-started-experience/).

**Cómo funciona**
- Cada alta crea un *project*, que es una cuenta de AWS dentro de una Organization administrada por AWS.
- No hay usuario root; la cuenta pertenece a un AWS Builder ID.
- A la mayoría no se le pide tarjeta.
- Está en **despliegue gradual a clientes nuevos**.

**Región fija según el país de contacto** ([project-regions](https://docs.aws.amazon.com/accounts/latest/reference/project-regions.html))
- La región la elige AWS por el país de la dirección de contacto y **no se puede cambiar**.
- Américas, incluida **Argentina**, van a **us-east-2 (Ohio)**. Europa y África van a eu-north-1. Asia-Pacífico va a ap-southeast-2.
- Una SCP solo permite operar en la región asignada, en us-east-1 y en us-west-2 para servicios globales o "particionales" ([SCPs para projects](https://docs.aws.amazon.com/accounts/latest/reference/scps-and-rcps-for-projects.html)).
- En **us-east-1** solo se permiten ciertas acciones. Para CloudWatch son únicamente `cloudwatch:Get*`, `List*`, `Describe*`, `BatchGet*` y `GenerateQuery`, y **`sns` no está en la lista** (misma fuente).

**IAM en la nueva experiencia** ([Compare sign-up options](https://docs.aws.amazon.com/accounts/latest/reference/sign-up-for-aws.html))
- Se pueden crear roles y usuarios IAM, pero *"they can only be used for programmatic access, not console access"*.
- La SCP del Free Tier deniega `iam:*LoginProfile*` y la creación o uso de grupos IAM (`iam:CreateGroup`, `iam:AddUserToGroup`, etc.) ([SCPs](https://docs.aws.amazon.com/accounts/latest/reference/scps-and-rcps-for-projects.html)).

**Servicios disponibles en el Free plan de la nueva experiencia** ([lista oficial](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html))
- Están todos los servicios del curso: API Gateway, CloudFront, CloudWatch y CloudWatch Logs, DynamoDB, EBS, EC2, EventBridge, RDS, SNS, SQS, S3, VPC, Budgets, Cost Explorer, CloudFormation, IAM, KMS, Lambda, STS y Elastic Load Balancing.
- **Lambda@Edge no está soportado.**
- **No están** IAM Identity Center, Organizations (salvo la administrada), Transit Gateway, Site-to-Site VPN ni Client VPN.

**Facturación** ([BCM en la nueva experiencia](https://docs.aws.amazon.com/cost-management/latest/userguide/bcm-lite-cost-management.html))
- Budgets, Cost Explorer y la página de Free Tier están disponibles.
- No están disponibles: Cost Anomaly Detection, Savings Plans, RI, CUR y Budget Reports, entre otros.

**Spend limits** ([Compare sign-up options](https://docs.aws.amazon.com/accounts/latest/reference/sign-up-for-aws.html), [blog](https://aws.amazon.com/blogs/aws/aws-reimagines-the-getting-started-experience/), [FAQ](https://aws.amazon.com/free/free-tier-faqs/))
- Existen solo en el Paid plan de esta experiencia.
- El mínimo es **USD 20 por mes** por project. Al alcanzarlo, *"AWS pauses your project rather than accumulating charges"*.
- Se notifica al 50 %, 75 % y 90 %.

**"Activate advanced features"** ([activate-advanced-features](https://docs.aws.amazon.com/accounts/latest/reference/activate-advanced-features.html))
- Es irreversible y requiere haber pasado antes al Paid plan.
- Quita los spend limits y habilita todas las regiones y todos los servicios.

### 1.4 Esquema legado (cuentas creadas antes del 15/07/2025)

- Siguen en el programa legado, con short-term trials, ofertas de 12 meses y "always free" ([blog 15/07/2025](https://aws.amazon.com/blogs/aws/aws-free-tier-update-new-customers-can-get-started-and-explore-aws-with-up-to-200-in-credits), [FAQ legado](https://aws.amazon.com/free/legacy/free-tier-faqs/)).
- Las ofertas de **12 meses** se cuentan desde el alta. Pasado ese plazo, o por encima de los límites, **se cobra pay-as-you-go**. No hay corte automático ([FAQ legado](https://aws.amazon.com/free/legacy/free-tier-faqs/), [Legacy Free Tier](https://aws.amazon.com/free/legacy/)).
- Una cuenta legada con más de 12 meses ya no tiene las ofertas de 12 meses, solo las "always free" ([EC2 Free Tier](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-free-tier-usage.html)).
- AWS envía alertas de uso de Free Tier al email root cuando se acercan los límites ([FAQ legado](https://aws.amazon.com/free/legacy/free-tier-faqs/)).

### 1.5 Qué significa "always free"

- Son asignaciones mensuales que **no vencen** al terminar el período de 12 meses o de 6 meses. Valen *"as long as you have a valid AWS account"* ([FAQ legado](https://aws.amazon.com/free/legacy/free-tier-faqs/), [Legacy Free Tier](https://aws.amazon.com/free/legacy/)).
- Están disponibles en ambos programas, el nuevo y el legado: *"The always-free tier is available under both the new Free Tier program and the legacy Free Tier program"* ([blog 15/07/2025](https://aws.amazon.com/blogs/aws/aws-free-tier-update-new-customers-can-get-started-and-explore-aws-with-up-to-200-in-credits)).
- AWS habla de "30+ services" ([aws.amazon.com/free](https://aws.amazon.com/free/)).
- El uso se suma **por mes y entre todas las regiones**, y lo que no se usa no se acumula ([FAQ](https://aws.amazon.com/free/free-tier-faqs/), [EC2 on-demand pricing](https://aws.amazon.com/ec2/pricing/on-demand/)).
- **Ojo:** en una cuenta Paid, o legada fuera de los 12 meses, el exceso sobre "always free" **se cobra**. En el Free plan, consume créditos.
- **Nota de fuente:** la página actual aws.amazon.com/free no muestra las cantidades por servicio. Las cantidades "always free" de la tabla salen de las páginas de precios de cada servicio. Cuando no estaban ahí, salen de las tarjetas de la página [Legacy Free Tier](https://aws.amazon.com/free/legacy/). Esas tarjetas se leyeron del feed JSON oficial que alimenta esa página y su última actualización es de 07/2025 o 12/2025.

---

## 2. Tabla por servicio

**Tipos usados en la columna "Tipo":**
- **AF**: always free.
- **CR**: el uso se paga con créditos en cuentas desde el 15/07/2025.
- **12M-L**: oferta de 12 meses del esquema legado.

**Precios:** son de ejemplo y corresponden a us-east-1/us-east-2 salvo aclaración. Confirmar siempre en la página de precios.

| Servicio | Qué es gratis y límites | Tipo | Trampas de costo | Link oficial |
|---|---|---|---|---|
| **IAM** | IAM *"is offered at no additional charge"*. | Gratis (sin límite publicado) | IAM Access Analyzer tiene funciones pagas (*unused access analysis*, *custom policy checks*). En la nueva experiencia (C), los usuarios IAM no pueden entrar a la consola, y los login profiles y los grupos están denegados por SCP. | [IAM FAQ](https://aws.amazon.com/iam/faqs/), [SCPs projects](https://docs.aws.amazon.com/accounts/latest/reference/scps-and-rcps-for-projects.html) |
| **AWS Budgets** | Monitorear y recibir notificaciones de presupuestos es gratis. Los 2 primeros *action-enabled budgets* son gratis. La tarjeta legada lo expresa como "62 budget-days" por mes. Crear un presupuesto es una de las actividades que dan USD 20 de crédito. | AF | Cada *action-enabled budget* adicional cuesta USD 0,10 por día. Cada *budget report* entregado cuesta USD 0,01. Budget Reports no está en la nueva experiencia. | [Budgets pricing](https://aws.amazon.com/aws-cost-management/aws-budgets/pricing/), [blog 15/07/2025](https://aws.amazon.com/blogs/aws/aws-free-tier-update-new-customers-can-get-started-and-explore-aws-with-up-to-200-in-credits) |
| **Alarma de facturación (CloudWatch) / Cost Explorer** | La alarma de facturación usa la métrica `EstimatedCharges`, que **solo existe en us-east-1**. Antes hay que activar "Receive CloudWatch Billing Alerts" (no se puede desactivar después), con root o con un usuario IAM con permiso de facturación. Cuenta dentro de las 10 alarmas gratis de CloudWatch. Para Cost Explorer, la página de precios no dice explícitamente que la consola sea gratis. | Alarma: AF (dentro de las 10 alarmas) | La API de Cost Explorer cuesta USD 0,01 por request y la granularidad horaria tiene costo. Notificar por SNS email está dentro del free tier de SNS (ver SNS). **En la nueva experiencia (C), la SCP solo permite `cloudwatch:Get/List/Describe` en us-east-1 y no permite `sns` allí, así que la alarma clásica de facturación probablemente no se pueda crear.** Es una inferencia de la SCP publicada; ver la sección 5. | [Billing alarm](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/monitor_estimated_charges_with_cloudwatch.html), [Cost Explorer pricing](https://aws.amazon.com/aws-cost-management/aws-cost-explorer/pricing/), [SCPs projects](https://docs.aws.amazon.com/accounts/latest/reference/scps-and-rcps-for-projects.html) |
| **S3** | **Cuentas nuevas:** no tiene asignación gratuita propia; el uso se paga con créditos (*"Use credits to access Amazon S3 features"*). **Legado:** 5 GB de S3 Standard, 20.000 GET y 2.000 PUT por mes durante 12 meses. Además hay 100 GB por mes de transferencia saliente a internet, sumada entre servicios y regiones. | Nuevas: CR. Legado: 12M-L | Requests, versionado (las versiones viejas ocupan espacio), multipart uploads incompletos y otras clases de almacenamiento. En la nueva experiencia no están S3 Access Grants ni Glacier Deep Archive en el Free plan. | [S3 pricing](https://aws.amazon.com/s3/pricing/), [aws.amazon.com/free](https://aws.amazon.com/free/), [Legacy](https://aws.amazon.com/free/legacy/), [EC2 on-demand (DTO 100 GB)](https://aws.amazon.com/ec2/pricing/on-demand/) |
| **CloudFront** | **Pay-as-you-go, always free:** 1 TB por mes de transferencia saliente, 10M requests HTTP/HTTPS, 2M invocaciones de CloudFront Functions y 2M lecturas de KeyValueStore. AWS confirmó en 11/2025 que *"The CloudFront 1TB perpetual free tier will continue to apply to any pay-as-you-go usage"*. **Plan de tarifa plana "Free" (USD 0/mes):** 1 distribución con 1 dominio raíz, 1M requests y 100 GB de transferencia por mes. Incluye CDN, DNS de Route 53, WAF (5 reglas) y DDoS, certificado TLS, CloudFront Functions, ingestión de logs a CloudWatch y 5 GB de crédito para S3 Standard. Sin cargos por excedente: si se supera el límite de forma sostenida, el servicio puede degradarse. Hasta 3 planes Free por cuenta. | PAYG: AF. Plan Free: tarifa plana USD 0 | **Requisito del plan plano:** la doc dice que una cuenta no es elegible si *"Your account is using AWS Free Tier"* (ver la sección 5). Lambda@Edge se cobra aparte y no está soportado en la nueva experiencia. Route 53 DNSSEC, health checks y otros logs se cobran aparte. Un dominio propio en Route 53 cuesta. Para usar HTTPS con dominio propio, el certificado ACM va en us-east-1. | [CloudFront PAYG](https://aws.amazon.com/cloudfront/pricing/pay-as-you-go/), [CloudFront pricing](https://aws.amazon.com/cloudfront/pricing/), [Flat-rate plans (doc)](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/flat-rate-pricing-plan.html), [blog 18/11/2025](https://aws.amazon.com/blogs/networking-and-content-delivery/introducing-flat-rate-pricing-plans-with-no-overages/) |
| **EC2** | **Cuentas desde el 15/07/2025:** tipos marcados *Free tier eligible*: `t3.micro`, `t3.small`, `t4g.micro`, `t4g.small`, `c7i-flex.large` y `m7i-flex.large`. **No hay horas gratis; el uso consume créditos.** **Legado:** `t2.micro` y `t3.micro` según la región, 750 h por mes de Linux y 750 h de Windows durante 12 meses. Para encontrar los tipos y AMIs elegibles se usa el filtro `free-tier-eligible`. | Nuevas: CR. Legado: 12M-L | **IPv4 pública: USD 0,005 por hora y por IP, en uso u ociosa** (unos USD 3,6 por mes). En el legado, las 750 h por mes de IPv4 pública en EC2 están cubiertas durante 12 meses. En las cuentas nuevas no encontré cobertura específica: se paga con créditos. Las T3/T4g se lanzan en modo *Unlimited* y pueden generar cargos por créditos de CPU. Un snapshot o volumen EBS que queda tras terminar la instancia sigue costando. La SCP de la nueva experiencia deniega Spot, RI y Capacity Blocks. | [EC2 Free Tier (doc)](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-free-tier-usage.html), [aws.amazon.com/free](https://aws.amazon.com/free/), [VPC pricing (IPv4)](https://aws.amazon.com/vpc/pricing/), [FAQ legado (IPv4)](https://aws.amazon.com/free/legacy/free-tier-faqs/), [EC2 on-demand](https://aws.amazon.com/ec2/pricing/on-demand/) |
| **EBS** | **Legado:** 30 GB por mes de General Purpose SSD o Magnetic, 2M I/O (Magnetic) y 1 GB de snapshots durante 12 meses. **Cuentas nuevas:** según la guía de EC2, el uso se cubre con créditos. Volúmenes elegibles: standard, st1, sc1, gp2 y gp3. | Legado: 12M-L. Nuevas: CR | gp3 cuesta alrededor de USD 0,08 por GB-mes y los snapshots unos USD 0,05 por GB-mes (valores de ejemplo de la página). Los volúmenes y snapshots huérfanos siguen cobrando. | [EBS pricing](https://aws.amazon.com/ebs/pricing/), [EC2 Free Tier (doc)](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-free-tier-usage.html), [Legacy](https://aws.amazon.com/free/legacy/) |
| **Lambda** | 1.000.000 requests y 400.000 GB-s por mes. Además, 100 GB de *response streaming*. | AF | El free tier *"does not apply to functions enabling Provisioned Concurrency"*. Los logs van a CloudWatch Logs, que por defecto los guarda para siempre. Lambda@Edge no está en la nueva experiencia. | [Lambda pricing](https://aws.amazon.com/lambda/pricing/), [Legacy (tipo AF)](https://aws.amazon.com/free/legacy/) |
| **DynamoDB** | 25 GB de almacenamiento, 25 WCU y 25 RCU **aprovisionadas**, más 2,5M lecturas de Streams por mes. Aplica solo a **capacidad aprovisionada y a la clase de tabla Standard**. | AF (confirmado en /free como "always free service on the Free and Paid plan") | **On-demand no entra en el free tier:** se cobra, o consume créditos. Standard-IA tampoco entra. Backups sin asignación gratis. Global tables: 25 rWCU en 2 regiones; en la nueva experiencia no hay multi-región. Auto scaling puede subir las WCU/RCU por encima de 25. | [DynamoDB pricing](https://aws.amazon.com/dynamodb/pricing/), [aws.amazon.com/free](https://aws.amazon.com/free/) |
| **RDS** | **Cuentas nuevas:** `db.t3.micro` y `db.t4g.micro` con MySQL, PostgreSQL, MariaDB y SQL Server Express. El uso consume créditos. Aurora PostgreSQL Serverless en el Free plan llega hasta 4 ACU y 1 GiB por cluster. Aurora DSQL es always free: 100k DPU y 1 GB por mes. **Legado:** 750 h por mes de Single-AZ `db.t3.micro`/`db.t4g.micro`, 20 GB gp2 y 20 GB de backups durante 12 meses. | Nuevas: CR. Legado: 12M-L. DSQL: AF | Multi-AZ, storage extra y snapshots manuales que quedan. Una base de datos encendida todo el mes consume créditos sin parar. | [RDS Free](https://aws.amazon.com/rds/free/), [aws.amazon.com/free](https://aws.amazon.com/free/), [Legacy](https://aws.amazon.com/free/legacy/) |
| **API Gateway** | 1M llamadas por mes para **REST API** y 1M para **HTTP API**. WebSocket: 1M mensajes y 750.000 minutos de conexión. La página aclara que estas ofertas son *"only available to new AWS customers... for 12 months following your AWS sign-up date"*. | 12M (ver la sección 5 sobre cuentas nuevas) | Fuera del free tier, REST cuesta unos USD 3,50 por millón y HTTP unos USD 1,00 por millón, así que **HTTP API es más barato**. El caché de REST se cobra por hora (por ejemplo, USD 0,038 por hora para 1,6 GB). | [API Gateway pricing](https://aws.amazon.com/api-gateway/pricing/) |
| **SQS** | *"All customers can make 1 million Amazon SQS requests for free each month"*. | AF | Cada fragmento de 64 KB del payload cuenta como 1 request. Las colas FIFO tienen otra tarifa; no está claro si consumen el free tier. El *long polling* mal configurado multiplica los requests. | [SQS pricing](https://aws.amazon.com/sqs/pricing/) |
| **SNS** | Según la tarjeta legada: 1M publishes, 100.000 entregas HTTP/S y 1.000 entregas por email por mes. La entrega a SQS y Lambda no tiene cargo por mensaje. | AF (según la tarjeta legada; la página de precios no muestra cifras) | **SMS:** se cobra según el país y puede requerir identidades de origen pagas. No usar SMS en el curso. | [SNS pricing](https://aws.amazon.com/sns/pricing/), [Legacy](https://aws.amazon.com/free/legacy/) |
| **EventBridge** | Los eventos de cambio de estado publicados por servicios de AWS en el bus por defecto son gratis. Scheduler: 14M invocaciones por mes gratis. Schema discovery: 5M eventos por mes (tarjeta legada). | AF | Eventos custom: unos USD 1,00 por millón en el bus clásico. La página menciona un nuevo bus custom con precio por GB. Archive y replay, Pipes y API destinations se cobran aparte. | [EventBridge pricing](https://aws.amazon.com/eventbridge/pricing/), [Legacy](https://aws.amazon.com/free/legacy/) |
| **CloudWatch** | Métricas básicas de los servicios: gratis. 10 métricas (custom o de *detailed monitoring*), 10 alarmas de métrica de resolución estándar, 1M requests de API (excepto GetMetricData, GetInsightRuleReport y GetMetricWidgetImage) y 3 dashboards de hasta 50 métricas. **Logs:** 5 GB por mes entre ingestión, almacenamiento y escaneo de Logs Insights, más 1.800 minutos de Live Tail. | AF | Una alarma extra cuesta unos USD 0,10 por mes y una métrica custom unos USD 0,30 por mes. La ingestión de logs cuesta unos USD 0,50 por GB. **Retención por defecto: los logs se guardan para siempre** ("Never Expire"). Hay que fijar la retención. Alarmas de alta resolución y alarmas compuestas (USD 0,50) se cobran. | [CloudWatch pricing](https://aws.amazon.com/cloudwatch/pricing/), [Retención de logs](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/Working-with-log-groups-and-streams.html) |
| **CloudFormation / CDK** | Sin cargo para recursos `AWS::*`; solo se pagan los recursos creados. 1.000 *handler operations* por mes gratis para extensiones de terceros o privadas y hooks propios. **`cdk bootstrap`** crea el stack `CDKToolkit` con: un bucket S3 de assets, un repositorio ECR, 5 roles IAM (CloudFormationExecution, DeploymentAction, FilePublishing, ImagePublishing y Lookup) y un parámetro SSM de versión. **La plantilla actual ya no crea clave KMS por defecto.** | AF / sin cargo | El bucket de bootstrap acumula assets: conserva versiones viejas 30 días y cobra almacenamiento S3 (o consume créditos). Las imágenes en ECR cobran almacenamiento. Bootstraps antiguos crearon una clave KMS de USD 1 por mes; la doc indica re-bootstrap con `--no-bootstrap-customer-key`. La doc advierte: *"you may incur AWS charges when those resources are used"*. | [CloudFormation pricing](https://aws.amazon.com/cloudformation/pricing/), [CDK bootstrapping](https://docs.aws.amazon.com/cdk/v2/guide/bootstrapping-env.html) |
| **STS** | No encontré una página oficial que diga explícitamente que STS es gratis. La FAQ de IAM dice que IAM no tiene cargo adicional. STS está incluido en la lista de servicios del Free Tier de la nueva experiencia. | No confirmado | Ver la sección 5. | [IAM FAQ](https://aws.amazon.com/iam/faqs/), [Servicios nueva experiencia](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html) |
| **KMS** | 20.000 requests por mes gratis, sumadas entre regiones. Excluye operaciones asimétricas y GenerateDataKeyPair. **Claves administradas por AWS:** no se cobra crearlas ni guardarlas, pero los requests sí cuentan. | AF | **Clave administrada por el cliente: USD 1 por mes cada una, prorrateado por hora.** La rotación suma USD 1 por mes en la primera y la segunda rotación. Requests extra: unos USD 0,03 por cada 10.000 (simétricas). | [KMS pricing](https://aws.amazon.com/kms/pricing/) |

---

## 3. Lista negra: recursos que el curso nunca debe pedir crear

| Recurso | Por qué | Precio oficial |
|---|---|---|
| **NAT Gateway** | Cobra por hora y por GB procesado, sin free tier: unos USD 0,045 por hora más USD 0,045 por GB en Ohio, que dan más de USD 32 por mes estando ocioso. La NAT regional cobra por cada AZ. | [VPC pricing](https://aws.amazon.com/vpc/pricing/) |
| **Elastic IP sin asociar u ociosa** (y en general IPv4 públicas que no hacen falta) | Toda IPv4 pública, en uso u ociosa, cuesta USD 0,005 por hora. *"All In-use and Idle Elastic IP addresses are charged"*. | [VPC pricing](https://aws.amazon.com/vpc/pricing/), [EC2 on-demand](https://aws.amazon.com/ec2/pricing/on-demand/) |
| **Load balancers (ALB/NLB/CLB)** | ALB y NLB cuestan unos USD 0,0225 por hora más LCU/NLCU, y además cada IPv4 pública del LB se cobra. Las 750 h gratis son una oferta para clientes nuevos de la era legada; en las cuentas nuevas consumen créditos. | [ELB pricing](https://aws.amazon.com/elasticloadbalancing/pricing/) |
| **Interface VPC endpoints (PrivateLink)** | Cobran por hora y por GB. Los *gateway endpoints* de S3 y DynamoDB, en cambio, son gratis. La página solo confirma explícitamente el carácter gratuito de los gateway endpoints. | [VPC pricing](https://aws.amazon.com/vpc/pricing/) |
| **Claves KMS administradas por el cliente** (si no son el tema de la misión) | USD 1 por mes cada una, prorrateado, más la rotación. | [KMS pricing](https://aws.amazon.com/kms/pricing/) |
| **RDS Multi-AZ, instancias que no son micro, o RDS encendido todo el curso** | En cuentas nuevas consume créditos todas las horas; en el legado, fuera de las 750 h Single-AZ, se cobra. | [RDS Free](https://aws.amazon.com/rds/free/) |
| **DynamoDB on-demand** (para el escenario "sin costo") | No está cubierto por el free tier, que es solo aprovisionado y Standard. | [DynamoDB pricing](https://aws.amazon.com/dynamodb/pricing/) |
| **Lambda con Provisioned Concurrency** | Queda fuera del free tier. | [Lambda pricing](https://aws.amazon.com/lambda/pricing/) |
| **API Gateway REST con caché** | El caché se cobra por hora. | [API Gateway pricing](https://aws.amazon.com/api-gateway/pricing/) |
| **SNS por SMS** | Precio por país y posibles identidades de origen pagas. | [SNS pricing](https://aws.amazon.com/sns/pricing/) |
| **Alarmas compuestas, de alta resolución o más de 10 alarmas; dashboards más allá de 3** | Exceden el always free de CloudWatch. | [CloudWatch pricing](https://aws.amazon.com/cloudwatch/pricing/) |
| **Action-enabled budgets más allá de 2, y Budget Reports** | USD 0,10 por día y USD 0,01 por reporte. | [Budgets pricing](https://aws.amazon.com/aws-cost-management/aws-budgets/pricing/) |
| **Lambda@Edge** | Pay-as-you-go aun dentro del plan plano de CloudFront, y no soportado en la nueva experiencia. | [Flat-rate plans](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/flat-rate-pricing-plan.html), [Servicios nueva experiencia](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html) |
| **AWS Organizations / Control Tower** | En el Free plan, unirse a Organizations o configurar Control Tower pasa la cuenta al Paid plan automáticamente. | [Choosing a plan](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html) |
| **Reserved Instances, Savings Plans, Spot y Capacity Blocks** | No disponibles en el Free plan o denegados por SCP; implican compromiso de gasto. | [Choosing a plan](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html), [SCPs projects](https://docs.aws.amazon.com/accounts/latest/reference/scps-and-rcps-for-projects.html) |
| **Transit Gateway, Site-to-Site VPN, Client VPN, Network Firewall** | Cobran por hora y no están disponibles en la nueva experiencia (Free). | [Servicios nueva experiencia](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html) |
| **Dominios en Route 53** | Registrar un dominio y tener una hosted zone cuesta. El plan plano de CloudFront cubre la hosted zone, pero no el registro del dominio; esto último no lo verifiqué. | [Flat-rate plans](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/flat-rate-pricing-plan.html) |

---

## 4. Implicancias para el curso

### 4.1 Preguntarle al alumno qué tipo de cuenta tiene

Es la primera misión, la "misión 0", y hay tres casos:

| Caso | Cómo se reconoce | Qué cuidar |
|---|---|---|
| **Cuenta legada** (creada antes del 15/07/2025) | — | Puede tener las ofertas de 12 meses o no. **Cualquier exceso se cobra en la tarjeta.** Es el caso de mayor riesgo económico. |
| **Free plan** (B o C) | — | No hay factura, pero cada centavo fuera de "always free" consume créditos. La cuenta **se cierra a los 6 meses** o al agotar los créditos. El curso tiene que caber en 6 meses o advertirlo. |
| **Paid plan** | — | Lo que excede los créditos se cobra. En la nueva experiencia (C) se puede poner un *spend limit* (mínimo USD 20). |

- El plan se verifica en la consola de Billing (Free Tier / Cost and Usage widget) o con la API `GetAccountPlanState` ([FAQ](https://aws.amazon.com/free/free-tier-faqs/)).
- El curso no debe ejecutar ese comando por el alumno; basta con indicarlo.

### 4.2 Recomendar el Free plan para alumnos nuevos

- Es la única opción en la que la documentación garantiza que no hay cargos.
- El curso debe advertir lo siguiente:
  - el límite de 6 meses;
  - el cierre de la cuenta y el borrado a los 90 días;
  - que no se debe crear una Organization.
- Conviene que el curso indique **completar las actividades que dan créditos** (la de Budgets coincide con una misión), así el margen sube a USD 200.

### 4.3 Diseñar las misiones apoyadas solo en "always free"

- Lambda, DynamoDB aprovisionado, SQS, SNS (sin SMS), EventBridge, CloudWatch (dentro de los límites), CloudFront pay-as-you-go, KMS con claves administradas por AWS, CloudFormation/CDK, IAM y Budgets.
- Así el costo es cero en las tres situaciones, siempre dentro de los límites.

### 4.4 Misiones que siempre cuestan algo (créditos o dinero) en cuentas nuevas

- **S3, EC2, EBS, RDS e IPv4 pública.** En las cuentas nuevas no tienen asignación gratis propia; solo créditos.
- Recomendaciones:
  - que sean misiones **cortas y con limpieza obligatoria**;
  - estimar el costo en créditos (por ejemplo, IPv4 pública a USD 0,005 por hora, o almacenamiento S3 de pocos MB);
  - **en cuentas legadas fuera de los 12 meses, esto se cobra de verdad.**
- Para S3, usar objetos diminutos y borrar el bucket al final.

### 4.5 Tipo de instancia EC2

- **`t3.micro` es la única elegible en ambos esquemas**: el legado tiene `t2.micro` y `t3.micro`, y el nuevo tiene `t3.micro`, `t3.small`, `t4g.micro`, etc. ([EC2 Free Tier](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-free-tier-usage.html)).
- **`t4g.micro` NO es elegible en cuentas legadas.**
- `t2.micro` no es elegible en cuentas nuevas.
- Recomendaciones:
  - usar `t3.micro` con una AMI marcada *Free tier eligible*;
  - terminar la instancia al final;
  - considerar instancias sin IPv4 pública (acceso por EC2 Instance Connect Endpoint o SSM). La viabilidad y el costo de esas alternativas no los verifiqué.

### 4.6 Región por defecto: us-east-2 (Ohio)

- Es la región que AWS **asigna obligatoriamente** a las cuentas de la nueva experiencia de toda América, incluida Argentina ([project-regions](https://docs.aws.amazon.com/accounts/latest/reference/project-regions.html)). Usarla por defecto hace que el mismo material sirva para cuentas B, C y legadas.
- Excepciones:
  - la alarma de facturación (y su topic SNS) va en us-east-1;
  - los certificados ACM para CloudFront van en us-east-1.
- Alumnos de Europa o Asia-Pacífico con cuenta C quedan fijos en eu-north-1 o ap-southeast-2. **El curso no debe hardcodear la región**; puede leerla de la configuración del alumno.

### 4.7 La misión de presupuesto o alarma de facturación cambia según el plan

| Situación | Qué hacer |
|---|---|
| **Legado y Paid plan (B)** | Es la misión más importante. Pedir **AWS Budgets** (gratis) con un umbral bajo (por ejemplo, USD 1) y además, opcionalmente, una **alarma de facturación de CloudWatch en us-east-1** (entra en las 10 alarmas gratis y en el free tier de SNS email). |
| **Free plan (B)** | No hay factura posible, pero el presupuesto sigue siendo útil para vigilar el consumo de créditos. Además, **crear un presupuesto da USD 20 de crédito**. La alarma de facturación es didáctica, no protectora. Lo que de verdad hay que vigilar es el **saldo de créditos y los días restantes** (widget de Billing y correos automáticos). |
| **Nueva experiencia (C)** | Budgets y Cost Explorer existen. **La alarma clásica de facturación en us-east-1 probablemente no se pueda crear por la SCP**; la misión debe tener una rama alternativa con Budgets. En el Paid plan de C, recomendar un **spend limit** (mínimo USD 20 por mes); lo que hace es pausar el project. |

### 4.8 La misión de IAM debe contemplar la nueva experiencia

- En C, los usuarios IAM no pueden tener acceso a la consola y los grupos IAM están bloqueados por SCP.
- Una misión del estilo "crear un usuario IAM con contraseña y grupo" falla en C.
- Hace falta una variante basada en roles y acceso programático.

### 4.9 CloudFront

- Para un sitio estático, alcanza con el free tier pay-as-you-go: 1 TB y 10M requests por mes, always free.
- **No conviene depender del plan plano "Free"**: la doc dice que una cuenta *"using AWS Free Tier"* no es elegible, y el alcance de esa frase no está claro.
- Usar OAC con un bucket privado.

### 4.10 Checklist de limpieza al final de cada misión

- Instancias EC2 terminadas, sin volúmenes EBS ni snapshots huérfanos.
- Sin Elastic IP.
- Retención fijada en los log groups.
- Buckets vacíos y borrados.
- Bases RDS borradas sin snapshot final, o con snapshot borrado después.
- Claves KMS de cliente programadas para borrado.
- Bucket y repositorio ECR de `cdk bootstrap` revisados.

### 4.11 Qué verificar que funcione dentro del Free plan

Antes de publicar el curso, alguien del equipo debería ejecutar cada misión en una cuenta Free plan real, idealmente en las variantes B y C. Puntos a comprobar:

1. Que el lanzamiento de `t3.micro` no sea rechazado (hay reportes en foros de rechazos por AMI o vCPU, sin documentación oficial).
2. Si se puede crear la alarma de facturación en us-east-1 en C.
3. Que `cdk bootstrap` funcione en C: S3, ECR, SSM e IAM están permitidos por la SCP del Free Tier, pero la SCP protege roles `managed/*`.
4. API Gateway HTTP/REST en cuenta nueva: cuánto crédito consume.
5. Que SNS email funcione en la región asignada.

---

## 5. Dudas y puntos no confirmados

1. **Vencimiento de los créditos.**
   - Los [Términos](https://aws.amazon.com/free/terms/) y el [blog de 2025](https://aws.amazon.com/blogs/aws/aws-free-tier-update-new-customers-can-get-started-and-explore-aws-with-up-to-200-in-credits) dicen 12 meses desde el alta.
   - La [FAQ](https://aws.amazon.com/free/free-tier-faqs/) dice 6 meses en un lugar y 12 meses en otro.
   - No se puede afirmar cuál rige.
2. **Lista completa y oficial de cantidades "always free" para cuentas nuevas.**
   - La página actual /free no publica las cantidades por servicio; solo muestra 9 tarjetas, entre ellas DynamoDB.
   - Las cantidades de SNS, EventBridge (Schema discovery), Budgets ("62 budget-days") y el carácter "always free" de Lambda, SQS, CloudWatch y KMS salen de las páginas de precios de cada servicio o de las tarjetas de la página **Legacy**.
   - Que esas cantidades se apliquen igual a cuentas Free y Paid nuevas se apoya en la frase oficial *"The always-free tier is available under both..."*, pero no hay una tabla oficial actual por servicio.
3. **SNS:** la página de precios actual no muestra cifras de free tier. Las cifras (1M publishes, 100k HTTP, 1.000 emails) salen solo de la tarjeta legada.
4. **API Gateway en cuentas nuevas.** La página de precios mantiene el texto "1M llamadas REST y 1M HTTP por 12 meses para clientes nuevos". No está claro si eso aplica a cuentas creadas desde el 15/07/2025 o si en ellas el uso consume créditos. La página /free no lo menciona.
5. **EBS y ELB en cuentas nuevas.** Sus páginas de precios todavía mencionan ofertas fijas (30 GB y 750 h) junto con los créditos. La guía de EC2 indica que en cuentas nuevas el límite es el crédito. No confirmé si esas asignaciones fijas existen para cuentas nuevas.
6. **IPv4 pública en cuentas nuevas.** Las 750 h por mes gratis están documentadas solo para el legado. No encontré documentación oficial de cobertura para cuentas nuevas; presumo que consume créditos, pero no está confirmado.
7. **¿El Free plan bloquea lanzar tipos EC2 no elegibles?** Solo hay reportes en re:Post, que no son oficiales. La SCP publicada de la nueva experiencia no restringe tipos de instancia.
8. **Alarma de facturación en la nueva experiencia (C).** Que no se pueda crear es una **inferencia** de la SCP publicada: en us-east-1 solo se permiten `cloudwatch:Get*/List*/Describe*/BatchGet*` y no `sns`. No lo probé ni hay una afirmación explícita de AWS.
9. **CloudFront plan plano "Free":** la frase *"AWS accounts are not eligible for pricing plans if... Your account is using AWS Free Tier"* es ambigua. No sé si excluye solo a las cuentas en Free plan, también a las Paid con créditos, o a las legadas dentro de los 12 meses.
10. **STS:** no encontré una afirmación oficial explícita de que sea gratis, aunque se usa sin cargo como parte de IAM.
11. **Cost Explorer:** la página de precios no dice explícitamente que la consola sea gratis; solo pone precio a la API y a la granularidad horaria.
12. **SQS FIFO:** no confirmé si los requests FIFO consumen el millón gratuito.
13. **Precios exactos por región** de EBS gp3, t3.micro y tarifas por millón de REST/HTTP: tomé los valores de los ejemplos de cada página de precios, no de tablas regionales. Validarlos en la página o en la calculadora antes de citarlos al alumno.
14. **Disponibilidad de la nueva experiencia (C):** AWS dice que se despliega "gradualmente" y a un "limited number of customers". No hay fecha de disponibilidad general, así que no se puede saber qué alta va a ver un alumno.
15. **Aurora DSQL "always free"** aparece en /free, pero el curso no lo usa. No lo verifiqué más allá de esa tarjeta.
16. **Interface VPC endpoints:** la página de VPC leída solo confirma que los *gateway endpoints* son gratis. No vi la tarifa de los interface endpoints.
