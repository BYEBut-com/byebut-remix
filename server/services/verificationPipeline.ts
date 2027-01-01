/**
 * Verification Pipeline Service
 *
 * Multi-stage verification: typecheck → lint → tests → RLS validation → Rust compile.
 *
 * Early exit: if typecheck fails, other stages are skipped.
 * All steps are observable with timestamps and durations.
 */

import { logger } from './logger.js';
import { runtimeManager, RunCommandResult } from './runtimeManager.js';
import { promises as fsp } from 'node:fs';
import path from 'path';

export interface VerificationStep {
  name: string;
  passed: boolean;
  stdout: string;
  stderr: string;
  durationMs: number;
}

export interface VerificationResult {
  passed: boolean;
  steps: VerificationStep[];
  failedAt?: string;
  summary: string;
  totalDurationMs: number;
}

export class VerificationPipeline {
  /**
   * Run full verification pipeline
   */
  async verify(
    targetPath: string,
    type: 'full' | 'quick' | 'typecheck-only' = 'full'
  ): Promise<VerificationResult> {
    const startTime = Date.now();
    const steps: VerificationStep[] = [];
    let failedAt: string | undefined;

    logger.info(`[VerificationPipeline] Starting verification`, {
      target_path: targetPath,
      type,
    });

    // Step 1: TypeCheck
    const typecheckResult = await this.typecheck(targetPath);
    steps.push(typecheckResult);

    if (!typecheckResult.passed) {
      failedAt = 'typecheck';
      const totalDuration = Date.now() - startTime;

      logger.error(`[VerificationPipeline] Verification failed at typecheck`, {
        target_path: targetPath,
        duration_ms: totalDuration,
      });

      return {
        passed: false,
        steps,
        failedAt,
        summary: 'TypeScript compilation failed',
        totalDurationMs: totalDuration,
      };
    }

    // If typecheck-only, stop here
    if (type === 'typecheck-only') {
      const totalDuration = Date.now() - startTime;
      return {
        passed: true,
        steps,
        summary: 'TypeCheck passed',
        totalDurationMs: totalDuration,
      };
    }

    // Step 2: Lint
    const lintResult = await this.lint(targetPath);
    steps.push(lintResult);

    if (!lintResult.passed && type === 'full') {
      logger.warn(`[VerificationPipeline] Lint warnings detected (non-blocking)`, {
        target_path: targetPath,
      });
    }

    // Step 3: Tests (only if full)
    if (type === 'full') {
      const testResult = await this.runTests(targetPath);
      steps.push(testResult);

      if (!testResult.passed) {
        failedAt = 'tests';
      }
    }

    // Step 4: RLS Validation (only if full)
    if (type === 'full') {
      const rlsResult = await this.validateRls(targetPath);
      steps.push(rlsResult);

      if (!rlsResult.passed) {
        logger.warn(`[VerificationPipeline] RLS validation issues`, {
          target_path: targetPath,
        });
      }
    }

    // Step 5: Rust Compilation (only if Rust sidecar in target)
    if (type === 'full' && targetPath.includes('rust-sidecar')) {
      const rustResult = await this.compileRust(targetPath);
      steps.push(rustResult);

      if (!rustResult.passed) {
        failedAt = 'rust_compile';
      }
    }

    const totalDuration = Date.now() - startTime;
    const passed = failedAt === undefined;

    logger.info(`[VerificationPipeline] Verification complete`, {
      target_path: targetPath,
      passed,
      steps_count: steps.length,
      duration_ms: totalDuration,
      failed_at: failedAt,
    });

    return {
      passed,
      steps,
      failedAt,
      summary: passed ? 'All verification steps passed' : `Verification failed at: ${failedAt}`,
      totalDurationMs: totalDuration,
    };
  }

  /**
   * TypeScript type checking
   */
  private async typecheck(targetPath: string): Promise<VerificationStep> {
    const startTime = Date.now();
    const stepName = 'typecheck';

    logger.info(`[VerificationPipeline] Running typecheck`, { target_path: targetPath });

    try {
      // 240s: tsc frío sobre node_modules linkeados del monorepo tarda
      // ~60-90s en CPU modesta — 60s timeout falso-fallaba siempre.
      const result = await runtimeManager.runCommand('npm run type-check', targetPath, 240000);

      const passed = result.exitCode === 0;
      const duration = Date.now() - startTime;

      return {
        name: stepName,
        passed,
        stdout: result.stdout.slice(0, 8000),
        stderr: result.stderr.slice(0, 8000),
        durationMs: duration,
      };
    } catch (error) {
      const duration = Date.now() - startTime;
      logger.error(`[VerificationPipeline] Typecheck failed`, {
        target_path: targetPath,
        error: error instanceof Error ? error.message : String(error),
      });

      return {
        name: stepName,
        passed: false,
        stdout: '',
        stderr: error instanceof Error ? error.message : String(error),
        durationMs: duration,
      };
    }
  }

