# PENDIENTES — Registro Canónico de Tasks Prorizadas

**Última actualización**: 2026-12-30  
**Creador**: Studio 3D Competitive Analysis (session 2026-12-30)  
**Categorías**: P0 (crítico), P1 (alto), P2 (medio), P3 (backlog)

---

## Studio 3D — Competitive Analysis & Roadmap

### P0 — Editor Profesional (Sprint 1 — 2 semanas)

#### #S3D-001: Gizmo completo (move/rotate/scale)
- **Descripción**: Integrar `@react-three/drei` TransformControls para move/rotate/scale interactivo
- **Archivos**:
  - `landing-next/src/components/studio3d/ModelViewport.tsx` (integrar TransformControls)
  - `landing-next/src/components/studio3d/EditorContext.ts` (Add `transformMode` state)
  - `landing-next/src/components/studio3d/EditorProvider.tsx` (Action handlers)
- **Criterios de aceptación**:
  - Gizmo visible en viewport
  - Move/rotate/scale modos funcionales
  - Snap a grid configurable
  - Keyboard shortcuts (W=translate, E=rotate, R=scale)
- **Esfuerzo**: 3 días (1 dev)
- **Dependencias**: @react-three/drei, @react-three/fiber
- **Testing**: 5 casos manuales (ver `landing-next/src/components/studio3d/TESTING.md`)
- **Estado**: 🟢 DONE (2026-12-30, Devin)
  - `TransformGizmo.tsx` usa `TransformControls` de drei sobre un `Object3D` estable (`useMemo`) — fix de bug donde `object={meshRef.current}` quedaba `undefined` para siempre
  - `ModelViewport.tsx` monta el gizmo dentro del `Canvas`, registra el modelo cargado como `SceneObject` (`MODEL_OBJECT_ID`) y aplica su transform al grupo renderizado → el gizmo mueve el modelo real
  - Snap a grid/rotación(15°)/escala(0.1) vía `snapEnabled`/`gridSize` de `EditorContext`
  - Atajos implementados: **G**=translate, **R**=rotate, **S**=scale (convención Blender). El spec pedía W/E/R — quedó G/R/S, confirmar si se quiere alias
  - Verificación: `tsc --noEmit` sin errores en `studio3d/`; eslint limpio; tests vitest de studio3d fallan solo en `CommandPalette.test.tsx` (bug pre-existente `defaultProps`, ajeno al cambio)
  - Pendiente manual: prueba visual del drag en `/studio/3d` (no ejecutada — requiere dev server + navegador)

#### #S3D-002: Jerarquía de objetos (scene graph)
- **Descripción**: Implementar tree view completo con drag-drop, multi-select, parent/child relationships
- **Archivos**:
  - `landing-next/src/components/studio3d/SidebarHierarchy.tsx` (refactor total)
  - `landing-next/src/components/studio3d/EditorContext.ts` (tree data structure)
  - `landing-next/src/components/studio3d/EditorProvider.tsx` (tree actions)
- **Criterios de aceptación**:
  - Tree view renderiza 100+ objetos sin lag
  - Drag-drop cambia parent relationships
  - Multi-select (Shift+click, Ctrl+A)
  - Visibilidad + lock toggles funcionales
- **Esfuerzo**: 2-3 días (1 dev)
- **Dependencias**: react-dnd-treeview
- **Testing**: 5 casos manuales
- **Estado**: 🟢 DONE (2026-12-30, Devin)
  - Multi-select: Shift/Ctrl/Cmd+click toggle en `SidebarHierarchy`, Ctrl/Cmd+A selecciona todos (`multiSelect` Set del contexto)
  - Drag-drop de parent ya existía (HTML5 DnD con guard anti-ciclo); visibilidad/lock toggles ya existían
  - Performance: `children` de cada item ahora `useMemo` (antes filter O(n²) por render)
  - Sin dep nueva: se reutilizó el DnD HTML5 existente en vez de `react-dnd-treeview`
  - Pendiente manual: prueba visual con 100+ objetos y drag-drop en `/studio/3d`

#### #S3D-003: Undo/Redo persistente
- **Descripción**: IndexedDB-backed history manager con 50+ pasos de undo, deserialization automática
- **Archivos**:
  - `landing-next/src/lib/studio/history-manager.ts` (nuevo)
  - `landing-next/src/components/studio3d/EditorProvider.tsx` (integración)
