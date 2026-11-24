# ROADMAP A PRODUCCIÓN — ByeBut Remix (2026-11-23)

> **Documento de trabajo para el enjambre.** Este archivo es la fuente de verdad
> operativa del plan aprobado por el humano el 2026-11-23. Las auditorías que lo
> originaron (valoración "comercialmente inviable por dispersión") fueron
> corregidas por el humano: la ambición técnica multi-vertical es **estrategia
> interna de I+D**, no ruido. No se borra nada; se **enfoca lo público** en
> FactCheck B2B + Carbon/ESRS API y se **oculta** el resto.

## VETO EXPLÍCITO DEL HUMANO (innegociable)

- **NO rotar ni tocar credenciales** (`MERCADOPAGO_*`, `SUPABASE_*`,
  `JWT_SECRET`, `DEVICE_JWT_SECRET`, `R2_*`, passwords DB, `SIDECAR_API_KEY`).
  La rotación queda programada para el momento real de salida a producción y
  solo la ejecuta el humano. Ningún agente debe proponer, generar ni aplicar
  rotación de secretos como parte de este roadmap.
- **NO borrar código de verticales no foco.** Se ocultan de lo público
  (nav/landings → "Próximamente" o redirect), el backend y el código quedan.
- **NO exponer `/ide` ni herramientas internas al usuario final.**

## Decisiones tomadas

| Tema           | Decisión                                                                |
| -------------- | ----------------------------------------------------------------------- |
| Pagos          | Solo Mercado Pago (LatAm). Stripe queda como opción futura documentada. |
| Poda           | Ocultar verticales no foco de nav/landings públicas; código intacto.    |
| Infra          | Decidir en fase de deployment (VPS único PM2 vs Docker Compose).        |
| Foco comercial | FactCheck API B2B + Carbon Reporting API (ESRS Scope 1-3).              |

## Estado verificado en disco (2026-11-23/24)

- CI existe: 26 workflows en `.github/workflows/`, pero `rust-ci.yml` solo
  cubre `rust-sidecar/**` + `rust-sidecar-core/crates/swarm-harness`. Faltan
  los otros crates y pyright para `device-agent/` (Python). Hay ~5 workflows
  de CI redundantes.
- Secretos NO están commiteados (`.env*` gitignoreados). Riesgo residual:
  historial git — verificar con `git log -p -S`, sin rotar nada.
- Landing `/factcheck` existe: `landing-next/src/app/factcheck/`.
- Backend foco existe: `server/routes/factcheck{Keys,Billing,Bot}.ts`,
  `carbon{,Org,-log}.ts`, `marketplace_carbon.ts`.
- Sidecars LIVE verificados: :8080 byebut-sidecar, :8084 autonomous,
  :8087 prediction, :8090 game-dev, :8091 core (:8083 media OFFLINE).
- Sidecars ya tienen auth parcial: `:8087` y `:8084` exigen `x-sidecar-key`
  (`SIDECAR_API_KEY`); Express lo envía vía `server/routes/*`.

## Fases (orden de impacto)

### FASE 0 — Seguridad estructural (sin rotación)

1. `git log --all -p -S 'APP_USR-' -S 'SERVICE_ROLE' -S 'DATABASE_URL'` —
   verificar que no haya secretos en historial. Reportar hallazgos; NO actuar
   sobre ellos (veto de rotación).
2. Auth uniforme en sidecars: extender el patrón `x-sidecar-key` (ya existe en
   :8087/:8084) a los crates que no lo tienen (:8080, :8090, :8091). Express
   ya envía `SIDECAR_API_KEY` en headers — unificar middleware Axum compartido
   en `rust-shared-modules`. OJO: plugins Godot/Unity consumen :8090 directo —
   documentar excepción dev o darles el header.
3. Bypass dev: `server/routes/video.ts` (~línea 358) y
   `server/routes/image-generation.ts` (~línea 357) tienen bypass cuando
   `NODE_ENV !== 'production'` — verificar que no sea forzable en prod.
4. Claims legales: grep de GDPR/HIPAA/COPPA/compliance en páginas públicas que
   queden visibles tras la Fase 3.

### FASE 1 — Tablas fantasma

