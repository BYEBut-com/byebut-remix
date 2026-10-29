# Tasks: Agente Autónomo IDE Implementation

**Feature**: autonomous-ide-agent  
**Task List Status**: Draft  
**Last Updated**: 2026-10-13  
**Acceptance Command**:

```bash
npm run type-check && npm run lint && npm run test -- autonomous
```

---

## Phase 1: Foundation (Core Services)

### 1.1 Create RuntimeManager Service

**Goal**: Manage npm, cargo, python execution with health checks and Windows mutex  
**Files to create**:

- `server/services/runtimeManager.ts`

**Acceptance**:

- [ ] Class has methods: `startService(name)`, `stopService(name)`, `runCommand(cmd, cwd)`, `waitForHealth(url, timeout)`
- [ ] Windows Cargo mutex serialization via `cargo-serial.ps1` wrapper
- [ ] Health check for Next.js (GET /:3000/_health → 200)
- [ ] Health check for Express (GET :3002/api/v1/health → 200)
- [ ] Health check for Rust (GET :8080/health → 200)
- [ ] Graceful shutdown via SIGTERM/SIGINT
- [ ] Tests pass: `npm run test -- runtimeManager` (≥80% coverage)

**Non-Goals**:

- Monitoring/metrics collection
- Process auto-restart on crash
- Resource limits (CPU, memory)

---

### 1.2 Create FileHandler Service

**Goal**: Scaffold templates, patch files, manage migrations  
**Files to create**:

- `server/services/fileHandler.ts`

**Acceptance**:

- [ ] Methods: `scaffold(template, targetPath)`, `patchFile(path, search, replace)`, `readDiff()`, `createMigration(tableName, columns)`, `rollbackFiles(hash)`
- [ ] Scaffold creates directory structure (src/, test/, config)
- [ ] Patch file safely (no partial writes on failure)
- [ ] Read git diff without committing
- [ ] Create reversible SQL migrations
- [ ] Rollback uses git reset --soft
- [ ] Tests pass: `npm run test -- fileHandler`

**Non-Goals**:

- Custom template engine (use string interpolation)
- File compression/versioning

---

### 1.3 Create PredictorBridge Service

**Goal**: Bridge Express ↔ Rust Sidecar for analysis  
**Files to create**:

- `server/services/predictorBridge.ts`

**Acceptance**:

- [ ] Method: `analyze(code_proposal, module_path, feature_type)` → `PredictorResponse`
- [ ] Maps TypeScript proposal → Rust JSON payload
- [ ] Calls POST `/api/v1/predictions/analyze` on Rust Sidecar
- [ ] Timeout handling: <500ms target, fallback no-op if timeout
- [ ] Parses response: tech radar signals, debt score, risks
- [ ] Error handling: log + continue (never blocks scaffolding)
- [ ] Tests pass: `npm run test -- predictorBridge` (mock Rust server)

**Non-Goals**:

- Real-time prediction streaming
- Offline Predictor fallback

---

### 1.4 Create VerificationPipeline Service

**Goal**: Run typecheck, lint, tests, RLS validation in sequence  
**Files to create**:

- `server/services/verificationPipeline.ts`

**Acceptance**:

- [ ] Method: `verify(path, type)` → `VerificationResult` with typecheck, lint, tests, rust_compile
- [ ] Runs in order: typecheck → lint → unit tests → RLS checks (if SQL) → Rust compile (if Rust)
- [ ] Early exit: if typecheck fails, stop (don't run tests)
- [ ] Captures stdout, stderr, duration, pass/fail
- [ ] Formats result as JSON for UI display
- [ ] Tests pass: `npm run test -- verificationPipeline`

**Non-Goals**:

- E2E test execution
- Performance profiling

---

### 1.5 Create AutonomousAgent Core Service

**Goal**: Orchestrates all services for scaffolding, implementation, analysis, rollback  
**Files to create**:

- `server/services/autonomousAgent.ts`

**Acceptance**:

- [ ] Methods: `scaffoldApp(spec)`, `implementFeature(spec)`, `analyzeCodebase()`, `reportDebt()`, `rollback(hash?)`
- [ ] Each method returns `AgentResult` with timeline, verification, predictor_analysis, status
- [ ] Auto-correction loop: if verify fails, attempt fix 1, 2, 3 max
- [ ] Predictor consultation: analyze proposal, suggest, let agent decide
- [ ] Observable timeline: every step logged to array + JSON file
- [ ] Tests pass: `npm run test -- autonomousAgent` (mock all deps)

**Non-Goals**:

- Real implementation yet (stubs OK for now)
- Database transactions

---

## Phase 2: Express Routes (APIs)

### 2.1 Create Scaffolding Route

**Goal**: Expose POST /api/v1/autonomous/scaffold  
**Files to create**:

- `server/routes/autonomous/scaffold.ts`

**Acceptance**:

- [ ] Route: POST `/api/v1/autonomous/scaffold`
- [ ] Request validation: name (required), stack (enum), verticals (array), includes_ai (bool), includes_billing (bool)
- [ ] Calls `AutonomousAgent.scaffoldApp(spec)`
- [ ] Response: `{ status, app_path, timeline[], verification, predictor_analysis, error?, commit_message? }`
- [ ] Status codes: 200 (success), 400 (bad request), 422 (spec rejected), 500 (internal error)
- [ ] Tests pass: `npm run test -- scaffold.route`

**Non-Goals**:

- Actual app generation yet (OK to stub scaffolding)

---

### 2.2 Create Implementation Route

**Goal**: Expose POST /api/v1/autonomous/implement  
**Files to create**:

- `server/routes/autonomous/implement.ts`

**Acceptance**:

- [ ] Route: POST `/api/v1/autonomous/implement`
- [ ] Request validation: feature_name, description, acceptance_criteria, affected_paths, flags (backend_required, rust_required, db_required)
- [ ] Calls `AutonomousAgent.implementFeature(spec)`
- [ ] Response: `{ status, diff, timeline[], verification, predictor_analysis, files_affected, error? }`
- [ ] Status codes: 200, 400, 422, 500
- [ ] Tests pass

**Non-Goals**:

- Actual feature implementation yet

---

### 2.3 Create Analysis Route

**Goal**: Expose POST /api/v1/autonomous/analyze  
**Files to create**:

- `server/routes/autonomous/analyze.ts`

**Acceptance**:

- [ ] Route: POST `/api/v1/autonomous/analyze`
- [ ] Calls `AutonomousAgent.analyzeCodebase()`
- [ ] Response: `{ codebase_map, tech_radar[], technical_debt, refactor_opportunities }`
- [ ] Scans: routes, components, Rust modules, migrations
- [ ] Tests pass

**Non-Goals**:

- Caching results

---

### 2.4 Create Debt Report Route

**Goal**: Expose POST /api/v1/autonomous/debt  
**Files to create**:

- `server/routes/autonomous/debt.ts`

**Acceptance**:

- [ ] Route: POST `/api/v1/autonomous/debt`
- [ ] Calls `AutonomousAgent.reportDebt()`
- [ ] Response: modules_without_tests[], endpoints_without_auth[], orphaned_todos[], cleanup_time_hours, recommended_tasks[]
- [ ] Tests pass

**Non-Goals**:

- Auto-fixing debt

---

### 2.5 Create Rollback Route

**Goal**: Expose POST /api/v1/autonomous/rollback  
**Files to create**:

- `server/routes/autonomous/rollback.ts`

**Acceptance**:

- [ ] Route: POST `/api/v1/autonomous/rollback`
- [ ] Calls `AutonomousAgent.rollback(hash?)`
- [ ] Uses git reset --soft HEAD~1 (or specified hash)
- [ ] Saves decision log
- [ ] Response: `{ success, previous_state, decision_log_saved }`
- [ ] Tests pass

**Non-Goals**:

- Hard reset (soft only for safety)

---

### 2.6 Mount Routes in Express

**Goal**: Register all autonomous routes in server/index.ts  
**Files to modify**:

- `server/index.ts`

**Acceptance**:

- [ ] Import: `app.use('/api/v1/autonomous', autonomousRouter)`
- [ ] All 5 routes mounted and accessible
- [ ] Typecheck passes

**Non-Goals**:

- Rate limiting (apply later)

---

## Phase 3: IDE UI (Next.js Dashboard)

### 3.1 Create IDE Main Layout

**Goal**: Shell component for /ide with 4 panels/tabs  
**Files to create**:

- `landing-next/src/app/ide/layout.tsx`
- `landing-next/src/app/ide/page.tsx`

**Acceptance**:

- [ ] Layout: sidebar (navigation), main content area
- [ ] 4 main tabs: Generator, Full-Stack, Auto-Discovery, Debt
- [ ] Dark theme (#0B0F19) applied
- [ ] Navigation links work
- [ ] Typecheck passes

**Non-Goals**:

- Full component styling yet (basic layout OK)

---

### 3.2 Create Generator Panel Component

**Goal**: Form for /ide/app-generator  
**Files to create**:

- `landing-next/src/app/ide/app-generator/page.tsx`
- `landing-next/src/components/ide/GeneratorForm.tsx`
- `landing-next/src/components/ide/GeneratorTimeline.tsx`

**Acceptance**:

- [ ] Form inputs: app name, description, stack dropdown, verticals multiselect, checkboxes (AI, billing)
- [ ] Button "Generate" sends POST to /api/v1/autonomous/scaffold
- [ ] Timeline component displays events as they arrive
- [ ] Result display: success/error + option to "Open in Editor" or "Deploy"
- [ ] Typecheck passes
- [ ] Tests: GeneratorForm renders, form submits with validation

**Non-Goals**:

- Actual deployment button behavior yet

---

### 3.3 Create Full-Stack Panel Component

**Goal**: Form for /ide/full-stack  
**Files to create**:

- `landing-next/src/app/ide/full-stack/page.tsx`
- `landing-next/src/components/ide/ImplementForm.tsx`
- `landing-next/src/components/ide/ImplementTimeline.tsx`

**Acceptance**:

- [ ] Form inputs: feature name, description, acceptance criteria (textarea), affected paths (multiselect), flags
- [ ] Button "Implement" sends POST to /api/v1/autonomous/implement
- [ ] Timeline displays verification steps (typecheck, lint, tests)
- [ ] Result display: diff preview, Predictor signals, status
- [ ] Typecheck passes

**Non-Goals**:

- Inline diff viewer yet (text OK)

---

### 3.4 Create Auto-Discovery Panel Component

**Goal**: Display codebase map, tech radar, debt  
**Files to create**:

- `landing-next/src/app/ide/auto-discovery/page.tsx`
- `landing-next/src/components/ide/CodebaseMap.tsx`
- `landing-next/src/components/ide/TechRadar.tsx`

**Acceptance**:

- [ ] Button "Analyze Codebase" → calls POST /api/v1/autonomous/analyze
- [ ] Display results in tabs: Map (routes, components, modules), Radar (signals), Debt (items)
- [ ] Typecheck passes

**Non-Goals**:

- Interactive D3 radar visualization yet (text list OK)

---

### 3.5 Create Debt Report Panel Component

**Goal**: Display technical debt, cleanup recommendations  
**Files to create**:

- `landing-next/src/app/ide/technical-debt/page.tsx`
- `landing-next/src/components/ide/DebtReport.tsx`

**Acceptance**:

- [ ] Button "Report Debt" → calls POST /api/v1/autonomous/debt
- [ ] Display: modules without tests, endpoints without auth, orphaned TODOs, cleanup time estimate
- [ ] Optional "Start Cleanup" button (stub, no action yet)
- [ ] Typecheck passes

**Non-Goals**:

- Auto-cleanup execution

---

### 3.6 Create Timeline / Observable Component

**Goal**: Reusable component for displaying async progress  
**Files to create**:

- `landing-next/src/components/ide/Timeline.tsx`

**Acceptance**:

- [ ] Props: events (array of { time, event, details, result? })
- [ ] Displays as vertical list with timestamps
- [ ] Auto-scroll to latest event
- [ ] Color coding: info (gray), success (green), error (red), pending (yellow)
- [ ] Tests: renders, scrolls, colors correct
- [ ] Typecheck passes

**Non-Goals**:

- Animation transitions

---

### 3.7 Update Landing Navbar (Add IDE Link)

**Goal**: Expose /ide in navigation  
**Files to modify**:

- `landing-next/src/components/Navbar.tsx` (or relevant nav component)

**Acceptance**:

- [ ] Add link "IDE" (visible only to authenticated developers, OR always visible if it's internal)
- [ ] Link points to /ide
- [ ] Typecheck passes

**Non-Goals**:

- Permission checks (assume user can access if they navigate)

---

## Phase 4: Integration & Verification

### 4.1 Test All Services Together

**Goal**: Integration test: form → route → services → response  
**Files to create**:

- `server/tests/integration/autonomous.integration.test.ts`

**Acceptance**:

- [ ] Test: POST /api/v1/autonomous/scaffold with valid spec → 200 response
- [ ] Test: POST /api/v1/autonomous/implement with valid spec → 200 response
- [ ] Test: POST /api/v1/autonomous/analyze → 200 response
- [ ] Test: POST /api/v1/autonomous/debt → 200 response
- [ ] Test: auto-correction loop (verify fails → auto-fix → retry)
- [ ] All tests pass: `npm run test -- integration/autonomous`

**Non-Goals**:

- E2E browser tests yet

---

### 4.2 Typecheck & Lint Full Project

**Goal**: Ensure all changes pass quality gates  
**Acceptance**:

- [ ] `npm run type-check` → 0 errors in modified files
- [ ] `npm run lint` → 0 critical errors (warnings OK)
- [ ] `npm run test -- autonomous` → all new tests pass

**Command**:

```bash
npm run type-check && npm run lint && npm run test -- autonomous
```

---

### 4.3 Documentation

**Goal**: Document API contracts, usage examples  
**Files to create**:

- `docs/AUTONOMOUS_IDE_AGENT.md` (or update existing)

**Acceptance**:

- [ ] API reference: all 5 routes documented (request, response, examples)
- [ ] Usage guide: how to use IDE from user perspective
- [ ] Architecture diagram
- [ ] Troubleshooting section

**Non-Goals**:

- Video tutorials

---

### 4.4 Design Review & Approval

**Goal**: Verify design meets requirements before implementation  
**Acceptance**:

- [ ] Design doc (`design.md`) reviewed and approved by user/PM
- [ ] All AC acceptance criteria clarified
- [ ] No blockers for Phase 5 (full implementation)

---

## Phase 5: Full Implementation (Next Sprint)

### 5.1 Implement scaffoldApp() Method

**Goal**: Full app generation from spec  
**Files to modify**:

- `server/services/autonomousAgent.ts`

**Details**:

- Parse spec → validate stack
- Consult Predictor → get signals, risks
- Use FileHandler to create structure (src/, test/, config/)
- Generate React components from templates
- Generate Express routes from spec
- Generate migrations (if needed)
- Generate .env.example
- Create package.json with scripts
- Verify (typecheck, lint, test)
- Auto-correct up to 3x if needed
- Return result + timeline

---

### 5.2 Implement implementFeature() Method

**Goal**: Feature development in monorepo  
**Files to modify**:

- `server/services/autonomousAgent.ts`

**Details**:

- Parse feature spec + acceptance criteria
- Validate affected_paths are in-scope
- Consult Predictor
- Use FileHandler to modify existing files
- Create tests for feature
- Create migrations if needed
- Verify
- Auto-correct up to 3x if needed
- Return diff + timeline

---

### 5.3 Implement analyzeCodebase() Method

**Goal**: Codebase map + signals  
**Files to modify**:

- `server/services/autonomousAgent.ts`

**Details**:

- Scan server/routes/ → list routes
- Scan landing-next/src/app/ → list pages/components
- Scan rust-sidecar/src/modules/ → list modules
- Scan supabase/migrations/ → list tables
- Extract auth flows, RLS policies
- Count LOC, coverage %, complexity
- Consult Predictor for signals + debt
- Return structured map

---

### 5.4 Implement reportDebt() Method

**Goal**: Debt report + recommendations  
**Files to modify**:

- `server/services/autonomousAgent.ts`

**Details**:

- Find modules without tests (grep "*.test.ts")
- Find endpoints without auth (grep "POST /api" but no JWT check)
- Find orphaned TODOs (grep "TODO @" missing dueño)
- Find circular imports (static analysis or tool)
- Estimate cleanup time
- Suggest tasks
- Return report

---

### 5.5 Polish IDE UI & Make It Beautiful

**Goal**: Full UI implementation with styling  
**Files to modify**:

- All landing-next/src/app/ide/* components
- Tailwind classes, animations, responsiveness

---

### 5.6 Full E2E Testing

**Goal**: User opens IDE, does thing, verifies result  
**Tools**: Cypress or Playwright
**Tests**:

- Generate an app → verify it compiles
- Implement a feature → verify diff is clean
- Run analysis → verify results display
- Rollback → verify works

---

## Checklist for Completion

- [ ] All 5 services created + tested (Phase 1)
- [ ] All 5 routes created + tested (Phase 2)
- [ ] All IDE components created + typecheck passes (Phase 3)
- [ ] Integration tests pass + lint/typecheck clean (Phase 4)
- [ ] Design review completed + approved
- [ ] Documentation written
- [ ] Ready for Phase 5 full implementation sprint

---

**End of Tasks**
