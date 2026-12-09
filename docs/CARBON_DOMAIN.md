# Dominio Carbono / Huella de CO2 — Referencia Canónica

> Última revisión: 2026-11-23. Fuente de verdad: código en disco + este doc.

## 1. Marco externo (estándares y mercado)

### Contabilidad (cómo se mide)

- **GHG Protocol Corporate Standard** — el estándar global de inventario de emisiones. Define **Scope 1** (directas, fuentes propias), **Scope 2** (energía comprada: electricidad, vapor) y **Scope 3** (15 categorías upstream/downstream). Scope 2 exige _dual reporting_: location-based (factor de red promedio) vs market-based (instrumentos contractuales).
- **ISO 14064-1** — verificación de inventarios organizacionales GHG. **ISO 14067** — huella de carbono de producto (ciclo de vida). **ISO 14065** — acreditación de organismos de verificación. No existe "certificado ISO 14064" como tal: lo que se emite es un _statement de verificación_ por período.
- **PAS 2050 / GHG Protocol Product Standard** — huella de producto.

### Mercado de créditos (cómo se monetiza)

- **Voluntary Carbon Market (VCM)**: estándares dominantes **Verra VCS** (~1.2Gt reducidas) y **Gold Standard** (~348Mt). Otros: ClimateTrade, Puro.earth (CDR).
- **Paris Agreement Art. 6**: 6.2 (acuerdos bilaterales entre países,.corresponding adjustments) y 6.4 (mecanismo centralizado, ya emitió primeros créditos en 2026). Protocolo Art. 6.2 de Singapur/GS/Verra (nov-2025) estandariza etiquetado y retiros.
- **CBAM (UE)**: desde 2026 los importadores declaran emisiones embebidas; solo **precios de carbono explícitos y efectivamente pagados** deducen la obligación (ETS, impuestos — no offsets voluntarios; draft rule may-2026 limitaba offsets Art.6 al 10% de emisiones embebidas).
- **Integridad**: créditos deben ser _real, verified, additional_; el retiro (retirement) es lo que evita doble conteo. Un NFT de carbono sin retiro registrado no compensa nada.

## 2. Qué tenemos implementado (mapa real)

### Medición

| Pieza                          | Archivo                                                | Estado                                                                                                                                                                  |
| ------------------------------ | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cálculo CO2 por telemetría     | `server/routes/co2.ts` → rustBridge → `co2_tracker.rs` | Real, fail-closed (503 si sidecar cae). Persiste en `carbon_metrics`.                                                                                                   |
| Factores de red por región     | `co2_tracker.rs` `RegionalGridIntensity`               | Latam/Europe/NorthAmerica/Global con factores fijos documentados (~0.45 kg/kWh global).                                                                                 |
| Carbon logging por dispositivo | `server/routes/carbon-log.ts`                          | JWT de dispositivo, `carbonCalculator` (factores por actividad), `carbon_logs` con `co2_grams`, eco_points, auto-emisión de certificado ESG al cruzar 1kg + anclaje L1. |
| Savings por uso                | `carbonCredits.ts::calculateCarbonSavings`             | `usage_logs` real (device_id/user_id).                                                                                                                                  |

### Créditos y balances

- **`carbon_credentials`** = balance por organización: `total/available/verified/pending_credits`, `co2_avoided_kg`, `certification_level`, `last_verified_at`, `metadata`. OJO: la tabla también tiene columnas de provider (api keys) heredadas — están nullable y sin uso.
- **`carbon_transactions`** — ledger de earn/spend con `status` (pending/completed).
- **`carbon_nfts`** — certificados de créditos emitidos (`/api/carbon/credits/generate`), retirables (`/nft/:tokenId/retire`).
- **`carbon_verifications`** — atestaciones con hash SHA-256 del snapshot + anclaje L1.
- **`carbon_purchases`** — compras a registries externos (esquema real: amount_kg/price_usd/provider/certificate_url + credits_data/retirement_certificates).

