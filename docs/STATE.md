# STATE — Estado actual del sistema

## ✅ Sesión 2026-12-31: Protocolo binario WS — de stub a endpoint vivo (`/ws/device`)

- **Codec endurecido** (`rust-sidecar/src/websocket/binary_protocol.rs`): `encode` ahora devuelve `Result` y valida longitudes en vez de truncar en silencio; bounds duros `MAX_PAYLOAD_LEN` (16 KiB), `MAX_FRAME_LEN`, `MAX_DEVICE_ID_LEN` (128), `MAX_REASON_LEN` (255); decode reescrito con helpers `read_str_field`/`read_int` (UTF-8 estricto, sin underflow); opcode nuevo `ErrorNotice` (0x07) para errores in-band; 12 tests (roundtrip todos los opcodes, magic malo, opcode desconocido, length oversize, id oversized, truncados, checksum).
- **Endpoint nuevo** (`axum_server.rs`): `GET /ws/device` en ws-server (:8085) — mismo handshake auth JSON (`ws_auth_phase` extraído y compartido con `/ws`) + loop binario post-auth. `HeartbeatPing`→`HeartbeatPong` binario (ack_sequence por conexión) + broadcast `DeviceStatusUpdate`/`WidgetDataUpdate`; `ScreenTimeTelemetry`/`LocalRiskAlert`/`EsgMetricPush`→broadcasts; `EnforceAction` recibido de device→`ErrorNotice` code 0x03; frames malformados→`ErrorNotice` code 0x01, cierre tras 8 errores consecutivos.
- **Alcanzable en prod sin cambios Express**: `rustWsProxy` es pipe transparente (binario pasa intacto, Aduana skipea `isBinary`) → `wss://api/rust-ws/ws/device` → `/ws/device`.
- **Verificación**: `cargo test --lib websocket::binary_protocol` 12/12 · `websocket::axum_server` 25/25 · `cargo check --bin ws-server` OK · smoke live :18085 — `/health` 200, `/ws/device` y `/ws` rechazan auth inválida con `auth_error` (GoTrue verifica firma; loop binario requiere JWT real, cubierto por tests unitarios).
- **Pendiente honesto**: downlink binario (push de `EnforceAction`/curfew a devices), binding device_id↔account (hoy cualquier device_id dentro del account autenticado es aceptado), clientes device que hablen el protocolo (rust-device-agent sigue en HTTP heartbeat JSON), persistencia de telemetría (hoy solo broadcast efímero).
- **IP registry**: IP-V4-212 actualizado PARCIAL/STUB → PROD (uplink).
- **Preflight**: exit 1 — `byebut-autonomous-sidecar` caído en pm2, wiring-gate deuda empeoró, landing-next DOWN (host saturado); sidecars asleep por power monitor (normal).

## ✅ Sesión 2026-12-31: Auditoría landing-next (flujos públicos) + refactor auth hydration

