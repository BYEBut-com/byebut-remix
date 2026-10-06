# Design: Autonomous App Creator for ByeBut Rust Agent

**Feature Name**: `autonomous-app-creator`  
**Owner**: Rust Sidecar (Autonomous Development Agent)  
**Status**: Design Phase  
**Date**: 2026-09-28

---

## Executive Summary

This design specifies a **3-layer architecture** for autonomous app creation in the Rust Sidecar:

1. **Layer 1 – Hybrid Checklist**: Linear core (landing → generator → backend → DB → dashboard) + modular details (tests, docs, polish)
2. **Layer 2 – Decision Tree**: Diagnostic engine for 5+ error types with auto-fix logic (mechanical) and architectural reporting
3. **Layer 3 – Embedded Tests**: Unit, E2E, and smoke tests embedded per module; orchestrated by `verify-app.ts`

The workflow is **atomic**: Either the app is fully production-ready (all tests PASS), or the Rust Agent reports exactly which module failed and why (with diagnosis and remediation options).

---

## 1. Architecture Overview

### 1.1 Three-Layer Model

```
┌─────────────────────────────────────────────────────────────┐
│  Layer 1: Hybrid Checklist (8 Steps)                        │
│  Linear Core: Landing → Generator → Backend → DB → Dashboard│
│  Modular Details: Tests, Linting, Docs (parallel/optional) │
└──────────────────┬──────────────────────────────────────────┘
                   │
┌──────────────────▼──────────────────────────────────────────┐
│  Layer 2: Decision Tree (Error Diagnosis & Auto-Fix)        │
│  Input: Error code/log from step X                          │
│  Output: Diagnosis + Auto-fix attempt OR abort with report  │
└──────────────────┬──────────────────────────────────────────┘
                   │
┌──────────────────▼──────────────────────────────────────────┐
│  Layer 3: Embedded Tests (Unit + E2E + Smoke)              │
│  Runs after each step; confirms step completion            │
│  Result: PASS/FAIL + diagnostic logs                       │
└─────────────────────────────────────────────────────────────┘
```

### 1.2 Design Rationale: Why 3 Layers?

| Layer             | Why                                         | Benefit                                               |
| ----------------- | ------------------------------------------- | ----------------------------------------------------- |
| **Checklist**     | Single source of truth for app completeness | Clear definition of "production-ready"                |
| **Decision Tree** | Automates diagnosis + auto-fix logic        | Rust Agent resolves 90%+ of errors without human help |
| **Tests**         | Embedded verification after each step       | Immediate feedback; prevents hidden failures          |

---

## 2. Layer 1: Hybrid Checklist Structure

### 2.1 Checklist Conceptual Flow

```
LINEAR CORE (Must complete in order; blocks if failed):
  Step 1: Landing Copy Exists
  Step 2: Template Mounted in Generator Config
  Step 3: Template Files Scaffolded (43-47 files)
  Step 4: Backend Endpoints Live (health check, data endpoints)
  Step 5: Database Migration Applied (schema + RLS)
  Step 6: Dashboard UI Renders (listing, create, download)
  Step 7: Type Safety & Linting Pass (no TS errors, no lint violations)

MODULAR DETAILS (Run parallel or after core; non-blocking):
  Step 8: E2E Tests Pass (happy path, error paths)
  Step 9: Documentation Generated (README, API docs)
  Step 10: No Dead Code (unused imports, exports)
```

**For MVP (Phase 1)**: Steps 1–7 are core. Step 8 is required for acceptance. Steps 9–10 are "nice-to-have".

### 2.2 Checklist JSON Schema

Each checklist is represented as a structured JSON file: `checklist-{template}.json`

