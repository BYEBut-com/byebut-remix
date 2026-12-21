# ✅ Readiness de dashboards por vertical — qué demo mostrar (2026-12-21)

> Auditoría estática UI↔API de `landing-next/src/app/dashboard/*` contra `server/routes/*` + mounts en `server/routes/loader.ts`.
> Contexto: el goal del swarm `verticals-readiness-audit-2026-12-20` falló (WorkspaceWriterAgent no crea archivos nuevos; RepoInspector devolvió ruido) → esta auditoría se hizo por inspección directa de disco.
> Leyenda de profundidad:
> - **A — Producto real**: dominio propio, endpoints dedicados, datos reales.
> - **B — Hub funcional genérico**: CRUD real sobre `vertical_hub_items` + ForecastPanel (Motor de Tasación `/api/v1/tasacion/session/predict`), sin lógica de dominio específica.
> - **C — Interno**: no vendible al público.

## Tabla maestra

| Vertical (ruta) | Profundidad | Backend real | Qué demuestra el demo |
|---|---|---|---|
| `/dashboard/family` + children/challenges/community | **A** | `/api/v1/dashboard/*`, `/api/v1/drp/status`, `/api/v1/devices/enrollment`, `/api/v1/community/*`, device-agent Python | Control parental real: dispositivos, curfews, permisos, acuerdos, retos. **El flagship.** |
| `/dashboard/school` + classrooms/students | **A** | `/api/v1/schools/*` (institutions, dashboard, classrooms, devices) | Gestión escolar: aulas, sesiones, dispositivos, reporte semanal. Onboarding en `/onboarding/school`. |
| `/dashboard/enterprise` + departments/employees | **A** | `/api/v1/organizations/*` (departments, employees) + enterpriseMetrics | Org→departamentos→empleados con métricas. Base para vertical empresa. |
| `/dashboard/agro` | **A** | `/api/v1/agro/*` (fields, readings, trace, alerts, yield, scouts) + UY open data (INIA, INUMET, DICOSE, CKAN, Open-Meteo, pizarra MAGA) | El vertical más profundo después de familia: campos, sensores, trazabilidad, clima y mercado agro uruguayo **con datos públicos reales**. |
| `/dashboard/tv-fleet` | **A** | `/api/v1/smart-tv/*` (fleet, stats, command) — alias de smartTv.ts | BEDS-2026: flota de Smart TV, eficiencia energética, comandos. Vendible a hotelería/ISPs. |
| `/dashboard/esg` + certificates + `/esg-certificates` | **A** | `/api/v1/esg/*` (certificates, unified/frameworks, ingest, report) | Reportes ESG, certificados, frameworks. Demo serio para empresas con presión de reporting. |
| `/dashboard/carbon` + activities/consumer | **A** | CO2 tracker (rust-sidecar-core) + organizations/accounts | Huella de carbono por actividad — se engancha en el pitch ESG. |
| `/dashboard/identity` | **A** | `/api/v1/identity/*` (DID, VC, Shamir escrow, web attestation) + `/api/v1/vc/verify` | Identidad soberana avanzada — demo técnico, no para usuario final. |
| `/dashboard/wallet`, `/billing` | **A** | `/api/v1/layer2/*`, `/api/v1/tokens/*`, `/api/v1/subscriptions/*`, Mercado Pago | Cobros reales: suscripciones, tokens, topup. Prueba de que "se puede pagar". |
| `/dashboard/marketplace`, `/nft`, `/eco-timing`, `/zkp` | **A (web3)** | `/api/v1/nft/*`, `/api/v1/solana/*`, `/api/v1/eco-points/*`, `/api/v1/game-dev/casino/*`, `/api/v1/zkp/verify` | Vertical web3/NFT/casino responsable — funcional pero nicho; buyer técnico. |
| `/dashboard/logistics` | **B+** | Hub genérico + custody chain real (`/api/v1/track/*`, migración `20261210140000`, diseño `CUSTODY_SCAN_CHAIN_DESIGN.md`) | El backend de custodia hash-chain existe y está verificado; la UI es el hub genérico. **Hueco: conectar UI↔custody.** |
| 16 Tier-B: ads, api, content, data, government, healthcare, hospitality, legal, marketing, nonprofit, office, pricing-intelligence, retail, revenue, sales, service | **B** | `createVerticalHubRouter` en `verticalHub.ts` → tabla `vertical_hub_items` (CRUD + org-scoping + RLS) + `ForecastPanel`→tasación | CRUD funcional + proyección del predictor. **Vender como "hub de gestión vertical", no como suite profunda.** |
| 5 HUB_CONTRACT: energy, fintech, logistics*, manufacturing, real-estate | **B** | Mismo factory sobre `vertical_hub_items` | Idem Tier-B. energy conserva `/energy/discoveries`+`/analyze-molecular` extra. |
| `/dashboard/sports` | **B** | Router dedicado `sports.ts` (zod flexible, items CRUD) | CRUD con schema propio. |
| `/dashboard/healthcare/departments|professionals` | **B** | `officeMetricsRoutes` montado en `/healthcare` + `OrgVerticalDashboard` | Métricas de pantalla/carbono/flota por org — enchufe genérico. |
| `/dashboard/referrals` | **A (chico)** | Next API route `/api/referrals` | Viral loop — funcional, scope acotado. |
| `/dashboard/social-guard` | **A (chico)** | `/api/v1/social-guard/scan` | Scanner de tácticas — funcional. |
| `/dashboard/swarm-trainer` | interno | Next API route `/api/swarm-trainer` | Herramienta del swarm, no producto. |
| `/dashboard/video-studio`, `/ide` | **C** | gate `checkAdminAccess` → 404 público | **Nunca mostrar en demo comercial.** |

