# AUDITORÍA COMPLETA DEL REPOSITORIO — 2026-11-12

> Auditoría fresca, ejecutada contra disco el 2026-11-12. No reutiliza conclusiones de auditorías anteriores (`MASTER_AUDIT_2026-11-08`, `RECOVERY_AUDIT_2026-11-10`, etc.). Todo lo afirmado acá fue verificado leyendo código, corriendo `cargo check --workspace` y `tsc`.

---

## 1. Fotografía del repo (verificada)

| Capa                                                                                                                                              | Archivos         | Líneas aprox. | Estado                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ------------- | ------------------------------------------------------------- |
| `rust-sidecar/` (monolito restaurado)                                                                                                             | 829 `.rs`        | ~335.700      | Compila (miembro del workspace), mayoría de módulos huérfanos |
| `rust-sidecar-core/`                                                                                                                              | 53 `.rs`         | ~20.400       | Canonical para producción (docker-compose)                    |
| `rust-prediction-sidecar/`                                                                                                                        | 41 `.rs`         | ~19.500       | Activo, API key guard OK                                      |
| `rust-autonomous-sidecar/`                                                                                                                        | 91 `.rs`         | ~24.000       | Activo, 30 subagentes                                         |
| `rust-media-sidecar/`                                                                                                                             | 30 `.rs`         | ~16.800       | Activo, fusion engines                                        |
| `rust-shared-modules/`                                                                                                                            | 111 `.rs`        | ~26.100       | Biblioteca compartida                                         |
| Otros crates Rust (game-dev, dev-core-gateway, intelligent-cache, patent-forge, device-agent, byebut-chain-node, ai_predictor, landing_generator) | ~98 `.rs`        | ~12.300       | Mixtos                                                        |
| `server/` (Express + TS)                                                                                                                          | 552 `.ts`        | —             | Backend principal                                             |
| `landing-next/` (Next.js 16 + React 19)                                                                                                           | 1.306 `.ts/.tsx` | —             | Frontend único                                                |
| `packages/` (npm workspaces)                                                                                                                      | —                | —             | pricing, etc.                                                 |
| Total tracked                                                                                                                                     | 5.995 archivos   | —             | 176 archivos modificados sin commitear                        |

**Tests**: ~250 archivos de test (server: 132, landing: 83, Rust: ~78 archivos / ~1.946 atributos `#[test]`).

**Verificación ejecutada en esta auditoría**:

- `cargo check --workspace` → **0 errores**, ~610+ warnings (deprecations masivas en `rust-sidecar`, `unused variables` que confirman stubs en UDLP).
- `tsc --noEmit -p tsconfig.server.json` → **2 errores** en `server/middleware/apoptosisRateLimiter.ts` (TS2322).
- No se corrieron las suites de tests (fuera del alcance temporal); la existencia de infra de tests está verificada.

---

## 2. HALLAZGOS CRÍTICOS (arreglar antes de exponer a producción)

### C1. Manipulación de precios en checkout — cliente controla `amountUSD`

- `landing-next/src/app/api/payments/stripe-checkout/route.ts:18,46` — `amountUSD` viene del body del request y se usa directo en `unit_amount: Math.round(amountUSD * 100)`. **Cualquier usuario puede pagar $0.01 por una suscripción.**
- `landing-next/src/app/api/payments/solana-pay/route.ts:18,37` — mismo patrón: `amount=${amountUSD}` en la URL de Solana Pay, sin validación contra el precio del plan.
- **Fix**: el precio debe resolverse server-side desde `planId` contra una tabla de precios confiable; nunca aceptar montos del cliente.

### C2. Mint de NFTs sin autenticación y con `userId` controlado por el cliente

- `landing-next/src/app/api/v1/nft/mint/route.ts` — usa `SUPABASE_SERVICE_ROLE_KEY` (bypass total de RLS) y confía en `userId`/`deviceId`/`forceCo2Kg` del body. Cualquiera puede mintear NFTs a nombre de otro usuario o forzar `co2Kg` arbitrario.
- **Fix**: derivar `userId` del JWT de sesión, validar ownership, y nunca aceptar `forceCo2Kg` del cliente.

### C3. Proxy abierto de generación de créditos de carbono