```json
{
  "spec_version": "1.0",
  "template_name": "wellness",
  "feature_name": "autonomous-app-creator",
  "created_at": "2026-09-28T10:00:00Z",
  "status": "in_progress",
  "steps": [
    {
      "step_id": 1,
      "title": "Landing Copy Exists",
      "description": "Verify landing page copy for Wellness template is in codebase",
      "category": "core",
      "depends_on": [],
      "verification_command": "grep -r 'Wellness' landing-next/content/ || exit 1",
      "expected_output": "Landing copy found",
      "timeout_seconds": 5,
      "retry_limit": 1,
      "status": "pending",
      "error": null,
      "test_file": "tests/step-1-landing.test.ts",
      "auto_fix": {
        "enabled": false,
        "reason": "Manual content creation required"
      }
    },
    {
      "step_id": 2,
      "title": "Template Mounted in Generator Config",
      "description": "Verify template is registered in generatorEngine.ts config",
      "category": "core",
      "depends_on": [1],
      "verification_command": "grep -A 5 'wellness' server/services/generatorEngine.ts | grep -q 'template:' || exit 1",
      "expected_output": "Template config found",
      "timeout_seconds": 5,
      "retry_limit": 2,
      "status": "pending",
      "error": null,
      "test_file": "tests/step-2-template-config.test.ts",
      "auto_fix": {
        "enabled": true,
        "script": "npm run generate:template-config -- --template wellness",
        "description": "Auto-register template in config"
      }
    },
    {
      "step_id": 3,
      "title": "Template Files Scaffolded",
      "description": "Verify 43-47 template files were generated and exist",
      "category": "core",
      "depends_on": [2],
      "verification_command": "find generated-apps/ -name 'wellness-*' | wc -l | awk '{if ($1 >= 43 && $1 <= 47) exit 0; else exit 1}'",
      "expected_output": "Between 43-47 files",
      "timeout_seconds": 30,
      "retry_limit": 3,
      "status": "pending",
      "error": null,
      "test_file": "tests/step-3-scaffold.test.ts",
      "auto_fix": {
        "enabled": true,
        "script": "npm run generate:app -- --template wellness --force",
        "description": "Re-run generator with force flag"
      }
    },
    {
      "step_id": 4,
      "title": "Backend Endpoints Live",
      "description": "Verify backend health, data, and auth endpoints respond (not 500)",
      "category": "core",
      "depends_on": [3],
      "verification_command": "curl -f http://localhost:3002/api/v1/health && curl -f http://localhost:3002/api/v1/generator/status",
      "expected_output": "HTTP 200 OK",
      "timeout_seconds": 10,
      "retry_limit": 3,
      "status": "pending",
      "error": null,
      "test_file": "tests/step-4-backend.test.ts",
      "auto_fix": {
        "enabled": true,
        "script": "npm run dev:server -- --restart-on-error",
        "description": "Restart Express backend"
      }
    },
    {
      "step_id": 5,
      "title": "Database Migration Applied",
      "description": "Verify migration tables exist and RLS policies are enforced",
      "category": "core",
      "depends_on": [4],
      "verification_command": "psql $DATABASE_URL -c \"SELECT to_regclass('public.generated_apps');\"",
      "expected_output": "generated_apps",
      "timeout_seconds": 10,
      "retry_limit": 2,
      "status": "pending",
      "error": null,
      "test_file": "tests/step-5-db-migration.test.ts",
      "auto_fix": {
        "enabled": true,
        "script": "npm run db:migrate -- --latest",
        "description": "Apply pending Supabase migrations"
      }
    },
    {
      "step_id": 6,
      "title": "Dashboard UI Renders",
      "description": "Verify Next.js dashboard loads without errors and displays template",
      "category": "core",
      "depends_on": [3, 5],
      "verification_command": "curl -s http://localhost:3000/dashboard/apps | grep -q 'wellness' || exit 1",
      "expected_output": "Dashboard renders with template",
      "timeout_seconds": 15,
      "retry_limit": 2,
      "status": "pending",
      "error": null,
      "test_file": "tests/step-6-dashboard.test.ts",
      "auto_fix": {
        "enabled": true,
        "script": "npm run dev:frontend -- --restart-on-error",
        "description": "Restart Next.js frontend"
      }
    },
    {
      "step_id": 7,
      "title": "Type Safety & Linting Pass",
      "description": "Verify no TypeScript errors and all lint rules pass",
      "category": "core",
      "depends_on": [3],
      "verification_command": "npm run type-check && npm run lint -- --max-warnings 0",
      "expected_output": "No errors",
      "timeout_seconds": 60,
      "retry_limit": 2,
      "status": "pending",
      "error": null,
      "test_file": "tests/step-7-lint.test.ts",
      "auto_fix": {
        "enabled": true,
        "script": "npm run lint -- --fix && npm run type-check",
        "description": "Auto-fix linting violations and recheck types"
      }
    },
    {
      "step_id": 8,
      "title": "E2E Tests Pass",
      "description": "Run embedded E2E tests covering happy path and error handling",
      "category": "core",
      "depends_on": [4, 5, 6],
      "verification_command": "npm run test:e2e -- --template wellness",
      "expected_output": "All tests PASS",
      "timeout_seconds": 120,
      "retry_limit": 1,
      "status": "pending",
      "error": null,
      "test_file": "tests/step-8-e2e.test.ts",
      "auto_fix": {
        "enabled": false,
        "reason": "E2E tests require debugging; not auto-fixable"
      }
    }
  ],
  "summary": {
    "total_steps": 8,
    "completed_steps": 0,
    "failed_steps": 0,
    "current_step": 1,
    "overall_status": "pending"
  }
}
```

### 2.3 Step Details: Data Requirements

Each step needs these data inputs:

| Step          | Requires                                  | Source                   |
| ------------- | ----------------------------------------- | ------------------------ |
| 1 (Landing)   | Template slug (`wellness`), content paths | User request             |
| 2 (Mount)     | Template name, config file path           | Auto-derived from Step 1 |
| 3 (Scaffold)  | Generator command, file count range       | generatorEngine.ts docs  |
| 4 (Backend)   | Port (3002), endpoints list               | .env or hardcoded        |
| 5 (DB)        | Database URL, migration path              | DATABASE_URL env var     |
| 6 (Dashboard) | Port (3000), dashboard route              | .env or hardcoded        |
| 7 (Lint)      | Config files (eslint, tsconfig)           | Repo root files          |
| 8 (E2E)       | Test suite path, template flag            | tests/step-*.test.ts     |

### 2.4 Checklist Execution Model

```typescript
// Pseudo-code for checklist execution

async function executeChecklist(checklistPath: string) {
  const checklist = loadChecklist(checklistPath);

  for (const step of checklist.steps) {
    if (step.status === 'pending') {
      console.log(`[${step.step_id}] ${step.title}`);

      let success = false;
      for (let retry = 0; retry < step.retry_limit; retry++) {
        try {
          const result = await runCommand(step.verification_command, step.timeout_seconds);
          if (result.exitCode === 0) {
            success = true;
            step.status = 'passed';
            step.test_result = await runTest(step.test_file);
            break;
          }
        } catch (error) {
          step.error = error.message;

          // Attempt auto-fix if enabled
          if (step.auto_fix.enabled && retry < step.retry_limit - 1) {
            console.log(`  [Auto-fix] ${step.auto_fix.description}`);
            await runCommand(step.auto_fix.script);
            // Retry verification
            continue;
          }
        }
      }

      if (!success) {
        step.status = 'failed';
        // Call Decision Tree (Layer 2)
        const diagnosis = await diagnoseError(step);
        if (diagnosis.is_recoverable) {
          // Attempt recovery
          await attemptRecovery(step, diagnosis);
        } else {
          // Report and abort
          console.error(`Fatal: ${diagnosis.reason}`);
          return { success: false, failed_step: step, diagnosis };
        }
      }
    }
  }

  return { success: true, checklist };
}
```

---

## 3. Layer 2: Decision Tree (Error Diagnosis & Auto-Fix)

### 3.1 Error Classification System

The Decision Tree classifies errors into **5 primary types**:

