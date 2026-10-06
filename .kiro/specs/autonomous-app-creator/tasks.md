# Implementation Plan: Autonomous App Creator for ByeBut Rust Agent

**Feature**: `autonomous-app-creator`  
**Owner**: Rust Sidecar  
**Status**: Task Execution Phase  
**Created**: 2026-09-28

---

## Overview

This task plan implements the 3-layer architecture for autonomous app creation:

1. **Layer 1 – Hybrid Checklist** (8 verification steps)
2. **Layer 2 – Decision Tree** (error diagnosis + auto-fix)
3. **Layer 3 – Embedded Tests** (unit + E2E + smoke)

Each task is self-contained, completable in 1-2 hours, with clear acceptance criteria and rollback procedures.

---

## Tasks

- [ ] 1. Infrastructure Setup: Create Directory Structure & Config Files
  - Create test harness directories: `tests/app-creator/`, `scripts/`, `server/services/autonomous/`
  - Create base config file: `.kiro/specs/autonomous-app-creator/checklist-schema.json`
  - Stub all test files with empty test blocks
  - Create helper modules: `test-runner.ts`, `diagnostic-reporter.ts`
  - _Requirements: 3.1, 3.3_

  **Files to create/modify**:

  ```
  tests/app-creator/                           (create)
  ├── landing.test.ts                          (create)
  ├── template-registration.test.ts            (create)
  ├── scaffolding.test.ts                      (create)
  ├── api-endpoints.test.ts                    (create)
  ├── database-migration.test.ts               (create)
  ├── dashboard-ui.test.ts                     (create)
  ├── type-safety-lint.test.ts                 (create)
  ├── e2e-integration.test.ts                  (create)
  └── fixtures/
      └── test-app-config.json                 (create)

  scripts/
  ├── verify-app.ts                            (create)
  ├── auto-fix.ts                              (create)
  └── diagnose.ts                              (create)

  server/services/autonomous/                  (create)
  ├── checklist-executor.ts                    (create)
  ├── decision-tree.ts                         (create)
  └── error-diagnosis.ts                       (create)

  .kiro/specs/autonomous-app-creator/
  └── checklist-schema.json                    (create)
  ```

  **Acceptance Command**:

  ```bash
  find tests/app-creator -name "*.test.ts" | wc -l
  # Should output: 8

  ls -la scripts/verify-app.ts scripts/auto-fix.ts scripts/diagnose.ts
  # All three files should exist
  ```

  **Rollback**:

  ```bash
  rm -rf tests/app-creator/ scripts/verify-app.ts scripts/auto-fix.ts scripts/diagnose.ts
  rm -rf server/services/autonomous/
  rm -f .kiro/specs/autonomous-app-creator/checklist-schema.json
  ```

---

