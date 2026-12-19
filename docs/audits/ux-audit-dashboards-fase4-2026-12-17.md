# Auditoría UX — Dashboards por vertical (FASE 4)

> Fecha: 2026-12-17 · Alcance: `landing-next/src/app/dashboard/*` + `src/components/{dashboard,verticals,logistics,sports,manufacturing,real-estate}/` · Método: 4 subagentes de exploración read-only + fixes directos.

## Scores por batch (pre-fix)

| Batch | Verticales | Score |
|---|---|---|
| Enterprise + ESG | enterprise, esg, esg-certificates, nft, referrals, zkp, swarm-trainer, tv-fleet, wallet, marketplace, carbon, family | ~4–7.5 |
| Gobierno/Salud/Hospitalidad/Legal/Logística | government, healthcare, hospitality, legal, logistics | ~4–5.5 |
| TierB verticales | agro, fintech, energy, data, api, content, sales, service, marketing, nonprofit, pricing-intelligence, revenue, office, identity, ads + clones | ~5.5 |
| Home dashboard | `/dashboard` principal | 7.5 |
| Referencia (ya buenos) | eco-timing 8.5, family 8.5 | — |

## Hallazgo dominante (corregido)

**Tema claro dentro del dashboard oscuro.** `TierBHubDashboard.tsx` y sus clones (`LogisticsHubDashboard`, `SportsHubDashboard`, `ManufacturingHubDashboard`, `RealEstateHubDashboard`) usaban `bg-white`, `text-slate-900`, `border-slate-200`, `divide-slate-100`, `bg-slate-50` hardcodeados sobre el fondo `#0B0F19`. Afectaba ~18 verticales de una vez (government, healthcare, hospitality, legal, etc. que montan `TierBHubDashboard`).

**Fix**: migración completa a tokens dark (`border-white/[0.12]`, `bg-[#0D1117]`/`bg-[#151B2E]`, `text-slate-300/400`, `divide-white/[0.06]`, banners `red-500/30` + `emerald-500/30`, focus-visible rings, aria-labels en botones de ícono) en los 5 archivos.

## Fixes aplicados

### Shell compartido (impacto transversal)
- `globals.css`: `@keyframes dashboardPageIn` + `.animate-dashboardPageIn` (0.35s, cubic-bezier(0.22,1,0.36,1)) — entrada suave de página.
- `DashboardShell.tsx`: transiciones en nav links, hover emerald en cards, breadcrumb.
- `WidgetContainer.tsx`: transiciones min/max en widgets.

### Enterprise / ESG
- `EnterpriseDashboard.tsx`: `bg-slate-50`→`bg-slate-800/60` en tabs; grids `grid-cols-3`→`grid-cols-1 sm:grid-cols-3`.
- `ESGDashboard.tsx`: breakpoints en grids (`sm:`/`lg:`) en 6 lugares.

### Puntuales
- `nft/page.tsx`: modal con `role="dialog"`, `aria-modal`, `aria-labelledby`, Esc-to-close, focus styles, `bg-slate-950`→`bg-[#0B0F19]`.
- `referrals/page.tsx`: unificación bg + badge "No disponible" emerald→slate (era señal engañosa).
- `zkp/page.tsx`: `#07090E`→`#0B0F19`, `role="alert"` en errores.
- `eco-timing/page.tsx`: `role="alert"` en banner de error.
- `esg-certificates/page.tsx`: grids con breakpoints + aria-label en botón descarga.
- `Co2TrendChart.tsx`: `role="img"` + `aria-label` en gráfico.
- `GamificationPanel.tsx`: tabs con ARIA completo (tablist/tab/aria-selected).
- `esg/page.tsx` + `family/page.tsx`: focus-visible rings en tabs.
- `swarm-trainer`, `tv-fleet`: grids `xl:grid-cols-6/7` reducidos.
- `RealEstateHubDashboard`: indicadores macro BCU/INE ya no muestran JSON crudo en `<pre>` — ahora `<dl>` clave-valor con `<details>` para el JSON completo.
- Los 5 hub dashboards: "Cargando..." texto plano → skeleton bars animados (`animate-pulse`, `aria-busy`).
- `billing/page.tsx`: fallback de Suspense con spinner.
- `ByeButEcosystemGateway.tsx`: `#0D1117`→`#0B0F19`.

## Verificado como ya-OK / no aplicaba
- Agro: la tabla ya tenía `overflow-x-auto` (el audit citaba líneas viejas).
- NFT: `bg-slate-950` interno intencional (profundidad de cards).
- `group-hover:scale` en nft miner card: transform GPU, cumple motion craft.

## Deuda pendiente (no bloqueante, para próximas fases)
- `window.confirm`/`window.alert` nativos en: `VerticalItemsDashboard`, `EnterpriseDashboard`, `ChildProfileManager`, `DeviceRulesManager`, `AnalyticsReports`, `family/children`, `BillingContent` — reemplazar por modal propio (requiere provider/confirm dialog reusable).
- Wallet page: estados de carga con texto plano (menor impacto).
- `SubscriptionsModule`, `ExperimentsModule` (admin interno), `DevicesList`, `AvatarVault`: "Cargando..." texto — admin/interno o bajo impacto.
- Focus-trap completo en modal NFT (hoy tiene Esc + ARIA, falta trap de foco).

## Verificación
- `npm run type-check` (tsc --noEmit) en `landing-next`: **exit 0, limpio**.
