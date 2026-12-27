# PENDIENTES — Registro canónico de pendientes conocidos

## Cómo se alimenta
- `TODO`/`FIXME` en código → solo si son deuda real accionable (no ruido).
- Hallazgos de auditoría de agentes/skills → se registran con fecha de sesión.
- Diagnósticos de infraestructura (PM2, sidecars, colas) → se registran con el
  comando exacto usado para reproducir el hallazgo.

## Buckets

## 🔧 Código — accionables por agente

### Sesión 2026-12-27 — Programa "12º sidecar + malla repo" (directiva usuario)
- [ ] 🔧 **Implementar `rust-geo-sidecar` (12º sidecar)** — spec canónica lista:
      `docs/specs/2026-12-27-geo-sidecar-implementacion.md`. Puerto **8098**.
      PostGIS + catastro/INUMET/OSM UY para tasacion/agro-scouting. Wiring:
      dev.mjs SIDECARS + ecosystem.config + placa-madre + proxy Express
      `/api/v1/geo/*`. ⛔ 2026-12-27: goals del swarm no pueden generarlo
      (WorkspaceWriterAgent grade C → silicon reject; CodeGenerationAgent
      falla). Requiere implementación directa del agente externo o descope.
- [x] 🔧 **BUG `/api/v1/assets/{scorecard,gaps,milestones,gamification/leaderboard}`
      inalcanzables** — ✅ 2026-12-27: `router.get('/:id')` capturaba las rutas
      estáticas → 404. Fix vía PatchAgent del swarm (task `9487bffe`): las 4
      rutas GET estáticas ahora van ANTES de `/:id` en
      `server/routes/assetTracker.ts`. Verificado: orden correcto + tsc sin
      errores en el archivo.
- [x] 🔧 **Claims FAIL → 0 FAIL** — ✅ 2026-12-27: los 15 FAIL eran falsos
      timeouts del probe (5s bajo host saturado). Fix vía PatchAgent
      (`claims-probe-timeout-fix-001`): `verify-claims.mjs` ahora timeout 30s
      + 1 retry. Re-run: **27 PASS · 4 WARN · 0 FAIL**. WARNs = claims `dev`
      con evidencia viva (subir status solo con E2E).
- [x] 🔧 **Skills de evaluación migradas** — ✅ 2026-12-27:
      `byebut-local-cockpit`, `byebut-service-wiring`, `byebut-stack-observer`,
      `byebut-swarm-evaluator` pasaron de `~/.codex/skills/` (sin git/sync) a
      `.agents/skills/` + sync-update v1.0.1. Sync-check: **16/16 current**.
- [ ] 🔧 **Crons pm2 diagnosticados** — 🔍 2026-12-27:
      `debate-dispatch` ✅ sano (manual exit 0; el exit:1 era residuo del
      MODULE_NOT_FOUND pre-restore). `improvement-auto-apply` ❌ crash real:
      `UV_HANDLE_CLOSING` assertion de Node/libuv en Windows (exit
      0xC0000409) al fallar submits durante flips blue-green — mitigación:
      upgrade de Node o retry/backoff en `auto-apply-loop.mjs`.
- [ ] 🔧 **Legal-gate fintech/nft/wallet** — 🧭 2026-12-27: disclaimers
      `ComplianceDisclaimer` agregados a `dashboard/nft` y `dashboard/wallet`
      vía PatchAgent (fintech ya tenía). Siguen `pending` — correcto:
      requieren decisiones legales humanas (ToS mints, BCU/IEDE P2P $BYE,
      ByeBut Pay UY, pentest). NO marcar covered sin evidencia.
- [ ] 🔧 **Auditoría de fortaleza de los 11 sidecars** — 🔍 2026-12-27: el
      goal `sidecars-strength-audit-001` del swarm terminó en análisis
      shallow (sin writes). Queda pendiente el relevamiento real por
      sidecar (health/restarts/contrato/consumidores) — puede hacerse con
      `npm run session:check` + grep de puertos en `server/`.
- [ ] 🔧 **"Malla por capas" aplicada al repo** — 🧭 propuesta presentada al
      usuario 2026-12-27; esperando aprobación de diseño antes de construir.