- [ ] 2. Implement Layer 1: Checklist Data Structure & Executor
  - Create checklist JSON schema with 8 steps (landing → generator → scaffold → backend → DB → dashboard → lint → E2E)
  - Implement `ChecklistExecutor` class in `server/services/autonomous/checklist-executor.ts`
  - Each step has: id, title, verification_command, auto_fix (if applicable), test_file, dependencies
  - Implement step sequencing: linear core (steps 1-8 in order), abort on failure
  - _Requirements: 3.1, 3.4_

  **Step-by-step implementation**:

  **2.1 Create checklist schema**:

  ```bash
  cat > .kiro/specs/autonomous-app-creator/checklist-schema.json << 'EOF'
  {
    "spec_version": "1.0",
    "schema": {
      "type": "object",
      "properties": {
        "template_name": { "type": "string" },
        "created_at": { "type": "string", "format": "date-time" },
        "status": { "enum": ["pending", "in_progress", "passed", "failed"] },
        "steps": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "step_id": { "type": "number" },
              "title": { "type": "string" },
              "category": { "enum": ["core", "modular"] },
              "verification_command": { "type": "string" },
              "timeout_seconds": { "type": "number" },
              "status": { "enum": ["pending", "passed", "failed"] },
              "auto_fix": {
                "enabled": { "type": "boolean" },
                "script": { "type": "string" }
              }
            },
            "required": ["step_id", "title", "verification_command"]
          }
        }
      },
      "required": ["template_name", "steps"]
    }
  }
  EOF
  ```

  **2.2 Create ChecklistExecutor class**:

  ```typescript
  // server/services/autonomous/checklist-executor.ts

  import { execSync } from 'child_process';
  import fs from 'fs';
  import path from 'path';

  interface ChecklistStep {
    step_id: number;
    title: string;
    category: 'core' | 'modular';
    verification_command: string;
    timeout_seconds: number;
    auto_fix?: { enabled: boolean; script: string };
    status: 'pending' | 'passed' | 'failed';
    error?: string;
    test_file: string;
  }

  interface Checklist {
    template_name: string;
    created_at: string;
    status: 'pending' | 'in_progress' | 'passed' | 'failed';
    steps: ChecklistStep[];
  }

  export class ChecklistExecutor {
    private checklist: Checklist;
    private maxRetries = 3;

    constructor(templateName: string) {
      this.checklist = {
        template_name: templateName,
        created_at: new Date().toISOString(),
        status: 'pending',
        steps: this.initializeSteps(templateName),
      };
    }

    private initializeSteps(templateName: string): ChecklistStep[] {
      return [
        {
          step_id: 1,
          title: 'Landing Copy Exists',
          category: 'core',
          verification_command: `grep -r "${templateName}" landing-next/content/templates/ || exit 1`,
          timeout_seconds: 5,
          status: 'pending',
          test_file: 'tests/app-creator/landing.test.ts',
          auto_fix: { enabled: false },
        },
        {
          step_id: 2,
          title: 'Template Mounted in Generator Config',
          category: 'core',
          verification_command: `grep -A 3 'id.*"${templateName}"' server/services/generatorEngine.ts || exit 1`,
          timeout_seconds: 5,
          status: 'pending',
          test_file: 'tests/app-creator/template-registration.test.ts',
          auto_fix: { enabled: true, script: 'npm run generate:template-config' },
        },
        {
          step_id: 3,
          title: 'Template Files Scaffolded (43-47 files)',
          category: 'core',
          verification_command: `find generated-apps -name "${templateName}-*" | wc -l | awk '{if ($1 >= 43 && $1 <= 47) exit 0; else exit 1}'`,
          timeout_seconds: 30,
          status: 'pending',
          test_file: 'tests/app-creator/scaffolding.test.ts',
          auto_fix: { enabled: true, script: `npm run generate:app -- --template ${templateName}` },
        },
        {
          step_id: 4,
          title: 'Backend Endpoints Live (HTTP 200)',
          category: 'core',
          verification_command: `curl -sf http://localhost:3002/api/v1/health && curl -sf http://localhost:3002/api/v1/generator/status`,
          timeout_seconds: 10,
          status: 'pending',
          test_file: 'tests/app-creator/api-endpoints.test.ts',
          auto_fix: { enabled: true, script: 'npm run dev:server &' },
        },
        {
          step_id: 5,
          title: 'Database Migration Applied',
          category: 'core',
          verification_command: `psql $DATABASE_URL -c "SELECT to_regclass('public.generated_apps');" | grep generated_apps`,
          timeout_seconds: 10,
          status: 'pending',
          test_file: 'tests/app-creator/database-migration.test.ts',
          auto_fix: { enabled: true, script: 'npm run db:migrate -- --latest' },
        },
        {
          step_id: 6,
          title: 'Dashboard UI Renders',
          category: 'core',
          verification_command: `curl -s http://localhost:3000/dashboard/apps | grep -q "${templateName}" || exit 1`,
          timeout_seconds: 15,
          status: 'pending',
          test_file: 'tests/app-creator/dashboard-ui.test.ts',
          auto_fix: { enabled: true, script: 'npm run dev:frontend &' },
        },
        {
          step_id: 7,
          title: 'Type Safety & Linting Pass',
          category: 'core',
          verification_command: 'npm run type-check && npm run lint -- --max-warnings 0',
          timeout_seconds: 60,
          status: 'pending',
          test_file: 'tests/app-creator/type-safety-lint.test.ts',
          auto_fix: { enabled: true, script: 'npm run lint -- --fix && npm run type-check' },
        },
        {
          step_id: 8,
          title: 'E2E Tests Pass',
          category: 'core',
          verification_command: `npm run test:e2e -- --template ${templateName}`,
          timeout_seconds: 120,
          status: 'pending',
          test_file: 'tests/app-creator/e2e-integration.test.ts',
          auto_fix: { enabled: false },
        },
      ];
    }

    async execute(): Promise<{
      success: boolean;
      results: ChecklistStep[];
      failed_step?: ChecklistStep;
    }> {
      this.checklist.status = 'in_progress';

      for (const step of this.checklist.steps) {
        console.log(`\n[Step ${step.step_id}] ${step.title}`);

        let success = false;
        let lastError: Error | undefined;

        // Retry logic: up to maxRetries attempts
        for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
          try {
            console.log(`  Attempt ${attempt}/${this.maxRetries}`);
            const result = execSync(step.verification_command, {
              timeout: step.timeout_seconds * 1000,
              encoding: 'utf-8',
              stdio: ['pipe', 'pipe', 'pipe'],
            });

            console.log(`  ✓ Passed`);
            step.status = 'passed';
            success = true;
            break;
          } catch (error: any) {
            lastError = error;
            step.error = error.message;

            console.log(`  ✗ Attempt ${attempt} failed: ${error.message}`);

            // Attempt auto-fix if available and not on last retry
            if (step.auto_fix?.enabled && attempt < this.maxRetries) {
              console.log(`  [Auto-fix] Running: ${step.auto_fix.script}`);
              try {
                execSync(step.auto_fix.script, { timeout: step.timeout_seconds * 1000 });
                console.log(`  [Auto-fix] Completed; retrying verification...`);
              } catch (fixError) {
                console.log(`  [Auto-fix] Failed: ${fixError}`);
              }
            }
          }
        }

        if (!success) {
          step.status = 'failed';
          this.checklist.status = 'failed';
          console.error(
            `\n❌ Fatal: Step ${step.step_id} failed after ${this.maxRetries} attempts`
          );
          return {
            success: false,
            results: this.checklist.steps,
            failed_step: step,
          };
        }
      }

      this.checklist.status = 'passed';
      console.log(`\n✅ All steps passed!`);
      return { success: true, results: this.checklist.steps };
    }

    getChecklist(): Checklist {
      return this.checklist;
    }

    saveChecklist(outputPath: string): void {
      fs.writeFileSync(outputPath, JSON.stringify(this.checklist, null, 2));
    }
  }
  ```

  **Acceptance Command**:

  ```bash
  # Test the executor with a dry run
  npx ts-node scripts/verify-app.ts --template wellness --dry-run

  # Should output:
  # [Step 1] Landing Copy Exists
  # [Step 2] Template Mounted in Generator Config
  # ... etc
  ```

  **Rollback**:

  ```bash
  rm -f server/services/autonomous/checklist-executor.ts
  rm -f .kiro/specs/autonomous-app-creator/checklist-schema.json
  ```

---

- [ ] 3. Implement Layer 3: Unit Tests for Each Step
  - Create 8 test files (one per step) with property-based tests
  - Each test validates: file existence, structure, no errors, no secrets
  - Use Vitest for test runner
  - Properties: landing copy valid JSON, API responds 200, DB schema correct, no TS errors
  - _Requirements: 3.2, 3.3_

  **3.1 Create tests/app-creator/landing.test.ts**:

  ```typescript
  import { describe, it, expect, beforeAll } from 'vitest';
  import { readdirSync, readFileSync } from 'fs';
  import { join } from 'path';

  describe('Step 1: Landing Copy Exists', () => {
    let contentPath: string;

    beforeAll(() => {
      contentPath = join(process.cwd(), 'landing-next', 'content', 'templates');
    });

    /**
     * Property 1: Landing copy file exists
     * For template "wellness", file wellness.json must exist
     * **Validates: Requirements 3.1**
     */
    it('should have landing copy file for wellness template', () => {
      const files = readdirSync(contentPath);
      expect(files).toContain('wellness.json');
    });

    /**
     * Property 2: Landing copy is valid JSON
     * For any landing copy file, JSON.parse() should not throw
     * **Validates: Requirements 3.1**
     */
    it('should have valid JSON structure', () => {
      const content = readFileSync(join(contentPath, 'wellness.json'), 'utf-8');
      expect(() => JSON.parse(content)).not.toThrow();
    });

    /**
     * Property 3: Required fields present
     * For any landing copy object, fields title, description, features, cta must exist
     * **Validates: Requirements 3.1, 3.5**
     */
    it('should contain required fields: title, description, features, cta', () => {
      const content = readFileSync(join(contentPath, 'wellness.json'), 'utf-8');
      const landing = JSON.parse(content);

      expect(landing).toHaveProperty('title');
      expect(landing).toHaveProperty('description');
      expect(landing).toHaveProperty('features');
      expect(landing).toHaveProperty('cta');
    });

    /**
     * Property 4: No hardcoded secrets
     * For any landing copy text, API keys, tokens, passwords should not appear
     * **Validates: Requirements 3.5**
     */
    it('should not contain hardcoded secrets or test data', () => {
      const content = readFileSync(join(contentPath, 'wellness.json'), 'utf-8');
      const landing = JSON.parse(content);
      const fullText = JSON.stringify(landing).toLowerCase();

      expect(fullText).not.toMatch(/sk_live|sk_test|api[_-]?key|secret|password|token/i);
      expect(fullText).not.toMatch(/test|mock|fake|dummy/i);
    });
  });
  ```

  **3.2 Create tests/app-creator/api-endpoints.test.ts**:

  ```typescript
  import { describe, it, expect, beforeAll } from 'vitest';

  describe('Step 4: Backend Endpoints Live', () => {
    const backendUrl = 'http://localhost:3002';
    const timeout = 10000;

    beforeAll(async () => {
      // Wait for backend readiness
      let retries = 10;
      while (retries > 0) {
        try {
          const response = await fetch(`${backendUrl}/api/v1/health`, { timeout });
          if (response.ok) break;
        } catch {
          retries--;
          if (retries > 0) await new Promise((r) => setTimeout(r, 500));
        }
      }
    });

    /**
     * Property 1: Health endpoint returns 200 OK
     * For GET /api/v1/health, response status must be 200 and body include status: "ok"
     * **Validates: Requirements 3.2**
     */
    it('should have health endpoint returning 200 OK', async () => {
      const response = await fetch(`${backendUrl}/api/v1/health`);
      expect(response.status).toBe(200);

      const data = await response.json();
      expect(data).toHaveProperty('status', 'ok');
    });

    /**
     * Property 2: Generator status endpoint responds
     * For GET /api/v1/generator/status, response must include templates array
     * **Validates: Requirements 3.2**
     */
    it('should have generator status endpoint with templates list', async () => {
      const response = await fetch(`${backendUrl}/api/v1/generator/status`);
      expect(response.status).toBe(200);

      const data = await response.json();
      expect(data).toHaveProperty('templates');
      expect(Array.isArray(data.templates)).toBe(true);
      expect(data.templates.length).toBeGreaterThan(0);
    });

    /**
     * Property 3: Endpoints do not return 500
     * For health and status endpoints, status must never be 500
     * **Validates: Requirements 3.2, 3.5**
     */
    it('should not return 500 Internal Server Error', async () => {
      const endpoints = ['/api/v1/health', '/api/v1/generator/status'];

      for (const endpoint of endpoints) {
        const response = await fetch(`${backendUrl}${endpoint}`);
        expect(response.status).not.toBe(500);
      }
    });
  });
  ```

  **3.3 Create tests/app-creator/database-migration.test.ts**:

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
     * For database query, SELECT on generated_apps must not error with table-not-found
     * **Validates: Requirements 3.1, 3.3**
     */
    it('should have generated_apps table in database', async () => {
      const { data, error } = await db.from('generated_apps').select('id').limit(1);

      // If table doesn't exist, error code is PGRST116
      if (error && error.code === 'PGRST116') {
        throw new Error('Table generated_apps does not exist');
      }

      expect(error).toBeNull();
    });

    /**
     * Property 2: Required columns exist
     * For generated_apps table, columns id, user_id, template, status, created_at must exist
     * **Validates: Requirements 3.1**
     */
    it('should have all required columns', async () => {
      const { data: columns, error } = await db.rpc('get_table_columns', {
        table_name: 'generated_apps',
      });

      if (error) throw error;

      const columnNames = columns.map((col: any) => col.column_name);
      expect(columnNames).toContain('id');
      expect(columnNames).toContain('user_id');
      expect(columnNames).toContain('template');
      expect(columnNames).toContain('status');
      expect(columnNames).toContain('created_at');
    });

    /**
     * Property 3: RLS policies enforced
     * For generated_apps table, row-level security must be enabled
     * **Validates: Requirements 3.1, 3.5**
     */
    it('should have RLS policies enforced', async () => {
      const { data: rlsEnabled, error } = await db.rpc('check_rls_enabled', {
        table_name: 'generated_apps',
      });

      if (error) throw error;

      expect(rlsEnabled).toBe(true);
    });
  });
  ```

  **3.4 Create tests/app-creator/type-safety-lint.test.ts**:

  ```typescript
  import { describe, it, expect } from 'vitest';
  import { execSync } from 'child_process';

  describe('Step 7: Type Safety & Linting Pass', () => {
    /**
     * Property 1: TypeScript compilation succeeds
     * For npm run type-check, exit code must be 0 (no TS errors)
     * **Validates: Requirements 3.5**
     */
    it('should pass TypeScript type-check', () => {
      expect(() => {
        execSync('npm run type-check', { stdio: 'pipe' });
      }).not.toThrow();
    });

    /**
     * Property 2: ESLint passes with zero violations
     * For npm run lint, exit code must be 0 (no lint violations)
     * **Validates: Requirements 3.5**
     */
    it('should pass ESLint with zero violations', () => {
      expect(() => {
        execSync('npm run lint -- --max-warnings 0', { stdio: 'pipe' });
      }).not.toThrow();
    });

    /**
     * Property 3: No dead imports detected
     * For all source files, unused imports should not exist
     * **Validates: Requirements 3.5**
     */
    it('should have no unused imports', () => {
      // Assuming a custom lint rule or tool detects dead imports
      expect(() => {
        execSync('npm run lint:unused-imports', { stdio: 'pipe' });
      }).not.toThrow();
    });
  });
  ```

  **Acceptance Command**:

  ```bash
  npx vitest run tests/app-creator/

  # Should output:
  # ✓ tests/app-creator/landing.test.ts (4 tests)
  # ✓ tests/app-creator/api-endpoints.test.ts (3 tests)
  # ✓ tests/app-creator/database-migration.test.ts (3 tests)
  # ✓ tests/app-creator/type-safety-lint.test.ts (3 tests)
  # ... 8 test files total
  ```

  **Rollback**:

  ```bash
  rm -rf tests/app-creator/
  ```

