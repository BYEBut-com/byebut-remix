# P0 LAUNCH FIXES — ByeBut Remix

**Fecha**: 2026-11-09 · **Baseline**: `reports/MASTER_AUDIT_2026-11-08.md`
**Resultado**: `next build` ✅ (205 páginas), `tsc --noEmit` landing-next ✅ 0 errores, `cargo check --workspace` ✅, WS auth smoke ✅.

## Estado del stack autónomo (levantado para esta sesión)

| Servicio                | Puerto             | Estado                                      |
| ----------------------- | ------------------ | ------------------------------------------- |
| rust-autonomous-sidecar | 8084               | ✅ 12 agentes, dataset 286 ejemplos         |
| rust-prediction-sidecar | 8087               | ✅                                          |
| rust-dev-core-gateway   | 4040               | ✅                                          |
| rust-sidecar-core       | 8080               | ✅ (Postgres degraded, esperado sin docker) |
| Express `server/`       | **3004** (no 3002) | ✅ degraded sin Redis/PG local              |
| WebSocket family-chat   | 8082               | ✅ reactivado CON auth JWT                  |
| Ollama byebut-mistral   | 11434              | ✅                                          |

## Commits

1. `46978273` chore(cleanup): ~350MB dead weight + archive satellite apps (202 files, -34K líneas)
2. `095e63aa` fix(launch): P0 blockers — WS auth, generator auth, compose, dead rewrites
3. `2af4c703` fix(landing): unblock next build — tsc 0 errores
4. `d9c7f684` chore: DIANA 43 auto-patches + .next artifacts fuera de git (-6.2M líneas trackeadas)
5. `6cdd7e87` chore: learnings al dataset canónico

## Hallazgos vs auditoría (disco > doc)

- **Split-brain `/api/v1`**: YA estaba fixeado en disco (catch-all → Express). Solo quedaba una rewrite `/api/v1/esg` duplicada → removida.
- **Placeholders shared**: crypto/knowledge/prediction ya habían sido removidos previamente; quedaban `co2` + `intelligence` → eliminados (nadie los importaba; los reales viven en sidecar-core).
- **`publicApi.js` estaba VIVO** (montado en `/public/v1` y `/public`) — restaurado tras borrado inicial. Lección: verificar imports antes de borrar.
- **Auth "comentada" en generator**: era fail-CLOSED (requireAdmin sin req.user → 401), no fail-open. Restaurado `extractJWT+authenticateUser`.
- **Build roto no detectado por auditoría**: 397 `*.stories.tsx` auto-generados rompían `tsc`/next build + barrel `ui/index.ts` incompleto + `Skeleton.tsx`/`skeleton.tsx` duplicado por casing. **Next build ahora pasa completo.**

## Decisiones del usuario aplicadas

- Dead weight: eliminado (Candle, agent/, KIRO_HARNESS/, .next-_, bin/_.exe, generated_apps archives).
- Apps satélite (mobile, byebut_app, byebut-pwa, src-tauri) + go-backend: archivadas en `_attic/` (gitignored, recuperables en disco).
- WebSocket: auth JWT Supabase implementada (handshake `{token}` → `auth_ok`/`auth_error`, timeout 10s, `user_id` forzado desde token verificado) + reactivado en index.ts.

## Aprendizaje continuo

- 2 ejemplos persistidos vía `POST /api/v1/subagents/dataset/examples` (dataset canónico 284→286).
- DIANA `diana-remediate apply`: 43 patches unwrap→expect, 0 fallos, `cargo check --workspace` OK.

## Pendiente P1 (no abordado — requiere decisión/tiempo)

- Consolidar dashboard canónico (`AllDashboard` vs `SimplifiedDashboard` vs `ExecutiveDashboard` vs `UnifiedMonitoringDashboard`) y `(dashboard)` vs `dashboard/`.
- `src/lib/lib/` + `src/hooks/hooks/` tienen imports vivos — mover a rutas canónicas y reescribir imports.
- `cargo test --workspace` completo + suite vitest server/landing.
- Pentest real del surface Express+Rust (GUARDIAN reportó 0 — autoverificación, no confiar).
- Server TS: ~350 errores pre-existentes TS7030/TS2552 (mayoría `noImplicitReturns`, `training-feedback-loops.ts` usa `supabase`/`redis` no importados — archivo probablemente roto en runtime).
- UDLP sigue 0% implementado (claim más riesgoso del repo).
- `byebut-chain-node` sin audit externo.
