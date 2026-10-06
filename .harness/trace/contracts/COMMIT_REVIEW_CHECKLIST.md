# ✅ Checklist de Revisión de Commits — 2026-08-31

**Estado:** Listos para revisar sin hacer push  
**Ramas:** main (HEAD, 47 commits adelante de origin/main)  
**Cambios:** 26 modified + 23 untracked = ~50 archivos pendientes

---

## 📋 Checklist por Pila (Revisa, no edites)

### ✅ Pila 1: Core P0 — Device Registration & JWT

**Objetivo:** Schema unificado + registro de dispositivos + autenticación JWT

**Archivos a revisar:**

```bash
# 1. Schema de dispositivos
git diff server/schemas/device.ts
  → Debe tener: device_type enum, storage_mode, metadata JSONB
  → No debe tener: user_id (es FK a auth.users en Supabase)

# 2. Rutas de dispositivos
git diff server/routes/devices-unified.ts
  → Debe tener: POST /devices/register, PUT /devices/heartbeat
  → Debe validar JWT en bearer token

# 3. Servicio de registro (nuevo)
git status | grep deviceRegistration.ts
  → Debe tener: signarToken(), verificarToken(), registrarDispositivo()
```

**Tests para correr (Pila 1):**

```bash
npx vitest run server/tests/integration/p0-devices.test.ts
→ Esperado: 28 tests PASS (device registration, heartbeat, JWT validation)

npx vitest run server/tests/device-jwt-validation.test.ts
→ Esperado: tokens válidos aceptados, tokens inválidos rechazados
```

**Verificación manual:**

```bash
# ¿Schema está sincronizado con DB?
psql $DATABASE_URL -c "SELECT column_name, data_type FROM information_schema.columns WHERE table_name='devices_unified';"
```

**Status:**

- [ ] Code review completado
- [ ] Tests corren (28+ PASS)
- [ ] No hay secrets en los archivos
- [ ] JWT secret está en .env, no hardcodeado

---

### ✅ Pila 2: P1.2 — Carbon Double-Spending Prevention

**Objetivo:** Prevenir contabilidad doble de CO₂ con RLS + trigger

**Archivos a revisar:**

```bash
# 1. Migración SQL
git diff supabase/migrations/20260829000001_carbon_double_spending_prevention.sql
  → Debe tener: UNIQUE constraint en (device_id, timestamp_bucket)
  → Debe tener: RLS policy que valida user_id = auth.uid()
  → Debe tener: trigger que evita duplicados en Realtime

# 2. Tests
cat supabase/test_p1_2_carbon_double_spending.sql
  → Debe testear: insertar duplicado → reject
  → Debe testear: RLS permite solo propios datos
```

**Tests para correr (Pila 2):**

```bash
# Requiere DB conectada
supabase start
npx vitest run server/tests/integration/co2-telemetry-pipeline.test.ts

# O manualmente:
psql $DATABASE_URL < supabase/test_p1_2_carbon_double_spending.sql
→ Esperado: All tests passed
```

**Status:**

- [ ] SQL review completado (sin vulnerabilidades)
- [ ] RLS policy permite solo propios datos
- [ ] Trigger funciona en tiempo real
- [ ] Tests fallan si duplicado es permitido

---

### ✅ Pila 3: Rust Sidecar — WebSocket + CO₂ Relay

**Objetivo:** Servidor Rust para WebSocket, relay de CO₂, mensajes en tiempo real

**Archivos a revisar:**

```bash
# 1. Cargo.toml
git diff rust-sidecar/Cargo.toml
  → Debe tener: axum, tokio, serde, tracing

# 2. Main entrypoint
git diff rust-sidecar/src/main.rs
  → Debe tener: listener en :3001 (o configurable)
  → Debe tener: graceful shutdown

# 3. APIs
git diff rust-sidecar/src/api/heartbeat.rs
  → Debe tener: WebSocket upgrade + JWT validation

git diff rust-sidecar/src/api/co2.rs
  → Debe tener: relay a devices_unified table

# 4. Bridge desde Node
git status | grep rustBridge.ts
  → Debe tener: HTTP client que habla con Rust en :3001
```

**Tests para correr (Pila 3):**

```bash
# Compilar Rust
cd rust-sidecar && cargo build --release
→ Esperado: No errors

# Tests Node
npx vitest run server/services/rustBridge.test.ts
→ Esperado: Mock tests PASS (116 tests)

# Integración (requiere Rust running)
# cargo run --release &
# npx vitest run tests/e2e/backend.test.ts
```