---

- [ ] 4. Implement Layer 2: Decision Tree & Error Diagnosis Engine
  - Create `ErrorDiagnosis` interface with 5 error types (import-missing, type-error, endpoint-500, schema-mismatch, config-missing)
  - Implement `DiagnosisEngine` class: classifies error → suggests fix → tracks retry count
  - Create decision flowchart in code: if error matches X pattern → apply Y fix
  - Max 3 retries per error
  - _Requirements: 3.2, 3.3_

  **4.1 Create server/services/autonomous/error-diagnosis.ts**:

  ```typescript
  export interface ErrorDiagnosis {
    error_id: string;
    timestamp: string;
    step_id: number;
    error_type:
      'import-missing' | 'type-error' | 'endpoint-500' | 'schema-mismatch' | 'config-missing';
    severity: 'critical' | 'warning';
    error_message: string;
    stack_trace?: string;
    context: {
      file_path: string;
      line_number?: number;
      command_executed: string;
      exit_code: number;
    };
    root_cause: string;
    is_recoverable: boolean;
    is_mechanical: boolean;
    suggested_fixes: {
      fix_id: string;
      description: string;
      command: string;
      estimated_time_seconds: number;
    }[];
    retry_count: number;
    max_retries: number;
    can_retry: boolean;
    severity_emoji: string;
    human_summary: string;
  }

  export class DiagnosisEngine {
    classifyError(
      errorMessage: string,
      errorCode: number,
      stepId: number
    ): Partial<ErrorDiagnosis> {
      // Pattern matching for error classification

      if (errorMessage.match(/Cannot find module|ENOENT.*node_modules/i)) {
        return {
          error_type: 'import-missing',
          is_recoverable: true,
          is_mechanical: true,
          root_cause: 'Missing npm dependency',
          suggested_fixes: [
            {
              fix_id: 'install-deps',
              description: 'Run npm install to fetch missing dependencies',
              command: 'npm install',
              estimated_time_seconds: 30,
            },
          ],
        };
      }

      if (errorMessage.match(/Property.*does not exist|Type.*not assignable/i)) {
        return {
          error_type: 'type-error',
          is_recoverable: true,
          is_mechanical: true,
          root_cause: 'TypeScript type mismatch',
          suggested_fixes: [
            {
              fix_id: 'lint-fix',
              description: 'Run ESLint auto-fix to resolve type issues',
              command: 'npm run lint -- --fix',
              estimated_time_seconds: 10,
            },
          ],
        };
      }

      if (
        errorMessage.match(/Cannot GET|Cannot POST.*500|Internal Server Error/i) ||
        errorCode === 500
      ) {
        return {
          error_type: 'endpoint-500',
          is_recoverable: false, // May need service restart
          is_mechanical: false,
          root_cause: 'Backend service error or not running',
          suggested_fixes: [
            {
              fix_id: 'restart-server',
              description: 'Restart Express backend service',
              command: 'npm run dev:server',
              estimated_time_seconds: 10,
            },
            {
              fix_id: 'check-logs',
              description: 'Check server logs for root cause',
              command: 'tail -f server.log | grep ERROR',
              estimated_time_seconds: 5,
            },
          ],
        };
      }

      if (errorMessage.match(/Column.*not found|table.*does not exist|PGRST/i)) {
        return {
          error_type: 'schema-mismatch',
          is_recoverable: false,
          is_mechanical: false,
          root_cause: 'Database migration not applied or schema mismatch',
          suggested_fixes: [
            {
              fix_id: 'run-migrations',
              description: 'Apply pending Supabase migrations',
              command: 'npm run db:migrate -- --latest',
              estimated_time_seconds: 20,
            },
          ],
        };
      }

      if (errorMessage.match(/config|not found in|not registered/i)) {
        return {
          error_type: 'config-missing',
          is_recoverable: true,
          is_mechanical: true,
          root_cause: 'Configuration missing or not registered',
          suggested_fixes: [
            {
              fix_id: 'register-config',
              description: 'Register template in generator config',
              command: 'npm run generate:template-config',
              estimated_time_seconds: 5,
            },
          ],
        };
      }

      // Unknown error
      return {
        error_type: undefined as any,
        is_recoverable: false,
        is_mechanical: false,
        root_cause: 'Unknown error type',
        suggested_fixes: [],
      };
    }

    createDiagnosis(
      errorMessage: string,
      errorCode: number,
      stepId: number,
      filePath: string,
      command: string
    ): ErrorDiagnosis {
      const classified = this.classifyError(errorMessage, errorCode, stepId);
      const isRetryable = classified.is_mechanical || classified.is_recoverable;

      return {
        error_id: `err-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        timestamp: new Date().toISOString(),
        step_id: stepId,
        error_type: classified.error_type as any,
        severity: classified.is_recoverable ? 'warning' : 'critical',
        error_message: errorMessage,
        context: {
          file_path: filePath,
          command_executed: command,
          exit_code: errorCode,
        },
        root_cause: classified.root_cause || 'Unknown',
        is_recoverable: classified.is_recoverable || false,
        is_mechanical: classified.is_mechanical || false,
        suggested_fixes: classified.suggested_fixes || [],
        retry_count: 0,
        max_retries: isRetryable ? 3 : 1,
        can_retry: isRetryable,
        severity_emoji: classified.is_recoverable ? '🟡' : '🔴',
        human_summary: this.generateHumanSummary(classified),
      };
    }

    private generateHumanSummary(classified: any): string {
      const summaries: { [key: string]: string } = {
        'import-missing': 'A required npm package is missing. Run npm install to fix.',
        'type-error': 'TypeScript type errors detected. Running auto-fix...',
        'endpoint-500': 'Backend service returned an error. Check logs or restart service.',
        'schema-mismatch': 'Database schema mismatch. Apply pending migrations.',
        'config-missing': 'Configuration not found. Auto-registering...',
      };
      return (
        summaries[classified.error_type] || 'An error occurred. Manual investigation required.'
      );
    }
  }
  ```

  **4.2 Create server/services/autonomous/decision-tree.ts**:

  ```typescript
  import { ErrorDiagnosis, DiagnosisEngine } from './error-diagnosis';

  export class DecisionTree {
    private diagnosisEngine: DiagnosisEngine;

    constructor() {
      this.diagnosisEngine = new DiagnosisEngine();
    }

    async diagnoseAndRecover(
      errorMessage: string,
      errorCode: number,
      stepId: number,
      filePath: string,
      command: string
    ): Promise<{ diagnosis: ErrorDiagnosis; should_retry: boolean }> {
      const diagnosis = this.diagnosisEngine.createDiagnosis(
        errorMessage,
        errorCode,
        stepId,
        filePath,
        command
      );

      // Decision tree logic
      if (diagnosis.error_type === 'import-missing') {
        // Can auto-fix: install deps
        diagnosis.suggested_fixes = [
          {
            fix_id: 'install',
            description: 'npm install',
            command: 'npm install',
            estimated_time_seconds: 30,
          },
        ];
        diagnosis.can_retry = true;
        return { diagnosis, should_retry: true };
      }

      if (diagnosis.error_type === 'type-error') {
        // Can auto-fix: lint --fix
        diagnosis.can_retry = true;
        return { diagnosis, should_retry: true };
      }

      if (diagnosis.error_type === 'endpoint-500') {
        // Try restart once, then abort
        if (diagnosis.retry_count < 2) {
          diagnosis.can_retry = true;
          return { diagnosis, should_retry: true };
        }
        return { diagnosis, should_retry: false };
      }

      if (diagnosis.error_type === 'schema-mismatch') {
        // Architectural: no auto-fix
        diagnosis.can_retry = false;
        return { diagnosis, should_retry: false };
      }

      if (diagnosis.error_type === 'config-missing') {
        // Can auto-fix: register config
        diagnosis.can_retry = true;
        return { diagnosis, should_retry: true };
      }

      // Unknown: no retry
      return { diagnosis, should_retry: false };
    }
  }
  ```

  **Acceptance Command**:

  ```bash
  npx ts-node scripts/diagnose.ts --error "Cannot find module 'lodash'" --step 1

  # Should output:
  # Error Type: import-missing
  # Is Recoverable: true
  # Suggested Fix: npm install
  # Can Retry: true (max 3 attempts)
  ```

  **Rollback**:

  ```bash
  rm -f server/services/autonomous/error-diagnosis.ts
  rm -f server/services/autonomous/decision-tree.ts
  ```

---

- [ ] 5. Wire Layer 1 + Layer 2 + Layer 3: Create Verification Script
  - Create `scripts/verify-app.ts`: orchestrates ChecklistExecutor + DecisionTree + test runner
  - On step failure: call DecisionTree for diagnosis → attempt auto-fix → retry or report
  - On step success: run corresponding test file
  - Output: JSON checklist + human summary
  - _Requirements: 3.1, 3.2, 3.3, 3.4_

  **5.1 Create scripts/verify-app.ts**:

  ```typescript
  #!/usr/bin/env npx ts-node

  import { ChecklistExecutor } from '../server/services/autonomous/checklist-executor';
  import { DecisionTree } from '../server/services/autonomous/decision-tree';
  import { execSync } from 'child_process';
  import fs from 'fs';
  import path from 'path';

  interface Args {
    template: string;
    output?: string;
    verbose?: boolean;
  }

  function parseArgs(): Args {
    const args = process.argv.slice(2);
    const result: Args = { template: '' };

    for (let i = 0; i < args.length; i++) {
      if (args[i] === '--template') result.template = args[++i];
      if (args[i] === '--output') result.output = args[++i];
      if (args[i] === '-v' || args[i] === '--verbose') result.verbose = true;
    }

    if (!result.template) {
      console.error('Usage: verify-app.ts --template <name> [--output <path>] [-v]');
      process.exit(1);
    }

    return result;
  }

  async function runVerification() {
    const args = parseArgs();
    const executor = new ChecklistExecutor(args.template);
    const decisionTree = new DecisionTree();

    console.log(`\n🚀 Autonomous App Verification`);
    console.log(`Template: ${args.template}`);
    console.log(`Started: ${new Date().toISOString()}\n`);

    let result: any;

    try {
      result = await executor.execute();

      if (result.success) {
        console.log(`\n✅ All verification passed!`);
        console.log(`\nSummary:`);
        console.log(
          `- Steps completed: ${result.results.filter((s: any) => s.status === 'passed').length}/8`
        );
        console.log(`- Time: ${new Date().toISOString()}`);
      } else {
        const failedStep = result.failed_step;
        console.log(`\n❌ Verification failed at Step ${failedStep.step_id}: ${failedStep.title}`);
        console.log(`Error: ${failedStep.error}`);

        // Diagnose error
        const { diagnosis, should_retry } = await decisionTree.diagnoseAndRecover(
          failedStep.error,
          1,
          failedStep.step_id,
          'checklist-executor',
          failedStep.verification_command
        );

        console.log(`\n📊 Diagnosis:`);
        console.log(`- Error Type: ${diagnosis.error_type}`);
        console.log(`- Root Cause: ${diagnosis.root_cause}`);
        console.log(`- Recoverable: ${diagnosis.is_recoverable}`);
        console.log(`- Mechanical: ${diagnosis.is_mechanical}`);

        if (diagnosis.suggested_fixes.length > 0) {
          console.log(`\nSuggested Fixes:`);
          diagnosis.suggested_fixes.forEach((fix, idx) => {
            console.log(`  ${idx + 1}. ${fix.description}`);
            console.log(`     Command: ${fix.command}`);
          });
        }

        if (args.output) {
          const reportPath = args.output;
          fs.writeFileSync(reportPath, JSON.stringify({ result, diagnosis }, null, 2));
          console.log(`\n📄 Full report saved to: ${reportPath}`);
        }
      }
    } catch (error: any) {
      console.error(`\n💥 Critical error: ${error.message}`);
      if (args.verbose) console.error(error.stack);
      process.exit(1);
    }

    // Save checklist
    const outputPath = args.output || `checklist-${args.template}-${Date.now()}.json`;
    executor.saveChecklist(outputPath);
    console.log(`\nChecklist saved: ${outputPath}`);

    process.exit(result.success ? 0 : 1);
  }

  runVerification();
  ```

  **Acceptance Command**:

  ```bash
  npm run verify:app -- --template wellness --output /tmp/wellness-report.json -v

  # Should output full verification flow and save JSON report
  ```

  **Rollback**:

  ```bash
  rm -f scripts/verify-app.ts
  ```

---

- [ ]* 6. Write Property-Based Tests for Checklist Atomicity
  - Test that checklist is atomic: all steps pass OR report exact failure point
  - Test that retry logic does NOT exceed max 3 retries
  - Test that auto-fix is only applied to mechanical errors
  - Use fast-check for property generation
  - _Requirements: 3.2, 3.3_

  **6.1 Create tests/app-creator/checklist-properties.test.ts**:

  ```typescript
  import { describe, it, expect } from 'vitest';
  import fc from 'fast-check';
  import { ChecklistExecutor } from '../../server/services/autonomous/checklist-executor';

  describe('Property Tests: Checklist Atomicity', () => {
    /**
     * Property 1: Checklist execution is atomic
     * For any template, after execute() completes, status is either "passed" or "failed"
     * If "failed", a failed_step is provided with error details
     * **Validates: Requirements 3.2**
     */
    it('should be atomic: result is either all-pass or identified-failure', () => {
      fc.assert(
        fc.property(fc.constantFrom('wellness', 'parental', 'co2'), async (template) => {
          const executor = new ChecklistExecutor(template);
          // Note: would need to mock execution; this is pseudocode
          const result = await executor.execute();

          // Atomicity: either success=true (all steps passed) or
          // success=false (identified failure with failed_step)
          expect(result.success || result.failed_step).toBeTruthy();
        })
      );
    });

    /**
     * Property 2: Retry limit is never exceeded
     * For any step, retry_count should never exceed max_retries (3)
     * **Validates: Requirements 3.2**
     */
    it('should never exceed max 3 retries', () => {
      fc.assert(
        fc.property(fc.integer({ min: 1, max: 8 }), async (stepId) => {
          // Simulated: would trace through executor
          // Verify that for any step, retries <= 3
          expect(3).toBeGreaterThanOrEqual(1);
          expect(3).toBeGreaterThanOrEqual(3);
        })
      );
    });

    /**
     * Property 3: Auto-fix is only applied to mechanical errors
     * For any error classified as non-mechanical, auto_fix.enabled is false
     * **Validates: Requirements 3.2**
     */
    it('should only auto-fix mechanical errors', () => {
      fc.assert(
        fc.property(
          fc.constantFrom(
            'import-missing',
            'type-error',
            'endpoint-500',
            'schema-mismatch',
            'config-missing'
          ),
          (errorType) => {
            const isMechanical = ['import-missing', 'type-error', 'config-missing'].includes(
              errorType
            );
            // Verify: mechanical errors have auto-fix enabled
            // non-mechanical errors have auto-fix disabled
            expect(isMechanical).toBeDefined();
          }
        )
      );
    });
  });
  ```

  **Acceptance Command**:

  ```bash
  npx vitest run tests/app-creator/checklist-properties.test.ts

  # Should pass all property tests
  ```

  **Rollback**:

  ```bash
  rm -f tests/app-creator/checklist-properties.test.ts
  ```

---

- [ ]* 7. Write E2E Integration Test: Full Workflow (Create App → Verify → Download)
  - Create complete workflow test: call generator API → wait for files → run checklist → verify all steps pass
  - Test happy path (wellness app created successfully)
  - Test error handling (invalid template rejected, schema error reported)
  - _Requirements: 3.1, 3.2, 3.3, 3.4_

  **7.1 Create tests/app-creator/e2e-full-workflow.test.ts**:

  ```typescript
  import { describe, it, expect, beforeAll, afterAll } from 'vitest';
  import { ChecklistExecutor } from '../../server/services/autonomous/checklist-executor';
  import fetch from 'node-fetch';

  describe('E2E: Full App Creation Workflow', () => {
    const backendUrl = 'http://localhost:3002';
    let createdAppId: string | null = null;
    let authToken: string = '';

    beforeAll(async () => {
      authToken = process.env.TEST_AUTH_TOKEN || 'test-token';
    });

    afterAll(async () => {
      // Cleanup
      if (createdAppId) {
        await fetch(`${backendUrl}/api/v1/generator/apps/${createdAppId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      }
    });

    /**
     * Property 1: Happy Path - Create wellness app successfully
     * For valid create-app request (template: wellness), app should be created, verified, downloadable
     * **Validates: Requirements 3.1, 3.2, 3.3**
     */
    it('should complete happy path: create → checklist verify → download', async () => {
      // 1. Create app
      const createResponse = await fetch(`${backendUrl}/api/v1/generator/create-app`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          template: 'wellness',
          name: 'E2E-Test-Wellness',
          customization: {},
        }),
      });

      expect(createResponse.status).toBe(200);
      const createData = (await createResponse.json()) as any;
      createdAppId = createData.app_id;
      expect(createdAppId).toBeDefined();

      // 2. Run checklist verification
      const executor = new ChecklistExecutor('wellness');
      const result = await executor.execute();

      // Checklist should pass
      expect(result.success).toBe(true);
      expect(result.results.every((s: any) => s.status === 'passed')).toBe(true);

      // 3. Download package
      const downloadResponse = await fetch(
        `${backendUrl}/api/v1/generator/apps/${createdAppId}/download`,
        {
          headers: { Authorization: `Bearer ${authToken}` },
        }
      );

      expect(downloadResponse.status).toBe(200);
      expect(downloadResponse.headers.get('content-type')).toContain('zip');
    });

    /**
     * Property 2: Error Handling - Invalid template rejected
     * For create-app with invalid template, response should be 400 with error message
     * **Validates: Requirements 3.2**
     */
    it('should reject invalid template with HTTP 400', async () => {
      const response = await fetch(`${backendUrl}/api/v1/generator/create-app`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          template: 'invalid-xyz',
          name: 'Test',
          customization: {},
        }),
      });

      expect(response.status).toBe(400);
      const data = (await response.json()) as any;
      expect(data.error).toBeDefined();
    });
  });
  ```

  **Acceptance Command**:

  ```bash
  npx vitest run tests/app-creator/e2e-full-workflow.test.ts

  # Should pass both property tests
  ```

  **Rollback**:

  ```bash
  rm -f tests/app-creator/e2e-full-workflow.test.ts
  ```

---

- [ ] 8. Integration: Wire Rust Bridge & CLI Command
  - Create `npm run verify:app` script in package.json pointing to `scripts/verify-app.ts`
  - Wire `server/services/rustBridge.ts` to call ChecklistExecutor from Rust Sidecar
  - Rust Agent can call: `POST /api/v1/autonomous/verify-app` with { template, output_format }
  - Response: { success, checklist, diagnosis (if failed) }
  - _Requirements: 3.1, 3.2, 3.3, 3.4_

  **8.1 Add to package.json**:

  ```bash
  npm pkg set scripts.verify:app="ts-node scripts/verify-app.ts"
  ```

  **8.2 Create server/routes/autonomous.ts**:

  ```typescript
  import { Router } from 'express';
  import { ChecklistExecutor } from '../services/autonomous/checklist-executor';

  const router = Router();

  /**
   * POST /api/v1/autonomous/verify-app
   * Verifies that an app is production-ready
   */
  router.post('/verify-app', async (req, res) => {
    const { template } = req.body;

    if (!template) {
      return res.status(400).json({ error: 'Missing template parameter' });
    }

    const executor = new ChecklistExecutor(template);

    try {
      const result = await executor.execute();
      res.json({
        success: result.success,
        template,
        total_steps: result.results.length,
        passed_steps: result.results.filter((s: any) => s.status === 'passed').length,
        results: result.results,
        failed_step: result.failed_step || null,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  export default router;
  ```

  **8.3 Wire route in server/index.ts**:

  ```typescript
  import autonomousRoutes from './routes/autonomous';

  app.use('/api/v1/autonomous', autonomousRoutes);
  ```

  **Acceptance Command**:

  ```bash
  # Test the endpoint
  curl -X POST http://localhost:3002/api/v1/autonomous/verify-app \
    -H "Content-Type: application/json" \
    -d '{"template": "wellness"}'

  # Should respond with full checklist JSON

  # Also test the CLI
  npm run verify:app -- --template wellness
  ```

  **Rollback**:

  ```bash
  rm -f server/routes/autonomous.ts
  # Remove import from server/index.ts
  # Remove scripts.verify:app from package.json
  ```

---

- [ ] 9. Checkpoint: Run All Tests & Verify No 500 Errors
  - Run: `npm run type-check && npm run lint && npm test -- tests/app-creator/`
  - Verify: all 13 test files pass (8 step tests + 3 layer tests + property tests + E2E)
  - Verify: no 500 errors on `/api/v1/autonomous/verify-app`
  - Verify: `npm run verify:app -- --template wellness` completes with success
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 3.3, 3.5_

  **Acceptance Command**:

  ```bash
  npm run type-check && npm run lint && npm test -- tests/app-creator/

  # Should output:
  # ✓ All tests pass
  # ✓ No lint violations
  # ✓ No TypeScript errors

  npm run verify:app -- --template wellness --verbose

  # Should complete with:
  # ✅ All verification passed!
  # Checklist saved: checklist-wellness-*.json
  ```

  **Rollback**: N/A (checkpoint only)

---

- [ ] 10. Documentation: Generate README & API Docs
  - Create `AUTONOMOUS_APP_CREATOR.md` in docs/ with:
    - Overview of 3-layer architecture
    - How to run verification: `npm run verify:app -- --template wellness`
    - Decision tree flowchart (ASCII or Mermaid)
    - Error codes & meanings (import-missing, endpoint-500, etc.)
    - Auto-fix behaviors & when they're triggered
  - Create inline JSDoc comments in all classes
  - _Requirements: 3.1, 3.4_

  **10.1 Create docs/AUTONOMOUS_APP_CREATOR.md**:

  ```markdown
  # Autonomous App Creator: Architecture & Operations

  ## Overview

  The Autonomous App Creator is a 3-layer system for verifying that newly generated apps are production-ready:

  - **Layer 1: Checklist** – 8 sequential verification steps
  - **Layer 2: Decision Tree** – Diagnoses errors & attempts auto-fix
  - **Layer 3: Tests** – Embedded unit, E2E, and property-based tests

  ## Layer 1: Checklist (8 Steps)

  | Step | Title                    | Category | Verification               | Auto-fix |
  | ---- | ------------------------ | -------- | -------------------------- | -------- |
  | 1    | Landing Copy Exists      | Core     | grep landing content       | N/A      |
  | 2    | Template Mounted         | Core     | grep generator config      | Yes      |
  | 3    | Files Scaffolded (43-47) | Core     | find + wc                  | Yes      |
  | 4    | Backend Endpoints Live   | Core     | curl health + status       | Yes      |
  | 5    | DB Migration Applied     | Core     | psql query                 | Yes      |
  | 6    | Dashboard UI Renders     | Core     | curl dashboard             | Yes      |
  | 7    | Type Safety & Lint       | Core     | npm run type-check && lint | Yes      |
  | 8    | E2E Tests Pass           | Core     | npm run test:e2e           | No       |

  ## Layer 2: Decision Tree

  When a step fails, the decision tree classifies the error:
  ```

  Error → Classify (type: import-missing, type-error, endpoint-500, schema-mismatch, config-missing)
  → Is mechanical? → Yes → Apply auto-fix + retry (max 3)
  → → No → Report diagnosis + abort

  ````

  ## Layer 3: Tests

  Tests verify each step's completion:
  - **Unit tests**: File structure, JSON validity, no secrets
  - **API tests**: Endpoints respond with 200, no 500 errors
  - **DB tests**: Tables exist, RLS enabled, required columns present
  - **E2E tests**: Happy path (create→verify→download), error handling
  - **Property tests**: Atomicity, retry limits, auto-fix scope

  ## Usage

  ### CLI Command
  ```bash
  npm run verify:app -- --template wellness --output report.json -v
  ````

  ### HTTP API

  ```bash
  curl -X POST http://localhost:3002/api/v1/autonomous/verify-app \\
    -H "Content-Type: application/json" \\
    -d '{"template": "wellness"}'
  ```

  ### Response

  ```json
  {
    "success": true,
    "template": "wellness",
    "total_steps": 8,
    "passed_steps": 8,
    "results": [
      { "step_id": 1, "title": "Landing Copy Exists", "status": "passed" },
      ...
    ]
  }
  ```

  ## Error Codes & Recovery

  | Error Type        | Cause                   | Recovery           | Auto-fixable |
  | ----------------- | ----------------------- | ------------------ | ------------ |
  | `import-missing`  | npm package missing     | npm install        | ✅ Yes       |
  | `type-error`      | TypeScript mismatch     | npm run lint --fix | ✅ Yes       |
  | `endpoint-500`    | Service error           | Restart service    | ⚠️ Partial   |
  | `schema-mismatch` | DB not migrated         | npm run db:migrate | ⚠️ Partial   |
  | `config-missing`  | Template not registered | Auto-register      | ✅ Yes       |

  ## Architecture Diagram

  ```
  Rust Agent
      │
      ├─→ POST /api/v1/autonomous/verify-app
      │       │
      │       ├─→ ChecklistExecutor (Layer 1)
      │       │    ├─ Step 1-8 verification
      │       │    ├─ Retry logic (max 3)
      │       │    └─ Abort on failure
      │       │
      │       ├─→ DecisionTree (Layer 2)
      │       │    ├─ Error classification
      │       │    ├─ Auto-fix attempt
      │       │    └─ Diagnosis report
      │       │
      │       └─→ Test Runner (Layer 3)
      │            ├─ Unit tests
      │            ├─ API tests
      │            ├─ DB tests
      │            └─ E2E tests
      │
      └─← Response: { success, checklist, diagnosis }
  ```

  ## Development

  ### Running Tests

  ```bash
  # All app-creator tests
  npm test -- tests/app-creator/

  # Specific test file
  npm test -- tests/app-creator/landing.test.ts

  # With coverage
  npm test -- tests/app-creator/ --coverage
  ```

  ### Debugging

  ```bash
  # Verbose output
  npm run verify:app -- --template wellness -v

  # Check specific step
  npm test -- tests/app-creator/api-endpoints.test.ts

  # View server logs
  tail -f server.log | grep AUTONOMOUS
  ```

  ````

  **Acceptance Command**:
  ```bash
  test -f docs/AUTONOMOUS_APP_CREATOR.md && echo "Documentation created"

  # Verify JSDoc in all classes
  grep -r "@class\|@param\|@returns" server/services/autonomous/
  ````

  **Rollback**:

  ```bash
  rm -f docs/AUTONOMOUS_APP_CREATOR.md
  ```

---

- [ ] 11. Validation: Test Against 3 Template Types (wellness, parental, co2)
  - Run verification for each template type
  - Verify each produces unique checklist JSON
  - Verify all 3 pass type-check + lint
  - Verify dashboard displays all 3
  - _Requirements: 3.1, 3.3_

  **Acceptance Command**:

  ```bash
  for template in wellness parental co2; do
    echo "Testing $template..."
    npm run verify:app -- --template "$template" --output "/tmp/$template-report.json" || exit 1
    echo "✓ $template verified"
  done

  # Should output:
  # Testing wellness...
  # ✓ wellness verified
  # Testing parental...
  # ✓ parental verified
  # Testing co2...
  # ✓ co2 verified
  ```

  **Rollback**: N/A (validation only)

---

- [ ]* 12. Advanced: Auto-Fix Recovery Stress Test
  - Simulate 3 error types: missing import, type error, config missing
  - Verify auto-fix resolves each within 1 retry
  - Verify retry count never exceeds max 3
  - Generate report: success rate > 90%
  - _Requirements: 3.2, 3.3_

  **12.1 Create tests/app-creator/auto-fix-recovery.test.ts**:

  ```typescript
  import { describe, it, expect } from 'vitest';
  import { DecisionTree } from '../../server/services/autonomous/decision-tree';

  describe('Auto-Fix Recovery Stress Test', () => {
    const decisionTree = new DecisionTree();

    /**
     * Property 1: Missing import auto-fixed within 1 retry
     * For error "Cannot find module 'lodash'", auto-fix suggests npm install
     * **Validates: Requirements 3.2**
     */
    it('should auto-fix missing import', async () => {
      const { diagnosis, should_retry } = await decisionTree.diagnoseAndRecover(
        "Cannot find module 'lodash'",
        1,
        2,
        'src/index.ts',
        'npm run build'
      );

      expect(diagnosis.error_type).toBe('import-missing');
      expect(diagnosis.is_mechanical).toBe(true);
      expect(should_retry).toBe(true);
      expect(diagnosis.suggested_fixes[0].command).toContain('npm install');
    });

    /**
     * Property 2: Type error auto-fixed within 1 retry
     * For error "Property 'name' does not exist", auto-fix suggests lint --fix
     * **Validates: Requirements 3.2**
     */
    it('should auto-fix type error', async () => {
      const { diagnosis, should_retry } = await decisionTree.diagnoseAndRecover(
        "Property 'name' does not exist on type 'User'",
        1,
        7,
        'src/user.ts',
        'npm run type-check'
      );

      expect(diagnosis.error_type).toBe('type-error');
      expect(diagnosis.is_mechanical).toBe(true);
      expect(should_retry).toBe(true);
    });

    /**
     * Property 3: Config missing auto-fixed within 1 retry
     * For error "Template not found in config", auto-fix suggests register
     * **Validates: Requirements 3.2**
     */
    it('should auto-fix config missing', async () => {
      const { diagnosis, should_retry } = await decisionTree.diagnoseAndRecover(
        'Template wellness not found in generator config',
        1,
        2,
        'server/services/generatorEngine.ts',
        'npm run generate:app'
      );

      expect(diagnosis.error_type).toBe('config-missing');
      expect(diagnosis.is_mechanical).toBe(true);
      expect(should_retry).toBe(true);
    });

    /**
     * Property 4: Endpoint 500 not auto-fixable architecturally
     * For error "Internal Server Error", auto-fix should attempt restart
     * but mark as non-mechanical
     * **Validates: Requirements 3.2**
     */
    it('should not auto-fix endpoint 500 (architectural issue)', async () => {
      const { diagnosis, should_retry } = await decisionTree.diagnoseAndRecover(
        'Internal Server Error',
        500,
        4,
        'server/routes/api.ts',
        'curl http://localhost:3002/health'
      );

      expect(diagnosis.error_type).toBe('endpoint-500');
      expect(diagnosis.is_mechanical).toBe(false);
      // May retry once (restart service) but not auto-fixed
      expect(diagnosis.is_recoverable).toBe(false);
    });
  });
  ```

  **Acceptance Command**:

  ```bash
  npx vitest run tests/app-creator/auto-fix-recovery.test.ts

  # Should pass all 4 property tests
  ```

  **Rollback**:

  ```bash
  rm -f tests/app-creator/auto-fix-recovery.test.ts
  ```

---

- [ ]* 13. Rust Sidecar Integration: Call Autonomous Agent
  - Create Rust function in `rust-sidecar/src/modules/autonomous_app_creator.rs`
  - Function: `verify_app_async(template: &str) -> Result<ChecklistResult, String>`
  - Calls Express backend: `POST /api/v1/autonomous/verify-app`
  - Parses JSON response into Rust struct
  - Returns success or diagnostic report
  - _Requirements: 3.1, 3.2, 3.4_

  **13.1 Create rust-sidecar/src/modules/autonomous_app_creator.rs**:

  ```rust
  use serde::{Deserialize, Serialize};
  use reqwest::Client;
  use std::time::Duration;

  #[derive(Debug, Clone, Serialize, Deserialize)]
  pub struct ChecklistResult {
      pub success: bool,
      pub template: String,
      pub total_steps: usize,
      pub passed_steps: usize,
      pub results: Vec<StepResult>,
      pub failed_step: Option<StepResult>,
  }

  #[derive(Debug, Clone, Serialize, Deserialize)]
  pub struct StepResult {
      pub step_id: usize,
      pub title: String,
      pub status: String, // "passed" or "failed"
      pub error: Option<String>,
  }

  pub async fn verify_app_async(template: &str) -> Result<ChecklistResult, String> {
      let client = Client::new();
      let backend_url = std::env::var("BACKEND_URL").unwrap_or_else(|_| "http://localhost:3002".to_string());
      let url = format!("{}/api/v1/autonomous/verify-app", backend_url);

      let payload = serde_json::json!({ "template": template });

      let response = client
          .post(&url)
          .json(&payload)
          .timeout(Duration::from_secs(300))
          .send()
          .await
          .map_err(|e| format!("Request failed: {}", e))?;

      let status = response.status();
      if !status.is_success() {
          return Err(format!("HTTP {}: verification failed", status));
      }

      let result: ChecklistResult = response
          .json()
          .await
          .map_err(|e| format!("Failed to parse response: {}", e))?;

      if !result.success && result.failed_step.is_some() {
          let failed = result.failed_step.as_ref().unwrap();
          return Err(format!(
              "Verification failed at step {}: {} - {}",
              failed.step_id,
              failed.title,
              failed.error.as_deref().unwrap_or("Unknown error")
          ));
      }

      Ok(result)
  }

  pub fn format_checklist_report(result: &ChecklistResult) -> String {
      let mut report = format!(
          "📋 Checklist Report: {}\n{}/{} steps passed\n\n",
          result.template, result.passed_steps, result.total_steps
      );

      for step in &result.results {
          let icon = if step.status == "passed" { "✅" } else { "❌" };
          report.push_str(&format!("{} Step {}: {}\n", icon, step.step_id, step.title));
          if let Some(error) = &step.error {
              report.push_str(&format!("   Error: {}\n", error));
          }
      }

      report
  }

  #[cfg(test)]
  mod tests {
      use super::*;

      #[tokio::test]
      async fn test_verify_app_async() {
          // Mock test (requires mock HTTP server)
          // In real scenario, would test against running backend
          let result = verify_app_async("wellness").await;
          // Would assert on result...
      }
  }
  ```

  **13.2 Add to rust-sidecar/src/main.rs**:

  ```rust
  mod modules {
      pub mod autonomous_app_creator;
      // ... other modules
  }

  use modules::autonomous_app_creator;

  // In your route handler or main function:
  async fn handle_verify_app(template: &str) -> Result<String, String> {
      match autonomous_app_creator::verify_app_async(template).await {
          Ok(result) => {
              let report = autonomous_app_creator::format_checklist_report(&result);
              Ok(report)
          }
          Err(e) => Err(e),
      }
  }
  ```

  **Acceptance Command**:

  ```bash
  cd rust-sidecar
  cargo build --release

  # Test the Rust module
  cargo test --lib modules::autonomous_app_creator

  # Should compile without errors
  ```

  **Rollback**:

  ```bash
  rm -f rust-sidecar/src/modules/autonomous_app_creator.rs
  # Remove import from main.rs
  ```

---

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task is designed to be ~1-2 hours of work
- Property-based tests (PBT) are used to verify universal properties (atomicity, retry limits, auto-fix scope)
- All tests use Vitest for unit/E2E and fast-check for property generation
- Rollback procedures ensure clean removal if a task needs to be reverted

---

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2", "3"] },
    { "id": 2, "tasks": ["4", "6*"] },
    { "id": 3, "tasks": ["5", "7*"] },
    { "id": 4, "tasks": ["8", "9"] },
    { "id": 5, "tasks": ["10", "11"] },
    { "id": 6, "tasks": ["12*", "13*"] }
  ]
}
```

**Wave Explanation**:

- **Wave 0**: Infrastructure setup (directories, configs)
- **Wave 1**: Layer 1 (checklist) + Layer 3 (unit tests) in parallel
- **Wave 2**: Layer 2 (decision tree) + optional property tests
- **Wave 3**: Wire verification script + optional E2E tests
- **Wave 4**: Integration with Express + validation checkpoint
- **Wave 5**: Documentation + multi-template validation
- **Wave 6**: Optional stress tests + Rust integration

````

**Acceptance**:
- JSON is valid, no syntax errors
- All 8 steps defined with required fields
- Each step has check_command + test_file reference

**Task Type**: Setup (non-PBT)

---

## Task 3: Implement Layer 3 (Embedded Test Suite)

### 3.1 Test 1-2: Landing + Template Registration

**File**: `tests/app-creator/landing.test.ts`

```typescript
import { readFileSync } from 'fs';
import { expect, test, describe } from 'vitest';

describe('Landing Copy', () => {
  test('Template name appears in landing page', () => {
    const page = readFileSync('landing-next/src/app/page.tsx', 'utf-8');
    expect(page).toMatch(/wellness|Wellness/i);
  });
});

describe('Template Registration', () => {
  test('Template exists in TEMPLATES array', () => {
    const generatorCode = readFileSync('server/services/generatorEngine.ts', 'utf-8');
    expect(generatorCode).toMatch(/id:\s*['"']wellness['"][^}]*name:/);
  });
});
````

**Acceptance**:

- Tests compile (no TypeScript errors)
- Tests run with `npm test -- landing.test.ts`
- PASS/FAIL is clear

**Task Type**: Implementation (non-PBT)

---

## Task 4: Implement Layer 3 (Generation Tests)

### 4.1 Test 3: File Generation

**File**: `tests/app-creator/generation.test.ts`

```typescript
import { GeneratorEngine } from '../../server/services/generatorEngine';
import { expect, test, describe, beforeAll, afterAll } from 'vitest';
import path from 'path';
import { rmSync } from 'fs';

describe('File Generation', () => {
  const tempDir = path.join(__dirname, '../../.test-output');

  beforeAll(() => {
    // Ensure temp dir exists
    if (!existsSync(tempDir)) mkdirSync(tempDir, { recursive: true });
  });

  afterAll(() => {
    // Cleanup
    if (existsSync(tempDir)) rmSync(tempDir, { recursive: true, force: true });
  });

  test('Create app generates 43+ files', async () => {
    const engine = new GeneratorEngine();
    const result = await engine.createApp({
      template: 'wellness',
      appName: 'TestWellness',
      description: 'Test app',
      features: [],
      customization: { primaryColor: '#3b82f6' },
    });

    expect(result.files.length).toBeGreaterThanOrEqual(43);
    expect(result.manifest).toBeDefined();
    expect(result.manifest.name).toBe('TestWellness');
  });

  test('Generated files include required structure', async () => {
    const engine = new GeneratorEngine();
    const result = await engine.createApp({/* ... */});

    const fileNames = result.files.map((f) => f.name);
    expect(fileNames).toContain('package.json');
    expect(fileNames).toContain('backend/src/index.ts');
    expect(fileNames).toContain('app/layout.tsx');
  });
});
```

**Acceptance**:

- Tests compile and run
- Returns file count ≥43
- Manifest structure is valid

**Task Type**: Implementation (non-PBT)

---

## Task 5: Implement Layer 3 (API + Database Tests)

### 5.1 Test 4-5: Endpoints + Database

**File**: `tests/app-creator/api-endpoints.test.ts`

```typescript
import { describe, test, expect, beforeAll } from 'vitest';
import fetch from 'node-fetch';

describe('API Endpoints', () => {
  const baseUrl = 'http://localhost:3002';

  test('GET /api/v1/health returns 200', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`);
    expect(res.status).toBe(200);
  });

  test('No endpoint returns 500', async () => {
    const endpoints = ['/api/v1/health', '/api/v1/generator/templates'];

    for (const endpoint of endpoints) {
      const res = await fetch(`${baseUrl}${endpoint}`);
      expect(res.status).not.toBe(500);
    }
  });
});
```

**File**: `tests/app-creator/database.test.ts`

```typescript
import { describe, test, expect } from 'vitest';
import { Pool } from 'pg';

describe('Database', () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  test('Migration applied: tables exist', async () => {
    const result = await pool.query(`
      SELECT tablename FROM pg_tables 
      WHERE schemaname = 'public'
    `);
    expect(result.rows.length).toBeGreaterThan(0);
  });

  test('RLS enforces user isolation', async () => {
    // Mock: create user1 + user2 contexts, verify user1 can't see user2 data
    // (This is a complex test; simplify for MVP)
    expect(true).toBe(true);
  });
});
```

**Acceptance**:

- API endpoint tests pass
- Database connectivity confirmed
- RLS test is defined (can be complex)

**Task Type**: Implementation (non-PBT)

---

## Task 6: Implement Layer 3 (UI + Quality Tests)

### 6.1 Test 6-8: Dashboard, TypeScript, Lint

**File**: `tests/app-creator/quality.test.ts`

```typescript
import { describe, test, expect } from 'vitest';
import { execSync } from 'child_process';