### Monetización

- **Eco Points → Carbon Offset** (`dashboard/carbon-offset.ts`): compra de offsets con eco_points, certificado + NFT + anclaje L1 best-effort.
- **Marketplace de créditos** (`carbonCredits.ts` + `marketplace_carbon.ts`): búsqueda en Verra/Gold Standard/ClimateTrade/Puro con API keys opcionales; retiro real si hay keys.
- **NFTs de carbono** con `daily_yield`, `estimated_roi`, listings (`carbon_nft_listings`) — mercado secundario play-money.

### Verificación y certificación

- **Attestation propia** (`POST /api/carbon/verify`): snapshot de balances+transacciones → SHA-256 → `carbon_verifications` → anclaje en ByeBut Chain L1. Etiquetado honestamente `self_attestation`, `accredited:false`.
- **ESG certificates** (`esg_certificates` + `esg.ts`): merkle_root sobre claim, auto-issue al llegar a 1kg CO2, anclaje L1.
- **ESG reports** (`esg_reports`, `dashboardAnalytics`): columnas reales `total_co2_kg`, `carbon_credits_generated`, `report_json.scores`.

## 3. Reglas de honestidad vigentes

1. Créditos ganados entran como **`pending`**; solo una atestación los promueve a `available`+`verified`.
2. Telemetría simulada (`mobile_telemetry_simulation`) también va a `pending`.
3. Yield gamificado de "miners" vive en `metadata`, **nunca** en `co2_avoided_kg`.
4. `carbon_purchases` solo es `completed` si el retiro se confirmó contra el registry; si no, `pending`/`partial`.
5. Datos de registry sin API key se sirven como `metadata.data_source:'curated_fallback'` — nunca como live.
6. `certificationUrl` solo existe si hay retiro real; no se fabrican URLs de Verra/GS.
7. `esg_score` en certifications es `null` hasta tener metodología real.

## 3b. MRV foundation (agregado 2026-11-23, segunda iteración)

Implementado sobre la investigación de mercado 2026 (VCM: emisión mínima desde 2019, 1/5 de créditos nuevos con etiqueta CCP, "household device activities" = mayor fuente de emisión; dMRV satelital+IA fondeado; CSRD/ESRS obligatorio 2026-27):

- **`emission_factors`** (tabla + `server/services/emissionFactors.ts`): factores kg CO2e/kWh por región con `source` (EMBER/IEA), `methodology` (`location_based_estimate`), vigencia. Reemplaza los `0.45/0.42/0.5` hardcodeados. Cache 10min, fallback documentado.
- **Scopes GHG**: `carbon_metrics.scope` (default `scope_2` — energía de dispositivos = electricidad comprada), `emission_factor_*` provenance por fila. `carbon_transactions` suma `scope/methodology/vintage_year` (trazabilidad CCP). Scope 1 y 3 declarados `not_covered` — nunca estimados.
- **`GET /api/carbon/esrs/e1`**: export estilo ESRS E1 Climate Change — gross scopes con coverage honesto, mitigación solo con retiros `completed`, `data_quality` explícito. Producto B2B para CSRD.
- **Bug fix crítico**: `calculateCO2` pegaba a `:8080/api/co2/calculate-savings` (L1, tracker no inicializado → 500). Ahora va a `:8091/api/v1/co2/calculate-savings` (rust-sidecar-core) vía bridge dedicado; `calculateCO2` acepta endpoint configurable.
- **Provenance en respuestas**: `/api/co2/calculate` y `/telemetry` devuelven `emission_factor{value,region,source,methodology,scope}`.

## 3c. Org reporting agregado (tercera iteración — School/Enterprise)

Migración `20261123000011_carbon_org_reporting.sql` (remoto+local) + `server/services/carbonOrgReport.ts` + `server/routes/carbonOrg.ts` (montado en `/api/carbon/org/*`):