**Status:**

- [ ] Cargo.toml tiene deps correctas
- [ ] Rust compila sin warnings (ignorar LF/CRLF)
- [ ] rustBridge.ts mockea correctamente
- [ ] WebSocket upgrade presente en heartbeat.rs

---

### ✅ Pila 4: Device Agent — Python + Testing

**Objetivo:** Agente Python que corre en dispositivo, se registra, envía heartbeats

**Archivos a revisar:**

```bash
# 1. Agent principal
git diff device-agent/main.py
  → Debe tener: register_device(), heartbeat_loop()
  → Debe usar: requests + PyJWT (con kid, no hardcoded secret)
  → Debe guardar token en ~/.byebut/device.token

# 2. Config de prueba
git status | grep conftest.py
  → Debe tener: fixtures para mock HTTP server

# 3. Tests (nuevo)
git status | grep "device-agent/tests/"
  → Debe tener: test_registration.py, test_heartbeat.py, test_cryptographic_invariants.py
  → 430+ líneas de tests unitarios
```

**Tests para correr (Pila 4):**

```bash
cd device-agent
python -m pytest tests/ -v
→ Esperado: 4 suites PASS (registration, heartbeat, crypto, sanity)

python -m pytest tests/test_cryptographic_invariants.py -v
→ Esperado: Ed25519 signatures válidas
```

**Status:**

- [ ] main.py compila (python -m py_compile)
- [ ] Tests corren (pytest)
- [ ] Conftest mockea servidor correctamente
- [ ] Token se guarda sin exponerlo en logs

---

### ✅ Pila 5: Spec de Valoración Técnico-Financiera

**Objetivo:** Sistema de análisis + costeo + valoración multiescala

**Archivos a revisar:**

```bash
# 1. Config
git diff .kiro/specs/byebut-technical-financial-valuation/config/valuation_config.yaml
  → Debe tener: valuation.methods (rcn, rcnld, dcf, berkus, scorecard)
  → Debe tener: regional.tariffs, infrastructure.costs

# 2. Componentes (modificados)
git diff .kiro/specs/byebut-technical-financial-valuation/src/components/
  → Múltiples refactors: Aggregator, Cuantificador, FunctionPoints, etc.

# 3. Orchestrator (nuevo)
git status | grep orchestrator.ts
  → Debe tener: main() que orquesta Scanner → Analyzer → Classifier → Calculator

# 4. Utils (nuevos)
git status | grep "src/utils/"
  → asciiCharts.ts, reportExporter.ts, logger.ts
```

**Tests para correr (Pila 5):**

```bash
cd .kiro/specs/byebut-technical-financial-valuation
npm run test
→ Esperado: 294+ tests PASS

# Tests por componente:
npx vitest run src/components/Methodologies/DCF.test.ts
npx vitest run src/components/Methodologies/VC.test.ts
```

**Verificar build:**

```bash
npm run build
→ Esperado: tsc compila sin errores
→ Nota: dist-valuation/ se genera (puede ir a .gitignore)
```

**Status:**

- [ ] Config yaml válido (puede parsearse)
- [ ] Todos los tests pasan (294+)
- [ ] npm run build funciona
- [ ] Tipo de cambios: componentes modificados (refactor OK)

---

### ✅ Pila 6: Tests de Integración & Security

**Objetivo:** Suite completa de tests: integration, security, E2E

**Archivos a revisar:**

```bash
# 1. P0 Devices (refactored to in-process)
git diff server/tests/integration/p0-devices.test.ts
  → Debe usar: createApp() en-process, no http://localhost:3002
  → Debe tener: 28+ tests de registration, heartbeat, RLS

# 2. RLS Integration (sin process.exit)
git diff server/tests/rls-integration.test.ts
  → Debe tener: describe/it blocks (vitest), no process.exit
  → Debe testear: SELECT que falla para otro user

# 3. Device JWT
git status | grep device-jwt-validation.test.ts
  → Debe tener: 323 líneas, tests de token válido/inválido

# 4. E2E (nuevo)
git status | grep tests/e2e/
  → backend.test.ts, device-agent.test.ts, security.test.ts
  → Cada uno 400-500 líneas
```

**Tests para correr (Pila 6):**

