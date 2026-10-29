# Requirements: Agente Autónomo IDE (Autonomous Development Agent)

**Feature Name**: autonomous-ide-agent  
**Feature ID**: FEAT-2026-1013-AUTONOMOUS-IDE  
**Last Updated**: 2026-10-13  
**Status**: Draft → Requirements Phase  
**Language**: Spanish (user interface), TypeScript/Rust (implementation)

---

## 1. Executive Summary

El **Agente Autónomo IDE** es un orquestador de desarrollo fullstack que vive en `/ide` (Next.js dashboard interno) y actúa como **desarrollador senior** del equipo:

- **Genera** apps nuevas end-to-end (scaffolding + código funcional + tests + CI/CD)
- **Desarrolla** features en el monorepo existente (landing-next, server, rust-sidecar)
- **Verifica** automáticamente (typecheck, lint, tests, compilación Rust)
- **Itera** hasta 3 veces si falla una verificación, después reporta blocker
- **Consulta** Predictor Engine para sugerencias (tech radar, debt alerts, patterns), pero decide autónomamente
- **Ejecuta** runtimes completamente (npm, cargo, python, inicia/detiene servicios)

**No es**:

- Un chatbot que explica arquitectura
- Un PM que prioriza trabajo
- Un sistema que impone cambios sin control
- Una caja negra (todo observable, verificable, real)

---

## 2. Acceptance Criteria (ACs)

### AC-1: Scaffolding de Apps Nuevas

**Given**: usuario pide "crea una app de predicción de CO2 con React + Postgres + Rust"  
**When**: Agente recibe especificación desde `/ide/app-generator`  
**Then**:

- [ ] 1.1 Crea estructura en `generated_apps/co2-predictor/` con:
  - Frontend React (componentes, hooks, utils)
  - Backend Express (routes, services, auth)
  - Rust module (si aplica) en `rust-sidecar/src/modules/`
  - SQL migrations para la tabla canónica `devices_unified` (si toca datos)
  - `.env.example` con variables requeridas
  - `package.json` con scripts (dev, build, test, lint)
  - `README.md` con setup instructions
- [ ] 1.2 App resultante pasa:
  - `npm run type-check` (sin errores)
  - `npm run lint` (sin errores críticos)
  - `npm run test` (≥60% coverage)
  - `npm run build` (sin warnings de error)
- [ ] 1.3 App es deployable a Vercel/Railway/Render sin pasos manuales
- [ ] 1.4 Si toca Rust Sidecar, el binario `byebut-sidecar` compila (`cargo build --release`)

**Aceptación**: app funcionando localmente en puerto 3000/3002 después de `npm install && npm run dev`

---

### AC-2: Implementación de Features en Monorepo

**Given**: usuario pide "agrega filtro de ESG certificates en `/dashboard/esg-certificates`"  
**When**: Agente recibe task desde `/ide/full-stack`  
**Then**:

- [ ] 2.1 Implementa cambios SOLO en archivos que pertenecen a la feature:
  - React components en `landing-next/src/app/dashboard/esg-certificates/`
  - API endpoints en `server/routes/` (si es necesario)
  - SQL migrations en `supabase/migrations/` (si requiere nueva tabla/columna)
  - Rust module en `rust-sidecar/src/modules/` (si requiere lógica local-first)
- [ ] 2.2 Cambios verifican:
  - Typecheck sin errores
  - Lint sin errores críticos
  - Tests nuevos o actualizados (≥1 test por cambio lógico)
  - Si toca DB: migración verifica RLS policies
  - Si toca Rust: compilación exitosa
- [ ] 2.3 Diff es quirúrgico: nada extra, nada muerto, sin TODOs sin dueño
- [ ] 2.4 Sin romper contratos: auth, schema, endpoints públicos conservan firmas

**Aceptación**: `git diff --stat` muestra ≤12 archivos modificados, todos tests pasan, no hay 500 nuevos en rutas tocadas

---

