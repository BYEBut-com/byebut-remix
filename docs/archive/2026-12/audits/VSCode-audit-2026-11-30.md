> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Auditoría VSCode — 2026-11-30

## Método y alcance

Preflight `npm run session:check`: sano, 13 procesos pm2 online, 9/9 sidecars
healthy, web/API y Postgres/Redis activos.

Se revisaron, en prioridad:

1. `server/routes/subagents.ts`, `server/services/rustBridge.ts`
2. IDE `/ide`, `landing-next/src/components/ide/`
3. `rust-sidecar-core/`, `rust-shared-modules/`
4. `rust-autonomous-sidecar/`, `rust-prediction-sidecar/`
5. migraciones Supabase más recientes y consumidores vivos

No se tocaron `_attic/`, secretos, configuraciones globales ni migraciones aplicadas.

## FIX-AGORA aplicado

### 460e42dc — timer de health check del proxy no debe mantener vivo el proceso

- Archivo: `server/routes/subagents.ts:88`
- Evidencia: `setInterval(updateSidecarHealth, 30000)` podía conservar el event loop
  vivo en tests, workers o servicios embebidos aunque no hubiera trabajo del app.
- Corrección: timer declarado y `healthCheckTimer.unref()`.
- Verificación: proxy Vitest 13/13 pass; ESLint específico pass.

## BACKLOG — requiere decisión o riesgo

### B-01 — typecheck root bloqueado por `mediaForge.ts`

- Evidencia: `server/routes/mediaForge.ts:208-209`, `284-286`, `438-440`.
- Problema: `mime` puede ser `undefined`; `DATA_PRICING.apiAccess` es opcional y
  varios sitios acceden a sus campos como si fueran obligatorios.
- Impacto: el typecheck root falla aunque el frontend y el proxy estén verdes.
- Propuesta: tipar `apiAccess` con defaults reutilizables o hacer obligatorios los
  campos usados; normalizar `mime` en `parseMediaDataUri`; agregar test de los
  tres paths.
- Estado: archivo preexistente no tracked; no se modificó.

### B-02 — referencias mutables a statics en Rust core

- Evidencia: `rust-sidecar-core/src/swarm_integration.rs:214`,
  `rust-sidecar-core/src/swarm_integration.rs:219`.
- Problema: `GLOBAL_HARNESS.as_mut()` y `GLOBAL_SINK.as_mut()` generan la
  advertencia Rust 2024 `static_mut_refs`, con riesgo potencial de aliasing si se
  amplía el uso concurrente.
- Impacto: no falla tests, pero es una deuda de concurrencia real.
- Propuesta: reemplazar por `OnceLock`, `OnceCell` o `Mutex<...>` según ownership
  y preservar API de lectura.
- Estado: archivo ya modificado antes de esta sesión; no se tocó.

### B-03 — mutabilidad innecesaria en launch orchestrator

- Evidencia: `rust-sidecar-core/src/launch_orchestrator.rs:500`.
- Problema: `let mut state = LaunchState` no necesita mutabilidad.
- Impacto: warning `unused_mut`; riesgo bajo.
- Propuesta: quitar `mut` como cleanup separado.
- Estado: archivo ya modificado antes de esta sesión.

### B-04 — política RLS legacy en ledger de billing

- Evidencia: `supabase/migrations/20261007000001_verified_billing_ledger.sql:35-48`
  usa `auth.jwt() ->> 'role'` y la política usa `auth.role()`.
- Problema: `auth.role()` está deprecado según la guía vigente de Supabase;
  además el claim `role` debe tratarse como identidad no suficiente sin revisar
  el modelo actual de app_metadata.
- Impacto: un cambio de RLS puede afectar billing/lectura admin.
- Propuesta: validar el diseño actual con `auth.jwt() -> 'app_metadata'`, migración
  aditiva y tests RLS antes de cambiar la política aplicada.

### B-05 — dashboards/sidecars con wiring real pero superficie sin contratos cerrados

- Evidencia: `reports/WIRING_AUDIT_2026-11-30.md`: 2701 rutas Express sin caller
  frontend y 7731 items Rust sin referencia directa al entrypoint.
- Problema: no todas son bug, pero sin mapa producto/interno/legacy no se puede
  distinguir deuda de API esperada.
- Propuesta: metadata `surface=public|internal|legacy|test` por route, gate CI para
  endpoints públicos y un informe que excluya explícitamente rutas internas.

### B-06 — supply-chain Rust/npm

- Evidencia: auditoría previa `docs/AUDITORIA_MADUREZ_2026-11-30.md` registra
  RUSTSEC de `cookie`, ~63 vulnerabilidades npm (9 high root, 15 high landing).
- Propuesta: bump separado por lockfile, validación de breaking changes y prueba
  pequeña por runtime; no mezclar en este diff.

### B-07 — paneles huérfanos del IDE

- Evidencia: `landing-next/src/components/ide/NeuralMediaStudioPanel/` tiene
  subcomponentes en historias y solo `TimelineTab` está conectado desde
  `landing-next/src/components/video/NeuralStudioSovereign.tsx`.
- También quedan sin imports reales los directorios `FloatingPanel`,
  `ScientificCalculatorWidget` y `AutonomousAgentPanel` mencionados por el
  inventario histórico, si siguen existiendo.
- Propuesta: clasificar como `wired`, `draft`, `story-only` o `delete`;
  integrar el sistema de lazy panels de `IDEDashboard.tsx` antes de ampliar.

### B-08 — datos faltantes para cerrar verify→learn→distill

- Evidencia: el prediction sidecar persiste outcomes, pero varios predictores
  siguen sin integrar la capa de validación y una parte del feedback IDE queda
  best-effort.
- Propuesta: definir un contrato unificado `{observable, outcome, provenance,
verification, confidence}` y hacerlo obligatorio para promot/battery record.

## NO-TOCAR confirmado

- `rust-sidecar/src/_attic/` y `_attic/` legado.
- migraciones de `supabase/migrations/` ya existentes.
- `.env*`, secretos y claves.
- cambios no staged/staged preexistentes del working tree.