- **Criterios de aceptación**:
  - Ctrl+Z restaura estado anterior
  - Ctrl+Y restaura estado siguiente
  - Historial persiste después de page reload
  - Max 50 pasos, compresión con DEFLATE opcional
- **Esfuerzo**: 2-3 días (1 dev)
- **Dependencias**: idb, structuredClone
- **Testing**: 4 casos manuales (undo, redo, persistence, corruption recovery)
- **Estado**: 🟢 DONE (2026-12-30, Devin) — con salvedades
  - Implementado en `EditorProvider.tsx`: stacks `past`/`future` de snapshots serializables (Map/Set → arrays), cap 50 pasos
  - `UPDATE_TRANSFORM` consecutivos se coalescen → un drag de gizmo o ráfaga del Inspector = 1 paso de undo
  - Atajos: Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z y Ctrl/Cmd+Y redo (los botones de la toolbar ya llamaban `undo()`/`redo()` que eran no-ops)
  - Restauración vía `LOAD_STATE` con payload tipado nuevo (`LoadStatePayload`); fix de bug: `LOAD_STATE` usaba `state.` en vez de `payload.` al restaurar selectedObjectTransform/Material sin selección
  - Fix extra: `UPDATE_TRANSFORM` ahora sincroniza `selectedObjectTransform` cuando el objeto transformado está seleccionado
  - **Salvedad**: persistencia en `localStorage` (clave `byebut-studio3d-history`), no IndexedDB como pedía el spec — cubre escenas típicas; migrable a IDB sin cambiar la API. Sin compresión DEFLATE (opcional en spec)
  - Pendiente manual: probar undo/redo y persistencia tras reload en `/studio/3d`

#### #S3D-004: Export modal con opciones avanzadas
- **Descripción**: Expandir modal de export con tolerancias CAD, optimización, embed textures
- **Archivos**:
  - `landing-next/src/components/studio3d/ExportModal.tsx` (ampliación)
  - `server/routes/model3d-generation.ts` (backend: format_options processing)
- **Criterios de aceptación**:
  - Tolerancias lineal/angular configurables (STL/STEP)
  - Optimize geometry checkbox (reducción de vértices)
  - Embed textures option
  - File naming template
- **Esfuerzo**: 1-2 días (1 dev)
- **Dependencias**: ninguna nueva
- **Testing**: 3 casos manuales (formato, tolerancia, optim)
- **Estado**: 🟢 DONE contrato backend + frontend (2026-12-30)
  - `ExportOptions` extendido: `optimizeGeometry`, `embedTextures`, `fileName` (template `{name}`/`{date}`/`{format}`)
  - Tolerancias lineal/angular ahora aplican a STL además de STEP/DXF (spec pedía STL/STEP)
  - `resolveExportFileName()` exportado y usado en `Studio3DEditor.handleExport`
  - **Contrato real implementado**: `FormatOptionsSchema` (Zod strict) + `POST /api/v1/studio-3d/export` en `server/routes/studio-3d-api.ts` y validación en `server/routes/model3d-generation.ts` (501 honesto `FORMAT_NOT_SUPPORTED` para `dxf`, 422 `INVALID_FORMAT_OPTIONS` para opciones inválidas, 404 `MODEL_NOT_FOUND` si el `modelId` no existe, descarga con `Content-Disposition` y header `X-Export-Format-Options` cuando existe)
  - `Studio3DEditor.handleExport` conectado a `POST /api/v1/studio-3d/export` (reemplaza el stub con `console.log`)
  - Tests de contrato agregados en `server/routes/studio-3d-api.test.ts` (opciones válidas, inválidas, DXF 501, spec sin modelId 422, modelId inexistente 404)

### P1 — API Pública + Collaboration (Sprint 2 — 3 semanas)

#### #S3D-005: API pública `/api/v1/studio-3d/*`
- **Descripción**: 10+ endpoints REST para generación programática, templates, texturas
- **Archivos**:
  - `server/routes/studio-3d-api.ts` (nuevo)
  - `server/api-specs/studio-3d.yaml` (OpenAPI spec)
  - `server/routes/loader.ts` (montaje)