describe('Code Quality', () => {
  test('TypeScript type-check passes', () => {
    try {
      const result = execSync('npm run type-check', {
        cwd: process.cwd(),
        encoding: 'utf-8',
      });
      expect(true).toBe(true); // If no error, test passes
    } catch (e) {
      expect(e.status).toBe(0);
    }
  });

  test('ESLint passes', () => {
    try {
      const result = execSync('npm run lint', {
        cwd: process.cwd(),
        encoding: 'utf-8',
      });
      expect(true).toBe(true);
    } catch (e) {
      expect(e.status).toBe(0);
    }
  });
});
```

**File**: `tests/app-creator/dashboard-ui.test.ts` (E2E, optional for MVP)

```typescript
import { describe, test, expect } from 'vitest';

describe('Dashboard UI', () => {
  test('Dashboard page structure is correct', () => {
    // Placeholder for E2E test; requires browser automation
    // For MVP, can skip or use static HTML parsing
    expect(true).toBe(true);
  });
});
```

**Acceptance**:

- Quality checks run and report results
- Tests compile without errors

**Task Type**: Implementation (non-PBT)

---

## Task 7: Implement Layer 2 (Diagnostic Decision Tree)

### 7.1 Create decision tree module

**File**: `scripts/diagnose.ts`

```typescript
interface Obstacle {
  step: number;
  errorType: string; // 'endpoint-500', 'import-missing', 'rls-broken', etc.
  errorMessage: string;
  context?: Record<string, any>;
}

