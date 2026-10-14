# Design: Agente Autónomo IDE (Autonomous Development Agent)

**Feature Name**: autonomous-ide-agent  
**Design Phase**: Architecture & Implementation Strategy  
**Last Updated**: 2026-10-13  
**Status**: Draft

---

## 1. Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                    LANDING-NEXT (`/ide`)                           │
│  ┌──────────────────────────────────────────────────────────────┐  │
│  │ IDE Dashboard: Generator, Full-Stack, Auto-Discovery, Debt  │  │
│  │ UI Components: Form, Timeline, Editor (Monaco), Terminal    │  │
│  └──────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘
                              │
                    HTTP POST (JSON)
                              │
       ┌──────────────────────┴──────────────────────┐
       │                                             │
┌──────▼─────────────────────┐       ┌──────────────▼──────┐
│  EXPRESS BACKEND            │       │  RUST SIDECAR       │
│  (puerto 3002)              │       │  (puerto 8080)      │
├─────────────────────────────┤       ├─────────────────────┤
│ /api/v1/autonomous/*        │       │ /api/v1/predictions │
│  - scaffold                 │       │  - analyze          │
│  - implement                │       │  - tech-radar       │
│  - analyze                  │       │  - risk-scoring     │
│  - debt                     │       │  - pattern-mining   │
│  - rollback                 │       └─────────────────────┘
├─────────────────────────────┤
│ Runtime Control:            │
│  - spawn npm/cargo/python   │
│  - health checks (3 svc)    │
│  - graceful shutdown        │
├─────────────────────────────┤
│ File Operations:            │
│  - read src/**/*            │
│  - write generated/**/*     │
│  - git diff, git log        │
└─────────────────────────────┘
       │         │         │
       │         │         │
  ┌────▼─┐  ┌───▼──┐  ┌──▼─────┐
  │ Next │  │Supabase│  │  Rust  │
  │ 3000 │  │Postgres│  │modules │
  └──────┘  └────────┘  └────────┘
```

### Key Components

1. **IDE UI** (`landing-next/src/app/ide/`): Orchestrates user interaction
2. **Autonomous Routes** (`server/routes/autonomous/`): Scaffolding, implementation, analysis
3. **Predictor Integration** (`server/services/predictorBridge.ts`): Calls Rust Sidecar
4. **Runtime Manager** (`server/services/runtimeManager.ts`): npm, cargo, python execution
5. **File Handler** (`server/services/fileHandler.ts`): Scaffolding, patching, verification

---

## 2. Data Flow (Happy Path)

### Flow A: App Scaffolding (`/ide/app-generator`)

```
User input (form)
  ↓
POST /api/v1/autonomous/scaffold { name, stack, verticals }
  ↓
Express: parseSpec() → validate name, stack, verticals
  ↓
Predictor: analyze("new full-stack app", tech stack) → risks, signals
  ↓
  ├─ Risk CRÍTICO? → reject, user fixes spec
  └─ Risk OK? → proceed
  ↓
AgentScaffold: create directory structure
  ├─ React app (Create React App / Next.js snippet)
  ├─ Express server (routes, services, auth)
  ├─ Rust module (if needed) in rust-sidecar/src/modules/
  ├─ SQL migrations (supabase/migrations/)
  ├─ .env.example (vars needed)
  ├─ package.json (with scripts)
  ├─ README.md (setup instructions)
  └─ tests/ (1 smoke test per layer)
  ↓
Verify: typecheck, lint, test (npm/cargo)
  ↓
  ├─ All GREEN? → return result to UI with timeline
  └─ RED? → auto-correct attempt 1
      ├─ Success? → retry from verify
      └─ Fail 3x? → report blocker to UI
  ↓
UI: display result, offer "Open in IDE" or "Deploy"
```

### Flow B: Feature Implementation (`/ide/full-stack`)

```
User input (feature spec, affected components)
  ↓
POST /api/v1/autonomous/implement { feature, files, acceptance_criteria }
  ↓
Express: parseFeature() → validate scope, list affected files
  ↓
Predictor: analyze(feature code proposal, module path) → tech radar, debt, risks
  ↓
  ├─ Security risk? Check RLS, auth
  ├─ Debt risk? Suggest refactor first
  └─ Pattern mismatch? Suggest alignment
  ↓
AgentImplement: modify files
  ├─ landing-next/src/app/dashboard/... (React)
  ├─ server/routes/... (Express endpoints)
  ├─ supabase/migrations/... (new columns/tables)
  ├─ rust-sidecar/src/modules/... (local-first logic)
  └─ tests/ (unit + integration)
  ↓