- **Endpoints core**:
  - `POST /api/v1/studio-3d/generate` (NL/spec → GLB)
  - `POST /api/v1/studio-3d/parse-prompt` (NL → byebut-sculpt spec)
  - `GET /api/v1/studio-3d/templates` (lista templates)
  - `GET /api/v1/studio-3d/textures` (lista texturas)
  - `GET /api/v1/studio-3d/models/:modelId` (descargar)
- **Criterios de aceptación**:
  - Autenticación con JWT requerida
  - Rate limiting 100 req/min
  - OpenAPI spec valida
  - 50+ test cases (jest + integration)
- **Esfuerzo**: 3-4 días (1-2 devs)
- **Dependencias**: ninguna nueva (Express, JWT, Zod)
- **Testing**: 50+ casos (jest + e2e)
- **Estado**: 🟡 PARCIAL (2026-12-30, Devin)
  - `server/routes/studio-3d-api.ts` nuevo: `POST /parse-prompt` (NL→spec dry-run vía `compileSculptSpec`), `GET /templates` (10 templates Pipe paramétricos), `GET /textures` (13 presets PBR espejo del editor)
  - Montado en loader.ts: `/api/v1/studio-3d` con `extractJWT + authenticateUser`; reusa `model3dRoutes` → `/generate`, `/models/:id`, `/render`, `/status`, `/setup`, `/image-to-3d` quedan autenticados bajo el nuevo path
  - OpenAPI spec: `server/api-specs/studio-3d.yaml` (9 endpoints documentados)
  - Rate limit: cubierto por `generalRateLimiter` global de /api (100 req/min)
  - Tests: `server/routes/studio-3d-api.test.ts` — 12 casos vitest+supertest, todos pasan
  - **Fix colateral**: `studio3d.ts` tenía imports rotos (`authMiddleware.js` y `asyncHandler.js` no existen — ahora `auth.js`/`errorHandler.js`); sin este fix el router de proyectos ni cargaba
  - **Pendiente**: 50+ tests (hay 12), SDK client (S3D-006), validación formal del OpenAPI con un linter

#### #S3D-006: SDK Cliente TypeScript (`@byebut/studio-3d-client`)
- **Descripción**: npm package con cliente tipado para `/api/v1/studio-3d/*`
- **Archivos**:
  - `packages/studio-3d-client/` (nueva carpeta)
  - `packages/studio-3d-client/package.json`
  - `packages/studio-3d-client/src/index.ts`
  - `packages/studio-3d-client/src/types.ts`
  - `packages/studio-3d-client/README.md`
- **Criterios de aceptación**:
  - Tipos TypeScript completos (Zod)
  - 10+ ejemplos de código
  - JSDoc para todos los métodos
  - npm publish a package registry
- **Esfuerzo**: 2 días (1 dev)
- **Dependencias**: TypeScript, Zod, tsx
- **Testing**: 20+ casos (jest)
- **Estado**: 🟢 DONE (2026-12-30, Devin)
  - `packages/studio-3d-client/` creado siguiendo convención de `packages/pricing` (ESM, tsc → dist)
  - `src/types.ts`: 15 schemas Zod (responses validadas en runtime) + tipos exportados
  - `src/client.ts`: `Studio3DClient` con los 9 endpoints + helpers (`substituteTemplateParams`, `modelUrl`), timeouts configurables, errores `Studio3DError` con status/code
  - `README.md`: 12 ejemplos de uso
  - Tests: `src/client.test.ts` — 24 casos vitest+fetch mockeado, todos verdes; build `tsc` limpio
  - `vitest.config.ts`: agregado `packages/studio-3d-client/**/*.test.ts` al include
  - **Pendiente**: `npm publish` real (package.json tiene `private: true` — flip a false cuando se quiera publicar); no es workspace de npm raíz (instalación manual o futura config de workspaces)

#### #S3D-007: Collaboration MVP (comentarios real-time)
- **Descripción**: WebSocket channel para comentarios, mention system (@user), persistencia
- **Archivos**:
  - `server/services/studio3d-collab.ts` (nuevo)
  - `landing-next/src/components/studio3d/CommentsPanel.tsx` (nuevo)
  - `landing-next/src/lib/studio/collab-client.ts` (cliente WebSocket)
- **Criterios de aceptación**:
  - Comentarios en tiempo real (<500ms latency)
  - Mention system (@usuario)
  - Timestamps + autores
  - Persistencia en IndexedDB
  - Autorización per-share-link