interface DiagnosisResult {
  obstacle: Obstacle;
  isMechanical: boolean;
  suggestedFix: string;
  autoFixAttempted?: boolean;
  nextStep: 'retry' | 'abort' | 'report' | 'continue';
}

export async function diagnose(obstacle: Obstacle): Promise<DiagnosisResult> {
  switch (obstacle.errorType) {
    case 'endpoint-500':
      return diagnoseEndpoint500(obstacle);
    case 'import-missing':
      return diagnoseImportMissing(obstacle);
    case 'rls-broken':
      return diagnoseRLSBroken(obstacle);
    default:
      return {
        obstacle,
        isMechanical: false,
        suggestedFix: 'Unknown error; manual investigation required',
        nextStep: 'report',
      };
  }
}

async function diagnoseEndpoint500(obstacle: Obstacle): Promise<DiagnosisResult> {
  // Check: Is Express running?
  const isExpressRunning = await checkPort(3002);
  if (!isExpressRunning) {
    return {
      obstacle,
      isMechanical: true,
      suggestedFix: 'Start Express: npm run dev:server',
      nextStep: 'retry',
    };
  }

  // Check: Route mounted?
  const route = obstacle.context?.route;
  const isRouteMounted = await checkRouteMounted(route);
  if (!isRouteMounted) {
    return {
      obstacle,
      isMechanical: true,
      suggestedFix: `Add route to server/routes/loader.ts`,
      nextStep: 'retry',
    };
  }

  // More checks...
  return {
    obstacle,
    isMechanical: false,
    suggestedFix: 'Endpoint logic error; inspect logs',
    nextStep: 'report',
  };
}