## Hallazgos clave

1. **El bug histórico Tier-B está resuelto** (`PENDIENTES.md` 2026-12-09, commits `8b63e006`/`ddb1e8d2`): los 21 verticales genéricos tienen CRUD E2E verificado con usuario real. Ya no es "pantalla bonita sin backend".
2. **Familia + Escuela + Agro son los únicos verticales con profundidad de dominio real.** Son los que aguantan un demo de 90 segundos sin que se caiga nada.
3. **Retail/Gobierno/Healthcare/etc. son honestamente "hubs CRUD + forecast"** — sirven como entrada de upsell pero no como producto estrella. En el pitch hay que decir "módulo de gestión" y no "sistema completo".
4. **Logistics tiene el backend más diferenciador sin UI**: custody chain con hash por evento de escaneo, verificable públicamente, con billing por evento y CO2 por tramo — exactamente el pitch para Correo Uruguayo/couriers. Conectar la UI es el gap #1 comercial.
5. **Billing funciona** (subscriptions + layer2 + Mercado Pago) — se puede cobrar durante el demo.
6. **Cuidado con lo que NO existe**: YouTube OAuth `configured:false`, videos Full HD/4K pendientes, y los dashboards Tier-B no tienen integraciones externas (ERP, POS, HIS).

## Recomendación de demo por vertical (para la máquina de ventas)

| Orden | Vertical | Demo que mostrar | Frase de apertura |
|---|---|---|---|
| 1 | Familia | `/dashboard/family` con 2-3 dispositivos ficticios online + curfew activo + un agreement | "Esto es lo que ve un padre/madre en Uruguay hoy." |
| 2 | Escuela | `/dashboard/school` → classrooms con sesión activa + devices online | "Su colegio, sus aulas, sus dispositivos — en una pantalla." |
| 3 | Agro | `/dashboard/agro` → campo con weather Open-Meteo + pizarra MAGA + traceability | "Datos del MINAGRO ya integrados; solo falta sus sensores." |
| 4 | Empresa | `/dashboard/enterprise` → departments/employees + metrics | "De la dotación al reporte de carbono, una sola org." |
| 5 | ESG/Carbono | `/dashboard/esg` + `/carbon` → certificado + huella | "Su reporte ESG con evidencia, no con planilla." |
| 6 | TV-Fleet | `/dashboard/tv-fleet` → flota con stats y comando de energía | "Cada Smart TV del hotel rindiendo — BEDS 2026." |
| 7 | Tier-B (retail/gobierno/etc.) | Hub genérico + ForecastPanel | "Empezás con gestión; el predictor ya está adentro." |
| 8 | Web3/NFT | `/nft` + `/wallet` + `/zkp` | Solo para audiencia técnica/web3. |

## Qué falta para que el demo "no se caiga" en cada vertical

- **Familia**: nada bloqueante. Device-agent instalable es el siguiente paso de credibilidad.
- **Escuela**: onboarding `/onboarding/school` existe; falta seed de datos demo por institución (hoy una escuela nueva ve todo en cero).
- **Agro**: demo-friendly ya (datos públicos UY); falta sensor simulado para mostrar readings sin hardware.
- **Logistics**: UI↔custody chain — el pitch más fuerte está medio construido.
- **Tier-B**: datos seed por vertical para que el primer pantallazo no sea una tabla vacía.
