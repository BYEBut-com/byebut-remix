# Auditoría externa de byebut.com — 2026-12-03

> Auditoría de sitio público realizada por un agente externo (Gemini grounding)
> sobre el deploy productivo de byebut.com. Este documento registra el cruce
> entre los hallazgos del audit y el estado real del código en disco, y las
> acciones tomadas.

## Veredicto del cruce

El deploy auditado está **atrasado respecto al repo**: la mayoría de los
hallazgos críticos ya fueron resueltos en commits previos (sellado de
superficie pública + headers unificados + componentes honestos). Quedaban
pendientes reales que se corrigieron en esta sesión.

## Hallazgos del audit → estado en repo

| #   | Hallazgo del audit                                                | Estado en disco                                                                                                                                                                                                                                                                                            |
| --- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | ChunkLoadError en `/legal/dpa`                                    | La página existe y compila; es problema de deploy/caché CDN → requiere redeploy + purge, no fix de código.                                                                                                                                                                                                 |
| 2   | Dos headers/banders distintos ("ByeBut Remix" vs "ByeBut")        | **Ya resuelto antes**: `sections/Header.tsx` y `HeaderSegmentedTheme` son wrappers de `UnfoldingHeader` (header canónico único). Quedaba copyright "© 2026 ByeBut Remix" en `FooterPremium` → unificado a "ByeBut" (dinámico).                                                                             |
| 3   | Botones/flujos rotos en home                                      | **Parcialmente resuelto antes**: nav/dropdowns con auth modal, links reales. Quedaba CTA "Suscribirse con $BYE" → corregido (ver abajo).                                                                                                                                                                   |
| 4   | 4 propuestas de valor compitiendo                                 | Mitigado por `SegmentSelector` en home (agrupa 12 segmentos en 3 experiencias). Decisión de producto mayor pendiente.                                                                                                                                                                                      |
| 5   | CTA "Suscribirse con $BYE" sin explicar $BYE                      | **Corregido**: `pricing-view.ts` ahora dice "Elegir plan Básico" + feature "Pago con el token $BYE del ecosistema o coordinando por contacto" + footnote que distingue Premium (tarjeta/Mercado Pago) de Básico ($BYE/contacto). El FAQ `/faq` sí explica Brotes/Miners/$BYE.                              |
| 6   | Local-first vs cloud-first contradictorio                         | **Corregido**: `roadmap/page.tsx` reescrito — declara modo cloud-first actual + procesamiento local/sync sin servidores "EN DESARROLLO" sin fechas falsas.                                                                                                                                                 |
| 7   | FAQ promete CO₂ "en tiempo real" + certificado PDF/CSV            | **Corregido**: `FAQ.tsx` ahora dice "estima" y que la certificación está en desarrollo (roadmap 2026).                                                                                                                                                                                                     |
| 8   | Métricas familiares clonadas en B2B (127%, 2.847)                 | **Ya resuelto antes**: `SocialProofReal`/`TrustBuilders` son por segmento y sin números inventados; `/families` etiquetada `[DEMO]`.                                                                                                                                                                       |
| 9   | Badges SOC 2 / ISO 27001 / HIPAA-compliant falsos                 | **Parcial**: no quedan badges en las landings, PERO `SECURITY_POLICY.md` afirmaba "SOC 2 Type II compliance", "ISO 27001" y "data centers certificados" → reescrito a "controles implementados, no certificaciones".                                                                                       |
| 10  | Copyright inconsistente                                           | **Corregido**: FooterPremium unificado.                                                                                                                                                                                                                                                                    |
| 11  | Enlaces a rutas inexistentes (Documentación, API Reference, etc.) | Los links del footer apuntan a páginas que existen (`/resources`, `/developers`, `/partners`, `/status`, `/legal/dpa`, `/api/docs` en Express).                                                                                                                                                            |
| 12  | Falta sección "Cómo funciona" con demo visual                     | **Corregido (parcial honesto)**: nuevo `components/sections/HowItWorks.tsx` en la home (3 pasos). NO se usó `public/screenshots/*` — son placeholders idénticos de 512px, no capturas reales; quedan como pendiente las capturas reales del panel.                                                         |
| 13  | Links de descarga Windows rotos                                   | **Corregido**: `/api/v1/downloads/windows/exe` (inexistente) → `/api/download/agent/windows` en `FAQ.tsx`, `enroll/page.tsx`, `admin/internal/devices/page.tsx`, `DeviceEnrollmentWizard.tsx`. Nota: Express tiene `/api/downloads/windows/exe` (sin `/v1`) pero la ruta Next streamea el instalador real. |

## Pendientes que NO son de código

- **Redeploy + purge de CDN** para el ChunkLoadError de `/legal/dpa`.
- **Checkout Mercado Pago para plan Básico**: hoy solo `family-premium` tiene
  pasarela (`app/api/checkout/route.ts` whitelist). Decisión de producto:
  ¿se unifica a tarjeta o se mantiene $BYE como método del Básico?
- **B2B landings**: gobierno/retail/healthcare/etc. tienen dashboards CRUD
  reales pero NO son verticales completas (STATE.md §148: "no equivale a
  verticales completos en producción; no se habilitaron billing"). Si no hay
  pilotos reales, evaluar archivarlas — decisión del usuario.
- **Dominio byebut.com listado como relay de correo** (UserCheck): relevante
  solo si se usan emails @byebut.com para integraciones que bloquean relays.

## Acciones de esta sesión (2026-12-03)

- `lib/pricing-view.ts` — CTA Básico neutralizado + métodos de pago explícitos.
- `components/sections/FAQ.tsx` — claim CO₂ honesto + link descarga arreglado.
- `components/sections/FooterPremium.tsx` — copyright unificado.
- `SECURITY_POLICY.md` — claims de certificación corregidos (§6.1, §10.1, §14.1).
- `app/roadmap/page.tsx` — reescrito: cloud-first actual, local-first en desarrollo, sin fechas vencidas.
- `components/sections/HowItWorks.tsx` — NUEVO: sección "Cómo funciona" en home.
- `app/LandingPageClient.tsx` + `app/page.tsx` — wiring de HowItWorks.
- `app/enroll/page.tsx`, `app/admin/internal/devices/page.tsx`,
  `components/dashboard/dashboard/DeviceEnrollmentWizard.tsx` — links descarga arreglados.