- **`activity_emission_factors`**: 13 factores por actividad con fuente (DEFRA_2024, IPCC_2006_GL_2019, EPA_WARM, EEIO_ESTIMATE) — Scope 1 (diésel/nafta/gas natural/refrigerantes), Scope 2 (grid/cloud con factor regional), Scope 3 (vuelos, commuting, compras, nube, residuos).
- **`emission_activities`**: inventario real por organización — `POST /org/:id/activities` calcula `co2e_kg = valor × factor` server-side con snapshot del factor usado (trazable).
- **`energy_attribute_certificates`**: RECs/GO/I-RECs por org → **dual reporting Scope 2** real: location-based (factor regional EMBER/IEA) vs market-based (kWh cubiertos por EACs vigentes/re retirados → factor cero sobre ese volumen; método `eac_adjusted_location_factor` documentado).
- **`GET /org/:id/report`**: scopes gross por categoría + avoided por telemetría (nunca mezclados) + retiros + intensity + members_instrumented.
- **`GET /org/:id/esrs/e1`**: ESRS E1 a nivel organización para CSRD.
- **`GET /org/:id/forecast`**: proyección OLS honesta sobre serie mensual real (≥2 meses o `INSUFFICIENT_HISTORY`).
- **`GET /org/factors`**: catálogo público de factores para que el frontend renderice el formulario.
- **`POST /org/:id/attest`**: atestación criptográfica del inventario — snapshot del reporte → SHA-256 → `carbon_verifications` (`verification_type:'org_inventory_self_attestation'`, `accredited:false`) → anclaje L1 best-effort (`anchored_tx_hash`). Solo owner/admin (rol verificado en `organization_members` con `accepted_at` no nulo).
- Acceso: `assertOrgAccess` — owner o `organization_members` con `accepted_at` no nulo (alineado con `routes/organizations.ts`); `getOrgMemberIds` también filtra membresías aceptadas.
- **Frontend**: `OrgEmissionsPanel` (cargado en `/dashboard/carbon/activities`) — formulario Scope 1/2/3 con filtro de categorías por scope, importación CSV fila-a-fila con errores por línea, EACs, reporte, descarga ESRS E1 y botón "Atestar inventario" que muestra hash + tx de anclaje. Fechas enviadas día-cuantizadas (`YYYY-MM-DD`) para que la key de caché Redis sea estable.
- **API keys B2B (Carbon API)**: `GET/POST/DELETE /org/:id/api-keys` (owner/admin) emite claves `bb_*` vía `services/apiKeys.js` existente — la cruda se muestra una sola vez. `GET /api/public/v1/carbon/report` acepta `X-API-Key` y devuelve el mismo reporte agregado scoped a la org de la credencial (ERP/consultoras/reguladores). Fix de seguridad en `publicApi.ts`: `/api-keys` POST ahora exige que la org del body coincida con la org de la credencial (antes cualquier key podía mintear keys para cualquier org).
- **Verticales**: `routes/schools.ts` puentea cuentas school → `carbon_org_id` persistido en tenant data; `/dashboard/school` y `/dashboard/enterprise` linkean al reporting de carbono por org real (`/api/v1/organizations`).

Verificado EN VIVO (org E2E): diesel 500L→1.34t (DEFRA), electricidad 2000kWh→0.42t location / 0.105t market con REC 1.5MWh, vuelo 4000pkm→0.612t, ESRS 200, forecast honesto, attest→hash+L1 anchor (`5adf7cbf…`)+2.996,9 kg CO₂e gross, escuela→org→reporte 0.252t con factor IEA latam.

## 4. Gaps y roadmap (por prioridad de mercado)