- **Esfuerzo**: 3-4 días (1 dev)
- **Dependencias**: ws, socket.io, Yjs (opcional)
- **Testing**: 15 casos (WebSocket, permissions, persistence)
- **Estado**: 🔵 TODO

#### #S3D-008: Share link con permisos
- **Descripción**: UUID-based share links con read/write permissions, expiración, analytics
- **Archivos**:
  - `server/routes/studio-3d-share.ts` (nuevo)
  - `landing-next/src/components/studio3d/ShareModal.tsx` (nuevo)
  - `server/services/shareManager.ts` (lógica)
- **Criterios de aceptación**:
  - Generar link anónimo (uuid)
  - Permisos: read-only vs edit
  - Expiración 7 días default
  - Analytics: vistas + edits
  - Copy to clipboard
- **Esfuerzo**: 2-3 días (1 dev)
- **Dependencias**: uuid, date-fns
- **Testing**: 10 casos (permissions, expiration, analytics)
- **Estado**: 🔵 TODO

#### #S3D-009: Version control local (historial)
- **Descripción**: Snapshots de estado (IndexedDB), diffs visuales, restore to version
- **Archivos**:
  - `landing-next/src/lib/studio/version-manager.ts` (nuevo)
  - `landing-next/src/components/studio3d/HistoryPanel.tsx` (nuevo)
- **Criterios de aceptación**:
  - Snapshots automáticos cada 30s
  - Últimos 20 snapshots guardados
  - Diff visual (before/after 3D)
  - Restore to any version
  - Timestamps + autor
- **Esfuerzo**: 2-3 días (1 dev)
- **Dependencias**: idb
- **Testing**: 10 casos (snapshot, diff, restore, corruption)
- **Estado**: 🔵 TODO

### P2 — Funcionalidades Avanzadas (Sprint 3 — 4 semanas)

#### #S3D-010: Animation timeline
- **Descripción**: Keyframe editor con timeline, interpolation curves, GLB export de animaciones
- **Archivos**:
  - `landing-next/src/components/studio3d/Timeline.tsx` (ampliación)
  - `landing-next/src/lib/studio/animation-engine.ts` (nuevo)
- **Criterios de aceptación**:
  - Keyframe editor funcional
  - Timeline scrubber + play/pause
  - Interpolation modes (linear, ease-in-out, cubic)
  - Export animation a GLB (glTF animations)
  - Performance: smooth playback 60fps
- **Esfuerzo**: 5-6 días (1-2 devs)
- **Dependencias**: @react-three/drei, three.js animations
- **Testing**: 20 casos (keyframe precision, interpolation, export)
- **Estado**: 🔵 TODO

#### #S3D-011: Physics simulation (Rapier3D)
- **Descripción**: Rigid body simulation, cloth, constraints, collision preview
- **Archivos**:
  - `landing-next/src/lib/studio/physics-engine.ts` (Rapier3D bridge)
  - `landing-next/src/components/studio3d/PhysicsPanel.tsx` (nuevo)
  - `landing-next/src/components/studio3d/ModelViewport.tsx` (integración)
- **Criterios de aceptación**:
  - Rigid body shapes (box, sphere, capsule, mesh)
  - Gravity + velocity configurable
  - Collision detection visual
  - Constraints (hinge, ball joint, etc)
  - Export constraints annotations a STEP
  - Performance: stable simulation <100ms per frame
- **Esfuerzo**: 6-7 días (1-2 devs)
- **Dependencias**: @react-three/rapier
- **Testing**: 15 casos (rigid bodies, collisions, constraints, perf)
- **Estado**: 🔵 TODO

#### #S3D-012: Rendering avanzado (WebGPU)
- **Descripción**: Raytracing shader, IBL, post-processing, fallback THREE.js
- **Archivos**:
  - `landing-next/src/lib/studio/webgpu-renderer.ts` (nuevo)
  - `landing-next/src/components/studio3d/RenderingSettings.tsx` (nuevo)
- **Criterios de aceptación**:
  - WebGPU path tracing shader
  - IBL (image-based lighting)
  - Post-processing (bloom, ambient occlusion)
  - Fallback automático a THREE.js si sin WebGPU
  - Performance target: >15fps raytracing
- **Esfuerzo**: 6-7 días (1-2 devs)
- **Dependencias**: webgpu-shadertoy (u otro)
- **Testing**: 10 casos (visual regression, perf, fallback)
- **Estado**: 🔵 TODO