Verify: typecheck, lint, test, RLS policy validation
  ↓
  ├─ All GREEN? → return diff to UI
  └─ RED? → auto-correct (max 3 iterations)
  ↓
UI: display diff, timeline, Predictor signals, offer "Commit & Push" or "Undo"
```

### Flow C: Auto-Discovery (`/ide/auto-discovery`)

```
User: "Analyze our codebase"
  ↓
POST /api/v1/autonomous/analyze
  ↓
Express: scanRepository()
  ├─ Find all routes (server/routes/*)
  ├─ Find all React components (landing-next/src/app/*/page.tsx)
  ├─ Find all Rust modules (rust-sidecar/src/modules/*)
  ├─ Parse migrations (supabase/migrations/*)
  ├─ Extract auth flows, RLS policies
  └─ Count LOC, coverage %, complexity
  ↓
Predictor: analyzeArchitecture()
  ├─ Tech radar signals (adoption, risk, maturity)
  ├─ Deuda técnica (old patterns, duplicates, unmaintained)
  └─ Refactor opportunities
  ↓
UI: display map of codebase, highlight tech debt, offer "Start Refactor"
```

### Flow D: Rollback

```
User: "Undo last change"
  ↓
POST /api/v1/autonomous/rollback
  ↓
Express: git reset --soft HEAD~1
  ↓
  ├─ Restore files to previous state
  ├─ Save current attempt in decision log (audit trail)
  └─ Notify user
  ↓
UI: "Rolled back. Previous state restored. You can re-try differently."
```

---

## 3. Component Details

### 3.1 IDE UI (`landing-next/src/app/ide/`)

**Routes**:

- `/ide` — main dashboard with 4 panels
- `/ide/app-generator` — form to scaffold new app
- `/ide/full-stack` — form to implement feature
- `/ide/auto-discovery` — codebase analysis
- `/ide/technical-debt` — debt report + cleanup actions

**Panels** (all same page, tabs):

1. **Generator Panel**: Dropdown (stack), input (app name), button "Generate"
2. **Full-Stack Panel**: Textarea (spec), multiselect (components), button "Implement"
3. **Auto-Discovery Panel**: Button "Analyze", then display results
4. **Technical Debt Panel**: Display report, button "Cleanup"

**Timeline View** (visible during execution):

```
Start: 14:35:22 — Scaffolding co2-predictor app
  ├─ 14:35:25 — Created src/components/
  ├─ 14:35:26 — Created src/lib/
  ├─ 14:35:30 — Running typecheck...
  ├─ 14:35:35 — typecheck: PASS ✓
  ├─ 14:35:36 — Running lint...
  ├─ 14:35:38 — lint: PASS ✓
  ├─ 14:35:39 — Running tests...
  ├─ 14:35:45 — tests: PASS (18/18) ✓
End: 14:35:46 — DONE ✓

Status: DONE
Result: App ready in generated_apps/co2-predictor/
```

---

### 3.2 Express Routes (`server/routes/autonomous/`)

**Files to create**:

#### `server/routes/autonomous/scaffold.ts`

```typescript
POST /api/v1/autonomous/scaffold

Request:
{
  name: string,
  description: string,
  stack: "react-express-postgres" | "next-express-postgres" | "rust-only",
  verticals: string[],
  includes_ai: boolean,
  includes_billing: boolean
}

Response:
{
  status: "done" | "blocked",
  app_path: string,
  timeline: string[],
  verification: VerificationResult,
  predictor_analysis: PredictorAnalysis,
  error?: string,
  commit_message?: string
}
```

#### `server/routes/autonomous/implement.ts`

```typescript
POST /api/v1/autonomous/implement

Request:
{
  feature_name: string,
  feature_description: string,
  acceptance_criteria: string[],
  affected_paths: string[],
  backend_required: boolean,
  rust_required: boolean,
  db_required: boolean
}

Response:
{
  status: "done" | "blocked",
  diff: string,
  timeline: string[],
  verification: VerificationResult,
  predictor_analysis: PredictorAnalysis,
  files_affected: string[],
  error?: string
}
```

#### `server/routes/autonomous/analyze.ts`

```typescript
POST /api/v1/autonomous/analyze

Request: {}

Response:
{
  codebase_map: {
    routes: RouteInfo[],
    components: ComponentInfo[],
    modules: ModuleInfo[],
    migrations: MigrationInfo[]
  },
  tech_radar: RadarSignal[],
  technical_debt: DebtItem[],
  refactor_opportunities: Opportunity[]
}
```

#### `server/routes/autonomous/debt.ts`

```typescript
POST /api/v1/autonomous/debt

Request: {}

Response:
{
  modules_without_tests: string[],
  endpoints_without_auth: string[],
  circular_imports: string[],
  orphaned_todos: string[],
  estimated_cleanup_time_hours: number,
  recommended_cleanup_tasks: string[]
}
```

#### `server/routes/autonomous/rollback.ts`

```typescript
POST /api/v1/autonomous/rollback

Request: { commit_hash?: string }

Response:
{
  success: boolean,
  previous_state: string,
  decision_log_saved: string
}
```

---

### 3.3 Services (`server/services/`)

#### `autonomousAgent.ts`

```typescript
class AutonomousAgent {
  async scaffoldApp(spec: ScaffoldSpec): Promise<ScaffoldResult>;
  async implementFeature(spec: FeatureSpec): Promise<ImplementResult>;
  async analyzeCodebase(): Promise<CodebaseAnalysis>;
  async reportDebt(): Promise<DebtReport>;
  async rollback(hash?: string): Promise<void>;

  private async predict(proposal: string, context: string): Promise<PredictorAnalysis>;
  private async verify(path: string, type: 'app' | 'feature'): Promise<VerificationResult>;
  private async autoCorrect(error: Error, attempt: number): Promise<boolean>;
}
```

#### `runtimeManager.ts`

```typescript
class RuntimeManager {
  private processes: Map<string, ChildProcess> = new Map();
  private serializer: Mutex; // for Windows Cargo

  async startService(name: 'next' | 'express' | 'rust'): Promise<void>;
  async stopService(name: 'next' | 'express' | 'rust'): Promise<void>;
  async runCommand(cmd: string, cwd: string): Promise<CommandResult>;
  async waitForHealth(url: string, timeout: number): Promise<void>;
  async buildAndTest(path: string): Promise<VerificationResult>;
}
```

#### `fileHandler.ts`

```typescript
class FileHandler {
  async scaffold(template: string, targetPath: string): Promise<void>;
  async patchFile(path: string, search: string, replace: string): Promise<void>;
  async readDiff(): Promise<string>;
  async createMigration(tableName: string, columns: Column[]): Promise<string>;
  async rollbackFiles(hash: string): Promise<void>;
}
```

#### `predictorBridge.ts`

```typescript
class PredictorBridge {
  async analyze(
    code_proposal: string,
    module_path: string,
    feature_type: 'new' | 'enhancement' | 'bugfix'
  ): Promise<PredictorResponse>;

  private mapToRustPayload(proposal: string): RustPayload;
  private mapFromRustResponse(rust: any): PredictorResponse;
}
```

---

### 3.4 Verification Pipeline

**Sequence**:

1. **Typecheck** (fast): `npm run type-check` (0.5s)
2. **Lint** (fast): `npm run lint` (1s)
3. **Unit Tests** (medium): `npm run test` (5-10s)
4. **RLS Validation** (if SQL): compare policies with PR (2s)
5. **Rust Compile** (slow, optional): `cargo check --bin byebut-sidecar` (10-30s)

**Early exit**: if typecheck fails, don't run tests. Auto-correct typecheck errors first.

**Retry Logic**:

```
Attempt 1: run verification → if fail, analyze error
Attempt 2: auto-fix + retry
Attempt 3: auto-fix + retry
Attempt 4: blocker, report to user
```

---

### 3.5 Observable Timeline (Audit Trail)

**Stored at**: `server/logs/autonomous-{timestamp}.json`

```json
{
  "session_id": "uuid",
  "start_time": "2026-10-13T14:35:22Z",
  "feature": "scaffold co2-predictor",
  "status": "done",
  "timeline": [
    { "time": "14:35:22", "event": "Start", "details": "..." },
    { "time": "14:35:25", "event": "Scaffold", "details": "Created 12 files" },
    { "time": "14:35:30", "event": "Typecheck", "result": "PASS", "duration": "5s" },
    { "time": "14:35:36", "event": "Lint", "result": "PASS", "duration": "6s" },
    { "time": "14:35:45", "event": "Tests", "result": "PASS (18/18)", "coverage": 0.65 },
    { "time": "14:35:46", "event": "Done", "result": "SUCCESS" }
  ],
  "verification": { ... },
  "predictor_analysis": { ... },
  "diff_summary": {
    "files_created": 12,
    "files_modified": 0,
    "files_deleted": 0,
    "total_lines_added": 450,
    "total_lines_deleted": 0
  },
  "commit_message": "feat(generated): add co2-predictor app\n\n- Scaffolded React + Express + Postgres\n- 18 tests passing\n- Typecheck clean",
  "user_action": "pending"  // "commit", "rollback", "discard"
}
```

---

## 4. Error Handling Strategy

### Error Categories

| Category         | Example              | Handling                                          |
| ---------------- | -------------------- | ------------------------------------------------- |
| **Spec Invalid** | Stack not recognized | Reject early, explain to user                     |
| **Type Error**   | Missing import in TS | Auto-correct attempt 1: add import, recheck       |
| **Test Fail**    | Assertion mismatch   | Auto-correct attempt 2: debug test, update code   |
| **Compilation**  | Rust syntax error    | Auto-correct attempt 3: simplify logic, recompile |
| **External**     | Postgres unavailable | Fail gracefully, report blocker                   |
| **Permission**   | Can't write to fs    | Fail gracefully, suggest user intervention        |

### Auto-Correction Rules

```
TypeCheck Error:
  - "Cannot find module X" → add import
  - "is not assignable to type" → fix type annotation or logic
  - "Argument missing" → add parameter or default

Lint Error:
  - unused variable → remove
  - missing semicolon → add (auto-fixable)

Test Error:
  - Expected X, got Y → re-examine logic, possibly update test if assumption wrong
  - Timeout → increase timeout in test config

Rust Error:
  - lifetime issue → simplify lifetime bounds
  - borrow checker → refactor ownership
```

### When to Give Up

After 3 attempts, if still failing:

```
return {
  status: "blocked",
  error: "Auto-correction exhausted after 3 attempts",
  last_error: error,
  suggested_fix: "Check the file at ..., look for ...",
  user_can_: "edit manually, retry with different approach, rollback"
}
```

---

## 5. Security & Guardrails

### Prohibited Actions

Agente rechaza SIEMPRE:

- `rm -rf /` (destructive without backup)
- `git push -f origin main` (force push to main)
- Modify `.env` (read-only, use `.env.example` only)
- Change JWT secrets directly (use rotation endpoint)
- `ALTER TABLE DROP COLUMN` without reversible migration
- Add dependency without audit (check CVE, bundle size)

### Authorization Checks

```typescript
if (action === 'modify_db_schema') {
  if (!user.is_authenticated) return error('Auth required');
  if (!user.is_developer) return error('Developer role required');
  // proceed
}

if (action === 'force_push_main') {
  return error('Prohibited action');
}

if (action === 'execute_migration') {
  // Validate migration is reversible
  if (!migration.has_rollback) return error('Rollback required');
  // proceed
}
```

---

## 6. Integration Points

### Rust Sidecar `/api/v1/predictions/*`

- **Input**: code snippet + module path + feature type
- **Output**: tech radar signals, debt score, risk assessment, pattern match
- **Latency**: <500ms target (fallback local if timeout)

### Supabase RLS Policies

- **Validation**: after implementing feature that touches auth, verify RLS policies match intent
- **Tools**: test RLS with PostgREST client (fake JWT)

### Git Workflow

- **Commit messages**: auto-generated from timeline + decisions
- **Diff**: always available for review before pushing
- **Rollback**: `git reset --soft HEAD~1` + decision log

---

## 7. Testing Strategy

### Unit Tests

- Each service has test suite (`autonomousAgent.test.ts`, etc)
- Mock Predictor, fs, runtime

### Integration Tests

- Scaffold a small app, verify all layers created
- Implement a feature, verify diff is clean
- Rollback, verify previous state

### E2E Tests (Manual for now)

- User opens `/ide`, fills form, submits
- Verifies timeline appears, result is clickable
- Verifies app works in browser

---

## 8. Performance Targets

| Operation      | Target          | Why                                |
| -------------- | --------------- | ---------------------------------- |
| Scaffolding    | <2 min          | User sees progress, patience limit |
| Feature Impl   | <10 min         | Iteration cycles, feedback loops   |
| Auto-correct   | <5s per attempt | Retry quickly                      |
| Verification   | <30s            | Tests + compile, should be fast    |
| Predictor call | <500ms          | Real-time feedback, UX             |

---

**End of Design**