| #   | Gap                                                                                                                                                                                                                                                                                                            | Impacto                                                       | Camino                                                                                                   |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 1   | ~~Sin distinción Scope 1/2/3~~ → **parcial**: scope_2 instrumentado con provenance; scope 1/3 declarados gap                                                                                                                                                                                                   | No se puede reportar inventario completo GHGProtocol          | Conectores Scope 1 (flota/computación propia) y Scope 3 (compras, nube, desplazamientos)                 |
| 2   | ~~Factores hardcodeados~~ → **resuelto**: `emission_factors` con fuente/vigencia                                                                                                                                                                                                                               | Claims débiles ante verificador                               | Actualización periódica de factores; market-based factors (RECs) para dual reporting Scope 2             |
| 3   | **Sin verificación tercera**                                                                                                                                                                                                                                                                                   | `accredited:false` siempre                                    | Partner con verificador ISO 14065 o alinear con programa de verificación propio + auditorías muestreadas |
| 4   | **Sin retiro real por defecto**                                                                                                                                                                                                                                                                                | Los offsets Eco Points no retiran créditos VCS                | Integrar registry APIs (ClimateTrade/GS) con keys; mientras tanto estado `pending` honesto               |
| 5   | ~~Doble conteo potencial~~ → **resuelto**: `dedup_key` en `/api/carbon/log`, `/api/co2/telemetry` y smart-tv sessions (índice único parcial, migración `20261123000012`). Productor interno `/tv` ahora emite key determinística por ventana (§4a). Pendiente: agentes externos adopten `dedup_key` por evento | Misma reducción podía contar en carbon_logs y carbon_metrics  | Reconciliación por evento canónico cuando los device-agents externos emitan `dedup_key`                  |
| 6   | ~~CBAM readiness~~ → **parcial**: product footprint por unidad funcional + embedded emissions/t + attestación L1 (§4a). Falta: declaration-ready CBAM (datos por instalación, precursors completos, verificación third-party)                                                                                  | Exportadores UE tienen base de datos, no declaración aduanera | Conectores de precursors, plant-level data, partner verificador                                          |
| 7   | ~~carbon_credentials dual-purpose~~ → **resuelto**: `carbon_provider_credentials` separada (§4a); columnas legacy dropeadas si vacías                                                                                                                                                                          | Confusión provider/balance eliminada                          | —                                                                                                        |

## 4a. Quinta iteración (2026-11-26): CBAM readiness + provider credentials + metering atómico

- **Metering atómico Carbon API**: migración `20261126000001` crea RPC `increment_api_key_usage(key_id, month_start, reset_due)` — UPDATE con `request_count + 1` sobre la fila (sin read-modify-write). `apiKeys.js` la invoca fire-and-forget con fallback al update directo si la función no está deployada. Cierra la deuda de billing documentada en §4b.
- **Product carbon footprint (CBAM/ISO 14067 lite)**: migración `20261126000002` crea `product_definitions` + `product_footprint_items`. Servicio `carbonProductFootprint.ts` + rutas `/api/carbon/org/:id/products*` (CRUD + `GET .../footprint` + `POST .../attest` → `carbon_verifications` tipo `product_footprint_self_attestation` + anclaje L1). Reglas: ítems no eléctricos exigen factor snapshot; `electricity` calcula location-based con la red regional vigente y market-based con el factor declarado por ítem (instrumento contractual, p.ej. 0 si hay REC); `embedded_emissions_kg_co2e_per_tonne` solo cuando la unidad funcional es de masa. Endpoint público `GET /api/public/v1/carbon/products/:productId/footprint` (scoped a la org de la API key). Nunca declara "CBAM-compliant" — es inventario por unidad funcional con metodología explícita.
- **Split carbon_credentials**: migración `20261126000003` crea `carbon_provider_credentials` (provider enum + api_key/api_secret cifrados AES-256-GCM, formato `v1:iv:tag:ct`, clave derivada de `CARBON_CREDENTIALS_ENCRYPTION_KEY` o fallback `SUPABASE_SERVICE_ROLE_KEY`). Drop condicional de `provider`/`api_key_encrypted`/`api_secret_encrypted` de `carbon_credentials` solo si están todas vacías (verificado: sin datos → dropeadas). Servicio `carbonProviderCredentials.ts` + CRUD `/api/carbon/org/:id/provider-credentials` (owner/admin, secretos nunca devueltos). `searchAvailableCredits` acepta `apiKeys` por registry; `/api/carbon/credits/search?organizationId=` resuelve credenciales de la org (prioridad sobre env vars) si el caller es member.
- **dedup_key device-agents**: `landing-next/src/app/tv/page.tsx` — la key era `crypto.randomUUID()` por llamada (un retry = evento nuevo = doble conteo). Ahora es determinística por ventana de sesión `sess:{tvId}:{windowStartISO}` y `lastReportAt` solo avanza con respuesta OK → retry del mismo intervalo reusa la key y el backend (`smart_tv_sessions.dedup_key` único) devuelve el original. `/api/v1/co2/telemetry` y `/api/carbon/log` ya aceptan `dedup_key` opcional — agentes externos deben adoptarla.