| Error Type          | Example                                                 | Auto-fixable? | Action                                                    |
| ------------------- | ------------------------------------------------------- | ------------- | --------------------------------------------------------- |
| **Import-Missing**  | `Cannot find module 'lodash'`                           | ✅ Yes        | Run `npm install --save` + reinit                         |
| **Type-Error**      | `Property 'name' does not exist on type 'User'`         | ✅ Yes        | Run `npm run lint -- --fix` + recheck                     |
| **Endpoint-500**    | `POST /api/v1/generator/create-app` returns 500         | ⚠️ Partial    | Check logs; restart service; if fails → diagnostic report |
| **Schema-Mismatch** | `Column 'app_type' not found in table 'generated_apps'` | ❌ No         | Report: migration not applied or schema incompatible      |
| **Config-Missing**  | Template not found in generator config                  | ✅ Yes        | Auto-register template; reinit                            |

### 3.2 Decision Tree Flowchart

```
Input: Error from Step N
  │
  ├─ Parse error message → classify error type
  │
  ├─ IF error_type == "IMPORT_MISSING"
  │  └─ Run: npm install --save {package}
  │     └─ Retry step N
  │        └─ IF success → continue to next step
  │        └─ IF fail → escalate to ARCHITECTURAL
  │
  ├─ IF error_type == "TYPE_ERROR"
  │  └─ Run: npm run lint -- --fix
  │     └─ Run: npm run type-check
  │        └─ IF success → continue to next step
  │        └─ IF fail → report specific type errors (require manual fix)
  │
  ├─ IF error_type == "ENDPOINT_500"
  │  └─ Check error logs: tail -f server.log | grep ERROR
  │  └─ IF "Cannot connect" → restart Express service
  │     └─ Retry step N
  │        └─ IF success → continue
  │        └─ IF fail → report endpoint code review required
  │  └─ IF "CORS error" → check CORS config
  │  └─ IF "Database error" → check DB migration (escalate to SCHEMA_MISMATCH)
  │
  ├─ IF error_type == "SCHEMA_MISMATCH"
  │  └─ Check: does column exist in table?
  │  └─ Check: are RLS policies correct?
  │  └─ IF migration not applied → suggest: npm run db:migrate -- --latest
  │  └─ IF policy wrong → escalate to ARCHITECTURAL (manual fix required)
  │
  ├─ IF error_type == "CONFIG_MISSING"
  │  └─ Auto-register template in generatorEngine.ts config
  │  └─ Retry generator scaffold command
  │     └─ IF success → continue to next step
  │     └─ IF fail → report config structure mismatch
  │
  └─ IF all auto-fix attempts fail OR error is ARCHITECTURAL
     └─ Compile diagnosis report with:
        • Error type and classification
        • Root cause analysis
        • Recommended remediation steps
        • Logs and stack traces
        • Point of failure (which step, which file)
```

### 3.3 Error Diagnosis Data Structure

Each error gets a diagnostic object:

```typescript
interface ErrorDiagnosis {
  // Identification
  error_id: string; // Unique identifier
  timestamp: string; // When error occurred
  step_id: number; // Which step failed

  // Classification
  error_type:
    'import-missing' | 'type-error' | 'endpoint-500' | 'schema-mismatch' | 'config-missing';
  severity: 'critical' | 'warning';

  // Evidence
  error_message: string; // Full error text
  stack_trace?: string; // If available
  context: {
    file_path: string;
    line_number?: number;
    command_executed: string;
    exit_code: number;
  };

  // Diagnosis
  root_cause: string; // What caused the error
  is_recoverable: boolean; // Can Rust Agent fix it?
  is_mechanical: boolean; // Auto-fixable vs architectural

  // Remediation
  suggested_fixes: {
    fix_id: string;
    description: string;
    command: string;
    estimated_time_seconds: number;
    success_criteria: string;
  }[];

  // Retry logic
  retry_count: number;
  max_retries: number;
  can_retry: boolean;

  // Report
  severity_emoji: string; // 🔴 🟡 🟢
  human_summary: string; // For user display
}
```

### 3.4 Auto-Fix Logic for Mechanical Errors

**For IMPORT_MISSING**:

```typescript
async function fixImportMissing(diagnosis: ErrorDiagnosis) {
  // Extract package name from error
  const packageMatch = diagnosis.error_message.match(/Cannot find module '([^']+)'/);
  if (!packageMatch) return null;

  const packageName = packageMatch[1];

  // Run npm install
  await execCommand(`npm install --save ${packageName}`);

  // Clear require cache (if Node.js)
  // Re-run verification
  return await runVerification(step);
}
```

**For TYPE_ERROR**:

```typescript
async function fixTypeError(diagnosis: ErrorDiagnosis) {
  // Run ESLint auto-fix
  await execCommand(`npm run lint -- --fix`);

  // Re-run type-check
  const typeCheckResult = await execCommand(`npm run type-check`);

  if (typeCheckResult.exitCode !== 0) {
    // Some errors can't be auto-fixed; report them
    return {
      success: false,
      remaining_errors: parseTypeCheckOutput(typeCheckResult.stdout),
      requires_manual_fix: true,
    };
  }

  return await runVerification(step);
}
```

**For CONFIG_MISSING**:

```typescript
async function fixConfigMissing(diagnosis: ErrorDiagnosis) {
  // Auto-register template in generatorEngine.ts
  const generatorConfig = require('server/services/generatorEngine.ts');

  const templateName = extractTemplateNameFromError(diagnosis.error_message);

  // Add to config (append to templates array)
  generatorConfig.templates[templateName] = {
    files: 43,
    paths: [/* ... */],
    // ... other config
  };

  // Write config back
  await writeGeneratorConfig(generatorConfig);

  // Retry generator scaffold
  return await runVerification(step);
}
```

### 3.5 Max 3 Retries Rationale

| Retry       | Action                                  | Why                                                      |
| ----------- | --------------------------------------- | -------------------------------------------------------- |
| **1**       | Auto-fix (mechanical) + retry           | Catches typos, missing deps, simple config issues        |
| **2**       | Restart service (if applicable) + retry | Catches transient failures (service down, port conflict) |
| **3**       | Advanced diagnostics + last attempt     | One final chance to resolve via logging/inspection       |
| **After 3** | Escalate to user with diagnosis         | Architectural issues need human judgment                 |

