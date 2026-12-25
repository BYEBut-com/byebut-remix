> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Innovaciones propuestas — 2026-11-30

## Criterio

Viabilidad medida contra código/live actual: endpoints montados, sidecars
observados por `npm run session:check`, batería RAG existente y herramientas ya
presentes. Las propuestas no cambian contratos públicos.

## 1. Self-healing controlado de sidecars

- Problema: el runtime puede caer y el operador revisa PM2 manualmente.
- Evidencia viva: 9/9 sidecars saludables en el preflight actual; existen
  `ServiceGuardian`, `UptimeSentry`, PM2 y `rustBridge` con circuit breaker.
- MVP: health sweep con backoff 10/30/60s, `pm2 restart` solo para sidecars
  allowlisted, dead-letter de 3 fallos y una telemetría `self_heal_attempted`.
- Full: leases distribuidos, replanificación por capacidad, canary de proceso y
  roll-back automático.
- Esfuerzo: MVP 1-2 días; full 1 semana.
- Riesgo: medio; requiere feature flag y límite de reinicios.

## 2. Gate común verify→learn→distill

- Problema: varias rutas producen knowledge sin exigir ground truth ni provenance.
- Evidencia: existe `distill.mjs`, `/api/v1/predictions/distill/score`,
  `BatteryRecorder`, canonical RAG y hook `learningBatterySync`.
- MVP: wrapper único que exige `{domain, query, summary, files, verification,
confidence}` y rechaza records sin verificación disco/runtime.
- Full: cola persistida, aprobación humana configurable, promoción
  staging→canonical y métricas de utilidad post-retrieval.
- Esfuerzo: MVP 2-3 días; full 1-2 semanas.
- Riesgo: bajo a medio; no cambia endpoints existentes.

## 3. Caché incremental de canonical RAG

- Problema: rebuilds/parsers costosos pueden demorar arranque y degradar el
  distill loop.
- Evidencia: `rust-shared-modules/src/llm/canonical_rag.rs` ya mantiene FTS,
  memory y mtime para distill scoring; `canonical_fts` tiene rebuild incremental.
- MVP: indexación por mtime/size/dedup_key y warm-start medido con latencia.
- Full: background watcher, shard por dominio, invalidación content-addressed y
  cold/warm benchmark por repo.
- Esfuerzo: MVP 3-5 días; full 2 semanas.
- Riesgo: medio; necesita parity tests entre memory y FTS.

## 4. Lazy manifest único del IDE

- Problema: `IDEDashboard.tsx` mantiene muchos imports dinámicos y el wiring se
  valida manualmente.
- Evidencia: el dashboard ya usa dynamic imports y switches por panel; existen
  166 componentes IDE y varios paneles todavía sólo montados por stories.
- MVP: manifest tipado `{id, featureFlag, component, surface, testId}` para
  generar sidebar y dynamic import.
- Full: code splitting por grupo, analytics de uso, predicción de panel
  relevante y eliminación automática de story-only sin dueño.
- Esfuerzo: MVP 2-3 días; full 1 semana.
- Riesgo: bajo; `SidebarMode` y tests existentes permiten una migración acotada.

## 5. Serialización Cargo como servicio reutilizable

- Problema: builds Rust compiten por target/locks; el repo ya exige serialización
  manual en Windows.
- Evidencia: existe `$env:USERPROFILE\.cargo\bin\cargo-serial.ps1` y 510 tests
  compartidos/229 prediction/153 core pasan separadamente.
- MVP: wrapper Node o Rust para `status`, `build`, `test` con lock por máquina,
  cola FIFO y log de duración.
- Full: scheduler por workspace, cache de artefactos, detección de build stale,
  y snapshots de performance por crate.
- Esfuerzo: MVP 1 día; full 3-5 días.
- Riesgo: bajo; no cambia artefactos ni productos.