1. Verificar contra Supabase real si las ~47 tablas `.from('...')` sin
   migración existen (pueden haberse creado por consola). Script de diff:
   referencias en `server/` vs `supabase/migrations/` vs
   `information_schema.tables`.
2. Migración `supabase/migrations/<ts>_ghost_tables.sql` con las faltantes +
   RLS acorde, o refactor de call-sites que nunca debieron existir
   (`accounts`, `invoices`, `staking_positions`, `webauthn_passkeys`,
   `esg_certificates`, `verifiable_credentials`, `organizations` en crons).
3. Regenerar tipos Supabase si aplica.

### FASE 2 — CI/CD canónico

1. Consolidar `.github/workflows/`: dejar UN pipeline canónico
   (`ci.yml` + `rust-ci.yml` + `e2e.yml` como jobs separados), archivar el
   resto en `.github/workflows/_attic/` o borrar los que no corren.
2. `rust-ci.yml`: matriz de TODOS los crates — `rust-sidecar`,
   `rust-sidecar-core`, `rust-autonomous-sidecar`, `rust-prediction-sidecar`,
   `rust-game-dev-sidecar`, `rust-media-sidecar` (check + clippy + fmt + test).
3. Nuevo job **pyright** para `device-agent/` (+ pytest si hay tests).
4. Verificar pipeline verde en PR de prueba.

### FASE 3 — Poda pública (foco FactCheck + Carbon)

1. Inventario de rutas públicas/dashboard y clasificación:
   - FOCO: `/factcheck`, `/pricing`, `/checkout`, `/developers`, docs API,
     carbon/ESGS reporting.
   - SECUNDARIO (código real, despriorizar nav): family, school, enterprise,
     video-studio.
   - OCULTO ("Próximamente" o redirect): casino, healthcare, government,
     retail, nft, marketplace, wallet/web3, predictions, games + dashboards
     sin backend (`/dashboard/{casino,healthcare,retail,nft,marketplace,
government}`).
2. Implementar "Próximamente": reemplazar `page.tsx` de rutas OCULTAS por
   componente `ComingSoon` (sin borrar el resto de archivos) o redirect 301 a
   `/factcheck`. Actualizar `CrossSectorNavigation.tsx`, nav, footer,
   `manifest.ts`, sitemap, `llms-full.txt`.
3. Grep de links internos rotos tras los redirects.

### FASE 4 — Producto B2B facturable

1. FactCheck API: cerrar flujo signup → API key (`factcheckKeys.ts`) →
   billing MP (`factcheckBilling.ts`) → quota por plan. Planes en
   `packages/pricing` (SSOT): validar/ajustar Pro $49/mes, Business $299/mes
   y packs de créditos.
2. Carbon API B2B: CSV upload → reporte ESRS E1 Scope 1/2/3
   (`carbonOrg.ts`, `carbon-log.ts`) expuesto con API key + rate limit Redis.
3. Pulir `/factcheck` (CTA → docs → checkout MP sandbox) y crear/ajustar
   landing `/carbon` si falta. Verificar `docs/FACTCHECK_API.md` y
   `docs/CARBON_DOMAIN.md` contra endpoints reales.
4. Checklist de credenciales MP productivas para el humano (webhooks
   `/api/v1/webhooks`, vars en `.env.example`) — SIN rotar nada.

**Estado F4 (2026-11-24, verificado en disco):** FactCheck billing E2E ya
existía (checkout MP + webhook firmado/idempotente + keys + créditos).
Carbon API B2B ya existía (`/api/public/v1/carbon/report` con api-keys `bb_*`
y metering/cuota). Se agregó: landing pública `/carbon` (SSOT
`DATA_PRICING.apiAccess`), `GET /api/v1/factcheck-keys/reveal` (owner-only,
keys crudas post-pago — antes el pagador no podía recuperar su key) y
sección "Tus API keys" en `/factcheck`. Typecheck server+landing: 0 errores.
MigrationValidatorAgent: ghost-tables migration `valid:true`.
WiringAudit: solo 2 endpoints faltantes preexistentes (no relacionados).

**Checklist MP producción (para el humano, NO rotar nada):**