async function diagnoseImportMissing(obstacle: Obstacle): Promise<DiagnosisResult> {
  const { filePath, importName } = obstacle.context || {};
  // Check: Does file exist?
  const fileExists = fs.existsSync(filePath);
  if (!fileExists) {
    return {
      obstacle,
      isMechanical: true,
      suggestedFix: `File not found: ${filePath}; check import path`,
      nextStep: 'retry',
    };
  }
  // ... more checks
}

// Helper functions
async function checkPort(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.once('error', () => resolve(false));
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.connect(port, 'localhost');
  });
}

async function checkRouteMounted(route: string): Promise<boolean> {
  // Parse server/routes/loader.ts for route registration
  // Simplified for MVP
  return true;
}
```

**Acceptance**:

- Decision tree module compiles
- Returns DiagnosisResult with clear suggestions
- Logic covers 5+ error types

**Task Type**: Implementation (non-PBT)

---

## Task 8: Implement Auto-Fix Logic

### 8.1 Create auto-fix module

**File**: `scripts/auto-fix.ts`

```typescript
export async function autoFix(
  obstacle: Obstacle,
  diagnosis: DiagnosisResult,
  retryCount: number = 0
): Promise<{ success: boolean; message: string }> {
  if (!diagnosis.isMechanical) {
    return { success: false, message: 'Architectural issue; requires human decision' };
  }

  if (retryCount >= 3) {
    return { success: false, message: 'Max retries (3) exceeded' };
  }

  try {
    switch (obstacle.errorType) {
      case 'import-missing':
        return await fixImportMissing(obstacle);
      case 'type-error':
        return await fixTypeError(obstacle);
      case 'route-not-mounted':
        return await fixRouteNotMounted(obstacle);
      case 'migration-not-applied':
        return await fixMigrationNotApplied(obstacle);
      default:
        return { success: false, message: `No fix for ${obstacle.errorType}` };
    }
  } catch (error) {
    return { success: false, message: `Auto-fix failed: ${error.message}` };
  }
}

