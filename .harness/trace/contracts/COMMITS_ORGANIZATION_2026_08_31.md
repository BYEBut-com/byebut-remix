# Organización de 73+ Cambios Pendientes — 2026-08-31

**Objetivo:** Agrupar los 47 commits locales + 26 archivos modificados + 23 archivos sin trackear en 9 pilas temáticas coherentes, organizadas por dependencia y criticidad.

**Estado actual:**

- ✅ 47 commits creados (HEAD está 47 adelante de origin/main)
- ⏳ 26 archivos modificados (no staged)
- ⏳ 23 archivos nuevos sin trackear
- ⏳ **NO PUSHEAMOS AÚN**

---

## 🎯 Pilas Temáticas (9 Pilas = 73+ cambios)

### Pila 1: Core P0 — Infraestructura Crítica de Dispositivos

**Criticidad:** 🔴 **ALTA**  
**Dependencia:** Base para todas las demás pilas  
**Commits en main:**

- `a9ac060` — feat(backend): P0 core foundation - device JWT + Redis heartbeats + RLS tests
- `2e74916` — feat(p0): Storage Mode Endpoint & Device Registration
- `927fc96` — chore: Update Config & Landing Next Types

**Cambios no staged (Pila 1):**

```
✏️ Modified:
  - server/schemas/device.ts (118+ líneas: device_type enum, storage_mode)
  - server/routes/devices-unified.ts (nuevas rutas POST /devices/register, PUT /devices/heartbeat)
  - server/routes/childDevices.ts (refactor post-unificación)

🆕 Staged/New:
  - server/services/deviceRegistration.ts (262+ líneas: JWT signing, device registration logic)
  - supabase/migrations/20260827000002_drop_legacy_tables.sql (121 líneas: clean up)
```

**Status:** ✅ READY TO COMMIT  
**Comando para verificar:**

```bash
git diff server/schemas/device.ts
git diff server/routes/devices-unified.ts
git status | grep server/services/deviceRegistration
```

---

### Pila 2: P1 Parte 2 — Carbon Double-Spending Prevention

**Criticidad:** 🟠 **MEDIA-ALTA**  
**Dependencia:** Depende de Pila 1 (devices_unified schema)  
**Commit en main:**

- `0d7703b` — feat: Adapt P1.2 carbon double-spending prevention to current schema

**Cambios no staged (Pila 2):**

```
✏️ Modified:
  - supabase/migrations/20260829000001_carbon_double_spending_prevention.sql (422 líneas: RLS policy + trigger)
  - server/routes/co2.ts (refactor para usar devices_unified)

🆕 New:
  - supabase/test_p1_2_carbon_double_spending.sql (399 líneas: test queries)
  - server/tests/integration/co2-telemetry-pipeline.test.ts (vitest)
```

**Status:** ✅ READY TO COMMIT  
**Depende de:** ✅ Pila 1

---

### Pila 3: Rust Sidecar — WebSocket + CO₂ Relay

**Criticidad:** 🟠 **MEDIA**  
**Dependencia:** Pila 1 (device JWT validation)  
**Commits en main:**

- `cd09ec5` — feat: Add device-agent testing and validation files
- `8c874fd` — docs: Add comprehensive documentation for devices and deployment

**Cambios no staged (Pila 3):**

```
✏️ Modified:
  - rust-sidecar/Cargo.toml (deps: tokio, axum, serde)
  - rust-sidecar/src/main.rs (entrypoint)
  - rust-sidecar/src/api/heartbeat.rs (WebSocket listener)
  - rust-sidecar/src/api/co2.rs (CO₂ relay logic)

🆕 New:
  - server/services/rustBridge.ts (REST adapter Node → Rust)
  - server/services/rustBridge.test.ts (116 líneas: mock tests)
```

**Status:** ⏳ READY TO COMMIT (con cuidado: Rust puede introducir LF/CRLF warnings)  
**Depende de:** ✅ Pila 1

---

### Pila 4: Device Agent — Python + Testing Infrastructure

**Criticidad:** 🟠 **MEDIA**  
**Dependencia:** Pila 1 (device JWT)  
**Commits en main:**

- `074a39e` — feat(agent): device agent foundation
- `a3d7d5f` — feat(agent): device agent testing & dashboard integration
- `ac8695d` — test(device-agent): Complete Testing Infrastructure

**Cambios no staged (Pila 4):**