- `MERCADOPAGO_ACCESS_TOKEN` y `MERCADOPAGO_PUBLIC_KEY` = credenciales
  **productivas** (no test `TEST-`) en el entorno de deploy.
- `MERCADOPAGO_WEBHOOK_SECRET` configurado y webhook registrado en el panel
  de MP apuntando a `https://<dominio>/api/v1/payments/webhook`
  (también responde en `/api/payments/webhook`).
- `BYEBUT_PUBLIC_URL=https://<dominio>` en server/.env del deploy
  (hoy falta en local — los checkouts caen al default byebut.com).
- `FORCE_SIMULATION_MODE` debe estar ausente/off en producción
  (el código ya lanza error si está on + NODE_ENV=production).
- `FACTCHECK_SELF_SERVE_PAID` dejar **off**: los planes pagos se provisionan
  por webhook post-pago; `on` permitiría emitir keys pro/business sin pagar.
- Post-deploy: hacer una compra de prueba real y verificar en
  `factcheck_key_owners` (Supabase) que la key quedó `active` y que
  `/api/v1/factcheck-keys/reveal` la devuelve al usuario.

### FASE 5 — Bot WhatsApp/Telegram

1. `server/routes/factcheckBot.ts`: verificar conectores Twilio/Telegram,
   completar flujo 5 mensajes gratis/día → paywall premium MP. Webhooks los
   configura el humano.

### FASE 6 — Infra y observabilidad

1. `docker-compose.prod.yml` + Dockerfiles de los sidecars LIVE (decisión VPS
   vs compose pendiente del humano — dejar ambas opciones documentadas).
2. Health aggregation: extender `server/routes/health.ts` (`/ready`,
   `/health`) a status público mínimo.
3. Observabilidad mínima: request-id + logs estructurados + métricas de uso
   por API key (necesario para billing por consumo).
4. Purgar basura de raíz: `_attic/`, `ltx_frames/`, `backups/`, `reports/`,
   `result_*.json`, `task_*.json`, `test_blockchain_*.db`, dirs de 1 archivo
   (`aeo/`, `crear/`, `analizar/`, `endpoint/`, `contenido/`). **Mover a
   `_graveyard/` — NO borrar sin OK del humano.**

### FASE 7 — Legal mínimo

1. ToS + Privacy Policy + DPA template para clientes B2B API (template +
   marca [REVISAR-LEGAL]). Grep final de claims no verificables en páginas
   públicas restantes (blockchain "L1 real", telemetría).

### FASE 8 — Métricas de producto

1. Funnel mínimo: signup → API key → primer request factcheck → pago.
   Eventos en Redis Streams (`byebut:agent_events`) o analytics liviano.
2. Conectar `/dashboard/marketing` a datos reales de funnel.

### FASE 9 — IP y conocimiento

1. Documento de patente provisional: pipeline FactCheck multi-país +
   Capability Gate (`repair_policy::gate` en rust-autonomous-sidecar).
2. Actualizar `docs/STATE.md` + `AGENTS.md` con el foco comercial nuevo.
3. `byebut-knowledge-distill`: destilar decisiones a la battery canónica.

## Verificación por fase

- `cd server && npx tsc --noEmit` y `cd landing-next && npx tsc --noEmit` — 0 errores.
- `cargo check/clippy/fmt/test` en los 6 crates (local + CI verde).
- `pyright` limpio en `device-agent/`.
- `scripts/factcheck-e2e.mjs` (40 checks) verde.
- Manual: rutas ocultas → "Próximamente"/redirect; `/factcheck` checkout MP
  sandbox OK; `nervio status` sin reject de ownership en las celdas usadas.

## Notas para el enjambre

- Usar Nervio (`.nervio/graph.json` + CLI `target/debug/nervio.exe`) para
  declarar tasks, ownership y verify-gate. Células válidas en
  `.nervio/nervio.toml`.
- Respetar ownership de paths: `web` → `landing-next/ server/ client/`,
  `docs` → `docs/ AGENTS.md`, `rust-*` → sus crates, `scripts` → `scripts/`.
- El humano decide el orden final; las fases son secuenciales por impacto
  pero Fases 2 y 3 pueden paralelizarse (paths disjuntos).
