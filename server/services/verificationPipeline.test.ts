import { describe, it, expect, vi, beforeEach } from 'vitest';
import { verificationPipeline } from './verificationPipeline.js';
import { runtimeManager } from './runtimeManager.js';

vi.mock('./runtimeManager.js');

describe('VerificationPipeline', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('verify', () => {
    it('should pass with all stages successful', async () => {
      vi.mocked(runtimeManager.runCommand).mockResolvedValue({
        exitCode: 0,
        stdout: 'Success',
        stderr: '',
      });

      const result = await verificationPipeline.verify('/test/path', 'typecheck-only');

      expect(result.passed).toBe(true);
      expect(result.steps.length).toBeGreaterThan(0);
      expect(result.failedAt).toBeUndefined();
    });

    it('should fail early on typecheck failure', async () => {
      vi.mocked(runtimeManager.runCommand).mockResolvedValueOnce({
        exitCode: 1,
        stdout: '',
        stderr: 'Type error',
      });

      const result = await verificationPipeline.verify('/test/path', 'full');

      expect(result.passed).toBe(false);
      expect(result.failedAt).toBe('typecheck');
      expect(result.steps.length).toBe(1); // Only typecheck ran
    });

    it('should run all steps for full verification', async () => {
      vi.mocked(runtimeManager.runCommand).mockResolvedValue({
        exitCode: 0,
        stdout: 'Pass',
        stderr: '',
      });

      vi.mocked(runtimeManager.compileRust).mockResolvedValue({
        exitCode: 0,
        stdout: 'Compiled',
        stderr: '',
      });

      const result = await verificationPipeline.verify('/rust-sidecar', 'full');

      expect(result.passed).toBe(true);
      // Should include typecheck, lint, tests, rls_validation, rust_compile
      expect(result.steps.length).toBeGreaterThanOrEqual(3);
    });

    it('should skip typecheck-only mode after typecheck passes', async () => {
      vi.mocked(runtimeManager.runCommand).mockResolvedValue({
        exitCode: 0,
        stdout: '',
        stderr: '',
      });

      const result = await verificationPipeline.verify('/test/path', 'typecheck-only');

      expect(result.passed).toBe(true);
      expect(result.steps.length).toBe(1);
      expect(result.steps[0].name).toBe('typecheck');
    });

    it('should calculate total duration', async () => {
      vi.mocked(runtimeManager.runCommand).mockResolvedValue({
        exitCode: 0,
        stdout: '',
        stderr: '',
      });

      const result = await verificationPipeline.verify('/test/path', 'typecheck-only');

      expect(result.totalDurationMs).toBeGreaterThanOrEqual(0);
    });
  });

  describe('error handling', () => {
    it('should catch and report command execution errors', async () => {
      vi.mocked(runtimeManager.runCommand).mockRejectedValue(new Error('Command failed'));

      const result = await verificationPipeline.verify('/test/path', 'typecheck-only');

      expect(result.passed).toBe(false);
      expect(result.steps[0].stderr).toContain('Command failed');
    });
  });

  describe('step details', () => {
    it('should include stdout and stderr in steps', async () => {
      vi.mocked(runtimeManager.runCommand).mockResolvedValue({
        exitCode: 0,
        stdout: 'Type check output',
        stderr: 'Some warnings',
      });

      const result = await verificationPipeline.verify('/test/path', 'typecheck-only');

      const typeCheckStep = result.steps[0];
      expect(typeCheckStep.stdout).toBeDefined();
      expect(typeCheckStep.stderr).toBeDefined();
      expect(typeCheckStep.durationMs).toBeGreaterThanOrEqual(0);
    });
  });
});