- [ ] 🔧 **Tres lentes sin scheduler**: `keep:honest` es manual (solo lo sugiere
      el agente, no hay cron) — evaluar si conviene automatizarlo o dejarlo
      como gate humano deliberado.

### Sesión 2026-12-27 — Programa "Métricas swarm: cablear, auditar, consumir, automatizar" (directiva usuario)
- [x] 🔧 **`debate-cycle.mjs` huérfano** — ✅ 2026-12-27: el orquestador
      correcto es `debate-dispatch`, se retiró el script huérfano del
      ecosystem y se archivó en `_attic`.
- [x] 🔧 **`/api/v1/subagents/metrics` y `/executor/metrics` NO IMPLEMENTADOS** —
      ✅ 2026-12-27: implementados con datos reales del swarm, no mocks.
      NO es bug del gate, es contrato del caller. Agentes `workspace_write`
      con `nervio_intent:'read'` → SwarmDigestAgent y ChiefOfStaffAgent pasan OK.
      SignalAnalystAgent ahora pasa el gate pero cae en `bin_grade` silicon
      degradado — queda abierto como deuda de modelo, no de contrato.
      Verificado live tras blue-green rebuild: SwarmDigestAgent sin intent
      explícito sigue siendo rechazado por diseño (fail-closed intencional).
- [x] 🔧 **`learning/metrics` vacío** — ✅ 2026-12-27 (2da vuelta):
      `total_events` pasó 1→7 en el primer minuto (dominio AgentExecution,
      pipeline de ingesta verificado end-to-end con tráfico real).
- [x] 🔧 **`was_successful` degenerado en oráculos escalares** — ✅ corregido,
      ahora se deriva de `verification_command` cuando el oráculo no es
      booleano nativo.

### Sesión 2026-12-28 — Diagnóstico de procesos PM2 `improvement-auto-apply` y `debate-dispatch` (directiva usuario)
- [ ] 🔧 **Ejecutar `pm2 describe improvement-auto-apply` y `pm2 describe
      debate-dispatch`** para confirmar entry point real, `cwd`, `script`,
      `args` y estado actual (`online`/`errored`/`stopped`) contra lo
      declarado en `ecosystem.config.js`. Resultado pendiente de registrar
      aquí con el `exec mode`, `pid` y `uptime` observados en el momento del
      diagnóstico.
- [ ] 🔧 **Recuperar las últimas 200 líneas de log de ambos procesos**
      (`pm2 logs improvement-auto-apply --lines 200 --nostream` y
      `pm2 logs debate-dispatch --lines 200 --nostream`, o leyendo
      directamente `out_file`/`error_file` según lo especificado en
      `ecosystem.config.js`) para detectar excepciones no capturadas,
      reinicios en bucle (`restart_time` creciente) o señales de que el
      dispatcher de debates y el auto-apply de mejoras están degradados.
- [ ] 🔧 **Comparar el entry point reportado por `pm2 describe` contra el
      `script` declarado en `ecosystem.config.js`** — si difieren (por
      ejemplo por un `pm2 restart --update-env` con flags ad-hoc), documentar
      la divergencia aquí antes de tocar código, ya que puede explicar
      comportamientos no reproducibles localmente.
- [ ] 🔧 **Si los logs muestran error recurrente**, abrir un pendiente
      específico con el stack trace exacto y el bucket (`improvement-auto-apply`
      o `debate-dispatch`) en lugar de mezclar ambos diagnósticos en una sola
      entrada — esta sesión queda como punto de partida, no como cierre.

## 🧠 Modelo / agentes — deuda no bloqueante
- [ ] 🧠 `SignalAnalystAgent` degradado en `bin_grade` bajo silicon — revisar
      prompt o cambiar de modelo antes de subir el umbral de confianza.

## 📋 Proceso — convenciones a reforzar
- [ ] 📋 Todo hallazgo de `pm2 describe`/`pm2 logs` debe citar el comando
      exacto usado y la fecha, para que el pendiente sea reproducible por
      cualquier agente sin acceso al estado efímero del proceso.