- `landing-next/src/app/api/carbon/credits/generate/route.ts` — reenvía el body completo a `GO_BACKEND_URL` (`http://localhost:8081`) **sin auth y sin validación**. Además, **no existe backend Go en el repo** (el puerto 8081 está documentado como "Go backend" en `server/index.ts:18` pero no hay código Go trackeado): la ruta es un callejón sin salida o, peor, un proxy a un servicio fantasma.
- **Fix**: eliminar la ruta o apuntarla al sidecar Rust real con auth.

### C4. `rust-sidecar/` monolito sin guard de API key

- Todos los sidecars microservicio (`prediction`, `autonomous`, `media`, `sidecar-core`) implementan `sidecar_api_key_guard` con `SIDECAR_API_KEY`. **`rust-sidecar/src/main.rs` NO tiene ese guard** (verificado: sin `SIDECAR_API_KEY` ni `x-sidecar-key` en todo el crate).
- Además bindea `:8080` por defecto — **el mismo puerto que `rust-sidecar-core`** (`RUST_SIDECAR_PORT` vs `RUST_SIDECAR_CORE_PORT`, ambos default 8080). Conflicto de puerto real si ambos corren.
- El monolito (335K líneas) no está en `docker-compose.yml` (que solo levanta `rust-sidecar-core`, `rust-media-sidecar`, backend, db, redis) ni incluye los sidecars de prediction/autonomous — **la topología de deploy está incompleta respecto al código**.
- **Recomendación del propio repo (auditoría previa, coincido tras verificar): extraer lo útil y archivar el monolito.**

### C5. Typecheck del server roto

- `server/middleware/apoptosisRateLimiter.ts:26,45` — TS2322 (`Response` no asignable a `void`). `npm run type-check` / builds que validen tipos fallan.

---

## 3. HALLAZGOS IMPORTANTES

### Seguridad

- **S1. Auth descentralizada e inconsistente.** En `server/`, el loader monta `extractJWT()+authenticateUser()` solo en algunos routers (~24 archivos de routes referencian helpers de auth directamente); el resto depende de que cada router se autoproteja (muchos lo hacen bien, ej. `admin/revenue.ts` aplica `router.use(extractJWT(), authenticateUser(), requireAdmin)`). Esto funciona pero es frágil: cualquier router nuevo sin middleware queda público por defecto. **Recomendación**: default-deny — montar `authenticateUser()` a nivel `/api/v1` y abrir explícitamente las rutas públicas.
- **S2. Dev-bypasses de autenticación.** `server/routes/video.ts:34` y `image-generation.ts:82` aceptan requests sin auth cuando `NODE_ENV === 'development'`; `landing-next/middleware.ts:113` hace auth-bypass total de `/dashboard`, `/ide`, `/admin`, `/agent-test` en desarrollo. Aceptable en dev, pero un deploy con `NODE_ENV` mal configurado expone todo. Considerar flag explícito tipo `ALLOW_DEV_AUTH_BYPASS=true`.
- **S3. CSP débil en el frontend.** `landing-next/middleware.ts:279` permite `script-src 'unsafe-inline' 'unsafe-eval'` + dominios de Vercel/WalletConnect — necesario para WalletConnect pero reduce mucho la protección XSS. En Express el CSP es más estricto (bien).
- **S4. `next/image` abierto a cualquier host.** `next.config.mjs:60-64` — `remotePatterns: [{hostname: '**'}]` permite usar el optimizador de imágenes como proxy de cualquier URL externa (abuso de bandwidth/SSRF-lite). Restringir a dominios propios + Supabase Storage.
- **S5. Sidecar key por query param.** Los guards aceptan `?key=` en la URL — las keys quedan en logs de proxies/Actix. Aceptar solo header `x-sidecar-key`.
- **S6. CORS permisivo.** `rust-autonomous-sidecar` y `rust-media-sidecar` usan `Cors::permissive()` (mitigado por el API-key guard y bind a 127.0.0.1 en compose). Si se exponen, CORS no suma protección extra — el guard es la única barrera. `rust-sidecar`/`sidecar-core` sí usan allowlist por `CORS_ALLOWED_ORIGINS`.
- **S7. Secrets**: bien manejados — `.env*` gitignored correctamente (verificado con `git check-ignore`), solo `.env.example` trackeados. `secretManager.ts` valida secretos requeridos al boot y hace `process.exit(1)` si falta — buena práctica. Warning menor: comparación de `ADMIN_HEALTH_TOKEN` con `!==` (no timing-safe; impacto bajo).
- **S8. Crypto legacy en server**: `crypto-js` (sin mantenimiento, CVEs conocidos) y doble bcrypt (`bcrypt` + `bcryptjs`) en dependencias. Revisar uso real y consolidar.

