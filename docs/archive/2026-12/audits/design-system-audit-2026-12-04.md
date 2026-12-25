> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Auditoría de Consistencia del Design System (Superficie Pública)

**Fecha:** 2026-12-04
**Alcance:** `landing-next/src/app/` (excluyendo `dashboard/`, `admin/`, `ide/`, `auth/`, `api/`) y `landing-next/src/components/` (excluyendo `dashboard/`, `admin/`, `ide/`, `auth/`, `_attic/`).
**Total auditado:** 399 archivos `.tsx`/`.jsx` (184 archivos con al menos una violación).

## Spec Objetivo

- **Fondo:** `bg-zinc-950` (`#09090b`)
- **Tarjetas:** `bg-zinc-900` + `border-zinc-800`
- **CTAs:** primarios `bg-emerald-500 text-zinc-950`, secundarios `border-zinc-700`
- **Acento texto:** `text-emerald-400`
- **Radios:** `rounded-xl` / `rounded-lg` / `rounded-full` (solo pills)
- **Tipografía:** `font-display` (Plus Jakarta Sans) en títulos + `font-sans` (DM Sans) en body
- **Prohibido:** glassmorphism / `backdrop-blur`, glows, `bg-gradient-*` decorativos, `shadow-xl`/`shadow-2xl`, `slate-*`, hex navy (`#0B1120`, `#0D1117`, `#070A12`, `#0A0F1E`, `#0B0F19`), acentos `blue`/`violet`/`cyan`/`purple`/`amber` como principal, `rounded-3xl`, `uppercase` + `font-black` en títulos, `hover:scale-*`, temas claros mezclados (`bg-white`, `bg-slate-50`, `bg-gray-50`).

## Resumen Cuantitativo de Violaciones

| Categoría                                                                                           | Ocurrencias |
| --------------------------------------------------------------------------------------------------- | ----------: |
| `slate-*` (colores de texto, fondo, borde)                                                          |        1770 |
| Temas claros mezclados (`bg-white`, `bg-gray-50`, `bg-slate-50`, `text-slate-900`, `text-gray-900`) |         659 |
| Acentos no-emerald (`blue-*`, `violet-*`, `cyan-*`, `purple-*`, `amber-*` 400/500/600)              |         457 |
| `font-black` en títulos/componentes                                                                 |         136 |
| `bg-gradient-*` decorativos                                                                         |         121 |
| Hex navy (`#0D1117`, `#0A0F1E`, `#070A12`, `#0B0F19`)                                               |         100 |
| `backdrop-blur*`                                                                                    |          62 |
| `shadow-xl` / `shadow-2xl`                                                                          |          39 |
| `rounded-3xl`                                                                                       |          32 |
| `hover:scale-*`                                                                                     |           6 |

---

## 1. Violaciones por Archivo (Superficie Pública)