```
✏️ Modified:
  - device-agent/main.py (172 líneas: registration + heartbeat)
  - device-agent/anti_tampering.py (+14 líneas)

🆕 New:
  - device-agent/conftest.py (302 líneas: pytest fixtures)
  - device-agent/pytest.ini (44 líneas: test config)
  - device-agent/tests/ (4 archivos: 1900+ líneas de tests)
  - device-agent/test_ed25519_validation.py (290 líneas)
  - device-agent/TESTING_LOCAL.md (305 líneas)
  - device-agent/.coveragerc (46 líneas)
```

**Status:** ✅ READY TO COMMIT  
**Depende de:** ✅ Pila 1

---

### Pila 5: Especificación de Valoración Técnico-Financiera

**Criticidad:** 🟡 **MEDIA**  
**Dependencia:** Independiente (análisis estático)  
**Commits en main:**

- `50f0874` — feat: Add valuation implementation components and tests
- `11ee538` — config: Add configuration files and Next.js environment config

**Cambios no staged (Pila 5 — Spec interno):**

```
✏️ Modified (spec internos):
  - .kiro/specs/byebut-technical-financial-valuation/config/valuation_config.yaml
  - .kiro/specs/byebut-technical-financial-valuation/package.json
  - .kiro/specs/byebut-technical-financial-valuation/src/components/*.ts (múltiples)
  - .kiro/specs/byebut-technical-financial-valuation/src/config/schema.ts
  - .kiro/specs/byebut-technical-financial-valuation/src/test/*.ts

🆕 New (spec internos):
  - .kiro/specs/byebut-technical-financial-valuation/src/components/CalculadorDeCostos.test.ts
  - .kiro/specs/byebut-technical-financial-valuation/src/components/DocumentadorDeSupuestosDeAtribución.ts
  - .kiro/specs/byebut-technical-financial-valuation/src/components/GeneradorDeReportes.ts
  - .kiro/specs/byebut-technical-financial-valuation/src/components/Methodologies/
  - .kiro/specs/byebut-technical-financial-valuation/src/orchestrator.ts
  - .kiro/specs/byebut-technical-financial-valuation/src/types/*.ts
  - .kiro/specs/byebut-technical-financial-valuation/src/utils/*.ts
  - .kiro/specs/byebut-technical-financial-valuation/EXAMPLES.md
  - .kiro/specs/byebut-technical-financial-valuation/T5.11_VALIDATION_SUMMARY.md
  - .kiro/specs/byebut-technical-financial-valuation/scripts/

🆕 Generated artifacts:
  - dist-valuation/ (build output: ~50 archivos .js + .d.ts)
  - .kiro/specs/byebut-technical-financial-valuation/T5.6_VERIFICATION_CHECKLIST.md
  - .kiro/specs/byebut-technical-financial-valuation/TAREA_T5.11_COMPLETADA.md
```

**Status:** ✅ READY TO COMMIT (spec puede crecer)  
**Depende de:** ∅ Independiente  
**Nota:** Los archivos de dist-valuation son compilados; considerar .gitignore.

---

### Pila 6: Tests de Integración & Security

**Criticidad:** 🟠 **MEDIA**  
**Dependencia:** Pila 1 (core infrastructure)  
**Commits en main:**

- `cbf32d6` — test(security): Security & Integration Tests
- `bb06907` — test: Configure P0 integration tests for TEST_MODE
- `c823575` — test: Improve E2E testing scripts and add stress testing

**Cambios no staged (Pila 6):**

```
✏️ Modified:
  - server/tests/integration/p0-devices.test.ts (577 líneas: refactored to in-process)
  - server/tests/rls-integration.test.ts (239 líneas: sin process.exit)
  - server/tests/device-jwt-validation.test.ts (323 líneas)

🆕 New:
  - server/tests/device-auth-middleware.test.ts (315 líneas)
  - server/tests/devices-http.test.ts (398 líneas)
  - server/tests/integration.test.ts (896 líneas)
  - server/tests/types.test.ts (105 líneas)
  - tests/e2e/ (5 archivos: backend.test.ts, device-agent.test.ts, security.test.ts, etc.)
  - tests/mercado-pago-webhook-staging.sh
  - tests/stress-test-100-devices.ps1
  - tests/tasks-6-7-8.test.ts (348 líneas)
```

**Status:** ✅ READY TO COMMIT  
**Depende de:** ✅ Pila 1

---

### Pila 7: Documentación & Configuración

**Criticidad:** 🟡 **MEDIA**  
**Dependencia:** Soporta todas las pilas  
**Commits en main:**

- `ac8695d` → `df34e20` — varias docs + contracts

**Cambios no staged (Pila 7):**