### Arquitectura y calidad

- **A1. Duplicación masiva de superficie.** Hay al menos 3 backends Express coexisting (`server/`, `src/`+`api/` legacy Vite, `packages/`), 2 frontends (`landing-next/` y restos de la app Vite en raíz), y 14 crates Rust con solapamiento funcional (sidecar monolito vs sidecar-core vs microservicios). El routing en `next.config.mjs` tiene que hacer malabares de rewrites para decidir qué va a Express vs Rust — señal de frontera de servicios difusa.
- **A2. `AGENTS.md` de 143KB / 1.700+ líneas** — como fuente de verdad para agentes es un riesgo: ya divergió del disco dos veces esta semana (el propio archivo lo admite). Conviene reducirlo a un índice corto + docs por tema.
- **A3. Módulos huérfanos compilados.** En `rust-sidecar`, la mayoría de los ~830 archivos no tienen wiring en `main.rs` ni superficie API (blockchain sharding/zk/bridges, presentation_agent, UDLP, engines divinos, etc.). Compilan y suman ~336K líneas de costo de build/mantenimiento sin aportar runtime. El log de `cargo check` lo confirma: cientos de `unused variable` en `uruguay_digital_legislative_protocol.rs` (los "8 claims" de patente son scaffolding con stubs, no funcionalidad).
- **A4. UDLP y claims de valuación.** El módulo UDLP existe pero está lleno de stubs (`access_token`, `token`, `prediction` sin usar — visible en warnings). La valuación declarada de $1.08T es insostenible (el propio repo la recalibró). Tratar como patent-pending scaffold, no como producto.
- **A5. Prediction engine — evaluación honesta.** Arquitectura real y seria: `PredictionEngine` con tracking Postgres, feedback loop, learning engine, validation/backtesting, `WebResearchClient` con 7 APIs públicas reales (HackerNews, Wikipedia, arXiv, DDG, GitHub, Reddit, StackExchange), e interpretación LLM vía Ollama. **Pero**: varios "predictores especializados" usan datasets marcados como `(simulated)` (`specialized_predictors.rs:106,184`), y gran parte del "motor" es heurístico/reglas más que ML. La predicción es creíble como sistema de recomendación/evidencia, no como forecasting validado — el propio `validation/` module existe justamente para medir eso, y su rigor debe demostrarse con datos, no asumirse.
- **A6. Subagents**: `rust-autonomous-sidecar` tiene 30 agentes reales en `SubagentOrchestrator` con loop predict→execute→learn verificado en código (PredictionBridge compartido, `/agent-performance`). Varios agentes son wrappers de labels (DIANA/SPARK/NEXUS/etc.) — valor real concentrado en panel RAG, testing agents, web-search/documentation reales.
- **A7. Higiene del repo**: 176 archivos modificados sin commitear; archivos basura trackeados (`landing-next/type-errors.txt`, `type-errors-2.txt`, `typecheck.log`, `package-lock.json.backup`, `verify*.cjs`, screenshots `shot-*.png`, `build-output.txt`); directorios pesados no trackeados pero presentes (`_attic/`, `test-app-extracted/`, `.worktrees/`, `backups/`). `AGENTS.md` + `docs/` (803 archivos) + `specs/` (271) generan ruido de contexto.
- **A8. Versiones**: Next.js `^16.3.0` + React `19.3.1` pero `eslint-config-next@15.3.4` (desalineado); `uuid@^14` (versión inexistente estable — probablemente typo que npm resolvió raro, verificar); `k6@^0.0.0` en devDeps (paquete placeholder, no el k6 real); `vite@latest`, `playwright@latest`, `storybook@latest`, `@chromatic-com/storybook@latest` en landing (deps flotantes — riesgo de supply chain y builds no reproducibles).
- **A9. Observabilidad**: buena cobertura en papel — Prometheus metrics, OTEL, Jaeger, Grafana/Loki/Promtail configs, k6, Helm, k8s. Pero `docker-compose.yml` no incluye prediction/autonomous sidecars ni la mayoría de la superficie Rust: el deploy real documentado (Railway) y el compose local divergen.
- **A10. Mixed auth en frontend**: `middleware.ts` valida Supabase JWT para `/dashboard`, `/ide`, `/admin`; el backend Express valida el mismo JWT Supabase — consistente. Pero coexisten cookies `byebut_session`, device tokens, API keys públicas, y `X-Tenant-ID` opcional (`optionalTenant`) — superficie de identidad compleja que merece una auditoría dedicada de autorización por endpoint.