| Archivo                                               | Elemento                               | Violación                                                                                                                                                                | Fix                                                                                                                                  |
| ----------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `landing-next/src/app/tv/page.tsx`                    | Contenedor, cards, botones, títulos    | `backdrop-blur-xl`, `shadow-2xl`/`shadow-xl`, `bg-gradient-to-r`/`br`, `slate-*`, `cyan-400`/`amber-500`, `rounded-3xl`, `font-black`, `bg-white`, header/footer propios | Migrar a `bg-zinc-950`, cards `bg-zinc-900 border-zinc-800 rounded-xl`, CTA `bg-emerald-500 text-zinc-950`, `font-display font-bold` |
| `landing-next/src/app/signup/page.tsx`                | Fondo, card principal, badges, títulos | `backdrop-blur-2xl`, `bg-gradient-to-br`/`r`, `slate-*`, `#0A0F1E`, `amber-500`/`amber-400`, `rounded-3xl`, `font-black`, header/footer propios                          | Usar `bg-zinc-950`, card `bg-zinc-900 border-zinc-800 rounded-xl`, acento `emerald-400`, eliminar blur y gradientes                  |
| `landing-next/src/app/brand/page.tsx`                 | Página de identidad, cards, gradientes | `bg-gradient-to-r`, `slate-*`, `to-cyan-400`, `rounded-3xl`, `font-black`, `bg-white`                                                                                    | Reemplazar `slate-*` por `zinc-*`, quitar `rounded-3xl` y `bg-gradient-to-r`, usar `font-display font-bold`                          |
| `landing-next/src/app/carbon/CarbonLanding.tsx`       | Hero, `h1`/`h2`, cards                 | `bg-gradient-to-br`/`r`, `backdrop-blur`, `#0A0F1E`, `to-cyan-400`/`cyan-500/5`, `font-black`, `uppercase` en `h2`                                                       | Fondo `bg-zinc-950`, cards `bg-zinc-900 border-zinc-800`, quitar `uppercase` y `font-black` en títulos, usar `font-display`          |
| `landing-next/src/app/energy/EnergyLanding.tsx`       | Hero, cards, badges                    | `backdrop-blur`, `bg-gradient-to-br`/`r`, `to-slate-900`, `#0A0F1E`, `cyan-400`/`amber-500`, `font-black`                                                                | Migrar a `bg-zinc-950`, cards `bg-zinc-900 border-zinc-800`, acentos `emerald-400`, `font-display font-bold`                         |
| `landing-next/src/app/factcheck/FactCheckLanding.tsx` | Hero, badges, cards                    | `bg-gradient-to-br`/`r`, `slate-*`, `#0A0F1E`, `amber-*`/`cyan-*`, `font-black`                                                                                          | Unificar a `bg-zinc-950` / `bg-zinc-900 border-zinc-800`, acento `emerald-400`                                                       |
| `landing-next/src/app/tasacion/TasacionLanding.tsx`   | Hero, cards, títulos                   | `backdrop-blur`, `bg-gradient-to-br`/`r`, `#0A0F1E`, `amber-*`, `font-black`                                                                                             | Migrar a `bg-zinc-950`, `bg-zinc-900 border-zinc-800`, `font-display font-bold`                                                      |
| `landing-next/src/app/lab/page.tsx`                   | Contenedor, cards, header/footer       | `backdrop-blur-xl`/`3xl`/`sm`, `bg-gradient-to-br`/`r`, `bg-slate-950`, `purple-*`/`blue-*`/`cyan-*`, `rounded-3xl`, header/footer propios                               | Reemplazar `slate-950` y gradientes purple/blue/cyan por `zinc-950`/`zinc-900` + `emerald`, usar layout público estándar             |
| `landing-next/src/app/resonance/page.tsx`             | Contenedor, cards, header              | `backdrop-blur-md`/`xl`/`2xl`, `bg-gradient-to-r`/`b`, `cyan-*`/`amber-*`, `rounded-3xl`, header propio                                                                  | Quitar `backdrop-blur` y `rounded-3xl`, unificar a `zinc-950`/`zinc-900` y `emerald-400`                                             |
| `landing-next/src/app/contact/page.tsx`               | Formulario, cards, títulos             | `shadow-xl`/`shadow-2xl`, `bg-gradient-to-r`, `slate-*`, `text-amber-400`, `font-black`                                                                                  | Quitar sombras grandes y gradientes, usar `zinc-*`, `emerald-400`, `font-display font-bold`                                          |
| `landing-next/src/app/developers/CarbonApiDocs.tsx`   | Docs container, code blocks, badges    | `bg-gradient-to-br`, `slate-*`, `#070A12`/`#0A0F1E`, `cyan-500`/`amber-500`, `font-black`, `bg-white text-slate-900`                                                     | Unificar a tema oscuro `bg-zinc-950` / `bg-zinc-900 border-zinc-800`, quitar `bg-white`                                              |
| `landing-next/src/app/developers/MediaForgeDocs.tsx`  | Docs container, badges, títulos        | `bg-gradient-to-br`, `slate-*`, `#0A0F1E`/`#070A12`, `amber-500`, `font-black`                                                                                           | Migrar hex navy y `slate-*` a `zinc-950`/`zinc-900`                                                                                  |
| `landing-next/src/app/qr/[slug]/page.tsx`             | Card QR, títulos                       | `shadow-2xl`, `bg-gradient-to-r`, `slate-*`, `rounded-3xl`, `font-black`                                                                                                 | Usar `bg-zinc-900 border-zinc-800 rounded-xl`, quitar `shadow-2xl`                                                                   |
| `landing-next/src/app/energy-discovery/page.tsx`      | Hero, cards                            | `bg-gradient-to-br`, `slate-900`/`800`/`700`, `purple-*`/`blue-*`/`cyan-400`                                                                                             | Migrar a `zinc-950`/`zinc-900` y acento `emerald-400`                                                                                |
| `landing-next/src/app/beds/badge/BadgeIssuer.tsx`     | Formulario y preview                   | `slate-*`, `#0B0F19`, `amber-400`/`cyan-400`                                                                                                                             | Reemplazar `#0B0F19` y `slate-*` por `zinc-950`/`zinc-900`, acento `emerald-400`                                                     |
| `landing-next/src/app/web3-dev/page.tsx`              | Contenedor raíz                        | `backgroundColor: '#0D1117'`                                                                                                                                             | Cambiar a `bg-zinc-950` (`#09090b`)                                                                                                  |
| `landing-next/src/app/manifest.ts`                    | PWA `background_color`                 | `'#0D1117'`                                                                                                                                                              | Actualizar a `'#09090b'`                                                                                                             |