- **Fix runtime HTTP 500**: `proxy.ts` no encontraba `NEXT_PUBLIC_SUPABASE_*` — faltaban en `landing-next/.env.local` (Next lee el .env del subdirectorio, no el raíz). Agregadas + pasadas por `ecosystem.config.cjs` (pm2 `byebut-landing`, :3100). `/` vuelve a 200.
- **Paleta editorial v2**: `/pricing` (PlanCard) y `checkout/CheckoutContent.tsx` migrados de la paleta vieja (zinc/orange) a las vars `--le-*` (Papel Alabastro/Bermellón/Lima). Checkout ya no expone "encriptación 256-bit" → "Pago seguro procesado por Mercado Pago".
- **"Crear cuenta" eliminado** de todos los CTAs públicos → "Empezar gratis"/"Ver plan gratuito" (pricing, footer, FinalCTA, tasacion, carbon, demo, blog, DemoGate, docs APIs, bench).
- **Datos internos fuera de UI pública**: "sidecar de medios"→"pipeline de generación", "Sin backend"→"Sin conexión" (tv), links muertos `/developers`→`/apis`/`/carbon` en UnfoldingHeader.
- **Monitoring auth flash**: `admin/internal/monitoring` ahora espera `loading` del store ("Verificando sesión…") en vez de flashear "No autenticado" — el store arranca `isAuthenticated:false` y la hidratación es async.
- **Onboarding post-registro y gates por vertical YA existían** (verificado, no re-implementado): `authentication-form.tsx` redirige a `/onboarding/{userType}` (8 rutas, todas 200) y `dashboard/layout.tsx` gatea `VERTICAL_ROUTE_TYPES`/`ORG_VERTICAL_SEGMENTS`/`INTERNAL_DASHBOARD_SEGMENTS` server-side + fuerza onboarding a cuentas no-family incompletas.
- **Refactor auth (hidratación duplicada)**: `AuthContext.tsx` reescrito como adapter del store Zustand — `useAuth()` lee `user/session/loading/isAuthenticated` del store; `AuthProvider` conserva solo la suscripción `onAuthStateChange` (sync store + cookie `byebut_session`). Eliminados ~150 líneas de estado paralelo y métodos muertos (`signIn/signUp/resetPassword/updatePassword/updateProfile` — nadie los llamaba; las páginas de auth usan `useAuthStore`). `InitAuthProvider` queda hydrator único y pasó a `useLayoutEffect` (loading=true antes del paint).
- **Fix latente**: `auth-store.updateUserProfile` pegaba a `/api/user/profile` que no existía en Next → 404 en prod. Nuevo proxy `src/app/api/user/profile/route.ts` → `${BACKEND_URL}/api/user/profile` (reenvía Authorization + cookie).
- **Deuda registrada**: `docs/PENDIENTES.md` #DEBT-004 — split Express/Next en auth (Express tiene `auditLog` que Next no replica; decidir backend único).
- **Smoke test**: ~140 rutas públicas 200, `/dashboard/*` 307→login, `/onboarding/*` 200, `tsc --noEmit` limpio.

## ✅ Sesión 2026-12-30 (noche): Auditoría claims-ledger — 20 FAIL eran timeouts por concurrencia en :3100

- **Causa raíz**: Los 20 FAIL históricos de `claims-history.jsonl` (`22:03:22Z` y `22:46:39Z`: 10 PASS / 1 WARN / 20 FAIL) correspondían a **categoría (b) probe/timeout**, no a rutas rotas ni features faltantes. `scripts/claims/verify-claims.mjs` disparaba los 31 probes con `Promise.all` sin límite, saturando el dev server Next.js (`:3100`) y causando timeouts simultáneos en las 20 rutas.
- **Clasificación**: (a) bugs reales = 0 · (b) probes/timeout = 20 (todas las rutas `:3100` respondieron 200 o 307 en vivo; Express `:3102` y sidecars `:8080, :8083-:8085, :8087, :8090-:8096` escuchando) · (c) dev/parciales honestos = 4 `WARN` (`vertical.casino`, `feature.beds-energy`, `feature.crypto-wallet-bye`, `feature.tv-fleet`).
- **Fix**: `scripts/claims/verify-claims.mjs` ahora usa pool de concurrencia acotada (`CLAIMS_CONCURRENCY`, default `4`) en lugar de `Promise.all` irrestricto. Tiempo de corrida bajó de **46s → 11s**.
- **After**: `npm run claims:verify` → **27 PASS · 4 WARN · 0 FAIL · 0 SKIP · 0 STALE** (exit 0) · `npm run keep:honest` → **14 ok · 0 drift · 0 error · 0 fixed · 0 blocking** (exit 0).

## ✅ Sesión 2026-12-30 (tarde): Niche Probe LIVE en :8087 — scraping on-demand + forecast verificable