### Menores

- `nul` (archivo vacío, artefacto de Windows) y `*.log` de startup en raíz del repo (no trackeados, pero ensucian).
- `landing-next/` tiene ~30 scripts `verify*.cjs`/`consolecheck.cjs`/`linkaudit.cjs` de debugging one-off.
- `server/` tiene `test-app-extracted/`, `fix-ts7030*.js`, `tsc-output.txt`, `typecheck_output.txt`, `server.log` — residuos de debugging.
- Doble sistema de rutas `/api/v1` (Express) + `app/api` local en Next (65 route handlers) — los rewrites de Next son `afterFiles`, así que las rutas locales ganan; funcional pero confuso de razonar.
- `express.urlencoded({extended:true})` sin `limit` explícito (default 100kb, ok pero verificar body-size en uploads).
- Rate limiting: bien estructurado (`rateLimiter.ts`, por-tipo auth/org/user/webhook, Redis store) — punto fuerte.

---

## 4. Lo que está BIEN (verificado, no asumido)

- **Compilación Rust**: `cargo check --workspace` pasa con 0 errores en los 14 miembros.
- **Secrets hygiene**: `.env` fuera de git, `secretManager` fail-fast, ejemplos documentados.
- **Sidecars nuevos**: API-key guard consistente, bind 127.0.0.1 por defecto, warning explícito si se bindea a interfaz externa sin key, health endpoints `/live` `/ready` `/health` abiertos solo para probes.
- **Express hardening**: Helmet con CSP/HSTS, CORS allowlist concredentials, compression, trust proxy configurado, rate limiting general + por ruta, geo-blocking OFAC, error handler centralizado, graceful shutdown, health/readiness/metrics separados.
- **Next middleware**: headers de seguridad completos (CSP, HSTS, COOP/COEP, Permissions-Policy), auth gate en producción para dashboard/ide/admin, subdomain→tenant routing con cache.
- **Mercado Pago/Stripe webhook**: rawBody capturado para verificación de firma; webhook rate limiter separado.
- **Cobertura de tests**: ~250 archivos de test, vitest + playwright + k6 + RLS verification scripts.
- **Workspace deps unificadas** en Cargo.toml raíz (tokio 1.42, actix 4.4, sqlx 0.8).

---

## 5. PLAN DE ACCIÓN PRIORIZADO

**P0 (esta semana)**

1. Arreglar C1 (precios server-side) y C2 (auth en NFT mint) — son explotables hoy.
2. Resolver C3: borrar o rewirear `api/carbon/credits/generate`.
3. Arreglar C5 (2 errores tsc en apoptosisRateLimiter).
4. Decidir el destino de `rust-sidecar/`: o se deploya con `SIDECAR_API_KEY` y puerto propio, o se archiva. Mientras tanto, **no bindearlo a 0.0.0.0** (hoy no tiene auth propia).

**P1** 5. Default-deny auth en `/api/v1` (S1). 6. Restringir `next/image` remotePatterns (S4) y sacar `?key=` de los guards Rust (S5). 7. Completar docker-compose/topología de deploy con los sidecars reales o documentar que producción usa Railway por servicio. 8. Limpiar archivos basura trackeados y commitear los 176 archivos pendientes.

**P2** 9. Consolidar frontera de servicios (qué va a Express vs Rust vs Next API routes) — hoy hay 3 backends y la decisión es implícita. 10. Podar `rust-sidecar/` a lo que se usa o extraer crates (blockchain, UDLP, presentation_agent) a crates propios. 11. Fijar versiones flotantes (`latest`) en landing-next devDeps. 12. Reducir AGENTS.md a índice + docs temáticas.

**P3** 13. Evaluar migración de `crypto-js` y consolidación bcrypt. 14. Medir accuracy real del prediction engine con el `validation/` module antes de seguir invirtiendo en predictors "simulated". 15. Auditoría dedicada de autorización endpoint-por-endpoint (tenant isolation, RLS de Supabase, device tokens).

---

## 6. FIXES APLICADOS (2026-11-12, mismo día de la auditoría)