  /**
   * ESLint linting
   */
  private async lint(targetPath: string): Promise<VerificationStep> {
    const startTime = Date.now();
    const stepName = 'lint';

    logger.info(`[VerificationPipeline] Running lint`, { target_path: targetPath });

    try {
      const result = await runtimeManager.runCommand('npm run lint', targetPath, 120000);

      const passed = result.exitCode === 0;
      const duration = Date.now() - startTime;

      return {
        name: stepName,
        passed,
        stdout: result.stdout.slice(0, 8000),
        stderr: result.stderr.slice(0, 8000),
        durationMs: duration,
      };
    } catch (error) {
      const duration = Date.now() - startTime;
      logger.warn(`[VerificationPipeline] Lint check had issues`, {
        target_path: targetPath,
        error: error instanceof Error ? error.message : String(error),
      });

      return {
        name: stepName,
        passed: false, // Lint failures are reported but not blocking
        stdout: '',
        stderr: error instanceof Error ? error.message : String(error),
        durationMs: duration,
      };
    }
  }

  /**
   * Unit tests
   */
  private async runTests(targetPath: string): Promise<VerificationStep> {
    const startTime = Date.now();
    const stepName = 'tests';

    logger.info(`[VerificationPipeline] Running tests`, { target_path: targetPath });

    try {
      const result = await runtimeManager.runCommand('npm test', targetPath, 180000);

      const passed = result.exitCode === 0;
      const duration = Date.now() - startTime;

      return {
        name: stepName,
        passed,
        stdout: result.stdout.slice(0, 8000),
        stderr: result.stderr.slice(0, 8000),
        durationMs: duration,
      };
    } catch (error) {
      const duration = Date.now() - startTime;
      logger.error(`[VerificationPipeline] Tests failed`, {
        target_path: targetPath,
        error: error instanceof Error ? error.message : String(error),
      });

      return {
        name: stepName,
        passed: false,
        stdout: '',
        stderr: error instanceof Error ? error.message : String(error),
        durationMs: duration,
      };
    }
  }

  /**
   * Validate RLS policies in SQL migrations
   */
  private async validateRls(targetPath: string): Promise<VerificationStep> {
    const startTime = Date.now();
    const stepName = 'rls_validation';

    logger.info(`[VerificationPipeline] Validating RLS policies`, { target_path: targetPath });

    try {
      // Scan SQL files for RLS policies
      const migrationsPath = path.join(targetPath, 'supabase/migrations');

      let files: string[];
      try {
        files = (await fsp.readdir(migrationsPath)).filter((f) => f.endsWith('.sql'));
      } catch {
        const duration = Date.now() - startTime;
        return {
          name: stepName,
          passed: true,
          stdout: 'No migrations directory found',
          stderr: '',
          durationMs: duration,
        };
      }

      const issues: string[] = [];
      const contents = await Promise.all(
        files.map((file) => fsp.readFile(path.join(migrationsPath, file), 'utf-8'))
      );

      for (const [index, file] of files.entries()) {
        const content = contents[index] ?? '';

        // Check for RLS policies without explicit checks
        if (
          content.includes('CREATE POLICY') &&
          content.includes("role = 'authenticated'") &&
          !content.includes('user_id =')
        ) {
          issues.push(`${file}: RLS policy missing user_id check`);
        }
      }

      const duration = Date.now() - startTime;

      return {
        name: stepName,
        passed: issues.length === 0,
        stdout: `Scanned ${files.length} migrations`,
        stderr: issues.join('; '),
        durationMs: duration,
      };
    } catch (error) {
      const duration = Date.now() - startTime;
      logger.error(`[VerificationPipeline] RLS validation error`, {
        target_path: targetPath,
        error: error instanceof Error ? error.message : String(error),
      });

      return {
        name: stepName,
        passed: false,
        stdout: '',
        stderr: error instanceof Error ? error.message : String(error),
        durationMs: duration,
      };
    }
  }

  /**
   * Compile Rust
   */
  private async compileRust(targetPath: string): Promise<VerificationStep> {
    const startTime = Date.now();
    const stepName = 'rust_compile';

    logger.info(`[VerificationPipeline] Compiling Rust`, { target_path: targetPath });

    try {
      const result = await runtimeManager.compileRust(targetPath, 'check');

      const passed = result.exitCode === 0;
      const duration = Date.now() - startTime;

      return {
        name: stepName,
        passed,
        stdout: result.stdout.slice(0, 8000),
        stderr: result.stderr.slice(0, 8000),
        durationMs: duration,
      };
    } catch (error) {
      const duration = Date.now() - startTime;
      logger.error(`[VerificationPipeline] Rust compilation failed`, {
        target_path: targetPath,
        error: error instanceof Error ? error.message : String(error),
      });

      return {
        name: stepName,
        passed: false,
        stdout: '',
        stderr: error instanceof Error ? error.message : String(error),
        durationMs: duration,
      };
    }
  }
}

export const verificationPipeline = new VerificationPipeline();