**Rationale**: 3 retries balances safety (doesn't loop forever) with thoroughness (catches flaky services, eventual consistency issues).

---

## 4. Layer 3: Embedded Tests

### 4.1 Test Suite Organization

Tests are organized by step, stored in `tests/autonomous-app-creator/`:

```
tests/
  autonomous-app-creator/
    step-1-landing.test.ts           # Test: landing copy exists
    step-2-template-config.test.ts    # Test: template mounted
    step-3-scaffold.test.ts           # Test: files generated
    step-4-backend.test.ts            # Test: endpoints live
    step-5-db-migration.test.ts       # Test: DB schema
    step-6-dashboard.test.ts          # Test: UI renders
    step-7-lint.test.ts               # Test: type-safe & linted
    step-8-e2e.test.ts                # Test: end-to-end flow
    fixtures/
      landing-copy-wellness.json      # Mock landing data
      template-config-wellness.json   # Mock template config
      generated-app-wellness.zip      # Sample generated app
    helpers/
      verify-cli.ts                   # Helper: run CLI commands
      check-endpoints.ts              # Helper: probe API endpoints
      check-db.ts                     # Helper: query database
      check-imports.ts                # Helper: scan imports
```

### 4.2 Test File Template: Unit Tests

**Example: `step-1-landing.test.ts`**

```typescript
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

describe('Step 1: Landing Copy Exists', () => {
  let landingPath: string;

  beforeAll(() => {
    // Locate landing content directory
    landingPath = join(process.cwd(), 'landing-next', 'content', 'templates');
  });

  /**
   * Property 1: Landing copy file exists
   * For any template name (wellness, parental, co2),
   * a corresponding landing copy file should exist in the content directory
   * **Validates: Requirements 3.1**
   */
  it('should have landing copy for wellness template', () => {
    const files = readdirSync(landingPath);
    expect(files).toContain('wellness.json');
  });

  /**
   * Property 2: Landing copy is valid JSON
   * For any template's landing copy file,
   * parsing it as JSON should succeed without errors
   * **Validates: Requirements 3.1**
   */
  it('should have valid JSON structure', () => {
    const content = readFileSync(join(landingPath, 'wellness.json'), 'utf-8');
    expect(() => JSON.parse(content)).not.toThrow();
  });

  /**
   * Property 3: Landing copy contains required fields
   * For any landing copy object,
   * it should have title, description, features, cta fields
   * **Validates: Requirements 3.1**
   */
  it('should contain required fields', () => {
    const content = readFileSync(join(landingPath, 'wellness.json'), 'utf-8');
    const landing = JSON.parse(content);

    expect(landing).toHaveProperty('title');
    expect(landing).toHaveProperty('description');
    expect(landing).toHaveProperty('features');
    expect(landing).toHaveProperty('cta');
  });

  /**
   * Property 4: Landing copy does not contain sensitive data
   * For any landing copy text (title, description, features),
   * it should not contain hardcoded secrets, API keys, or tokens
   * **Validates: Requirements 3.5**
   */
  it('should not contain hardcoded secrets', () => {
    const content = readFileSync(join(landingPath, 'wellness.json'), 'utf-8');
    const landing = JSON.parse(content);
    const landingText = JSON.stringify(landing).toLowerCase();

    expect(landingText).not.toMatch(/sk_live|sk_test|api[_-]?key|secret|password/i);
  });
});
```

### 4.3 Test File Template: API Integration Tests

**Example: `step-4-backend.test.ts`**

```typescript
import { describe, it, expect, beforeAll } from 'vitest';
import fetch from 'node-fetch';

describe('Step 4: Backend Endpoints Live', () => {
  const backendUrl = 'http://localhost:3002';
  const timeout = 10000; // 10 seconds

  beforeAll(async () => {
    // Wait for backend to be ready
    let retries = 10;
    while (retries > 0) {
      try {
        const response = await fetch(`${backendUrl}/api/v1/health`, { timeout });
        if (response.ok) break;
      } catch {
        retries--;
        await new Promise((r) => setTimeout(r, 500));
      }
    }
  });

  /**
   * Property 1: Health endpoint responds with 200 OK
   * For any request to /api/v1/health,
   * the response should have status 200 and include service status
   * **Validates: Requirements 3.2**
   */
  it('should have health endpoint returning 200', async () => {
    const response = await fetch(`${backendUrl}/api/v1/health`, { timeout });
    expect(response.status).toBe(200);

    const data = await response.json();
    expect(data).toHaveProperty('status', 'ok');
  });

  /**
   * Property 2: Generator status endpoint responds
   * For any request to /api/v1/generator/status,
   * the response should have status 200 and include templates list
   * **Validates: Requirements 3.2**
   */
  it('should have generator status endpoint', async () => {
    const response = await fetch(`${backendUrl}/api/v1/generator/status`, { timeout });
    expect(response.status).toBe(200);

    const data = await response.json();
    expect(data).toHaveProperty('templates');
    expect(Array.isArray(data.templates)).toBe(true);
  });

  /**
   * Property 3: App creation endpoint is mounted
   * For any request to /api/v1/generator/create-app,
   * the endpoint should be available and respond (not 404)
   * **Validates: Requirements 3.2**
   */
  it('should have app creation endpoint', async () => {
    const response = await fetch(`${backendUrl}/api/v1/generator/create-app`, {
      method: 'OPTIONS', // Just check if endpoint exists
      timeout,
    });
    // Accept 200 (CORS preflight) or 405 (method not allowed) or 400 (bad request)
    expect([200, 405, 400, 501]).toContain(response.status);
    expect(response.status).not.toBe(404);
  });

  /**
   * Property 4: No endpoint returns 500 Internal Server Error
   * For any critical endpoint (health, status, auth),
   * the response should never be 500
   * **Validates: Requirements 3.5**
   */
  it('should not return 500 on health check', async () => {
    const response = await fetch(`${backendUrl}/api/v1/health`);
    expect(response.status).not.toBe(500);
  });
});
```

### 4.4 Test File Template: Database Tests

**Example: `step-5-db-migration.test.ts`**

```typescript
import { describe, it, expect, beforeAll } from 'vitest';
import { createClient } from '@supabase/supabase-js';

describe('Step 5: Database Migration Applied', () => {
  let db: any;

  beforeAll(() => {
    const url = process.env.SUPABASE_URL || '';
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    db = createClient(url, key);
  });

  /**
   * Property 1: generated_apps table exists
   * For any database connection,
   * querying information_schema should confirm generated_apps table exists
   * **Validates: Requirements 3.1, 3.3**
   */
  it('should have generated_apps table', async () => {
    const { data, error } = await db.from('generated_apps').select('id').limit(1);

    // If table doesn't exist, Supabase returns an error with code "PGRST116"
    if (error && error.code === 'PGRST116') {
      throw new Error('Table generated_apps does not exist');
    }

    // Success: table exists (even if empty)
    expect(error).toBeNull();
  });

  /**
   * Property 2: generated_apps has required columns
   * For any newly created generated_apps table,
   * it should have id, user_id, template, status, created_at columns
   * **Validates: Requirements 3.1**
   */
  it('should have required columns', async () => {
    // Query information_schema
    const { data, error } = await db.rpc('get_table_columns', {
      table_name: 'generated_apps',
    });

    if (error) throw error;

    const columnNames = data.map((col: any) => col.column_name);
    expect(columnNames).toContain('id');
    expect(columnNames).toContain('user_id');
    expect(columnNames).toContain('template');
    expect(columnNames).toContain('status');
    expect(columnNames).toContain('created_at');
  });

  /**
   * Property 3: RLS policies are enforced
   * For any select/insert/update on generated_apps,
   * the query should respect user_id isolation (row-level security)
   * **Validates: Requirements 3.1, 3.5**
   */
  it('should enforce RLS policies', async () => {
    // Check RLS is enabled
    const { data, error } = await db.rpc('check_rls_enabled', {
      table_name: 'generated_apps',
    });

    if (error) throw error;

    expect(data).toBe(true);
  });
});
```

### 4.5 Test File Template: E2E Tests

**Example: `step-8-e2e.test.ts` (Happy Path + Error Handling)**

```typescript
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fetch from 'node-fetch';

describe('Step 8: E2E Flow - Create & Verify Wellness App', () => {
  const backendUrl = 'http://localhost:3002';
  const frontendUrl = 'http://localhost:3000';
  let appId: string | null = null;
  let authToken: string = '';

  beforeAll(async () => {
    // Mock auth (in real scenario, get JWT from auth provider)
    authToken = process.env.TEST_AUTH_TOKEN || 'test-token-123';
  });

  afterAll(async () => {
    // Cleanup: delete test app
    if (appId) {
      await fetch(`${backendUrl}/api/v1/generator/apps/${appId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
    }
  });

  /**
   * Property 1: Happy Path - Create app, verify it exists, download package
   * For any valid create-app request (template: wellness, name: TestApp),
   * the system should create the app, store it, and provide download link
   * **Validates: Requirements 3.1, 3.2, 3.3**
   */
  it('should complete happy path: create → verify → download', async () => {
    // 1. Create app
    const createResponse = await fetch(`${backendUrl}/api/v1/generator/create-app`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        template: 'wellness',
        name: 'E2E-Test-App',
        customization: {},
      }),
    });

    expect(createResponse.status).toBe(200);
    const createData = await createResponse.json();
    appId = createData.app_id;
    expect(appId).toBeDefined();

    // 2. Verify app was stored
    const listResponse = await fetch(`${backendUrl}/api/v1/generator/apps`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });

    expect(listResponse.status).toBe(200);
    const listData = await listResponse.json();
    const app = listData.apps.find((a: any) => a.id === appId);
    expect(app).toBeDefined();
    expect(app.status).toBe('ready');

    // 3. Download package
    const downloadResponse = await fetch(`${backendUrl}/api/v1/generator/apps/${appId}/download`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });

    expect(downloadResponse.status).toBe(200);
    expect(downloadResponse.headers.get('content-type')).toContain('zip');
  });

  /**
   * Property 2: Error Handling - Invalid template returns 400
   * For any create-app request with invalid template name,
   * the system should reject with HTTP 400 and error message
   * **Validates: Requirements 3.3**
   */
  it('should reject invalid template with 400', async () => {
    const response = await fetch(`${backendUrl}/api/v1/generator/create-app`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        template: 'invalid-template-xyz',
        name: 'Test',
        customization: {},
      }),
    });

    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.error).toBeDefined();
    expect(data.error.message).toMatch(/template|invalid/i);
  });

  /**
   * Property 3: Dashboard UI displays created apps
   * For any created app that was successfully saved,
   * the dashboard UI should render it in the apps list
   * **Validates: Requirements 3.1, 3.4**
   */
  it('should display app in dashboard', async () => {
    // Create an app first
    const createResponse = await fetch(`${backendUrl}/api/v1/generator/create-app`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        template: 'wellness',
        name: 'Dashboard-Test-App',
        customization: {},
      }),
    });

    const createData = await createResponse.json();
    const testAppId = createData.app_id;

    // Navigate to dashboard and check if app is visible
    // (In real scenario, use browser automation tool like Playwright)
    const dashboardResponse = await fetch(`${frontendUrl}/dashboard/apps`);
    expect(dashboardResponse.status).toBe(200);

    const html = await dashboardResponse.text();
    expect(html).toContain('Dashboard-Test-App');

    // Cleanup
    await fetch(`${backendUrl}/api/v1/generator/apps/${testAppId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
  });
});
```

### 4.6 How Tests Integrate with Checklist

Each test is tied to a step:

```json
{
  "step_id": 4,
  "title": "Backend Endpoints Live",
  "test_file": "tests/step-4-backend.test.ts",
  "test_execution": {
    "command": "npm run test -- tests/autonomous-app-creator/step-4-backend.test.ts",
    "timeout_seconds": 30,
    "required_for_step_pass": true,
    "expected_output": "All tests PASS"
  }
}
```

After a step passes verification command, the checklist runner automatically executes the corresponding test file. If the test fails, the step is marked as failed and enters the Decision Tree.

---

## 5. Verification Command: `verify-app.ts`

### 5.1 Overview

The `verify-app.ts` script is the main entry point for Rust Agent to verify an app. It orchestrates all three layers.

### 5.2 Script Signature

```bash
# From Rust Agent or CLI
npm run verify:app -- \
  --template wellness \
  --verbose \
  --report-file report-wellness-2026-09-28.json
```

### 5.3 Implementation

**File: `scripts/verify-app.ts`**

```typescript
#!/usr/bin/env node

import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';
import chalk from 'chalk';

interface VerifyOptions {
  template: string;
  verbose: boolean;
  reportFile?: string;
}

interface VerifyResult {
  success: boolean;
  template: string;
  timestamp: string;
  steps_passed: number;
  steps_failed: number;
  total_steps: number;
  checklist_path: string;
  errors: any[];
  report_url?: string;
}

async function verifyApp(options: VerifyOptions): Promise<VerifyResult> {
  const checklistPath = `.kiro/specs/autonomous-app-creator/checklists/checklist-${options.template}.json`;

  if (!fs.existsSync(checklistPath)) {
    throw new Error(`Checklist not found: ${checklistPath}`);
  }

  const checklist = JSON.parse(fs.readFileSync(checklistPath, 'utf-8'));

  console.log(chalk.cyan(`\n🚀 Starting verification for template: ${options.template}`));
  console.log(chalk.cyan(`📋 Checklist path: ${checklistPath}\n`));

  const result: VerifyResult = {
    success: true,
    template: options.template,
    timestamp: new Date().toISOString(),
    steps_passed: 0,
    steps_failed: 0,
    total_steps: checklist.steps.length,
    checklist_path,
    errors: [],
  };

  // Execute each step
  for (const step of checklist.steps) {
    console.log(chalk.blue(`\n[Step ${step.step_id}] ${step.title}`));
    console.log(chalk.gray(`   ${step.description}`));

    try {
      // Run verification command
      if (options.verbose) {
        console.log(chalk.gray(`   Command: ${step.verification_command}`));
      }

      const output = execSync(step.verification_command, {
        timeout: step.timeout_seconds * 1000,
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      if (options.verbose) {
        console.log(chalk.gray(`   Output: ${output.toString().slice(0, 100)}`));
      }

      // Run associated test
      console.log(chalk.gray(`   Running test: ${step.test_file}`));
      execSync(`npm run test -- ${step.test_file}`, {
        timeout: 60000,
        stdio: 'inherit',
      });

      step.status = 'passed';
      result.steps_passed++;
      console.log(chalk.green(`   ✓ PASS`));
    } catch (error: any) {
      step.status = 'failed';
      step.error = error.message;
      result.steps_failed++;
      result.success = false;

      console.log(chalk.red(`   ✗ FAIL`));
      console.log(chalk.red(`   Error: ${error.message.slice(0, 200)}`));

      // Try auto-fix if enabled
      if (step.auto_fix.enabled && step.retry_limit > 0) {
        console.log(chalk.yellow(`   [Auto-fix] Attempting: ${step.auto_fix.script}`));

        try {
          execSync(step.auto_fix.script, { timeout: 60000 });

          // Retry verification
          console.log(chalk.yellow(`   [Retry] Re-running verification...`));
          execSync(step.verification_command, {
            timeout: step.timeout_seconds * 1000,
          });

          step.status = 'passed';
          step.error = null;
          result.steps_passed++;
          result.steps_failed--;
          result.success = result.steps_failed === 0;
          console.log(chalk.green(`   ✓ PASS (after auto-fix)`));
        } catch (fixError: any) {
          console.log(chalk.red(`   [Auto-fix] Failed: ${fixError.message.slice(0, 100)}`));
          result.errors.push({
            step_id: step.step_id,
            error_type: 'auto-fix-failed',
            original_error: error.message,
            fix_error: fixError.message,
          });
        }
      } else {
        result.errors.push({
          step_id: step.step_id,
          error_type: 'verification-failed',
          error: error.message,
        });
      }
    }
  }

  // Summary
  console.log(chalk.cyan(`\n\n📊 Verification Summary`));
  console.log(chalk.cyan(`   Passed: ${result.steps_passed}/${result.total_steps}`));
  console.log(chalk.cyan(`   Failed: ${result.steps_failed}/${result.total_steps}`));

  if (result.success) {
    console.log(chalk.green(`\n✅ All steps passed! App is production-ready.`));
  } else {
    console.log(chalk.red(`\n❌ Verification failed. Review errors above.`));
  }

  // Save report
  if (options.reportFile) {
    fs.writeFileSync(options.reportFile, JSON.stringify(result, null, 2));
    console.log(chalk.gray(`\n📄 Report saved: ${options.reportFile}`));
    result.report_url = options.reportFile;
  }

  return result;
}

// CLI Entry Point
const args = process.argv.slice(2);
const options: VerifyOptions = {
  template: args[args.indexOf('--template') + 1] || 'wellness',
  verbose: args.includes('--verbose'),
  reportFile: args[args.indexOf('--report-file') + 1],
};

verifyApp(options)
  .then((result) => {
    process.exit(result.success ? 0 : 1);
  })
  .catch((error) => {
    console.error(chalk.red(`Fatal: ${error.message}`));
    process.exit(1);
  });
```

### 5.4 Example Output

```
🚀 Starting verification for template: wellness
📋 Checklist path: .kiro/specs/autonomous-app-creator/checklists/checklist-wellness.json

[Step 1] Landing Copy Exists
   ✓ PASS

[Step 2] Template Mounted in Generator Config
   ✓ PASS

[Step 3] Template Files Scaffolded
   ✓ PASS

[Step 4] Backend Endpoints Live
   ✗ FAIL
   Error: curl: (7) Failed to connect to port 3002: Connection refused
   [Auto-fix] Attempting: npm run dev:server -- --restart-on-error
   [Retry] Re-running verification...
   ✓ PASS (after auto-fix)

[Step 5] Database Migration Applied
   ✓ PASS

[Step 6] Dashboard UI Renders
   ✓ PASS

[Step 7] Type Safety & Linting Pass
   ✓ PASS

[Step 8] E2E Tests Pass
   ✓ PASS

📊 Verification Summary
   Passed: 8/8
   Failed: 0/8

✅ All steps passed! App is production-ready.

📄 Report saved: report-wellness-2026-09-28.json
```

---

## 6. Integration with Rust Agent

### 6.1 Rust Agent Workflow

The Rust Sidecar (Autonomous Development Agent) follows this workflow:

```
1. User/API Request arrives: "Create Wellness App"
   └─ Input: template name, customization params

2. Rust Agent loads checklist
   └─ File: .kiro/specs/autonomous-app-creator/checklists/checklist-{template}.json

3. For each step in checklist:
   a) Execute verification command
   b) Parse output; classify errors (Layer 2)
   c) If error: attempt auto-fix; retry (max 3 times)
   d) If success: run embedded test
   e) Record step status + logs

4. If all steps pass:
   └─ Return { success: true, app_id, download_url }

5. If any step fails (after 3 retries):
   └─ Compile diagnosis report + logs
   └─ Return { success: false, failed_step, diagnosis, recommendations }
```

### 6.2 Rust FFI Bridge

**File: `rust-sidecar/src/modules/app_verifier.rs`**

```rust
use serde_json::{json, Value};
use std::process::Command;
use std::path::Path;

#[derive(Debug, Serialize, Deserialize)]
pub struct VerificationResult {
    pub success: bool,
    pub template: String,
    pub steps_passed: u32,
    pub steps_failed: u32,
    pub errors: Vec<String>,
    pub report: Option<String>,
}

pub async fn verify_app(template: &str, verbose: bool) -> Result<VerificationResult, String> {
    // Call verify-app.ts via Node.js subprocess
    let output = Command::new("npm")
        .args(&["run", "verify:app", "--", "--template", template])
        .arg(if verbose { "--verbose" } else { "" })
        .arg("--report-file")
        .arg(format!("report-{}-{}.json", template, chrono::Local::now().format("%Y%m%d_%H%M%S")))
        .output()
        .map_err(|e| format!("Failed to run verify-app: {}", e))?;

    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).to_string());
    }

    // Parse report
    let report_content = String::from_utf8_lossy(&output.stdout);
    let result: VerificationResult = serde_json::from_str(&report_content)
        .map_err(|e| format!("Failed to parse verification report: {}", e))?;

    Ok(result)
}
```

### 6.3 API Endpoint in Express

**File: `server/routes/generator.ts` (new endpoint)**

```typescript
// POST /api/v1/generator/verify-app
router.post('/verify-app', authenticateUser, async (req, res) => {
  try {
    const { template } = req.body;

    if (!template) {
      return res.status(400).json({ error: 'template is required' });
    }

    console.log(`[Generator] Verifying app: ${template}`);

    // Call Rust Agent via subprocess or HTTP
    const result = await rustAgent.verifyApp(template, { verbose: true });

    if (result.success) {
      res.json({
        success: true,
        message: 'App verification passed',
        template,
        steps_passed: result.steps_passed,
        report_url: result.report_url,
      });
    } else {
      res.status(422).json({
        success: false,
        message: 'App verification failed',
        template,
        failed_step: result.failed_step,
        diagnosis: result.diagnosis,
        recommendations: result.recommendations,
        report_url: result.report_url,
      });
    }
  } catch (error: any) {
    console.error('[Generator] Verification error:', error);
    res.status(500).json({ error: error.message });
  }
});
```

---

## 7. Design Decisions & Rationale

### 7.1 Why 3 Layers?

| Design Choice       | Alternative                     | Trade-off                                |
| ------------------- | ------------------------------- | ---------------------------------------- |
| **Checklist Layer** | Implicit verification (no spec) | Clarity + reproducibility vs flexibility |
| **Decision Tree**   | Random retry (no logic)         | Efficient debugging vs simple code       |
| **Tests Layer**     | Post-deployment validation      | Fast feedback vs production surprises    |

**Decision**: 3 layers provide **clarity** (what needs to be done), **efficiency** (diagnose + fix automatically), and **safety** (tests before claiming success).

### 7.2 Why Hybrid (Core + Modular)?

**Hybrid Model**:

- Linear core (Steps 1–7): Must complete in order; all critical
- Modular details (Step 8+): Can run in parallel; non-blocking

**Rationale**:

- Core ensures app is functional (endpoints live, DB synced, no crashes)
- Details ensure quality (tests pass, code clean, docs ready)
- If core fails: app is broken; agent aborts
- If details fail: app is usable; agent warns but doesn't block

**Example**: If tests fail but endpoints are live, the app is deployable; the agent warns "tests incomplete" but doesn't fail verification.

### 7.3 Why Max 3 Retries?

| Retry | Purpose              | Example Fix Time                       |
| ----- | -------------------- | -------------------------------------- |
| 1     | Mechanical auto-fix  | 5–10 sec (npm install, lint fix)       |
| 2     | Service restart      | 10–30 sec (kill & restart Express)     |
| 3     | Advanced diagnostics | 30–60 sec (check logs, inspect config) |

After 3 retries (approx. 2–3 minutes), if still failing, the issue is likely architectural and needs human review. Prevents infinite loops.

### 7.4 Why Auto-Fix Only Mechanical Errors?

| Error Type           | Auto-fixable? | Why                                                            |
| -------------------- | ------------- | -------------------------------------------------------------- |
| Missing import       | ✅ Yes        | Deterministic: npm install + retry                             |
| Typo in import path  | ✅ Yes        | Linting auto-fixes common patterns                             |
| Endpoint 500         | ⚠️ Partial    | May be service down (restart works) or code bug (needs review) |
| Schema mismatch      | ❌ No         | Requires migration review (user decides if schema is correct)  |
| Business logic error | ❌ No         | Requires code review (agent can't judge correctness)           |

**Decision**: Auto-fix only if result is **deterministic and reversible**. For uncertain issues, report + wait for human.

### 7.5 Dependency Graph

Steps have dependencies. The execution order is NOT strictly sequential; dependencies are resolved:

```
Step 1: Landing Copy
   ↓ (must pass before Step 2)
Step 2: Template Mount
   ↓ (must pass before Step 3)
Step 3: Scaffold Files
   ├─ Step 4: Backend Endpoints (depends on Step 3)
   ├─ Step 5: DB Migration (depends on Step 3)
   └─ Step 6: Dashboard UI (depends on Steps 3 & 5)
   ↓ (all previous must pass before Step 7)
Step 7: Lint & Type-Check
   ↓ (must pass before Step 8)
Step 8: E2E Tests
```

If Step 4 fails, Steps 5, 6, 8 are blocked (cannot proceed). If Step 3 fails, all downstream steps are blocked.

---

## 8. Implementation Roadmap (Task Breakdown)

### Phase 1: Checklist Infrastructure

- [ ] Create checklist schema (JSON struct)
- [ ] Implement checklist loader (read, parse, validate)
- [ ] Define 8 core steps (landing, mount, scaffold, backend, DB, dashboard, lint, e2e)
- [ ] Build step executor (run command, capture output, record status)

### Phase 2: Decision Tree & Auto-Fix

- [ ] Error classifier (parse logs → error type)
- [ ] Auto-fix logic (imports, linting, config, restarts)
- [ ] Retry logic (max 3 retries with exponential backoff)
- [ ] Diagnosis generator (compile report with remediation options)

### Phase 3: Test Suite

- [ ] Unit tests for steps 1–2 (landing, config)
- [ ] Integration tests for steps 3–6 (scaffold, backend, DB, UI)
- [ ] E2E tests for step 8 (happy path, error cases)
- [ ] Test orchestration (run tests per step, fail step if test fails)

### Phase 4: Verification Script

- [ ] Build `verify-app.ts` CLI
- [ ] Implement checklist execution loop
- [ ] Add auto-fix integration
- [ ] Generate JSON report + human-readable output

### Phase 5: Rust Integration

- [ ] Create Rust FFI module (app_verifier.rs)
- [ ] Expose via Express API endpoint
- [ ] Integrate with Rust Agent workflow
- [ ] Add logging + telemetry

---

## 9. Correctness Properties

_A property is a universal statement that should hold true for all valid executions. These properties are derived from the acceptance criteria and tested via the embedded test suite._

### Property 1: Checklist Completeness

**For any** app creation request with a valid template name, the checklist should contain all 8 core steps, each with a title, description, verification command, and test file.

**Validates: Requirements 3.1**

### Property 2: Step Dependency Resolution

**For any** checklist execution, if a step depends on a previous step, the dependent step should not start until the dependency is marked as `passed`. If a dependency fails, all dependent steps should be skipped.

**Validates: Requirements 3.4**

### Property 3: Automatic Error Recovery

**For any** mechanical error (import-missing, type-error, config-missing) that occurs during a step, the auto-fix logic should attempt remediation (install package, run lint, register config) and re-run the verification. If the re-run succeeds, the step should be marked as `passed`.

**Validates: Requirements 3.2**

### Property 4: Retry Limit Enforcement

**For any** step that encounters an error, the system should retry up to 3 times before escalating to the diagnostic phase. After the 3rd retry, if the step still fails, the Rust Agent should compile a diagnosis report and abort the workflow.

**Validates: Requirements 3.2**

### Property 5: Test Execution Post-Verification

**For any** step that passes its verification command, the corresponding embedded test file should be executed. If the test fails, the step should be marked as `failed` and entered into the Decision Tree.

**Validates: Requirements 3.3**

### Property 6: Production-Readiness Validation

**For any** completed checklist where all 8 core steps are marked as `passed`, the generated app should have zero TypeScript errors, zero linting violations, zero 500 responses on critical endpoints, and pass all E2E tests.

**Validates: Requirements 3.5**

### Property 7: Deterministic Error Classification

**For any** error message generated during checklist execution, the Decision Tree should classify it into exactly one error type (import-missing, type-error, endpoint-500, schema-mismatch, config-missing) based on regex pattern matching. The same error message should always produce the same classification.

**Validates: Requirements 3.2**

### Property 8: Report Integrity

**For any** verification run, the generated report should include: template name, timestamp, all step statuses, error logs with context (file, line, command), auto-fix attempts, and final success/failure state. The report should be valid JSON and parseable by downstream tools.

**Validates: Requirements 3.2, 3.3**

---

## 10. Non-Functional Requirements (Implementation Constraints)

| Requirement                 | Target                     | Rationale                                   |
| --------------------------- | -------------------------- | ------------------------------------------- |
| Checklist execution time    | <2 min total               | Agent must complete quickly                 |
| Per-step timeout            | 5–120 sec (varies by step) | Prevent hanging on slow operations          |
| Auto-fix success rate       | >90% for mechanical errors | Most issues should resolve automatically    |
| Error diagnosis accuracy    | >95%                       | Correct classification → better remediation |
| Report generation time      | <5 sec                     | No blocking after checklist completion      |
| Disk usage (reports + logs) | <100 MB per app            | Don't clutter filesystem                    |

---

## 11. Summary & Handoff to Tasks Phase

This design provides sufficient detail for a developer to implement task-by-task:

1. **Layer 1**: Define 8 checklist steps with exact verification commands and test file paths
2. **Layer 2**: Build error classifier and auto-fix engine with 5+ error types
3. **Layer 3**: Write unit/E2E/smoke tests for each step
4. **Orchestration**: Build `verify-app.ts` that ties all layers together
5. **Integration**: Connect to Rust Agent via FFI bridge and Express API

Each implementation task has **clear acceptance criteria** (tests must PASS), **exact command signatures** (what CLI to run), and **dependencies** (which tasks must complete first).

---

**Next Phase**: Tasks (silent) — Task runner will generate detailed implementation tasks based on this design.