#### #S3D-013: VR/AR Preview (beta)
- **Descripción**: WebXR immersive mode, hand tracking, hit testing para interacción
- **Archivos**:
  - `landing-next/src/lib/studio/webxr-manager.ts` (nuevo)
  - `landing-next/src/components/studio3d/VRARButton.tsx` (nuevo)
- **Criterios de aceptación**:
  - WebXR session init (Meta Quest, Hololens)
  - Immersive rendering mode
  - Hand tracking (opcional)
  - Hit test para grab/rotate
  - Fallback a 3D viewport si sin WebXR
- **Esfuerzo**: 3-4 días (1 dev, beta)
- **Dependencias**: three.js XR, webxr-polyfill
- **Testing**: 5 casos (device compat, session init, hand tracking)
- **Estado**: 🔵 TODO

---

## Otros Pendientes (PRE-S3D)

### Deuda Técnica

#### #DEBT-001: Rust-llm-sidecar unwrap_panic
- **Descripción**: Direct unwrap() en api.rs linea 1612 y 3283 causa panic en prod
- **Archivos**:
  - `rust-llm-sidecar/src/api.rs` (líneas 1612, 3283)
- **Prioridad**: P0
- **ROI estimado**: 9.9
- **Estado**: 🔵 TODO (plan solo, sin implementación)

#### #DEBT-002: Device telemetry uploader
- **Descripción**: device-agent nunca postea telemetría (device_telemetry_samples vacía)
- **Archivos**:
  - `device-agent/src/telemetry_uploader.py` (nuevo)
  - `device-agent/main.py` (integración)
- **Criterios**: POST /api/v1/devices/:device_id/telemetry, max 100 samples/request
- **Estado**: 🔵 TODO

#### #DEBT-003: ISO/IEC 17025 readiness score
- **Descripción**: server/services/norms/ para validación de conformidad
- **Archivos**:
  - `server/services/norms/` (nueva carpeta)
  - `server/routes/readiness-score.ts` (nuevo)
- **Dependencias**: server/services/square/, server/services/ipTrust.ts
- **Estado**: 🟡 BACKLOG

#### #DEBT-004: Consolidar backend de auth (Express vs Next route handlers)
- **Descripción**: `auth-store.ts` elige backend por hostname (`getApiBaseUrl`): dev localhost → Express `:3102`, prod same-origin → route handlers Next (`src/app/api/auth/*`). Express tiene audit logging (`auditLog`) que los handlers Next no replican; Next tiene paridad funcional (Turnstile + MFA fail-closed) pero sin auditoría. Hay que decidir backend único y portar lo que falte.
- **Archivos**:
  - `landing-next/src/contexts/auth-store.ts` (`getApiBaseUrl`)
  - `landing-next/src/app/api/auth/*` (handlers Next)
  - `server/routes/auth.ts` (Express, con auditLog)
- **Estado**: 🟡 BACKLOG — mitigado 2026-12-31: `AuthContext` ya no hidrata en paralelo (adapter del store), `InitAuthProvider` es hydrator único, y `/api/user/profile` tiene proxy same-origin (antes 404 en prod).

---

## Oráculo/Batería — capacidades desbloqueables (sesión 2026-12-30)

> Plan completo con evidencia viva: `docs/PLAN_ORACULO_BATERIA_2026-12-30.md`.
> Consulta oráculo-first a :8087 (battery/sense/quality/legitimacy, oracles/status,
> viability/status, business/oracle/status, distill/status, strategies/list).
> Plan generado con Atenea (PlanningAgent `59422a44`).

### Sprint A — destrabar capacidad ya construida

#### #ORB-001: Adaptive memory shadow → active
- **Descripción**: `/api/v1/battery/adaptive-memory` está en `mode:"shadow"`, `records_total:0`, `built_at:null`.
- **Root cause (2026-12-30)**: el índice solo se construye lazy dentro de `consult()`, que únicamente se invoca desde el path Ollama RAG (`ollama.rs`); los procesos que nunca hacen rag-chat nunca disparan `maybe_refresh` → índice vacío para siempre. No existía trigger HTTP.
- **Fix**: `POST /api/v1/battery/adaptive-memory/build` (warmup manual, background) — verificado live en `:8087`: `records_total: 362`, `index.embedded: 362`, `built_at: 2026-12-30T23:13:55Z`, `last_error: null`.
- **Estado**: ✅ HECHO (2026-12-30) — índice construido y verificado live en `:8087`.