- **Qué es**: `POST /api/v1/niche/assess` fetchea una fuente en vivo (connector curado, URL arbitraria o `niche` libre), extrae una serie numérica `[(ts,value)]` con extractores deterministas (JSON → HTML table → texto) y devuelve un forecast calculado con `rust-math-engine` (least squares + intervalo conformal/empírico + clamps físicos para counts). Si no hay evidencia suficiente responde `insufficient_evidence` honesto — nada se inventa.
- **Archivos**: `rust-prediction-sidecar/src/prediction_modules/niche_probe.rs` (extractores + forecast + catálogo de connectors) y `src/api/niche_oracle.rs` (endpoints + store `pending_niche.json` + scheduler de auto-resolve). `OutcomeStream::NicheProbe` agregado al outcome_bus.
- **Modo learn**: `learn:true` persiste `PendingNiche`; el scheduler (`BYEBUT_NICHE_RESOLVE_INTERVAL_SECS`, default 1800s) re-scrapea la misma fuente al madurar `horizon_days` y despacha el outcome real al learning engine (auto ground truth, sin humano).
- **Endpoints sidecar**: `POST /api/v1/niche/assess`, `GET /api/v1/niche/connectors|pending|status`. Proxy Express en `server/routes/predictions-rust.ts` → `POST /api/v1/predictions/niche/assess` + GETs (detrás de `requireAuth`).
- **Connectors iniciales**: `wiki_pageviews_es` (pageviews diarios Wikipedia ES por artículo) y `fx_frankfurter_series` (FX por par BASE-SYMBOL, default USD-BRL — frankfurter no cubre UYU, verificado).
- **Bugs cazados en smoke live**: (a) objeto raíz contenedor generaba punto espurio (`start_date`+`amount` de frankfurter) que ganaba el dedup por empate de ts → fix: `point_from_object` rechaza objetos con valores anidados; (b) `parse_number("1.500")` → heurística es-UY (3 dígitos post-separador + entero ≥1 = miles); (c) cuadrático sobreajustaba series estacionales → ahora solo se usa si mejora r² >0.05 vs lineal, y counts no-negativos clampean a ≥0; (d) `ecosystem.config.cjs` estaba malformado (bloque sidecar-l1 comentado a medias por edición concurrente) → cerrado el comentario.
- **Auto-resolve VERIFICADO LIVE (2026-12-30 22:14 UYT)**: pending `learn:true` (EUR-USD, horizon ~3min) resuelto por el scheduler en el primer tick — log `[NicheProbe] 51bd4a72… resuelto: pred=1.0675 actual=1.0597 success=true` → `dispatch_outcome` → learning engine. Fix de atribución: `stream_stats` (`/outcomes/streams`) hardcodeaba solo 4 streams → el outcome caía en "unattributed"; ahora usa `OutcomeStream::from_code/from_prefix` (genérico para los 7 streams). Verificado: `niche_probe records:1 success:1.0` en el endpoint de streams.
- **Verificado live**: 10/10 tests niche_probe + 3/3 niche_oracle; `EUR-USD` 64 puntos → forecast 1.0478 IC [1.042,1.053] r²=0.95; `niche:"dolar"` → USD-BRL 5.6718→5.6138 evidence high; `learn:true` persiste pending con `resolve_after`.
- **Doc**: `docs/NICHE_PROBE_API.md` · Env vars en `.env.example` (`BYEBUT_NICHE_*`).

## ✅ Sesión 2026-12-30: Auditoría E2E de verticales + fix IDOR eco-points + leaderboard 500

- **Auditoría completa**: `docs/AUDITORIA_VERTICALS_E2E_2026-12-30.md` — loop E2E de las 47 rutas `/dashboard/*` + `/games/casino` (UI → auth → API → DB → sidecars → pagos), matriz resumen y hallazgos G1-G10. Scans en `.harness/verticals-scan2.json` y `.harness/routes-scan.json`.
- **IDOR eco-points RESUELTO**: `server/routes/ecoPoints.ts` ahora exige membresía activa u ownership en balance/transactions/transfer; ver o gastar puntos de otro miembro exige rol gestor (owner/admin/parent/manager/teacher). Transfer migrado a RPC `eco_points_transfer_atomic` (advisory lock por cuenta + débito/crédito en una tx — cierra race condition y estado parcial). Migración `supabase/migrations/20261230120000_eco_points_transfer_atomic.sql` **aplicada al remoto** (pooler sa-east-1). Verificado: FORBIDDEN no-miembro, NOT_FOUND cross-account, INSUFFICIENT_BALANCE correcto, 401 sin credenciales.
- **Leaderboard 500 RESUELTO**: `server/routes/leaderboard.ts` leía `entry.users.email` pero el embed es `profiles!inner` → typo. Fix + rank por índice + `count:'exact'` + fallback sin email. Verificado live: `/api/v1/leaderboard` y `/coins` → 200 con datos reales.
- **Hallazgos abiertos** (en el doc): G2 settings en memoria (existe tabla `user_preferences` sin usar), G4 `/specifics` huérfano sin UI ni escritura, shadowing de auth por orden de mounts, Solana = stubs 503, legal pending wallet/nft/fintech, claims 20 FAIL (probable residuo de timeouts).
- **Pendiente**: E2E autenticado con sesión real por vertical (necesita usuario de prueba con org — candidatos: cuentas `48cb3de8` owner+3admins, `79062b60` owner-solo).
- **Nota**: `?limit=N` string en leaderboard da 400 por `rules.number` sin coerción — pre-existente, no se tocó (frontend llama sin params).