---

## 2. Temas Claros Mezclados ("Elementos de otro sitio")

Varias páginas públicas legales, informativas y de checkout renderizan un **tema claro** (`bg-white`, `bg-slate-50`, `bg-gray-50`, `text-slate-900`, `text-gray-900`) completamente desconectado del resto del sitio oscuro `zinc-950`:

| Archivo                                             | Elemento          | Violación                                                                                              | Fix                                                                                            |
| --------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `landing-next/src/app/security/page.tsx`            | Página completa   | `bg-white`, `bg-slate-50`, `from-slate-50 to-slate-100`, `text-slate-900`, `bg-blue-500`, `font-black` | Migrar a `bg-zinc-950 text-zinc-50`, cards `bg-zinc-900 border-zinc-800`, acento `emerald-400` |
| `landing-next/src/app/gdpr/page.tsx`                | Página legal      | `bg-white`, `text-slate-900`, `text-slate-600`, `text-blue-600`, `font-black`                          | Migrar a `bg-zinc-950 text-zinc-100`, links `text-emerald-400`, `font-display font-bold`       |
| `landing-next/src/app/press/page.tsx`               | Página de prensa  | `bg-white`, `bg-slate-50`, `text-slate-900`, `text-blue-600`, `font-black`                             | Migrar a `bg-zinc-950 text-zinc-100`, cards `bg-zinc-900 border-zinc-800`                      |
| `landing-next/src/app/refund-policy/page.tsx`       | Página legal      | `bg-white`, `text-slate-900`, `text-blue-600`, `font-black`                                            | Migrar a `bg-zinc-950 text-zinc-100`, links `text-emerald-400`                                 |
| `landing-next/src/app/communications/page.tsx`      | `h1` y página     | `text-slate-900`, `font-black`                                                                         | Migrar a `bg-zinc-950 text-zinc-50 font-display font-bold`                                     |
| `landing-next/src/app/cookies/page.tsx`             | `h1` y página     | `text-slate-900`, `font-black`                                                                         | Migrar a `bg-zinc-950 text-zinc-50 font-display font-bold`                                     |
| `landing-next/src/app/coppa/page.tsx`               | `h1` y página     | `text-slate-900`, `font-black`                                                                         | Migrar a `bg-zinc-950 text-zinc-50 font-display font-bold`                                     |
| `landing-next/src/app/community/page.tsx`           | `h1` y contenedor | `bg-white`, `text-[#0D1117]`, `text-slate-400`                                                         | Migrar a `bg-zinc-950 text-zinc-50`                                                            |
| `landing-next/src/app/checkout/CheckoutContent.tsx` | Contenedor y CTA  | `bg-white`, `text-gray-900`, `bg-gradient-to-br`, `bg-blue-600`                                        | Migrar a `bg-zinc-950` / `bg-zinc-900 border-zinc-800`, CTA `bg-emerald-500 text-zinc-950`     |
| `landing-next/src/app/success/SuccessContent.tsx`   | Card de éxito     | `bg-white`, `shadow-2xl`, `bg-gradient-to-br`, `text-amber-500`                                        | Migrar a `bg-zinc-900 border-zinc-800 rounded-xl`, acento `emerald-400`                        |
| `landing-next/src/components/error-boundary.tsx`    | Fallback UI       | `bg-slate-50 dark:bg-slate-900`, `bg-white dark:bg-slate-800`, `shadow-lg`                             | Unificar a `bg-zinc-950` / `bg-zinc-900 border-zinc-800 rounded-xl`                            |