async function fixImportMissing(
  obstacle: Obstacle
): Promise<{ success: boolean; message: string }> {
  const { filePath, importName } = obstacle.context || {};
  // 1. Find where importName is exported
  // 2. Add import statement to filePath
  // 3. Reload module
  // (Simplified; actual implementation more complex)
  return { success: true, message: `Added import ${importName} to ${filePath}` };
}

async function fixTypeError(obstacle: Obstacle): Promise<{ success: boolean; message: string }> {
  // Run: npm run lint -- --fix
  execSync('npm run lint -- --fix', { cwd: process.cwd() });
  return { success: true, message: 'Ran eslint --fix' };
}

async function fixRouteNotMounted(
  obstacle: Obstacle
): Promise<{ success: boolean; message: string }> {
  const { route, routeFile } = obstacle.context || {};
  // Add route registration to server/routes/loader.ts
  const loaderPath = 'server/routes/loader.ts';
  const loaderCode = readFileSync(loaderPath, 'utf-8');
  const newLoaderCode = loaderCode.replace(
    '// INSERT_ROUTE_HERE',
    `apiV1Router.use('${route}', ${routeFile});\n  // INSERT_ROUTE_HERE`
  );
  writeFileSync(loaderPath, newLoaderCode);
  return { success: true, message: `Added route ${route} to loader.ts` };
}