## ✅ Sesión 2026-12-27 (cierre): Silicon escala A–F + classify fix — VERIFICADO LIVE

- **Escala de grados A→F** (`silicon.rs`): `grade_rank` extendido a 6 niveles;
  `grade_from_counts` subdivide la vieja bolsa "C" (<0.7 éxito) en bandas
  C/D/E/F; `required_grade` y thermal shed ajustados al floor grade; failover
  compara `g_rank`; nuevo contador `bin_stretch_events` en Silicon/NocFile.
  Tests `silicon::` 16/16 verdes. Commit `5d2c4338`.
- **`classify_goal_type` con precedencia de código** (`planning_agent.rs`):
  goals que mencionan "auditoría/audit/reporte" ya no caen a `noncode` si
  piden fix/corregir/implementar — la intención de código gana. Tests
  planning_agent 9/9 verdes. Commit `5d2c4338`.
- **Verificación live (hoy)**: `GET /api/v1/subagents/silicon/status` muestra
  grados D/E reales — WorkspaceWriterAgent **D**, SignalAnalystAgent **D**,
  GitAgent celda `workflow` **E**, CodeAnalysisAgent celda `code` **D** (el
  binning 2D expone que su global A era promedio de otras familias). Probe
  goal "Auditar … y corregir …" → `domain:"code"` con plan
  CodeAnalysisAgent→CodeGenerationAgent (antes → noncode, solo análisis).
- **Loop orchestrator→pipeline**: ya cableado en sesiones previas
  (`goal_pipeline.rs`: writers PatchAgent/WorkspaceWriter, cobertura de
  deliverable, repair loop). Queda `auto_execute` como flag del goal file.
- **Bloqueo honesto vigente**: WorkspaceWriterAgent D < B → el pipeline de
  goals sigue sin poder escribir código por silicon; **PatchAgent (B, 52ok)
  es el writer viable** vía `execute` directo. `rust-geo-sidecar` sigue
  pendiente de implementación directa o rehabilitación del writer.

## 🔧 Sesión 2026-12-27 (noche): Programa "12º sidecar + malla repo" — EN CURSO

- **Directiva usuario**: actualizar/fortalecer los 11 sidecars + agregar el 12º
  ("el más polenta"), cohesión total, todo medido/verificado, y aplicar la lógica
  de "malla por capas sobre imagen" a todo el repo.
- **Estado verificado**: 11 sidecars UP (health OK), 1 crítico caído
  (`canonical-sync` → reiniciado, es cron */15min), landing-next responde 200
  (host saturado 85% CPU / 88% RAM pero funcional), 18 claims FAIL (probable
  residuo de timeouts históricos), legal-gate 3 verticales bloqueadas.
- **12º sidecar decidido**: `rust-geo-sidecar` — PostGIS + datos abiertos UY
  (catastro, INUMET, OSM) para tasacion/agro-scouting. Spec canónica consolidada:
  `docs/specs/2026-12-27-geo-sidecar-implementacion.md` — **puerto 8098**
  (8095=stt_server.py, 8097=telemetry-daemon ocupados; rango 8080-8097 casi
  lleno). Pendiente decisión PostGIS docker local (`postgis/postgis` vs
  fallback GeoJSON).
- **Malla repo**: propuesta de diseño presentada, esperando aprobación.
- **Pendientes registrados**: `docs/PENDIENTES.md` §Sesión 2026-12-27.
- **Estado**: spec lista para ejecución swarm-first; sin código escrito aún.

---

> **Histórico archivado (sin pérdida)**: sesiones anteriores movidas a [`docs/archive/2026-12-state-log.md`](archive/2026-12-state-log.md) (4289 líneas).