## 4b. Carbon API — producto vendible (cuarta iteración, 2026-11-24)

La API pública B2B quedó completa como producto comercial:

- **Endpoint**: `GET /api/public/v1/carbon/report?period_start=&period_end=` — reporte Scope 1/2/3 agregado de la org dueña de la API key (mismo builder que `/api/v1/carbon/org/:id/report`). Auth: `X-API-Key` `bb_*` emitida por owner/admin en `/api/v1/carbon/org/:id/api-keys` o OrgEmissionsPanel.
- **Metering por key** (migración `20261124000003_api_keys_usage_metering.sql`, remoto+local): `request_count`, `requests_this_month`, `last_used_at`, `monthly_request_limit` (null=ilimitado), `usage_reset_at` con reset lazy mensual. `validateApiKey` chequea quota ANTES de dejar pasar → **429 `QUOTA_EXCEEDED`** con `usage_resets_at`/`retry_after_seconds`/`Retry-After`. Listado de keys expone contadores sin `key_hash`.
- **Billing real**: cada request autenticado a `/api/public/v1/*` incrementa `api_calls_used` de la suscripción `data_analytics` activa de la org (`service_type:'api'`) vía `trackAPIUsage` fire-and-forget con cache de lookup 60s (`publicApi.ts`). SKU: `DATA_PRICING.apiAccess` = **USD 200/mes, 10.000 calls incluidas, USD 0.01 overage** — misma config en `packages/pricing` (frontend) y `server/config/pricingMultiModel` (billing).
- **Bug crítico arreglado**: `createDataAnalyticsSubscription` indexaba `DATA_PRICING[service_type]` pero las keys son `analyticsDashboard|benchmarkingReport|customInsights|apiAccess` → TODA suscripción fallaba. Ahora hay mapa `service_type → pricing key`. Además la tabla remota no tenía `notes`/`auto_renew` (migración `20261124000004`) y el schema Zod rechazaba timestamps PostgREST con offset `+00:00` (relajado a `z.string()`).
- **Docs públicas**: `/developers` (Next.js) — quickstart curl, referencia de los 14 endpoints, auth/quota/errores, casos de uso B2B, JSON-LD. Link en FooterPremium + sitemap.
- **Pricing page**: tarjeta "Carbon API" en el tab ESG de `/pricing` derivada de `DATA_PRICING.apiAccess` (SSOT, cero números hardcodeados).
- **Verificado EN VIVO**: key con `monthly_request_limit:2` → 200/200/429 QUOTA_EXCEEDED; suscripción api activada → 3 requests `/carbon/report` → `api_calls_used:3`. Suscripción y keys de prueba revocadas/canceladas después.