### AC-3: Verificación Automática (No Regresiones)

**Given**: Agente implementa cambio X en feature Y  
**When**: Ejecuta verificación post-implementación  
**Then**:

- [ ] 3.1 Typecheck: `npm run type-check` (0 errores en landing-next, server)
- [ ] 3.2 Lint: `npm run lint` (0 errores críticos; warnings OK)
- [ ] 3.3 Tests: `npm run test` (≥60% coverage, todos GREEN)
- [ ] 3.4 Si Rust: `cargo check --bin byebut-sidecar` (sin errores)
- [ ] 3.5 Si SQL: valida RLS policies + migración reversible
- [ ] 3.6 Reporte visible: qué pasó, qué falló, cuánto tardó

**Aceptación**: todos los comandos de verificación GREEN, o si falla: Agente intenta auto-corrección (≤3 veces)

---

### AC-4: Auto-Corrección (Resilencia)

**Given**: Agente implementa feature, pero test falla  
**When**: Ejecuta `npm run test` y obtiene error  
**Then**:

- [ ] 4.1 Analiza error (ej: "Cannot find module X" → falta import)
- [ ] 4.2 Genera fix automático (agrega import, arregla tipo, refactoriza)
- [ ] 4.3 Re-ejecuta test
- [ ] 4.4 Si sigue fallando: iteración 2, luego iteración 3
- [ ] 4.5 Si 3 intentos no bastan: reporta error como blocker con contexto
  - Error exacto
  - Código problemático
  - Qué intentó el agente
  - Recomendación para resolución manual

**Aceptación**: Agente NO bloquea indefinidamente. Max 3 intentos, después reporta con contexto claro.

---

### AC-5: Integración Predictor (Sugerencias)

**Given**: Agente propone implementación de feature  
**When**: Consulta Predictor Engine (Rust Sidecar `/api/v1/predictions/analyze`)  
**Then**:

- [ ] 5.1 Predictor retorna análisis:
  - Tech Radar signals (trends, adoption, risk)
  - Technical Debt score (viejo, frágil, duplicado)
  - Performance risk (N+1 query, bundle bloat, etc)
  - Security risk (permiso faltante, injection vector)
  - Pattern mismatch (no sigue convención del repo)
- [ ] 5.2 Agente recibe análisis y toma decisión:
  - Risk CRÍTICO: bloquea, reporta al usuario, sugiere mitigación
  - Risk MEDIO: implementa pero anota decision en `.harness/trace/decisions/`
  - Risk BAJO: implementa silenciosamente
  - Sin riesgos: implementa
- [ ] 5.3 Usuario ve sugerencias en panel lateral del IDE (observables, no forzadas)

**Aceptación**: Predictor analizado para cada feature nueva, decisiones documentadas, no hay riegos CRÍTICOS no mitigados

---

### AC-6: Control de Runtimes (Ejecución Total)

**Given**: Agente necesita verificar que Express está listo antes de tests  
**When**: Ejecuta comando: `npm run dev` en `server/` + espera health check  
**Then**:

- [ ] 6.1 Agente puede iniciar/detener procesos:
  - `npm run dev` (Next.js)
  - `npm run dev` (Express, con Circuit Breaker a Rust Sidecar)
  - `cargo run --bin byebut-sidecar` (Rust, via serialización Windows)
  - `python main.py` (Python agent, si aplica)
- [ ] 6.2 Health checks:
  - Next.js: GET `http://localhost:3000/_health` → 200 antes de proceder
  - Express: GET `http://localhost:3002/api/v1/health` → 200 antes de proceder
  - Rust: GET `http://localhost:8080/health` → 200 antes de proceder
- [ ] 6.3 Graceful shutdown:
  - SIGTERM/SIGINT → limpieza recursos
  - No corrompe state local
  - Logs de shutdown visibles

**Aceptación**: Agente puede orquestar 3 servicios sin conflictos, health checks robustos, sin hangs indefinidos

---

