# Auditoría de la Matriz de Conexiones — 2026-11-16

> **Objeto auditado**: `docs/MATRIZ_CONEXIONES_END2END_2026-11-16.md` (47 filas, 28✅/14⚠️/20❌) y `reports/WIRING_AUDIT_2026-11-16.md` (generado por el agente del prompt maestro).
> **Método**: spot-check de ~12 afirmaciones contra disco (código, .env, docker-compose, Cargo.toml, next.config.mjs).
> **Veredicto general**: la matriz es mayormente precisa en wiring env/puerto, pero tiene **1 estado desactualizado, 1 contradicción interna, 1 duplicado, y omite el hallazgo más importante del wiring audit** (proxies rotos a nivel de ruta).

---

## 1. Errores y estados incorrectos en la matriz

| # | Fila | Estado en matriz | Veredicto | Evidencia |
|---|------|------------------|-----------|-----------|
| 1 | C8/G1 — docker-compose `RUST_SIDECAR_CORE_PORT` | ❌ bug (debería ser 8091) | **✅ YA CORREGIDO** | `docker-compose.yml:83-85` ahora dice `RUST_SIDECAR_CORE_PORT: 8091` con comentario "Fix 2026-11-16: era 8080 (bug)". La matriz quedó desactualizada — el otro agente lo arregló después de escribirla (archivo sigue sin commitear). |
| 2 | A10 — `/api/v1/media/*` cae en catch-all → bridge :8080 | ❌ DESIGN | **⚠️ CONTRADICE A9** | Verificado `server/routes/neural_media.ts:28-29`: crea `RustSidecarBridge(RUST_MEDIA_SIDECAR_URL || 'http://localhost:8083')` — **instancia propia apuntando a :8083**, no al bridge global :8080. A9 (✅ "proxy correcto") es la correcta; A10 describe un problema que no existe. El catch-all → Express → neural_media → :8083 funciona. |
| 3 | G2 y G3 | ❌ duplicados | **⚠️ DUPLICADO** | Ambos describen el mismo problema WS (clientes fragmentados). Deberían ser una sola fila. |
| 4 | B9 — `RUST_BIOLOGICAL_SIDECAR_URL=:8082` | ❌ HUÉRFANA | ✅ CONFIRMADO | `.env:184` existe; colisiona con WS :8082. Correcto. |
| 5 | B10 — `RUST_ENERGY_SIDECAR_URL=:8083` | ❌ HUÉRFANA | ✅ CONFIRMADO | `.env:187`; colisiona con media :8083. Correcto. |
| 6 | B11 — `RUST_BLOCKCHAIN_SIDECAR_URL=:8086` | ⚠️ | ✅ CONFIRMADO | `.env:196`; blockchain vive en monolito :8080. Correcto. |
| 7 | B12 — `RUST_KNOWLEDGE_SIDECAR_URL=:8087` | ❌ HUÉRFANA | ✅ CONFIRMADO | `.env:201`; colisiona con prediction :8087. Correcto. |
| 8 | D7 — rust-device-agent fuera de workspace | ❌ NO CABLEADO | ✅ CONFIRMADO | No está en `members` de `Cargo.toml` raíz ni en `start-all-sidecars.ps1`. Tiene `main.rs` + `[[bin]] byebut-device-agent` → compilable standalone. |
| 9 | D8/G7 — intelligent-cache y patent-forge en workspace sin deploy | ❌ | ✅ CONFIRMADO | Ambos en `members` (`Cargo.toml:4,14`), ninguno en `start-all-sidecars.ps1`. |
| 10 | A4/G2 — WS fragmentado | ❌ | ✅ CONFIRMADO | Verificado: `page.tsx:94` → `ws://localhost:8080`, `useSwarmAIReal.ts:53` → `:8080`, `useRealTimeUpdates.ts:48` → `ws://localhost:3002`, `video-streaming-client` → `:8080`; solo `useChildDevices.ts:149` y `useWebSocket.example.tsx` → `:8082` (donde vive `websocketServer.ts:46`). 4 de 6 clientes rotos. |
| 11 | A1/A2/A3 — rewrites Next.js | ✅ | ✅ CONFIRMADO | `next.config.mjs:169-259`: rewrites específicas (carbon/esg/drp/subagents → :3002; co2/blind-relay/zkp/auth/analyze/apps → :8080) antes del catch-all `/api/v1/:path*` → :3002. Orden correcto, Next.js aplica en secuencia. |
| 12 | F7 — Groq key real | ✅ | ✅ CONFIRMADO | `.env:453` tiene `gsk_...` real (no placeholder). |
| 13 | F8 — PostHog deshabilitado | ⚠️ | ✅ CONFIRMADO | `.env:324` `NEXT_PUBLIC_POSTHOG_KEY=` vacío. |
| 14 | F10/F11 — IPFS/Pinata y Solana sin credenciales | ❌ | ✅ CONFIRMADO | Ni PINATA_* ni SOLANA_TREASURY_* están en `.env` (sí referenciados en código server/). `PAYMENT_SOLANA_ENABLED=true` (`.env:425`) con feature flag prendida pero sin credenciales → **posible bug**: flag ON sin backend configurado. |

