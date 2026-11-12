# @reino/ui

Design system de Reino de la Nube, dirección visual **C · Fortaleza Heráldica** (`docs/design/directions/c.html`): acero y oro, esquinas cortadas, estandartes. Oscuro por defecto, con tema claro.

No conoce ningún curso: solo depende de `@reino/course-sdk` para tipos (por ejemplo `CostRisk`). Tampoco conoce Next.js ni el idioma: **ningún componente trae texto visible propio**; todas las etiquetas llegan por props, así el anfitrión conserva su i18n.

## Uso

```tsx
import '@reino/ui/styles.css'; // una sola vez, en el layout raíz
import { Button, Card, XpBar } from '@reino/ui';
```

Las tipografías (Cinzel, Inter, IBM Plex Mono) las aloja el anfitrión; los tokens solo las nombran y definen alternativas del sistema.

## Tokens (`styles/tokens.css`)

Variables CSS con prefijo `--rk-`: color (`--rk-bg`, `--rk-surface`, `--rk-text`, `--rk-muted`, `--rk-accent`, `--rk-ok`, `--rk-bad`, `--rk-warn`, …), tipografía (`--rk-font-title`, `--rk-font-body`, `--rk-font-code`, escala `--rk-text-*`), espaciado (`--rk-space-*`), forma (`--rk-cut-sm`, `--rk-cut-md`, `--rk-banner-tip`; sin radios) y foco (`--rk-focus`).

El tema oscuro es el de `:root`; `data-theme="light"` en el elemento raíz activa el claro. Todos los pares texto/fondo cumplen 4,5:1 en ambos temas.

## Componentes

| Componente                                    | Notas                                                                                          |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `AppShell`, `Brand`                           | Carcasa con barra lateral fija (marca, HUD, navegación), enlace "saltar al contenido" y `main` |
| `Button`, `buttonClassName`                   | Variantes `primary`, `secondary`, `ghost`, `danger`; `buttonClassName` para dar estilo a links |
| `Card`                                        | Panel de esquinas cortadas con encabezado opcional (`eyebrow`) y tonos                         |
| `HeraldicBadge`                               | Insignia con escudo, obtenida o pendiente                                                      |
| `ProgressBar`, `XpBar`                        | `role="progressbar"` con `aria-valuetext`                                                      |
| `RegionBanner`, `RegionBannerList`            | Región del mapa como estandarte; estados bloqueada, disponible, en curso, completada           |
| `Tag`, `StatusPill`, `CostRiskPill`           | El estado siempre lleva texto e ícono, nunca solo color                                        |
| `ExamTip`, `HorrorStory`, `Callout`, `Source` | Recuadros del contenido                                                                        |
| `CodeBlock`                                   | Bloque de código con botón de copiar; las líneas largas se parten (sin scroll horizontal)      |
| `Tabs`                                        | Patrón WAI-ARIA: flechas, Inicio y Fin                                                         |
| `Dialog`                                      | Sobre `<dialog>` nativo: foco atrapado, Escape, devolución del foco                            |
| `ToastProvider`, `useToast`                   | Avisos en una región `aria-live="polite"`                                                      |
| `QuizOption`                                  | Radio o checkbox nativo con estados correcta e incorrecta y feedback                           |
| `Field`                                       | Etiqueta, ayuda y error de un campo (`rk-input` para el control)                               |

## Accesibilidad

- Las esquinas cortadas se dibujan con pseudo-elementos, no recortando el elemento: el anillo de foco nunca queda recortado.
- Foco visible de 3 px en todo elemento interactivo; objetivos táctiles de 44 px (36 px en controles secundarios).
- `prefers-reduced-motion` apaga animaciones y transiciones; `forced-colors` conserva los bordes.

## Desarrollo

```bash
corepack pnpm --filter @reino/ui test
corepack pnpm --filter @reino/ui build
```