### AC-7: Observabilidad & Feedback

**Given**: Agente implementa feature X, verifica, completa  
**When**: Reparte resultado al usuario en `/ide` dashboard  
**Then**:

- [ ] 7.1 Timeline observable:
  - Inicio: timestamp, feature spec
  - Scaffolding/Implementación: paths touched, LOC added/modified
  - Verificación: qué test, qué pasó, qué falló, duración
  - Auto-corrección attempts: iteración 1, 2, 3 con logs
  - Predictor analysis: signals, risks, decisions
  - Fin: timestamp, status (DONE/BLOCKED), diff summary
- [ ] 7.2 Artefactos:
  - Commit message generado (cómo replicar cambios)
  - Diff file (qué cambió exacto)
  - Test report (cobertura, casos ejecutados)
  - Logs (stderr, stdout, errores)
- [ ] 7.3 Rollback option:
  - Si no queda satisfecho: botón "Undo" revierte cambios
  - Archivo de decisión queda guardado (audit trail)

**Aceptación**: usuario ve todo lo que pasó, puede debuggear, puede revertir, sin caja negra

---

### AC-8: Integración IDE (UI)

**Given**: usuario abre `/ide/app-generator` o `/ide/full-stack`  
**When**: interactúa con formularios del IDE  
**Then**:

- [ ] 8.1 `/ide/app-generator`: form para especificar app nueva
  - Nombre, descripción, stack (React+Express+Postgres, etc), verticals
  - Botón "Generate" → agente scaffoldea → resultado en `generated_apps/`
  - Opción "Open in Editor" → abre en monaco/terminal embebido
- [ ] 8.2 `/ide/full-stack`: form para implementar en monorepo
  - Feature description, affected components, aceptación criteria
  - Botón "Implement" → agente desarrolla → resultado inline
  - Auto-scroll a timeline observable
- [ ] 8.3 `/ide/auto-discovery`: análisis del codebase actual
  - Mapea rutas, endpoints, módulos Rust, migraciones
  - Detecta deuda técnica
  - Sugiere refactors (Predictor)
- [ ] 8.4 `/ide/technical-debt`: reporta deuda acumulada
  - Módulos sin tests
  - Endpoints sin auth
  - Imports circulares
  - TODOs sin dueño
  - Propone cleanup (Agente puede ejecutar)

**Aceptación**: IDE es funcional, intuitive, sin fricción, todo integrado con Agente

---

### AC-9: No-Goals (Prohibiciones Explícitas)

**Given**: usuario pide al Agente hacer X  
**When**: X está en lista de prohibiciones  
**Then**:

- [ ] 9.1 Agente RECHAZA y explica por qué:
  - Hacer force-push a main/master
  - Modificar schema DB sin migración reversible
  - Cambiar JWT secrets en lugar sin RLS protection
  - Hacer deploy a producción sin aprobación explícita
  - Tocar archivos marcados `DEPRECATED` / `archived/` / `nft-yield/`
  - Agregar dependencias sin justificación + audit
  - Ejecutar `rm -rf` o destructivas sin confirmación
- [ ] 9.2 Reporta como blocker con explicación clara

**Aceptación**: Agente tiene guardrails, no ejecuta destructivas ciegamente

---

## 3. Defining Quality

### Scope: ¿Qué SE verifica?

- Compilación (TypeScript typecheck, Rust cargo check)
- Linting (eslint, rustfmt)
- Unit tests (vitest, cargo test)
- RLS policies (Postgres)
- Auth flows (JWT, device tokens)
- API contracts (no cambios en firmas públicas sin aprobación)

### What's NOT in scope?

- E2E tests (Cypress, Playwright) — sugerencia sí, ejecución no (too slow)
- Performance profiling — sugerencia del Predictor sí, no baseline
- Manual QA — usuario hace
- Deployment (Vercel, Railway, Render) — Agente sugiere, usuario ejecuta
- Cambios de infraestructura — requiere aprobación explícita