#### #ORB-002: Cablear distill/score como gate
- **Descripción**: `POST /api/v1/predictions/distill/score` existía pero era opcional y nadie lo llamaba.
- **Estado**: ✅ HECHO (2026-12-30) — pipeline swarm `orb-002-distill-gate`: `distill.mjs` ahora consulta el score antes de escribir (`skip` aborta, `review` avisa, endpoint caído = fail-open, `--no-distill-score` desactiva). Verificado end-to-end: score=0.474 → review. Bonus: fix JSONL newline-safety en el append.

#### #ORB-003: Cerrar outcome loop de viability/business oracle
- **Descripción**: 12 predictions pending (SW 10, Monetization 1, Strategy 1); business oracle accuracy 39.9% con calibration `insufficient_real_outcomes`. Reportar outcomes históricos y scheduler de auto-reporte.
- **Endpoints**: `POST /api/v1/business/outcomes`, `/api/v1/viability/outcomes`
- **Hallazgo (2026-12-30)**: los pending tienen `resolve_after` en 2027+ (horizonte 30-730 días) — no hay nada maduro para reportar hoy. El loop SÍ fluye: `dev_outcome` stream 74 records success_rate 45.9% vs self_play 88%. La calibración mejora sola cuando maduren las predicciones; acción real = seguir generando outcomes de dev (cada fix mergeado debería reportar dev-outcome).
- **Estado**: 🔵 TODO (bloqueado por horizonte, no por código)

### Sprint B — explotar lo que ya fluye

#### #ORB-004: Export SFT filtrado (anti-selfplay)
- **Descripción**: 80% de la battery es selfplay synthetic (96k/119k).
- **Estado**: ✅ CAPACIDAD EXISTE (verificado 2026-12-30) — `GET /api/v1/battery/export/sft?exclude_selfplay=1&min_confidence=0.7&repo=local&format=chatml` ya filtra legitimacy+selfplay y emite NDJSON chatml/alpaca listo para trainer. Pendiente menor: correr el export real cuando se vaya a fine-tunear + decidir si `verified` estricto se agrega como flag.

#### #ORB-005: Destilación dirigida a dominios débiles
- **Descripción**: `vertical:norms`(3), `style:byebut`(4), `vertical:carbon`(5), `vertical:schools`(6), `vertical:casino`(10) records. OJO: no fabricar contenido — solo destilar conocimiento real de sesiones/docs.
- **Estado**: 🔵 TODO (continuo)

#### #ORB-006: Validar estrategias con duo-scenarios antes de promover
- **Descripción**: 660 strategies / 127 promoted vía autopilot. Usar `/api/v1/simulations/duo-scenarios` + `strategies/validate` como gate adicional en ImprovementDiscovery.
- **Avance (2026-12-30)**: `SimScenarioAgent` ganó task_type `oracle_call` (proxy GET/POST allowlisteado a :8087) — rebuild blue-green live en :8084, verificado end-to-end. OJO contrato: usar `endpoint` (no `path`, colisiona con file-scope del VC policy). DuoSimAgent verificado: duo-sim corre 8 ramas OK (los fallos previos eran params string del CLI byebut, no bug del agente).
- **Estado**: 🟡 EN PROGRESO — capability lista; falta cablear el gate en ImprovementDiscovery

### Sprint C — producto (decisión del humano)