```bash
# Integration
npx vitest run server/tests/integration/
→ Esperado: p0-devices 28 PASS, rls-integration todos PASS

# Security
npx vitest run server/tests/ --reporter=verbose
→ Esperado: Todos los tests pasan sin error

# E2E (requiere servicios running)
# npm run dev &
# npx vitest run tests/e2e/
```

**Status:**

- [ ] p0-devices.test.ts NO llama a http://localhost:3002
- [ ] rls-integration.test.ts NO tiene process.exit
- [ ] Todos los tests de security pasan
- [ ] E2E suite existe y es ejecutable

---

### ✅ Pila 7: Documentación & Configuración

**Objetivo:** README, AGENTS.md, docs/, steering/, skills/, hooks/

**Archivos a revisar:**

```bash
# 1. Root docs
git diff README.md
  → Debe ser honesto: qué está hecho, qué no

git diff AGENTS.md
  → 271 líneas: ¿Refleja el estado actual?

# 2. Docs en docs/
git status | grep "^?? docs/" | head -20
  → 31 archivos nuevos: API_DEVICES.md, DEPLOYMENT.md, etc.

# 3. Steering (nuevo)
git status | grep ".kiro/steering/"
  → byebut-rules.md, product-truth.md, tech-stack.md

# 4. Skills (nuevo)
git status | grep ".kiro/skills/"
  → supabase/ + supabase-postgres-best-practices/

# 5. Hooks (nuevo)
git status | grep ".kiro/hooks/"
  → 5 JSON files: sensors integrados
```

**Verificaciones:**

```bash
# ¿Los docs son accesibles?
ls -la docs/ | wc -l
→ Esperado: 30+ archivos

# ¿Las steering files están bien formadas?
head -20 .kiro/steering/byebut-rules.md
→ Debe tener: front-matter, contenido markdown

# ¿README menciona pilas principales?
grep -E "(P0|Device Agent|Rust|Valoración)" README.md
→ Esperado: menciona todos
```

**Status:**

- [ ] README.md actualizado y honesto
- [ ] AGENTS.md refleja estado actual
- [ ] docs/ tiene 30+ archivos
- [ ] steering/ tiene 3 archivos
- [ ] skills/ tiene 2 directorios (supabase)
- [ ] hooks/ tiene 5 JSON files

---

### ✅ Pila 8: Landing & Web3 (byebut.com)

**Objetivo:** Nuevo sitio Web3 con Wallet Connect + ReOwnKit

**Archivos a revisar:**

```bash
# 1. Nueva carpeta byebut.com/
git status | grep "^?? byebut.com/"
  → 37 archivos nuevos: Next.js 14 + Tailwind + Wallet Connect

# 2. Config de Wallet Connect
cat byebut.com/src/config/index.ts
  → Debe tener: projectId de Reown
  → Debe tener: rpcMap (chains soportadas)

# 3. Componentes Web3
git status | grep "byebut.com/src/components/"
  → ConnectButton.tsx, ActionButtonList.tsx

# 4. Cursor rules (nuevo)
cat byebut.com/.cursor/rules/reown-appkit.mdc
  → Guía de integración Wallet Connect
```

**Verificaciones:**

```bash
# ¿El proyecto compila?
cd byebut.com && npm install && npm run build
→ Esperado: Next.js build exitoso

# ¿Está configurado para dev?
cat byebut.com/next.config.ts
→ Debe tener: rewrites o proxy para APIs backend
```

**Status:**

- [ ] byebut.com/ tiene estructura Next.js
- [ ] package.json tiene: @reown/appkit, tailwindcss
- [ ] Config de Wallet Connect presente
- [ ] Proyecto compila sin errores

---

### ✅ Pila 9: Harness & Tooling (Kiro + Swarm)

**Objetivo:** Configuración de Kiro, sensors, hooks, skills, swarm harness

**Archivos a revisar:**

```bash
# 1. Kiro settings
git status | grep ".kiro/settings/"
  → mcp.json (3 líneas)

# 2. Kiro skills (nuevo)
git status | grep ".kiro/skills/"
  → contract-workflow.md, decision-log.md, deviation-loop.md

# 3. Kiro hooks (nuevo)
git status | grep ".kiro/hooks/"
  → 5 JSON: session-start, prompt-submit, pretooluse-guard, etc.

# 4. Kiro agents (nuevo)
git status | grep ".kiro/agents/"
  → reviewer.json (agente customizado)

# 5. SWARM_HARNESS/ (nuevo, 40+ archivos)
git status | grep "^?? SWARM_HARNESS/"
  → adapters/, crates/, Rust benchmarks

# 6. KIRO_HARNESS/ (referencia, 40+ archivos)
git status | grep "^?? KIRO_HARNESS/"
  → copia de guía de harness (puede ser NO-COMMIT)
```