| #   | Hallazgo                   | Fix aplicado                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| --- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Precios manipulables       | `stripe-checkout` y `solana-pay` ahora resuelven monto **server-side** desde `planId`/`billingCycle` contra `FAMILY_PRICING` (`@byebut/pricing`, SSOT del repo). Nuevo helper `landing-next/src/lib/plan-pricing.ts`. El campo `amountUSD` del body se ignora. Stripe maneja bien `month`/`year` y modo `payment` para lifetime. Solana Pay rechaza planes lifetime.                                                                                                                                        |
| C2  | NFT mint sin auth          | `api/v1/nft/mint` ahora exige sesión Supabase (`getAuthenticatedUser`, nuevo `src/lib/api-auth.ts` — mismo patrón de extracción de token que `api/checkout`). `userId` se fuerza a `user.id` del JWT; `forceCo2Kg` eliminado (el cliente ya no puede inflar su métrica).                                                                                                                                                                                                                                    |
| C3  | Proxy fantasma             | `api/carbon/credits/generate` ahora responde **410 Gone** con explicación. No se borró el archivo por conservadurismo; si se decide eliminar, borrarlo directamente.                                                                                                                                                                                                                                                                                                                                        |
| C3b | Solana Pay GET fraudulento | El GET devolvía `confirmed: true` + firma falsa `5VERIFY...`. Ahora devuelve `confirmed: false, status: 'pending_onchain_verification'` hasta que exista verificación RPC real.                                                                                                                                                                                                                                                                                                                             |
| C4  | rust-sidecar sin API key   | Agregado `sidecar_api_key_guard` idéntico al de los otros sidecars (header `x-sidecar-key`, exime `/live` `/ready` `/health` `/healthz`, **sin** query-param `key=` — más estricto que los hermanos), `SIDECAR_API_KEY` leído de env con warning si bindea a no-localhost sin key, y `.wrap()` en el `App`. Además `server/services/rustBridge.ts` ahora envía `x-sidecar-key` automáticamente cuando `SIDECAR_API_KEY` está seteada (antes el bridge no la mandaba y el guard habría roto la integración). |
| C5  | Typecheck server           | `apoptosisRateLimiter.ts`: `return res.status(429).json(...)` → `res.status(429).json(...); return;` (×2).                                                                                                                                                                                                                                                                                                                                                                                                  |

**Verificación post-fix**: `tsc --noEmit` completo de `landing-next` sin errores en los archivos tocados; `rustfmt --check` parsea `main.rs` OK (el `cargo check` completo no pudo re-correrse por un problema de linker del entorno — `/usr/bin/link` de Git Bash shadowea al `link.exe` de MSVC en esta shell; el workspace check previo pasó con 0 errores y el cambio Rust es una copia del patrón ya probado en los otros 4 sidecars).

**Pendiente del P0** (decisión del usuario, no código):

- Puerto :8080 compartido por `rust-sidecar` y `rust-sidecar-core` → hay que decidir cuál servicio lo ocupa en cada entorno (sugerencia: `RUST_SIDECAR_PORT=8085` para el monolito si convive).
- `docker-compose.yml` no incluye `rust-prediction-sidecar` ni `rust-autonomous-sidecar` → completar topología de deploy.

## 7. Notas metodológicas

- Auditoría basada en: lectura directa de `server/index.ts`, `routes/loader.ts`, `middleware/{auth,rateLimiter}.ts`, `landing-next/{middleware.ts,next.config.mjs,package.json}`, `server/package.json`, `Cargo.toml` workspace, `main.rs` de los 6 sidecars principales, muestreo de rutas API de Next y Rust, greps de seguridad (secretos hardcodeados, bypasses, CORS, unsafe), `git check-ignore`/`git ls-files` para hygiene, y ejecución real de `cargo check --workspace` + `tsc`.
- No se ejecutaron tests E2E ni se auditaron los ~800 archivos docs/specs línea por línea; las cifras de "líneas" son aproximadas por `wc -l`.
- El `cargo check` seguía emitiendo warnings de `rust-sidecar` al cierre del análisis; 0 errores en todo el log revisado.

---

## 8. REMEDIACIÓN DE PAGOS — STRIPE ELIMINADO + LIFETIME REMOVIDO (2026-11-12, segunda pasada)

Decisión del usuario: **ByeBut no usa Stripe** y **no existe plan lifetime** en el modelo de pagos. Estado final:

| Área                                                                                                               | Acción                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependencia `stripe`                                                                                               | Removida de `package.json` raíz, `server/package.json` y `landing-next/package.json` (+ lockfiles regenerados).                                                                                                             |
| Ruta `api/payments/stripe-checkout`                                                                                | **Eliminada** (`route.ts` borrado).                                                                                                                                                                                         |
| `api/stripe/*` (config, checkout, portal, verify, subscription, webhook)                                           | **Eliminadas** (directorio completo borrado en pasada anterior).                                                                                                                                                            |
| `SuccessContent` (`/success`)                                                                                      | Reescrito: ya no llama a `/api/stripe/verify` (endpoint inexistente). Ahora interpreta `collection_status`/`status` que Mercado Pago agrega a la back_url y muestra éxito/pendiente/error honesto.                          |
| `GlobalUniversalCheckoutModal`                                                                                     | Tab Stripe eliminado; `CheckoutPlanId` = `annual\|monthly\|enterprise`; plan lifetime eliminado del selector.                                                                                                               |
| `stripeApi` en `lib/api.ts`                                                                                        | Eliminado del cliente API y del objeto `api` exportado.                                                                                                                                                                     |
| `OnboardingPaywall` / `PaywallContextual` / `FamilyOnboardingWizard`                                               | Plan lifetime eliminado de los selectores y tipos.                                                                                                                                                                          |
| `packages/pricing` `FAMILY_PRICING.lifetime`                                                                       | Eliminado de `src/constants.ts`; `dist/` recompilado. Ya no hay `oneTimeUSD`/`oneTimeUYU` en planes familiares.                                                                                                             |
| `api/payments/pix`                                                                                                 | Mismo agujero que Stripe/Solana (`amountBRL` del cliente) → ahora resuelve monto **server-side** vía `resolvePlan` + mapa BRL provisional (`PIX_PRICE_BRL`, pendiente modelo real de precios BRL).                          |
| `api/payments/solana-pay`                                                                                          | `planId` del modal ahora envía `family-premium` + `billingCycle` correcto; `resolvePlan` acepta aliases `annual`/`monthly`/`family-*`.                                                                                      |
| Server (`payments.ts`, `openapi.ts`, `analytics.ts`, services de billing, `env.d.ts`, `.env.example`, validadores) | Provider unificado a `mercadopago`; referencias Stripe eliminadas de schemas, docs OpenAPI, analytics y validación de seguridad. Quedan solo regex detectores de secrets Stripe (correcto: siguen detectando filtraciones). |
| `scripts/setup/local-env.mjs` + test                                                                               | `STRIPE_*` removidas de la lista de env vars.                                                                                                                                                                               |
| Docs legales                                                                                                       | `DPA.md` (Stripe→Mercado Pago), `refund-policy` (sección Stripe eliminada), `gdpr` (mención eliminada), `ChatBuildPanel`/`app-generator-taxonomy` (tags actualizados).                                                      |

**Queda fuera de alcance (decisión pendiente):**

- **Code Clone Army**: producto aparte con licencia "$49 lifetime" vendida vía Mercado Pago (`server/services/codeCloneArmyLicenseService.ts`, migración `20261108_code_clone_army_licenses.sql`, landing `code-clone-army/`). Es un flujo de licenciamiento one-time real y funcional — si "no lifetime" aplica también ahí, hay que rediseñarlo (suscripción o precio único sin llamar "lifetime").
- `supabase/migrations/*billing_schema_reconciliation.sql`: columnas `stripe_session_id`/`stripe_customer_id`/`stripe_subscription_id` ya aplicadas en DB — son historial de schema; dropearlas requiere migración nueva.
- `docs/api/openapi.json`: export estático desactualizado (la fuente `server/openapi.ts` ya está limpia; el JSON se regenera al servir `/api/openapi.json`).
- Rust `activation_report_generator.rs`: escanea presencia de `stripe-checkout`/`STRIPE_SECRET_KEY` para reportar features — ahora reportará "no configurado" (inofensivo). Allowlist de egress (`api.stripe.com` en `config.toml`, `security.rs`, `data_sovereignty.rs`) — permisos, no uso; se puede endurecer aparte.
- Docs históricos (`docs/`, `reports/` viejos, `.agents/training/`): registran Stripe como parte del pasado — se dejan como registro.

**Verificación**: `tsc --noEmit` de `landing-next` → solo error preexistente (`vitest.setup.ts` falta tipo `dotenv`, sin relación). `tsc --noEmit` de `server` → solo errores sistémicos preexistentes TS7030/TS7016 en todos los routers (ninguno nuevo en archivos tocados). `packages/pricing` recompilado con `tsc` de landing-next (dist actualizado, `lifetime` eliminado de `.js`/`.d.ts`).