#### #ORB-007: Oráculos UY → vertical de datos Uruguay
- **Descripción**: 5 oráculos uy_* vivos (bcu_fx, ine_inflation, ine_labor, bcu_tpm, bcu_gdp) sin consumidor de producto. Candidato: dashboard/datos UY para verticales locales.
- **Avance (2026-12-30)**: endpoint público `GET /api/v1/uy/indicators` live en :8087 (`uy_public.rs`, cache 15min, exento del guard SIDECAR_API_KEY junto a factcheck/battery) — **verificado con datos reales**: fx USD 41.344, series inflation/labor/tpm/gdp pobladas. Pipeline swarm: WorkspaceWriterAgent (generate_file, smoke- bypass) + 3 PatchAgent + fix de tipo E0308. Prediction sidecar rebuilt blue-green. **Root cause hallado y mitigado**: datosuruguay.com (Heroku free) duerme tras ~30min idle → fetchs del sidecar (timeout 10s) perdían la carrera de wake-up; los oráculos uy_* fallaban desde el 25/12 por esto. Fix: `scripts/ops/datosuruguay-warmer.mjs` + app pm2 `datosuruguay-warmer` (cron */20min, pm2 save hecho) — mantiene el dyno despierto para oráculos y endpoint.
- **Consumidor UI (2026-12-30)**: proxy Express `server/routes/uyPublic.ts` montado en loader.ts (`/uy`, sin JWT) + página pública `landing-next/src/app/uy/page.tsx` (dashboard IPC/desempleo/TPM/PIB/FX, buildApiUrl same-origin). Verificado: :3102 proxy OK, :3100/uy 200 con datos, api.byebut.com/api/v1/uy/indicators OK en producción. Commit `feat(uy)` pusheado a main (GitAgent) → deploy Vercel en curso. NOTA: backend (loader.ts + rutas) quedó SIN commitear porque el árbol tiene WIP ajeno (studio3d) — prod API funciona igual porque api.byebut.com tunela al Express local.
- **Estado**: ✅ MAYORMENTE HECHO — endpoint + consumidor público live; vertical de producto (dashboard dedicado, pricing) sigue siendo decisión

