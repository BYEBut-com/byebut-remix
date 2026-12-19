/**
 * Preview Service - Live preview for generated apps with hot-reload
 *
 * Manages temporary Next.js preview servers for generated applications.
 * Uses WebSocket for real-time hot-reload notifications.
 */

import { exec, spawn } from 'child_process';
import { promisify } from 'util';
import { mkdir, rm, writeFile } from 'fs/promises';
import { join } from 'path';
import http from 'http';
import { pool } from './dbPool.js';
import { logger } from './logger.js';

const execAsync = promisify(exec);

// ============================================================================
// TYPES
// ============================================================================

export interface PreviewSession {
  app_id: string;
  port: number;
  status: 'starting' | 'running' | 'stopped' | 'error';
  pid?: number;
  workspace_path: string;
  started_at: Date;
  last_activity: Date;
}

export interface CreatePreviewRequest {
  app_id: string;
  port?: number;
}

// ============================================================================
// PREVIEW MANAGER
// ============================================================================

class PreviewManager {
  private sessions: Map<string, PreviewSession> = new Map();
  private portCounter = 4000; // Start preview ports from 4000

  /**
   * Create a new preview session for an app
   */
  async createPreview(request: CreatePreviewRequest): Promise<PreviewSession> {
    const { app_id, port } = request;

    // Check if preview already exists
    if (this.sessions.has(app_id)) {
      const existing = this.sessions.get(app_id)!;
      if (existing.status === 'running') {
        return existing;
      }
      // Clean up stopped sessions
      this.stopPreview(app_id);
    }

    // Get app files from database
    const appResult = await pool.query(
      'SELECT generated_files, app_name FROM generated_apps WHERE id = $1 AND status = $2',
      [app_id, 'generated']
    );

    if (appResult.rows.length === 0) {
      throw new Error('App not found or not generated');
    }

    const { generated_files, app_name } = appResult.rows[0];
    const files =
      typeof generated_files === 'string' ? JSON.parse(generated_files) : generated_files;

    // Allocate port
    const previewPort = port || this.allocatePort();

    // Create workspace
    const workspacePath = join(process.cwd(), '.preview-workspaces', app_id);
    await mkdir(workspacePath, { recursive: true });

    // Write files to workspace
    for (const [filepath, content] of Object.entries(files)) {
      const fullPath = join(workspacePath, filepath);
      const dir = fullPath.substring(0, fullPath.lastIndexOf('/'));
      await mkdir(dir, { recursive: true });
      await writeFile(fullPath, content as string, 'utf8');
    }

    // Install dependencies
    logger.info(`[Preview] Installing dependencies for app ${app_id}`);
    await execAsync('npm install', { cwd: workspacePath });

    // Start Next.js dev server
    logger.info(`[Preview] Starting Next.js server for app ${app_id} on port ${previewPort}`);
    const serverProcess = spawn('npm', ['run', 'dev', '--', '-p', String(previewPort)], {
      cwd: workspacePath,
      detached: true,
      stdio: 'ignore',
      shell: process.platform === 'win32',
      windowsHide: true,
    });
    serverProcess.unref();

    // Create session
    const session: PreviewSession = {
      app_id,
      port: previewPort,
      status: 'starting',
      pid: serverProcess.pid,
      workspace_path: workspacePath,
      started_at: new Date(),
      last_activity: new Date(),
    };

    this.sessions.set(app_id, session);

    // Wait for server to start
    await this.waitForServer(previewPort, 30000);
    session.status = 'running';

    logger.info(`[Preview] Preview started for app ${app_id} on port ${previewPort}`);

    return session;
  }

  /**
   * Get preview session status
   */
  getPreview(app_id: string): PreviewSession | undefined {
    return this.sessions.get(app_id);
  }

  /**
   * Stop preview session
   */
  async stopPreview(app_id: string): Promise<void> {
    const session = this.sessions.get(app_id);
    if (!session) {
      return;
    }

    // Kill process
    if (session.pid) {
      try {
        process.kill(session.pid);
      } catch (error) {
        logger.warn(`[Preview] Failed to kill process ${session.pid}:`, {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    // Clean up workspace
    try {
      await rm(session.workspace_path, { recursive: true, force: true });
    } catch (error) {
      logger.warn('[Preview] Failed to clean up workspace', {
        error: error instanceof Error ? error.message : String(error),
      });
    }

    this.sessions.delete(app_id);
    logger.info(`[Preview] Stopped preview for app ${app_id}`);
  }

  /**
   * Update preview with new files (hot-reload)
   */
  async updatePreview(app_id: string, files: Record<string, string>): Promise<void> {
    const session = this.sessions.get(app_id);
    if (!session || session.status !== 'running') {
      throw new Error('Preview not running');
    }

    // Write updated files
    for (const [filepath, content] of Object.entries(files)) {
      const fullPath = join(session.workspace_path, filepath);
      const dir = fullPath.substring(0, fullPath.lastIndexOf('/'));
      await mkdir(dir, { recursive: true });
      await writeFile(fullPath, content as string, 'utf8');
    }

    session.last_activity = new Date();
    logger.info(`[Preview] Updated files for app ${app_id}`);
  }

  /**
   * Cleanup inactive sessions (older than 1 hour)
   */
  async cleanupInactiveSessions(): Promise<void> {
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

    for (const [app_id, session] of this.sessions.entries()) {
      if (session.last_activity < oneHourAgo) {
        logger.info(`[Preview] Cleaning up inactive session for app ${app_id}`);
        await this.stopPreview(app_id);
      }
    }
  }

  /**
   * Allocate a free port
   */
  private allocatePort(): number {
    const MAX_PORT = 65535;
    while (this.portCounter <= MAX_PORT && this.isPortInUse(this.portCounter)) {
      this.portCounter++;
    }
    if (this.portCounter > MAX_PORT) {
      throw new Error('No free preview port available (exhausted 4000-65535)');
    }
    return this.portCounter++;
  }

  /**
   * Check if port is in use
   */
  private isPortInUse(port: number): boolean {
    for (const session of this.sessions.values()) {
      if (session.port === port && session.status === 'running') {
        return true;
      }
    }
    return false;
  }

  /**
   * Wait for server to be ready
   */
  private async waitForServer(port: number, timeout: number): Promise<void> {
    const startTime = Date.now();

    while (Date.now() - startTime < timeout) {
      try {
        // Try to connect to the server
        await new Promise<void>((resolve, reject) => {
          const req = http.get(`http://localhost:${port}`, (res) => {
            resolve();
          });
          req.on('error', reject);
          req.setTimeout(1000, () => {
            req.destroy();
            reject(new Error('Timeout'));
          });
        });
        return;
      } catch {
        // Server not ready yet
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }

    throw new Error(`Server did not start within ${timeout}ms`);
  }
}

// Export singleton
export const previewManager = new PreviewManager();

// Start cleanup cron (every 5 minutes)
setInterval(
  () => {
    previewManager.cleanupInactiveSessions();
  },
  5 * 60 * 1000
);