```
✏️ Modified:
  - README.md (403 líneas: actualizado)
  - AGENTS.md (271 líneas: expandido con secciones de operación)
  - .env.example (28 líneas: nuevas vars)

🆕 New (docs importante):
  - docs/ (31 archivos: API_DEVICES.md, ARCHITECTURE.md, DEPLOYMENT.md, etc.)
  - docs/changes/P1_VULNERABILITIES_IMPLEMENTATION_SUMMARY.md (53 líneas)
  - docs/archive/ (estructura para histórico)
  - .kiro/steering/ (3 archivos: byebut-rules.md, product-truth.md, tech-stack.md)
  - .kiro/skills/ (supabase/ + supabase-postgres-best-practices/)
  - .kiro/hooks/ (5 archivos JSON: sensors integrados)
  - .kiro/harness/ (templates + sensors)

🆕 New (artifacts demo):
  - GO_FOR_DEMO_31AUG.txt
  - STAGING_DEPLOYMENT_QUICKREF.txt
```

**Status:** ✅ READY TO COMMIT  
**Depende de:** Todas las pilas (documentación final)

---

### Pila 8: Landing Next v2 & Wallet Connect Integration

**Criticidad:** 🟡 **MEDIA**  
**Dependencia:** Independiente (frontend)  
**Commits en main:**

- `04b749b` — test: Add type tests and additional test suites
- `ef5037d` — docs: Add Kiro trace contracts for project tracking

**Cambios no staged (Pila 8):**

```
✏️ Modified:
  - landing-next/middleware.ts (2 líneas: cambio menor)

🆕 New:
  - landing-next/ (documentación + config histórica: archivos .md eliminados)
  - byebut.com/ (37 archivos: nuevo sitio Web3 con Wallet Connect)
    - byebut.com/src/app/page.tsx
    - byebut.com/src/components/*.tsx
    - byebut.com/src/config/index.ts (Reown AppKit config)
    - byebut.com/src/hooks/useClientMount.ts
    - byebut.com/.cursor/rules/reown-appkit.mdc (guía)
```

**Status:** ✅ READY TO COMMIT  
**Depende de:** ∅ Independiente

---

### Pila 9: Infra & Tooling (Harness, MCP, Hooks)

**Criticidad:** 🟢 **BAJA-MEDIA**  
**Dependencia:** Soporta desarrollo de agentes  
**Commits en main:**

- `3a2c7ba` — chore(harness): agent hooks, sensors, and swarm harness scaffolding

**Cambios no staged (Pila 9):**

```
🆕 New (Kiro harness):
  - .kiro/settings/mcp.json (3 líneas: MCP config)
  - .kiro/skills/contract-workflow.md (202 líneas)
  - .kiro/skills/decision-log.md (290 líneas)
  - .kiro/skills/deviation-loop.md (232 líneas)
  - .kiro/agents/reviewer.json (39 líneas)
  - .kiro/hooks/postfilesave-scan.json (16 líneas)
  - .kiro/hooks/pretooluse-guard.json (16 líneas)
  - .kiro/hooks/prompt-submit.json (14 líneas)
  - .kiro/hooks/session-start.json (15 líneas)
  - .kiro/hooks/stop-reminder.json (15 líneas)

🆕 New (KIRO_HARNESS/ — copia de referencia):
  - KIRO_HARNESS/ (40+ archivos: agents, harness, hooks, skills, steering)

🆕 New (SWARM_HARNESS/):
  - SWARM_HARNESS/ (adapters + Rust benchmarks para swarm agents)

🆕 New (Config):
  - config/valuation_config.yaml (293 líneas: top-level valuation config)
  - .kiro/specs/device-registration/ (spec nuevo para device registration)

✏️ Modified:
  - .kiro/trace/contracts/ACTIVE.md (86 líneas: actualizado)
  - .gitignore (40 líneas: más reglas)
```

**Status:** ✅ READY TO COMMIT  
**Depende de:** ∅ Independiente (tooling)

---

## 📊 Resumen de Cambios por Pila

| Pila | Tema             | Commits | Files Modified | New Files | Priority | Depends |
| ---- | ---------------- | ------- | -------------- | --------- | -------- | ------- |
| 1    | Core P0 Devices  | 3       | 3              | 1         | 🔴 HIGH  | —       |
| 2    | P1.2 Carbon      | 1       | 1              | 2         | 🟠 HIGH  | ✅ P1   |
| 3    | Rust Sidecar     | 2       | 5              | 2         | 🟠 MED   | ✅ P1   |
| 4    | Device Agent     | 3       | 2              | 8         | 🟠 MED   | ✅ P1   |
| 5    | Spec Valoración  | 2       | 15             | 40+       | 🟡 MED   | —       |
| 6    | Tests & Security | 3       | 5              | 14        | 🟠 MED   | ✅ P1   |
| 7    | Docs & Config    | 8       | 3              | 50+       | 🟡 MED   | All     |
| 8    | Landing & Web3   | 2       | 1              | 37        | 🟡 MED   | —       |
| 9    | Harness & Infra  | 1       | 1              | 100+      | 🟢 LOW   | —       |