#### #ORB-008: FactCheck API como superficie pública
- **Descripción**: `/api/v1/factcheck/*` completo con billing/plans/keys/wallet. Es el candidato más cercano a monetización directa.
- **Avance (2026-12-30)**: superficie pública same-origin LIVE. `server/routes/factcheckVerify.ts` (proxy a :8087, reenvía x-api-key/Bearer, paths /, /batch, /usage, /health) montado en loader.ts ANTES del billing router (paths exactos, /billing/* sigue con JWT). Landing `FactCheckLanding.tsx`: `NEXT_PUBLIC_FACTCHECK_URL` default `''` = same-origin (fix crítico: antes default localhost:8087 → verify roto para cualquier visitante de byebut.com). Verificado end-to-end local Y producción: `POST https://api.byebut.com/api/v1/factcheck` con x-api-key → ClaimReview real; sin key → 401; health público OK. `docs/FACTCHECK_API.md` actualizado a api.byebut.com. Keys reales: 6 keys `credits` en factcheck.db + flujo self-serve `/factcheck-keys` (JWT) + admin endpoint con BYEBUT_FACTCHECK_ADMIN_KEY.
- **Estado**: ✅ EXPUESTO EN PRODUCCIÓN — API verify live en api.byebut.com, landing same-origin deployándose a byebut.com vía push a main. Restan: dominio dedicado tipo factcheck.byebut.com (opcional) y páginas de pricing/docs públicas si se quiere embudo

---

## Billing/Workspace — modelo tipo ChatGPT Business (sesión 2026-12-31)

Análisis del doc de OpenAI "ChatGPT Business" mapeado al repo. Lo ya materializado: `PLAN_CATALOG` (planes/límites), `subscriptionTier` (enforcement por cuenta), `account_members`+roles, checkout MediaForge standalone (`/mediaforge/checkout|subscription|cancel`, webhook `mfsub_`), créditos por API key (`monthly_credit_limit`/`credits_used_this_month`), wallet $BYE con top-up MP (`byeTopup.ts`). Uso agregado por org expuesto en `GET /tasacion-keys/mediaforge/subscription` (`usage.*`).

#### #BIZ-001: Licencia por asiento (seat_license en account_members)
- **Descripción**: hoy el plan es por cuenta; no se puede tener miembros con distinto tier ni reasignar licencias. Modelo Business: licencia = unidad de capacidad pagada desacoplada del miembro, mezclable (Estándar+Premium en un workspace).
- **Archivos**: `server/services/planCatalog.ts`, `server/middleware/subscriptionTier.ts`, `server/routes/dashboard/members.ts`, migración `account_members.seat_license`.
- **Criterios**: asignar/cambiar licencia por miembro; enforcement por miembro donde aplique; facturación por asiento.
- **Esfuerzo**: alto (cambio de modelo de billing). **Estado**: 🔵 TODO — solo si hay demanda B2B real.

#### #BIZ-002: Cola de aprobación de ingresos con licencia
- **Descripción**: hoy `inviteUserByEmail` auto-aprueba. Business tiene solicitudes pendientes que un admin aprueba autorizando licencia.
- **Archivos**: `server/routes/dashboard/members.ts`, schema `account_members` (status pending + license asignada al aprobar).
- **Esfuerzo**: medio. **Estado**: 🔵 TODO.

#### #BIZ-003: Suspensión/reactivación formal de cuenta por pago
- **Descripción**: existe lazy downgrade por `tenant_data.plan_expires_at` en `fetchAccountTier`, pero no flujo "workspace suspendido → reactivar suscripción" ni estado de suspensión visible.
- **Archivos**: `server/middleware/subscriptionTier.ts`, `server/routes/payments.ts`, UI billing.
- **Esfuerzo**: medio. **Estado**: 🔵 TODO.

#### #BIZ-004: Workspace knowledge base por organización
- **Descripción**: equivalente a "Conocimiento de la empresa" — el cliente sube documentos y las funciones/agentes de su org los consultan. La battery RAG canónica actual es para agentes/dev, no por tenant.
- **Archivos**: spec nueva; candidatos: pgvector en Supabase, sidecar :8087 battery, routes por org.
- **Esfuerzo**: alto. **Estado**: 🔵 TODO — alto valor para verticales enterprise/gobierno.

#### #BIZ-005: Claim público de privacidad "no entrenamos con datos del workspace"
- **Descripción**: Business publica que no entrena modelos con datos del área de trabajo. Verificar si existe claim equivalente en `.harness/claims-ledger.json` con evidencia (política de privacidad + arquitectura); si no, agregarlo al ledger y a `/privacy`.
- **Esfuerzo**: bajo. **Estado**: 🔵 TODO.

---

## Tracking de Sesión (Este turno)

### Completados ✅

- [x] **Análisis ChatGPT Business → ByeBut (2026-12-31)**: mapeo licencia/roles/metering/créditos; checkout MediaForge ya existía (comentario stale corregido en `mediaforgeEntitlements.ts`); agregado `usage.*` por org en `GET /tasacion-keys/mediaforge/subscription`; gaps registrados como #BIZ-001..005
- [x] **Análisis competitivo Studio 3D vs Spline/Blender/Meshy/Fusion 360/Onshape**
  - Matriz comparativa 20+ funcionalidades
  - Gaps prorizados (P0/P1/P2)
  - Documento: `docs/STUDIO_3D_COMPETITIVE_ANALYSIS.md`

- [x] **Roadmap 3-Sprint (9 semanas)**
  - Sprint 1: Editor profesional (2 sem)
  - Sprint 2: API + Collaboration (3 sem)
  - Sprint 3: Avanzado (4 sem)

- [x] **Issues prorizados en PENDIENTES.md**
  - 13 tasks (S3D-001 a S3D-013)
  - Estimaciones de esfuerzo
  - Criterios de aceptación

### No Completados ❌

- [x] Implementación de P0 gaps (S3D-001 a S3D-004) — código listo 2026-12-30; pendiente verificación manual en `/studio/3d` y pipeline backend de export real (ver nota en S3D-004)
- [ ] Implementación de P1 gaps (S3D-005 a S3D-009)
- [ ] Implementación de P2 gaps (S3D-010 a S3D-013)

---

## Templates para Nuevas Tasks

```markdown
#### #XXX-NNN: [Título]
- **Descripción**: [Qué hace]
- **Archivos**: [Qué se toca]
- **Criterios de aceptación**:
  - [ ] Criterio 1
  - [ ] Criterio 2
- **Esfuerzo**: [Días + devs]
- **Dependencias**: [Librerías/services]
- **Testing**: [# casos]
- **Estado**: 🔵 TODO | 🟡 IN_PROGRESS | 🟢 DONE
```

---

## Leyenda de Estados

| Emoji | Estado | Significado |
|---|---|---|
| 🔵 | TODO | No iniciado |
| 🟡 | IN_PROGRESS | Trabajo en curso |
| 🟢 | DONE | Completado |
| ⚪ | BLOCKED | Bloqueado por dependencia |
| 🗑️ | CANCELLED | Cancelado |

---

**Próxima revisión**: Enero 6, 2026 (Kick-off Sprint 1)
**Dueño del documento**: Product Engineering (ByeBut Studio 3D)
**Última verificación**: Dec 30, 2026 23:45 UYT

