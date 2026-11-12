# @reino/course-aws

Curso "AWS para programadores" de Reino de la Nube. Contiene el manifiesto, el contenido MDX, las specs de los verificadores (aptas para el navegador) y el módulo `runtime` que carga la CLI `aws-quest`. Sigue `docs/f2-integration-contract.md` y `docs/syllabus-aws.md`.

## Estructura

```
packages/course-aws/
├─ package.json                  # reinoCourse: manifest, verifiers, runtime
├─ policies/aq-verifier-readonly.n0.json   # política IAM del verificador para N0
├─ content/es/n0/*.mdx           # lecciones, prácticas y jefe de N0
├─ src/
│  ├─ manifest.ts                # export const manifest
│  ├─ settings.ts, skills.ts, badges.ts, i18n.ts
│  ├─ levels/n0/                 # misiones, quizzes y terminal simulada como datos
│  ├─ verifiers/specs.ts         # verifierSpecs + isReadOnlyPermission (navegador)
│  ├─ verifiers/policy-n0.ts     # la política del verificador como dato
│  ├─ verifiers/runtime.ts       # CourseRuntimeModule (solo CLI) — stub, TODO(F2-07)
│  └─ index.ts                   # manifest y specs; NUNCA el runtime
└─ test/                         # contenido, política, manifiesto y runtime
```

Exports: `.` (manifiesto y specs), `./runtime` (solo la CLI), `./content/*` y `./policies/*`.

## Estado

- **N0 · Las Murallas**: completo (12 misiones, 1.600 XP).
- **N1 a N5**: diseñados en el temario, todavía no declarados en el manifiesto. El SDK exige al menos una misión por nivel (`LevelSchema.missions.min(1)`), así que un nivel sin contenido no se puede expresar.
- **Verificadores**: `src/verifiers/runtime.ts` es un stub. Cada verificador devuelve todos sus checks como `failed` con "Verificador aún no implementado": nunca aprueba. La implementación con el AWS SDK v3 es la tarea F2-07; cada check de `specs.ts` documenta el cliente y el comando que lo respaldan.

## Cómo sumar un nivel

1. Crear `src/levels/nX/` con las misiones y `content/es/nX/` con los MDX.
2. La primera misión del nivel depende del jefe del nivel anterior (`n1-m01` → `n0-boss`).
3. Agregar el nivel a `levels` en `src/manifest.ts` y sus skills.
4. Sumar las insignias que dependen del nivel (`matadragones`, `cronista`, `austero-nX`...), y el nivel nuevo a la condición `any` de `oraculo-perfecto`. `sin-pistas` (10 quizzes o terminales sin pistas) se agrega cuando el curso tenga al menos 10 de esas misiones.
5. Specs nuevas en `src/verifiers/specs.ts` y una política nueva por nivel (`aq-verifier-readonly-nX`, en `policies/`), con un test igual al de N0.
6. `corepack pnpm validate:content` y `corepack pnpm --filter @reino/course-aws test`.

## Convenciones de contenido

- MDX con los componentes del contrato (`ExamTip`, `HorrorStory`, `Callout`, `When`, `Source`), sin `import`, `export` ni HTML. Un test lo comprueba, junto con las props, las fuentes oficiales y los marcadores.
- Marcadores `{{REGION}}` solo dentro de código: en la prosa de MDX las llaves se interpretan como expresiones.
- Todo dato de AWS lleva `<Source>` a documentación oficial. Costos según `docs/free-tier.md`.
- Recursos con prefijo `aq-<misión>-` o nombres fijos del curso (`aq-verifier`, `aq-guardia`, `aq-billing`) y etiqueta `aws-quest:mission`.