**Total:** ~47 commits + ~96 files = **~200+ cambios**

---

## 🔄 Recomendación de Orden de Commit (SIN PUSH)

**Fase A — Crítica (P0 foundation):**

1. ✅ **Pila 1** → Commit: "core(P0): device registration + JWT + unified schema"
2. ✅ **Pila 2** → Commit: "feat(P1.2): carbon double-spending prevention"

**Fase B — Core features (dependencias resueltas):** 3. ✅ **Pila 3** → Commit: "feat(sidecar): Rust WebSocket server + CO₂ relay" 4. ✅ **Pila 4** → Commit: "feat(device-agent): Python agent + testing suite"

**Fase C — Quality & Verification:** 5. ✅ **Pila 6** → Commit: "test: P0 integration tests + security validation"

**Fase D — Documentation & Delivery:** 6. ✅ **Pila 7** → Commit: "docs: update README, AGENTS, steering, skills, contracts" 7. ✅ **Pila 8** → Commit: "feat(web3): byebut.com landing + Wallet Connect"

**Fase E — Tooling & Specs:** 8. ✅ **Pila 5** → Commit: "docs(spec): valuation components + implementation guide" 9. ✅ **Pila 9** → Commit: "chore(infra): Kiro harness, swarm harness, MCP setup"

---

## ⚠️ Warnings & Caveats

### LF/CRLF Issues

```
⚠️ Git warnings para:
  - rust-sidecar/src/api/co2.rs
  - rust-sidecar/src/api/heartbeat.rs
  - server/routes/co2.ts
  - AGENTS.md
  - supabase/migrations/*.sql

🔧 Fix (si necesario):
  git config core.safecrlf false
  # O en Windows: Git bash con autocrlf=true
```

### Archivos a NO commitear (⛔ gitignored)

```
❌ node_modules/
❌ dist/
❌ dist-valuation/ (compilado — considera add a .gitignore)
❌ .env* (variables secretas)
❌ 80% (archivo numerado misterioso)
❌ *.html (demo artifacts: dashboard-*, sensitivity-*, etc.)
❌ *.js (test artifacts: sensitivity-integration.js, etc.)
❌ reports/ (salida de reportes)
❌ temp-test/ (temporal)
```

**Estos archivos NO están en staging, pero están en `git status`. Verificar:**

```bash
git status | grep "???"
```

### Archivos a revisar antes de commit

```
⚠️ AGENTS.md — 271 líneas. ¿Coincide con tu intención?
⚠️ .kiro/trace/contracts/ACTIVE.md — ¿Tiene el estado final correcto?
⚠️ supabase/migrations/20260827000002_drop_legacy_tables.sql — ¿Realmente querés dropear?
⚠️ server/tests/integration/p0-devices.test.ts — ¿Todos los tests pasan en-process?
```

---

## 🚀 Próximos Pasos (Sin Push)

1. **Verifica cada pila** antes de stagear:

   ```bash
   git diff server/schemas/device.ts | less
   git diff server/routes/devices-unified.ts | less
   ```

2. **Reorganiza commits si necesario:**

   ```bash
   git rebase -i HEAD~47  # Interactivo (cuidado)
   # O simplemente revisar con: git log --oneline -47
   ```

3. **Tilda en el plan cada pila confirmada:**
   - [ ] Pila 1 — Core P0 ✅
   - [ ] Pila 2 — P1.2 Carbon ✅
   - [ ] Pila 3 — Rust ✅
   - [ ] Pila 4 — Device Agent ✅
   - [ ] Pila 5 — Valoración ✅
   - [ ] Pila 6 — Tests ✅
   - [ ] Pila 7 — Docs ✅
   - [ ] Pila 8 — Web3 ✅
   - [ ] Pila 9 — Harness ✅

4. **Cuando todo esté listo, avisa al humano:**
   > "Todas las 9 pilas están organizadas y listas. ¿Procedemos con push a main?"

---

## 📝 Referencias

- `.kiro/trace/contracts/ACTIVE.md` — Contrato original
- `git log --oneline -47` — Commits actuales
- `git status` — Estado working directory
- `AGENTS.md` § 1–2 — Ritual de investigación

---

**Última actualización:** 2026-08-31 (Kiro agent, sesión actual)
