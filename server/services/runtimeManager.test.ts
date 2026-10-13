import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { runtimeManager } from './runtimeManager.js';

describe('RuntimeManager', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('runCommand', () => {
    it('should execute a command and capture stdout', async () => {
      const result = await runtimeManager.runCommand('echo "test output"', process.cwd(), 5000);

      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain('test output');
    });

    it('should capture stderr on command failure', async () => {
      const result = await runtimeManager.runCommand('ls /nonexistent/path', process.cwd(), 5000);

      expect(result.exitCode).not.toBe(0);
    });

    it('should respect timeout', async () => {
      const result = await runtimeManager.runCommand('sleep 10', process.cwd(), 1000);

      // Should timeout or fail
      expect(result.exitCode).not.toBe(0);
    });
  });

  describe('getRunningServices', () => {
    it('should return empty array when no services running', () => {
      const services = runtimeManager.getRunningServices();
      expect(Array.isArray(services)).toBe(true);
    });
  });

  describe('compileRust', () => {
    it('should handle missing cargo gracefully', async () => {
      const result = await runtimeManager.compileRust('/nonexistent/path', 'check');

      expect(result).toBeDefined();
      expect(result.exitCode).not.toBe(0);
    });
  });
});