Deuda conocida del metering: **resuelta 2026-11-26/27** — incremento atómico vía RPC `increment_api_key_usage` (migración `20261126000001`, §4a) y, desde `20261127000001`, **check-and-increment atómico** vía RPC `consume_api_key_request`: `validateApiKey` consume la quota en una sola llamada con `SELECT ... FOR UPDATE` (hard-cap exacto, sin race read-then-act), con fallback al path JS legacy si la función no está deployada.

## 4c. Marketplace carbon_orders — entrega (sexta iteración, 2026-11-28)

**Flujo real verificado**: `POST /api/v1/carbon-marketplace/buy` (Express, no el sidecar — el `buy` del prediction-sidecar :8087 devuelve 501 `SETTLEMENT_UNAVAILABLE` por diseño) → `carbon_orders(status='pending')` → Checkout Pro de Mercado Pago (`cbc_<orderId>`) → webhook en `services/mercadoPago.ts` marca `completed`/`failed`/`cancelled` (idempotente, solo desde `pending`) y marca el listing `sold` cuando lo reservado ≥ `credits_amount`.

**Entrega implementada (honesta)**: al completarse, `deliverCarbonOrder()` (`services/carbonOrderDelivery.ts`) ancla la orden en **ByeBut Chain L1** vía `anchorOnChain` (`kind='carbon_order_fulfillment'`, `ref_id=order.id`, payload con buyer/listing/credits/total/co2_offset_claimed + nota explícita de que NO es retiro registry-grade) y persiste `delivery_status` en `carbon_orders` (migración `20261128000001_carbon_order_delivery.sql`: `delivery_status` default `pending_onchain`, `delivered_at`, `delivery_anchor_id`, `delivery_anchor_hash`; además amplía el CHECK de `status` para incluir `'cancelled'` — bug pre-existente: el webhook ya escribía `cancelled` y el CHECK original solo permitía pending/completed/failed).

- **`GET /api/v1/carbon-marketplace/orders/:id/delivery`**: estado de entrega del buyer (orden + `delivery_status` + attestation L1 vía `getAnchor`). Solo el buyer de la orden.
- **Semántica honesta**: `delivery_status='anchored_l1'` = "la compra quedó attestada en la L1 de ByeBut". NO significa crédito transferible ni retirado. El "balance" de `GET /balance` sigue siendo `SUM(credits_purchased)` de órdenes `completed` — un número en DB, no un activo.
- **Listings**: el seller crea listings sin debitar ningún balance propio — `carbon_listings` son claims verificados solo por `verification_status` (cert ESG vigente + cobertura de telemetría ≥ `co2_offset_tonnes`, calculado en `rust-shared-modules/marketplace/carbon_market.rs`). Un seller puede listar créditos que no "posee" en ningún ledger — gap conocido, ver abajo.

**Lo que falta para entrega real de créditos** (no implementado, requiere infra externa):

1. **Contrato/token de carbon credits**: no existe contrato deployado (ni en Polygon ni en ByeBut L1 un token de créditos distinto de $BYE). No hay `ethers`/`viem`/`web3` en `server/package.json`. Se necesita: contrato ERC-20/ERC-721 (o estándar de crédito de carbono tokenizado), deploy, keys del minter, y RPC.
2. **Custodia del vendedor**: hoy el seller no tiene balance de créditos transferible — habría que debitar `carbon_credentials`/ledger del seller al listar y transferir al buyer al completar (o emitir NFT `carbon_nfts` al buyer con `order_id` en metadata y anclarlo — `carbon_nfts` ya tiene flujo retire propio).
3. **Retiro registry-grade**: para que la compra compense de verdad, los créditos del listing deberían mapear a retiros Verra/GS vía `carbonProviderCredentials` + `carbonCredits.ts::retireCredit` — hoy ese flujo es solo para `carbon_purchases` (orgs), no para órdenes del marketplace P2P.
4. **Backfill**: órdenes `completed` anteriores a esta iteración quedan `delivery_status='pending_onchain'` (default de la migración) — el endpoint `/delivery` refleja el estado real contra la L1; no hay job de re-entrega.