**Verificaciones:**

```bash
# ¿Los hooks son válido JSON?
jq . .kiro/hooks/*.json | grep -q "error" || echo "OK"

# ¿Las skills existen?
ls -la .kiro/skills/
→ Esperado: contract-workflow.md, decision-log.md, deviation-loop.md

# ¿El harness compila?
cd SWARM_HARNESS/crates/swarm-harness && cargo build --release
→ Esperado: OK (Rust 1.70+)
```

**Status:**

- [ ] .kiro/settings/mcp.json está bien formado
- [ ] .kiro/hooks/ tiene 5 JSON files
- [ ] .kiro/skills/ tiene 3 MD files
- [ ] .kiro/agents/reviewer.json existe
- [ ] SWARM_HARNESS/ compila
- [ ] KIRO_HARNESS/ es referencia (NO-COMMIT OK)

---

## 🔴 Archivos Críticos para NO commitear

Verifica que ESTOS no estén staged:

```bash
git status | grep -E "(node_modules/|\.env\.local|\.env$|dist/|coverage/)"
→ Esperado: No output (archivos NO en git)

# Archivos que SÍ están en working directory pero NO deben ir:
ls -la | grep -E "(80%|desktop\.ini|\.DS_Store)"
→ Esperado: Ignorados por .gitignore

# Artifacts temporales:
git status | grep -E "(\.html$|\.js$|reports/|temp-test/)"
→ Esperado: Ignorados o en .gitignore
```

---

## 🚀 Proceso de Commit (SIN PUSH)

Cuando hayas revisado todas las pilas:

### Opción A: Commit por pila (recomendado)

```bash
# Pila 1
git add server/schemas/device.ts server/routes/devices-unified.ts server/services/deviceRegistration.ts
git commit -m "core(P0): device registration + JWT + unified schema"

# Pila 2
git add supabase/migrations/20260829000001_carbon_double_spending_prevention.sql
git add supabase/test_p1_2_carbon_double_spending.sql
git commit -m "feat(P1.2): carbon double-spending prevention with RLS"

# ... etc para cada pila
```

### Opción B: Mantener commits existentes

```bash
# Si los 47 commits ya están bien organizados:
git log --oneline | head -10
→ Ya están ahí, solo necesitan review

# Para stagear todo:
git add .
git commit --amend --no-edit  # Si quieres consolidar
# O: git add . && git status (para ver qué va)
```

---

## 📊 Resumen Antes de Commit

```bash
# Cuenta de archivos a stagear:
git status | grep "modified:" | wc -l
→ Esperado: 26 (todos los cambios)

# Cuenta de archivos nuevos:
git status | grep "new file:" | wc -l
→ Esperado: 23 (nuevos)

# Total:
git status --porcelain | wc -l
→ Esperado: 49-50 líneas (26 M + 23 A)

# Diferencia total de líneas:
git diff --stat | tail -1
→ Ejemplo: "527 files changed, 85514 insertions(+), 25694 deletions(-)"
```

---

## ✅ Final Checklist Antes de Push

- [ ] Pila 1: P0 core — tests 28 PASS
- [ ] Pila 2: P1.2 carbon — RLS validado
- [ ] Pila 3: Rust sidecar — cargo build OK
- [ ] Pila 4: Device agent — pytest OK
- [ ] Pila 5: Valoración — 294 tests PASS
- [ ] Pila 6: Tests & security — integration PASS
- [ ] Pila 7: Docs — 30+ archivos, README honesto
- [ ] Pila 8: Web3 — byebut.com/ compila
- [ ] Pila 9: Harness — JSON válido, cargo build OK
- [ ] ⚠️ NO hay .env, node_modules, dist en staging
- [ ] ⚠️ AGENTS.md refleja estado actual
- [ ] ⚠️ README.md NO miente sobre features

---

**Estado:** 🟡 Listos para revisar pero AÚN NO pusheados  
**Próximo paso:** Tú revisa esta checklist, ejecuta los comandos, y cuando esté todo OK, me das el OK para stagear + commit formales.