---

## 3. Componentes Compartidos Críticos

| Archivo                                                                         | Elemento                 | Violación                                                                                                                                        | Fix                                                                                                        |
| ------------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `landing-next/src/components/payment/GlobalUniversalCheckoutModal.tsx`          | Modal, backdrop, botones | `backdrop-blur-md`, `shadow-2xl`, `bg-gradient-to-br`/`r`, `slate-*`, `#0D1117`, `blue-600`/`amber-400`, `rounded-3xl`, `font-black`, `bg-white` | Usar `bg-zinc-900 border-zinc-800 rounded-xl`, CTA `bg-emerald-500 text-zinc-950`, quitar blur/gradientes  |
| `landing-next/src/components/ui/button.tsx`                                     | Variantes de botón       | `bg-gradient-to-r from-blue-600 to-purple-600`, `bg-slate-700`, `bg-gray-50`                                                                     | Alinear variantes a `bg-emerald-500 text-zinc-950` (primary) y `border-zinc-700 text-zinc-100` (secondary) |
| `landing-next/src/components/landings/VerticalPricingCards.tsx`                 | Tarjetas de pricing      | `bg-gray-50`, `bg-white`, `text-gray-900`, `text-slate-900`, `bg-gradient-to-r to-purple-600`                                                    | Usar `bg-zinc-900 border-zinc-800 text-zinc-100 rounded-xl`, CTA `bg-emerald-500 text-zinc-950`            |
| `landing-next/src/components/agent/SecuritySentryBadge.tsx`                     | Badge flotante           | `backdrop-blur-md`/`xl`, `shadow-2xl`, `slate-*`, `text-cyan-400`                                                                                | Usar `bg-zinc-900 border-zinc-800`, acento `emerald-400`, quitar `backdrop-blur` y `shadow-2xl`            |
| `landing-next/src/components/identity/components/AdvancedArchitectureSuite.tsx` | Cards y títulos          | `bg-gradient-to-r`, `cyan-*`, `font-black`, `bg-white`                                                                                           | Migrar a `zinc-900 border-zinc-800`, `emerald-400`, `font-display font-bold`                               |
| `landing-next/src/components/identity/components/IdentityPreview.tsx`           | Preview card             | `backdrop-blur-sm`/`xl`, `shadow-2xl`, `bg-gradient-*`, `to-purple-400`                                                                          | Quitar blur/sombras/gradientes, usar `bg-zinc-900 border-zinc-800`                                         |
| `landing-next/src/components/video/NeuralStudioSovereign.tsx`                   | Studio UI                | `bg-gradient-*`, `slate-*`, `cyan-*`/`violet-600`, `rounded-3xl`                                                                                 | Migrar a `zinc-950`/`zinc-900`, `rounded-xl`, acento `emerald-500`                                         |

---

## 4. Inconsistencias Estructurales entre Páginas

1. **Tamaños y tipografía de `h1`:**
   - Páginas alineadas (`blog/page.tsx`, `blog/[slug]/page.tsx`): `text-4xl md:text-6xl font-display font-bold text-zinc-50 leading-[1.05] tracking-tight`.
   - Páginas desalineadas: mezclan `text-2xl font-bold` (`checkout`, `enroll`, `code-clone-army/*`), `text-3xl font-bold` (`beds/onepager`, `checkout/success`), `text-4xl font-black` (`about`, `brand`, `communications`, `cookies`, `coppa`), `text-5xl font-bold` (`code-clone-army`, `components-showcase`), sin `font-display`.
2. **Headers y Footers propios (12 headers, 7 footers custom en `app/`):**
   - `beds/onepager/page.tsx`, `blog/[slug]/page.tsx`, `lab/page.tsx`, `mobile/page.tsx`, `orbita/OrbitaExperience.tsx`, `partners/page.tsx`, `resonance/page.tsx`, `signup/page.tsx`, `status/page.tsx`, `tv/page.tsx`, `verify/[kind]/[ref]/page.tsx`, `identity-dev/page.tsx` implementan `<header>` o `<footer>` propios en lugar de compartir el shell público único.
