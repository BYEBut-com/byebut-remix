/**
 * Live Preview Service - Next.js iframe preview with hot-reload
 *
 * Provides temporary preview servers for generated apps with:
 * - Dynamic Next.js server instantiation
 * - Hot-reload on code regeneration
 * - Sandboxed iframe isolation
 * - WebSocket-based change notifications
 */

import { spawn, ChildProcess } from 'child_process';
import { promises as fs } from 'fs';
import path from 'path';
import { logger } from './logger.js';
import { pool } from './dbPool.js';
import { assertAllowedCommand, buildSandboxedEnv, resolveSandboxPath } from './sandboxGuard.js';

export interface PreviewServer {
  app_id: string;
  port: number;
  url: string;
  process: ChildProcess;
  status: 'starting' | 'running' | 'stopped' | 'error';
  created_at: Date;
  last_updated: Date;
}

export interface PreviewConfig {
  app_id: string;
  port?: number;
  timeout_minutes?: number;
}

/**
 * Live Preview Manager
 */
export class LivePreviewManager {
  private activePreviews: Map<string, PreviewServer> = new Map();
  private portCounter = 4000; // Start from 4000 to avoid conflicts
  private readonly maxTimeoutMinutes = 30;

  /**
   * Start a preview server for a generated app
   */
  async startPreview(config: PreviewConfig): Promise<PreviewServer> {
    const { app_id, port, timeout_minutes = this.maxTimeoutMinutes } = config;

    // Check if preview already exists
    if (this.activePreviews.has(app_id)) {
      const existing = this.activePreviews.get(app_id)!;
      if (existing.status === 'running') {
        logger.info(`[LivePreview] Preview already running for app ${app_id}`);
        return existing;
      }
    }

    // Get generated files from database
    const result = await pool.query(
      `SELECT generated_files, app_name FROM generated_apps
       WHERE id = $1 AND status = 'generated'`,
      [app_id]
    );

    if (result.rows.length === 0) {
      throw new Error('App not found or not generated');
    }

    const { generated_files, app_name } = result.rows[0];
    const files =
      typeof generated_files === 'string' ? JSON.parse(generated_files) : generated_files;

    // Allocate port
    const previewPort = port || this.getNextPort();

    // Create temporary workspace (bounded against path traversal)
    const previewRoot = path.join(process.cwd(), '.preview-workspaces');
    const workspacePath = resolveSandboxPath(previewRoot, app_id);
    await fs.mkdir(workspacePath, { recursive: true });

    // Write files to workspace (each path confined to workspacePath)
    for (const [filepath, content] of Object.entries(files)) {
      const fullPath = resolveSandboxPath(workspacePath, filepath);
      const dir = path.dirname(fullPath);
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(fullPath, content as string, 'utf8');
    }

    // Check if package.json exists and install dependencies
    const packageJsonPath = path.join(workspacePath, 'package.json');
    if (await this.fileExists(packageJsonPath)) {
      logger.info(`[LivePreview] Installing dependencies for app ${app_id}`);
      await this.runCommand('npm', ['install'], workspacePath);
    }

    // Start Next.js dev server with minimal sanitized env
    const cmd = assertAllowedCommand('npm');
    const nextProcess = spawn(cmd, ['run', 'dev', '--', '-p', previewPort.toString()], {
      cwd: workspacePath,
      env: buildSandboxedEnv(process.env, ['PORT']),
      stdio: 'pipe',
      shell: true,
      windowsHide: true,
    });

    const previewServer: PreviewServer = {
      app_id,
      port: previewPort,
      url: `http://localhost:${previewPort}`,
      process: nextProcess,
      status: 'starting',
      created_at: new Date(),
      last_updated: new Date(),
    };

    this.activePreviews.set(app_id, previewServer);

    // Monitor process
    nextProcess.stdout.on('data', (data) => {
      logger.info(`[LivePreview:${app_id}] ${data.toString().trim()}`);
      if (data.toString().includes('Ready in')) {
        previewServer.status = 'running';
        previewServer.last_updated = new Date();
      }
    });

    nextProcess.stderr.on('data', (data) => {
      logger.error(`[LivePreview:${app_id}] ${data.toString().trim()}`);
    });

    nextProcess.on('exit', (code) => {
      logger.info(`[LivePreview:${app_id}] Process exited with code ${code}`);
      previewServer.status = 'stopped';
      this.activePreviews.delete(app_id);
      this.cleanupWorkspace(workspacePath);
    });

    // Set timeout for auto-cleanup
    setTimeout(
      () => {
        this.stopPreview(app_id);
      },
      timeout_minutes * 60 * 1000
    );

    logger.info(`[LivePreview] Started preview for app ${app_id} on port ${previewPort}`);
    return previewServer;
  }

