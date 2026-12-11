/**
 * Runtime Manager Service
 *
 * Manages Node/Python/Rust runtimes: spawn processes, monitor health, capture output.
 *
 * Used by AutonomousAgent to start services, run commands, and validate compilation.
 */

import { spawn, ChildProcess, exec, execFile } from 'child_process';
import { promisify } from 'util';
import { logger } from './logger.js';
import { access } from 'node:fs/promises';
import path from 'path';

const execAsync = promisify(exec);
const execFileAsync = promisify(execFile);

export interface RunCommandResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export interface ServiceHandle {
  name: string;
  processId: number;
  startTime: number;
}

export class RuntimeManager {
  private activeServices: Map<string, ChildProcess> = new Map();
  private isWindows: boolean = process.platform === 'win32';

  /**
   * Start a service (Node.js app, Python script, or Rust binary)
   */
  async startService(
    name: 'nextjs' | 'express' | 'rust',
    cwd?: string,
    command?: string
  ): Promise<void> {
    const startTime = Date.now();
    logger.info(`[RuntimeManager] Starting service: ${name}`, { cwd, command });

    try {
      // Determine command based on service type
      let startCmd: string;
      let workDir = cwd || process.cwd();

      switch (name) {
        case 'nextjs':
          startCmd = 'npm run dev';
          workDir = cwd || path.join(process.cwd(), '../landing-next');
          break;
        case 'express':
          startCmd = 'npm run dev';
          workDir = cwd || path.join(process.cwd(), '../server');
          break;
        case 'rust':
          startCmd = await this.getRustCommand();
          workDir = cwd || path.join(process.cwd(), '../rust-sidecar');
          break;
        default:
          throw new Error(`Unknown service: ${name}`);
      }

      // Use provided command if given
      if (command) {
        startCmd = command;
      }

      // Spawn process
      const proc = spawn('sh', ['-c', startCmd], {
        cwd: workDir,
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: true,
        windowsHide: true,
      });

      this.activeServices.set(name, proc);

      logger.info(`[RuntimeManager] Service started`, {
        name,
        pid: proc.pid,
        duration_ms: Date.now() - startTime,
      });

      // Wait for health check
      const healthUrl = this.getHealthUrl(name);
      const healthy = await this.waitForHealth(healthUrl, 30000);

      if (!healthy) {
        logger.warn(`[RuntimeManager] Service ${name} did not become healthy in time`, {
          name,
          health_url: healthUrl,
        });
      }
    } catch (error) {
      logger.error(`[RuntimeManager] Failed to start service ${name}`, {
        error: error instanceof Error ? error.message : String(error),
        cwd,
      });
      throw error;
    }
  }

  /**
   * Stop a running service
   */
  async stopService(name: string): Promise<void> {
    const proc = this.activeServices.get(name);
    if (!proc) {
      logger.warn(`[RuntimeManager] Service ${name} not found in active services`);
      return;
    }

    try {
      process.kill(-proc.pid!, 'SIGTERM');
      this.activeServices.delete(name);
      logger.info(`[RuntimeManager] Service stopped`, { name, pid: proc.pid });
    } catch (error) {
      logger.error(`[RuntimeManager] Failed to stop service ${name}`, {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Run a command synchronously with captured output
   */
  async runCommand(cmd: string, cwd: string, timeoutMs: number = 30000): Promise<RunCommandResult> {
    logger.info(`[RuntimeManager] Running command`, {
      command: cmd,
      cwd,
      timeout_ms: timeoutMs,
    });

    try {
      const { stdout, stderr } = await execAsync(cmd, {
        cwd,
        timeout: timeoutMs,
        maxBuffer: 1024 * 1024 * 10, // 10MB max buffer
      });

      logger.info(`[RuntimeManager] Command completed`, {
        command: cmd,
        stdout_length: stdout.length,
        stderr_length: stderr.length,
      });

      return {
        stdout,
        stderr,
        exitCode: 0,
      };
    } catch (error: any) {
      const stderr = error.stderr || error.message || String(error);
      const stdout = error.stdout || '';

      logger.warn(`[RuntimeManager] Command failed`, {
        command: cmd,
        exit_code: error.code || 1,
        stderr: stderr.slice(0, 500), // Truncate long errors
      });

      return {
        stdout,
        stderr,
        exitCode: error.code || 1,
      };
    }
  }

  /**
   * Wait for service to become healthy with exponential backoff
   */
  async waitForHealth(
    url: string,
    timeoutMs: number = 30000,
    maxRetries: number = 10
  ): Promise<boolean> {
    const startTime = Date.now();
    let retries = 0;

    while (Date.now() - startTime < timeoutMs && retries < maxRetries) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000);

        const response = await fetch(url, { signal: controller.signal });
        clearTimeout(timeoutId);

        if (response.ok || response.status === 200) {
          logger.info(`[RuntimeManager] Health check passed`, { url });
          return true;
        }
      } catch (error) {
        // Expected during startup
      }

      // Exponential backoff: 100ms, 200ms, 400ms, etc.
      const backoff = Math.min(100 * Math.pow(2, retries), 5000);
      await new Promise((resolve) => setTimeout(resolve, backoff));
      retries++;
    }

    logger.warn(`[RuntimeManager] Health check timed out`, { url, retries, timeout_ms: timeoutMs });
    return false;
  }

  /**
   * Get health check URL for a service
   */
  private getHealthUrl(name: 'nextjs' | 'express' | 'rust'): string {
    switch (name) {
      case 'nextjs':
        return 'http://localhost:3100/_health';
      case 'express':
        return `http://localhost:${process.env.PORT || 3102}/api/v1/health`;
      case 'rust':
        return 'http://localhost:8080/health';
    }
  }

  /**
   * Get Rust compilation command (Windows-aware)
   */
  private async getRustCommand(): Promise<string> {
    if (this.isWindows) {
      const cargoSerialPath = path.join(
        process.env.USERPROFILE || '',
        '.cargo/bin/cargo-serial.ps1'
      );
      const hasCargoSerial = await access(cargoSerialPath)
        .then(() => true)
        .catch(() => false);
      if (hasCargoSerial) {
        return `powershell -ExecutionPolicy Bypass -File "${cargoSerialPath}" run --bin byebut-sidecar`;
      }
      logger.warn('[RuntimeManager] cargo-serial.ps1 not found; falling back to direct cargo', {
        path: cargoSerialPath,
      });
    }
    return 'cargo run --bin byebut-sidecar';
  }

  /**
   * Compile Rust with appropriate wrapper on Windows
   */
  async compileRust(cargoPath: string, command: string = 'check'): Promise<RunCommandResult> {
    let cmd = `cargo ${command}`;

    if (this.isWindows) {
      const cargoSerialPath = path.join(
        process.env.USERPROFILE || '',
        '.cargo/bin/cargo-serial.ps1'
      );
      const hasCargoSerial = await access(cargoSerialPath)
        .then(() => true)
        .catch(() => false);
      if (hasCargoSerial) {
        cmd = `powershell -ExecutionPolicy Bypass -File "${cargoSerialPath}" ${command}`;
      }
    }

    return this.runCommand(cmd, cargoPath, 120000); // 2 minute timeout for Rust
  }

  /**
   * Get list of running services
   */
  getRunningServices(): ServiceHandle[] {
    return Array.from(this.activeServices.entries()).map(([name, proc]) => ({
      name,
      processId: proc.pid || -1,
      startTime: 0, // Track if needed
    }));
  }
}

export const runtimeManager = new RuntimeManager();