## 4d. Hub frontend `/dashboard/carbon` (séptima iteración, 2026-12-08)

La página pasó de ser un solo panel enterprise a un **hub end-to-end** al estilo de Agro — mismo patrón de tabs con selector de org. Todo consume endpoints YA existentes; cero cambios de backend.

- **`CarbonHubDashboard.tsx`** (`components/carbon/`): shell con selector de organización (`GET /api/v1/organizations` + `memberOrgsForUser` vía API), tabs Resumen / Organización / Productos / Mercado / API y B2B. Bajo el `ModulePaywall` + `useSubscription` existente (bypass admin preservado).
- **Resumen**: KPIs de `GET /api/v1/carbon/organization/:id` (métricas planas), `OrgEmissionsPanel` completo (inventario Scope 1/2/3, EACs, atestaciones, API keys, forecast `ForecastPanel` domain EnergySystems) y quick-links a las subpáginas (`/activities`, `/consumer`).
- **Organización**: reutiliza `OrgEmissionsPanel` embebido con `key` por org (remount → reload limpio al cambiar de org).
- **Productos** (`CarbonProductsPanel.tsx`): `GET /api/v1/carbon/org/:id/products` → footprint por producto (`GET .../footprint`), items (`.../items`), atestación `POST .../attest` → `carbon_verifications` + anclaje L1 (§4a).
- **Mercado** (`CarbonMarketplacePanel.tsx`): balance `GET /carbon-marketplace/balance` (SUM `carbon_orders` completed), listings del prediction-sidecar :8087 (proxy Express `/api/v1/carbon-marketplace/*`), compra con Checkout Pro MP (`POST /buy` → orden pending), búsqueda de créditos registry `GET /api/v1/carbon-credits/credits/search` (credenciales de org priorizan sobre env vars, §4a), y offset personal con eco-points `POST /api/carbon/offset/purchase` (100 pts/kg → NFT `carbon_credit` + mint on-chain L1, §dashboard/carbon-offset).
- **API y B2B** (`CarbonCredentialsPanel.tsx`): `provider-credentials` CRUD (AES-256-GCM, secretos nunca salen) + links a `/developers` (Carbon API B2B, §4b) y emisión de api-keys `bb_*`.
- **Verificación**: `tsc --noEmit` limpio, eslint limpio en `components/carbon` y `app/dashboard/carbon`; live :3102 — `org/factors` 200, `marketplace/listings` 200 (4 listings `unverified_demo`), `marketplace/stats` 200, endpoints autenticados 401 correcto (sin JWT en curl). Fix post-review: abrir "Buscar créditos" ahora dispara `loadRegistryCredits` (antes quedaba skeleton eterno). `CarbonEnterpriseDashboard` quedó solo referenciado por su `.stories.tsx` (componente viejo, candidato a poda o reuso).

## 5. Cómo se gana el mercado (síntesis)

El diferencial real de ByeBut no es vender offsets — es **medir el ahorro de pantalla a escala hogareña con telemetría de dispositivo verificada criptográficamente**. Eso produce un flujo único de datos (actividad real → kWh evitado → kg CO2 evitado → crédito pending → atestación → anclaje L1 → retiro/offset). Para capitalizarlo:

1. **MRV propio** (Measurement-Reporting-Verification): ya tenemos 2/3; la verificación es la atestación on-chain + futuro auditor externo.
2. **Additionality documentada**: cada crédito debe referenciar la telemetría que lo generó (`carbon_logs`/`carbon_metrics` IDs en `verification_data`).
3. **Registry-grade metadata**: vintage (fecha), project_id, methodology, serial de retiro — ya parcialmente en `carbon_purchases`/`carbon_verifications`.
4. **API de claims**: `/api/carbon/report` + `/verify` son el embrión de un "Carbon API" vendible a empresas (B2B).