  /**
   * Stop a preview server
   */
  async stopPreview(app_id: string): Promise<boolean> {
    const preview = this.activePreviews.get(app_id);
    if (!preview) {
      return false;
    }

    preview.process.kill('SIGTERM');
    preview.status = 'stopped';
    this.activePreviews.delete(app_id);

    const workspacePath = path.join(process.cwd(), '.preview-workspaces', app_id);
    await this.cleanupWorkspace(workspacePath);

    logger.info(`[LivePreview] Stopped preview for app ${app_id}`);
    return true;
  }

  /**
   * Get preview status
   */
  getPreviewStatus(app_id: string): PreviewServer | null {
    return this.activePreviews.get(app_id) || null;
  }

  /**
   * List all active previews
   */
  listActivePreviews(): PreviewServer[] {
    return Array.from(this.activePreviews.values());
  }

  /**
   * Restart preview (trigger hot-reload)
   */
  async restartPreview(app_id: string): Promise<PreviewServer> {
    const preview = this.activePreviews.get(app_id);
    if (!preview) {
      throw new Error('Preview not found');
    }

    // Get current config
    const config: PreviewConfig = {
      app_id,
      port: preview.port,
    };

    // Stop current preview
    await this.stopPreview(app_id);

    // Start new preview
    return this.startPreview(config);
  }

  /**
   * Get next available port
   */
  private getNextPort(): number {
    const start = this.portCounter;
    let port = this.portCounter;
    let attempts = 0;
    const MAX_ATTEMPTS = 1001; // rango completo 4000-4999 + margen
    while (this.isPortInUse(port)) {
      port++;
      attempts++;
      if (port > 4999) {
        this.portCounter = 4000;
        port = 4000;
      }
      if (attempts >= MAX_ATTEMPTS || port === start) {
        throw new Error('No free preview port in range 4000-4999');
      }
    }
    this.portCounter = port + 1;
    return port;
  }

  /**
   * Check if port is in use
   */
  private isPortInUse(port: number): boolean {
    return Array.from(this.activePreviews.values()).some((p) => p.port === port);
  }

  /**
   * Check if file exists
   */
  private async fileExists(filePath: string): Promise<boolean> {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Run a command in a directory
   */
  private async runCommand(command: string, args: string[], cwd: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const process = spawn(command, args, { cwd, stdio: 'pipe', shell: true, windowsHide: true });

      process.stdout.on('data', (data) => {
        logger.info(`[LivePreview] ${data.toString().trim()}`);
      });

      process.stderr.on('data', (data) => {
        logger.error(`[LivePreview] ${data.toString().trim()}`);
      });

      process.on('exit', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`Command failed with code ${code}`));
        }
      });
    });
  }

  /**
   * Cleanup workspace directory
   */
  private async cleanupWorkspace(workspacePath: string): Promise<void> {
    try {
      await fs.rm(workspacePath, { recursive: true, force: true });
      logger.info(`[LivePreview] Cleaned up workspace: ${workspacePath}`);
    } catch (error) {
      logger.error(`[LivePreview] Failed to cleanup workspace: ${error}`);
    }
  }

  /**
   * Stop all previews
   */
  async stopAllPreviews(): Promise<void> {
    const appIds = Array.from(this.activePreviews.keys());
    await Promise.all(appIds.map((id) => this.stopPreview(id)));
  }
}

// Singleton instance
let livePreviewManagerInstance: LivePreviewManager | null = null;

export function getLivePreviewManager(): LivePreviewManager {
  if (!livePreviewManagerInstance) {
    livePreviewManagerInstance = new LivePreviewManager();
  }
  return livePreviewManagerInstance;
}