## 2 Omisiones de la matriz (conexiones del prompt no cubiertas o cubiertas mal)

| # | Omisión | Detalle |
|---|---------|---------|
| O1 | **`reports/WIRING_AUDIT_2026-11-16.md` no está reflejado en la matriz** | El audit encontró **4 secciones de PROXY ROTO** (Express proxea paths que no existen en Rust): :8080 (3 paths: `/api/v1/ecosystem/fusion/result/{id}`, `/fusion/impact/{userId}`, `/api/v1/esg-onchain`), :8084 (~14 paths), :8087 (6 paths), y una 4ta sección. La matriz solo cubre wiring a nivel env/puerto, **no a nivel ruta**. Es el hallazgo más accionable del audit y no aparece en la tabla. **Caveat**: varios paths "rotos" son rutas parametrizadas (`/tasks/${taskId}`) — el audit compara strings literales y puede tener falsos positivos; hay que verificar contra las rutas Rust reales antes de actuar. |
| O2 | **1885 rutas Express sin caller frontend** | El audit las lista como "sin caller" pero la matriz no comenta si es esperable (APIs B2B/admin/internas) o deuda. Falta triaje. |
| O3 | **262 env vars referenciadas sin definir + 231 solo con default** | Dato grande del audit ausente de la matriz. La matriz cubre ~30 vars; el universo real es mucho mayor. |
| O4 | **7311 items Rust públicos huérfanos** (no vistos en main/lib) | Posible código muerto masivo o módulos sin exportar. No mencionado. |
| O5 | **`GO_BACKEND_PORT=8081`** | `server/index.ts:58` declara un "Go backend" en :8081. No hay archivos `.go` en el repo (verificado) y la constante parece sin uso. Referencia vestigial no documentada en ninguna de las dos matrices. |
| O6 | **Rutas Rust "nunca proxied" por sidecar** | El audit lista top-15 por sidecar (ej: en :8087, `/api/v1/factcheck*`, `/api/v1/battery/*` son inalcanzables vía Express — aunque factcheck/battery se consumen directo por URL, no por proxy). La matriz no distingue "inalcanzable por diseño" de "inalcanzable por bug". |
| O7 | **Puerto :8082 WS vs `RUST_BIOLOGICAL_SIDECAR_URL`** | La colisión está detectada (B9) pero no se señaló que **cambiar el WS de puerto o la env var es una decisión de arquitectura pendiente**, no solo limpieza de .env. |
| O8 | **`BYEBUT_OLLAMA_URL` vs `OLLAMA_URL`** | La matriz cita `BYEBUT_OLLAMA_URL` en shared-modules pero el server usa `OLLAMA_URL`/`BYEBUT_OLLAMA_URL` indistintamente — convendría unificar nombre (posible duplicación de config). |

## 3. Lo que la matriz hace bien

- Mapa de puertos correcto (:8080 monolito / :8091 core — respeta la colisión resuelta).
- Env vars huérfanas con colisiones de puerto: diagnóstico correcto en los 4 casos.
- SIDECAR_API_KEY / JWT_SECRET compartidos vía .env raíz: correcto.
- Env-gating de externos (MP, Brave egress off, PostHog vacío, Groq real): correcto.
- Estado del stack levantable y scripts de arranque: correcto.

## 4. Recomendaciones para el plan de cierre del otro agente

1. **Corregir C8/G1 a ✅** (ya fixeado en working tree) y commitear docker-compose.yml pronto — está mezclado con otros cambios sin commitear.
2. **Fusionar A10 en A9** (era falso positivo) y deduplicar G2/G3.
3. **Agregar sección de PROXY ROTO** al plan de cierre, pero **verificando cada path contra las rutas Rust reales** (muchos son parametrizados) antes de "arreglar" proxies que funcionan.
4. **Triaje de las 1885 rutas Express sin caller**: clasificar en (a) APIs internas/B2B legítimas, (b) dead code a archivar, (c) faltan callers frontend.
5. **Decidir `PAYMENT_SOLANA_ENABLED=true` sin credenciales**: apagar el flag o implementar el bridge — hoy es una promesa rota.
6. **Decidir los 3 sidecars huérfanos** (device-agent, intelligent-cache, patent-forge): tienen binarios reales; o se agregan a `start-all-sidecars.ps1` con health check, o se documentan como no-deployados.
7. **WS :8082**: unificar los 6 clientes a una sola URL canónica (`NEXT_PUBLIC_WS_URL`) — hoy hay 3 defaults distintos (:8080, :8082, :3002).
8. **Env vars huérfanas**: no solo documentarlas — decidir si `service_bridge.rs` debe seguir leyéndolas (apuntan a puertos de otros sidecars vivos) o limpiarlas de `.env` y del código.

---

*Auditoría realizada por Devin — spot-check manual de 14 afirmaciones + análisis de omisiones. Generado 2026-11-16.*