---

## 4. Interfaces & Contracts

### 4.1 Predictor Engine API

```typescript
POST /api/v1/predictions/analyze
{
  code_proposal: string,       // código a analizar
  module_path: string,         // ruta del módulo
  feature_type: "new" | "enhancement" | "bugfix"
}

Response:
{
  tech_radar: { signal: string, risk: "low"|"medium"|"critical" }[],
  technical_debt: { score: number, items: string[] },
  performance_risk: string | null,
  security_risk: string | null,
  pattern_match: boolean,
  recommendation: string
}
```

### 4.2 Agente Output Format

```typescript
interface AgentResult {
  timestamp_start: ISO8601;
  timestamp_end: ISO8601;
  status: 'done' | 'blocked' | 'partial';
  feature: string;
  changes: {
    files_created: string[];
    files_modified: string[];
    files_deleted: string[];
  };
  verification: {
    typecheck: { passed: boolean; errors?: string[] };
    lint: { passed: boolean; errors?: string[] };
    tests: { passed: boolean; coverage: number; log?: string };
    rust_compile: { passed: boolean; errors?: string[] };
  };
  predictor_analysis: PredictorResponse;
  auto_correction_attempts: number;
  error?: string;
  commit_message: string;
  timeline: string[]; // observable log
}
```

### 4.3 IDE Routes

- `POST /api/v1/autonomous/scaffold` — genera app nueva
- `POST /api/v1/autonomous/implement` — implementa feature en monorepo
- `POST /api/v1/autonomous/analyze` — auto-discovery del codebase
- `POST /api/v1/autonomous/debt` — reporta deuda técnica
- `POST /api/v1/autonomous/rollback` — deshace último cambio

---

## 5. Success Criteria (Medible)

| Métrica                           | Target          | Cómo medir                                                      |
| --------------------------------- | --------------- | --------------------------------------------------------------- |
| **Scaffolding Success Rate**      | ≥95%            | apps generadas que compilan + pasan tests sin user intervention |
| **Feature Implementation Speed**  | <10 min/feature | tiempo end-to-end (scaffold → verify → report)                  |
| **Auto-Correction Effectiveness** | ≥80%            | fallos que se corrigen solos sin user input                     |
| **Typecheck Pass Rate**           | 100%            | diff nunca introduce type errors                                |
| **Predictor Adoption**            | ≥70%            | sugerencias que el usuario implementa/aplica                    |
| **Zero 500 Errors**               | 100%            | endpoints nuevos → 200/400/401/404 explícito, no 500            |
| **Observability**                 | 100%            | todo lo que pase es loggable, reproducible, debuggeable         |

---

## 6. Constraints & Dependencies

### Constraints

- **Windows Serialization**: Rust compilation mutex (solo 1 cargo a la vez)
- **Service Startup**: max 30s para health check, después timeout
- **File System**: max 1GB generated code per session (cleanup después)
- **Network**: Predictor latency <500ms, fallback local si unavailable

### Dependencies

- Supabase Postgres (RLS vigente)
- Rust Sidecar (puerto 8080, binario `byebut-sidecar`)
- Express backend (puerto 3002, endpoints verificados)
- Next.js (puerto 3000, App Router)
- NPM/Cargo/Python 3.8+ (cli tools locales)

---

## 7. Out-of-Scope (Explicitly)

- ❌ Cambiar el stack tecnológico (no TypeScript → Rust full, no Express → NestJS, no Postgres → MongoDB)
- ❌ Borrar o refactorizar módulos existentes sin ticket separado
- ❌ Modificar el flujo de CI/CD (.github/workflows) sin aprobación
- ❌ Cambiar contratos de API públicas sin versionado
- ❌ Tocar `/ide` como usuario final (es INTERNAL tool, no se expone)
- ❌ Ejecutar migraciones SQL sin validar reversibilidad
- ❌ Debuggear problemas de Supabase/infraestructura (remitir a user)

---

**End of Requirements**