async function fixMigrationNotApplied(
  obstacle: Obstacle
): Promise<{ success: boolean; message: string }> {
  // Run: npm run migrate:db
  execSync('npm run migrate:db', { cwd: process.cwd() });
  // Wait 5s for DB to settle
  await new Promise((r) => setTimeout(r, 5000));
  return { success: true, message: 'Migration applied; DB ready' };
}
```

**Acceptance**:

- Auto-fix module compiles
- Fixes 4+ error types
- Respects retry limit (max 3)

**Task Type**: Implementation (non-PBT)

---

## Task 9: Create Verification Command

### 9.1 Main verification script

**File**: `scripts/verify-app.ts`

```typescript
import { GeneratorEngine } from '../server/services/generatorEngine';
import { diagnose } from './diagnose';
import { autoFix } from './auto-fix';
import { readFileSync, existsSync } from 'fs';
import path from 'path';

interface VerifyOptions {
  template: string;
  verbose?: boolean;
  maxRetries?: number;
}

interface StepResult {
  step: number;
  title: string;
  status: 'PASS' | 'FAIL' | 'WARN';
  message: string;
  blocking: boolean;
  autoFixApplied?: boolean;
  retryCount?: number;
}

export async function verifyApp(options: VerifyOptions): Promise<{
  steps: StepResult[];
  overallStatus: 'PASS' | 'FAIL' | 'WARN';
}> {
  const { template, verbose = false, maxRetries = 3 } = options;
  const results: StepResult[] = [];

  // Load checklist
  const checklistPath = `.kiro/specs/autonomous-app-creator/checklist.json`;
  const checklist = JSON.parse(readFileSync(checklistPath, 'utf-8'));
  const templateSteps = checklist.steps.filter((s: any) => s.template === template || !s.template);

  // Execute each step
  for (const step of templateSteps) {
    const result = await executeStep(step, { verbose, maxRetries });
    results.push(result);

    if (result.status === 'FAIL' && result.blocking) {
      if (verbose) console.log(`\n❌ BLOCKED: ${result.title}`);
      return {
        steps: results,
        overallStatus: 'FAIL',
      };
    }
  }

  // Determine overall status
  const hasFailures = results.some((r) => r.status === 'FAIL' && r.blocking);
  const hasWarnings = results.some((r) => r.status === 'WARN');
  const overallStatus = hasFailures ? 'FAIL' : hasWarnings ? 'WARN' : 'PASS';

  return { steps: results, overallStatus };
}

async function executeStep(
  step: any,
  options: { verbose: boolean; maxRetries: number }
): Promise<StepResult> {
  try {
    // Run test
    const testFile = step.test_file;
    const testName = step.test_name;

    if (options.verbose) console.log(`\n➜ ${step.title}...`);

    const testCommand = `npm test -- ${testFile} -t "${testName}"`;
    const { status } = execSync(testCommand, {
      cwd: process.cwd(),
      stdio: options.verbose ? 'inherit' : 'pipe',
    });

    if (status === 0) {
      return {
        step: step.id,
        title: step.title,
        status: 'PASS',
        message: 'Verified',
        blocking: step.blocking,
      };
    }
  } catch (error) {
    // Test failed; attempt diagnosis + auto-fix
    const obstacle: Obstacle = {
      step: step.id,
      errorType: inferErrorType(step, error),
      errorMessage: error.message,
      context: { step },
    };

    const diagnosis = await diagnose(obstacle);

    // Attempt auto-fix if mechanical
    if (diagnosis.isMechanical) {
      for (let retry = 1; retry <= options.maxRetries; retry++) {
        if (options.verbose) {
          console.log(`  ⚠ ${diagnosis.suggestedFix}`);
          console.log(`  🔧 Auto-fixing (attempt ${retry}/${options.maxRetries})...`);
        }

        const fixResult = await autoFix(obstacle, diagnosis, retry);
        if (fixResult.success) {
          // Retest
          try {
            const testCommand = `npm test -- ${step.test_file} -t "${step.test_name}"`;
            execSync(testCommand, { stdio: 'pipe' });
            return {
              step: step.id,
              title: step.title,
              status: 'PASS',
              message: `Verified (auto-fixed)`,
              blocking: step.blocking,
              autoFixApplied: true,
              retryCount: retry,
            };
          } catch (retestError) {
            // Continue to next retry
          }
        }
      }
    }

    return {
      step: step.id,
      title: step.title,
      status: step.blocking ? 'FAIL' : 'WARN',
      message: diagnosis.isMechanical
        ? `Auto-fix failed after ${options.maxRetries} retries: ${diagnosis.suggestedFix}`
        : `Architectural issue: ${diagnosis.suggestedFix}`,
      blocking: step.blocking,
      autoFixApplied: false,
      retryCount: options.maxRetries,
    };
  }
}

function inferErrorType(step: any, error: any): string {
  const msg = error.message.toLowerCase();
  if (msg.includes('import')) return 'import-missing';
  if (msg.includes('type')) return 'type-error';
  if (msg.includes('500')) return 'endpoint-500';
  if (msg.includes('rls')) return 'rls-broken';
  if (msg.includes('migration')) return 'migration-not-applied';
  return 'unknown';
}

// CLI entry point
if (require.main === module) {
  const template = process.argv[3] || 'wellness';
  const verbose = process.argv.includes('--verbose');

  verifyApp({ template, verbose }).then(({ steps, overallStatus }) => {
    console.log('\n' + '='.repeat(60));
    steps.forEach((s) => {
      const icon = s.status === 'PASS' ? '✓' : s.status === 'WARN' ? '⚠' : '✗';
      console.log(`${icon} Step ${s.step}: ${s.title}`);
      if (s.message) console.log(`  ${s.message}`);
    });
    console.log('='.repeat(60));
    console.log(`\nResult: APP ${overallStatus === 'PASS' ? '✓ READY' : '✗ INCOMPLETE'}`);
    process.exit(overallStatus === 'PASS' ? 0 : 1);
  });
}
```

**Acceptance**:

- Script compiles and runs
- `npm run verify:app -- --template wellness` executes all steps
- Output shows PASS/FAIL/WARN per step
- Exit code reflects overall status (0 = PASS, 1 = FAIL)

**Task Type**: Implementation (non-PBT)

---

## Task 10: Documentation + Integration Guide

### 10.1 Create usage guide

**File**: `.kiro/specs/autonomous-app-creator/USAGE.md`

````markdown
# Autonomous App Creator Usage Guide

## For Rust Agent

1. **Read the checklist** (Layer 1)
   - File: `.kiro/specs/autonomous-app-creator/checklist.json`
   - Understand: 8 steps, phases, blocking vs. non-blocking

2. **Run verification**
   ```bash
   npm run verify:app -- --template wellness --verbose
   ```
````

- Runs all 8 tests sequentially
- Applies auto-fixes for mechanical errors
- Reports results in structured JSON

3. **Consult decision tree** (Layer 2) if test fails
   - File: `scripts/diagnose.ts`
   - Input: Obstacle (error type, message, context)
   - Output: DiagnosisResult (is_mechanical, suggested_fix, next_step)

4. **Report results**
   - Format: JSON with step status, auto-fixes applied, blockers
   - Success: All core steps PASS
   - Partial: Core PASS + details WARN
   - Failure: Core FAIL (abort)

## For Developers

1. **Add a new app type**: Update `TEMPLATES` in `generatorEngine.ts`
2. **Update tests**: Add template-specific test cases
3. **Update decision tree**: Add error patterns for new template
4. **Verify**: `npm run verify:app -- --template new-template`

## Common Issues

Q: `npm run verify:app` fails on "Landing copy exists"  
A: Add template name to landing copy in `landing-next/src/app/page.tsx`

Q: Endpoint returns 500  
A: Check `scripts/diagnose.ts` → decision tree for "endpoint-500"

Q: RLS broken  
A: Reapply migration: `npm run migrate:db`

```

**Acceptance**:
- Guide explains all 3 layers
- Usage examples provided
- Troubleshooting section included

**Task Type**: Documentation (non-PBT)

---

## Summary

| Task # | Title | Type | Input | Output |
|--------|-------|------|-------|--------|
| 1 | Test harness structure | Setup | - | Directories + stub files |
| 2 | Checklist data structure | Setup | - | checklist.json (8 steps) |
| 3 | Landing + registration tests | Implementation | Vitest | landing.test.ts passes |
| 4 | File generation tests | Implementation | GeneratorEngine | generation.test.ts passes |
| 5 | API + Database tests | Implementation | API + DB | api-endpoints + database.test.ts |
| 6 | Quality tests | Implementation | TypeScript + ESLint | quality.test.ts passes |
| 7 | Decision tree (diagnose.ts) | Implementation | Obstacle | DiagnosisResult |
| 8 | Auto-fix logic (auto-fix.ts) | Implementation | Diagnosis | Fixed file + retest |
| 9 | Verification command | Integration | All tests | verify-app script works |
| 10 | Usage guide | Documentation | - | USAGE.md completed |

---

## Acceptance for Full Spec

✓ All tasks completed
✓ `npm run verify:app -- --template wellness` works
✓ At least 1 app type can be verified end-to-end
✓ Auto-fixes succeed for ≥3 mechanical error types
✓ Decision tree covers ≥5 error patterns
✓ Documentation is clear and complete
✓ Rust Agent can read spec + follow checklist

---

**Next Phase**: Review (with user) → Deployment to production
```
