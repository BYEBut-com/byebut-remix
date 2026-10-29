/**
 * Workspace Isolation Service - Git worktrees for parallel builds
 *
 * Provides isolated workspaces for parallel app builds with:
 * - Git worktree management
 * - Parallel build support
 * - Automatic cleanup
 * - Build execution isolation
 */

import { spawn, ChildProcess } from 'child_process';
import { promises as fs } from 'fs';
import path from 'path';
import { logger } from './logger.js';

export interface WorktreeInfo {
  app_id: string;
  path: string;
  branch: string;
  created_at: Date;
  status: 'active' | 'building' | 'idle' | 'error';
}

export interface BuildConfig {
  app_id: string;
  branch: string;
  command: string;
  timeout_seconds?: number;
}

export interface BuildResult {
  app_id: string;
  success: boolean;
  output: string;
  error: string;
  duration_ms: number;
}

/**
 * Workspace Isolation Manager
 */
export class WorkspaceIsolationManager {
  private worktreeBaseDir: string;
  private repoRoot: string;
  private activeBuilds: Map<string, ChildProcess> = new Map();
  private readonly defaultTimeoutSeconds = 600; // 10 minutes

  constructor() {
    this.repoRoot = process.cwd();
    this.worktreeBaseDir = path.join(this.repoRoot, '.worktrees');
  }

  /**
   * Initialize worktree directory
   */
  async initialize(): Promise<void> {
    await fs.mkdir(this.worktreeBaseDir, { recursive: true });
    logger.info(`[WorkspaceIsolation] Initialized worktree directory: ${this.worktreeBaseDir}`);
  }

  /**
   * Create a worktree for an app
   */
  async createWorktree(app_id: string, branch: string): Promise<WorktreeInfo> {
    const worktreePath = path.join(this.worktreeBaseDir, app_id);

    // Check if worktree already exists
    if (await this.directoryExists(worktreePath)) {
      logger.warn(`[WorkspaceIsolation] Worktree already exists: ${worktreePath}`);
      return {
        app_id,
        path: worktreePath,
        branch,
        created_at: (await fs.stat(worktreePath)).birthtime,
        status: 'idle',
      };
    }

    // Create worktree using git
    await this.runGitCommand(['worktree', 'add', worktreePath, branch]);

    const worktreeInfo: WorktreeInfo = {
      app_id,
      path: worktreePath,
      branch,
      created_at: new Date(),
      status: 'idle',
    };

    logger.info(`[WorkspaceIsolation] Created worktree for app ${app_id}`);
    return worktreeInfo;
  }

  /**
   * Remove a worktree
   */
  async removeWorktree(app_id: string): Promise<boolean> {
    const worktreePath = path.join(this.worktreeBaseDir, app_id);

    if (!(await this.directoryExists(worktreePath))) {
      logger.warn(`[WorkspaceIsolation] Worktree not found: ${worktreePath}`);
      return false;
    }

    // Stop any active build
    const activeBuild = this.activeBuilds.get(app_id);
    if (activeBuild) {
      activeBuild.kill('SIGTERM');
      this.activeBuilds.delete(app_id);
    }

    // Remove worktree using git
    await this.runGitCommand(['worktree', 'remove', worktreePath]);

    logger.info(`[WorkspaceIsolation] Removed worktree for app ${app_id}`);
    return true;
  }

  /**
   * List all worktrees
   */
  async listWorktrees(): Promise<WorktreeInfo[]> {
    const output = await this.runGitCommand(['worktree', 'list', '--porcelain']);
    const records = output.trim().split(/\r?\n\s*\r?\n/);
    const worktrees: WorktreeInfo[] = [];

    const normalizedBase = path.resolve(this.worktreeBaseDir).toLowerCase() + path.sep;
    for (const record of records) {
      const lines = record.split(/\r?\n/);
      const worktreeLine = lines.find((line) => line.startsWith('worktree '));
      if (!worktreeLine) continue;

      const worktreePath = path.resolve(worktreeLine.slice('worktree '.length));
      if (!worktreePath.toLowerCase().startsWith(normalizedBase)) continue;

      const app_id = path.basename(worktreePath);
      const branchLine = lines.find((line) => line.startsWith('branch '));
      const branch = branchLine?.slice('branch '.length).replace(/^refs\/heads\//, '') ?? '(detached)';
      const stats = await fs.stat(worktreePath);

      worktrees.push({
        app_id,
        path: worktreePath,
        branch,
        created_at: stats.birthtime,
        status: this.activeBuilds.has(app_id) ? 'building' : 'idle',
      });
    }

    return worktrees;
  }

  /**
   * Build in a worktree
   */
  async buildInWorktree(config: BuildConfig): Promise<BuildResult> {
    const { app_id, command, timeout_seconds = this.defaultTimeoutSeconds } = config;
    const worktreePath = path.join(this.worktreeBaseDir, app_id);

    if (!(await this.directoryExists(worktreePath))) {
      throw new Error(`Worktree not found: ${worktreePath}`);
    }

    const startTime = Date.now();
    let output = '';
    let error = '';

    return new Promise((resolve, reject) => {
      const process = spawn('bash', ['-c', command], {
        cwd: worktreePath,
        stdio: 'pipe',
      });

      this.activeBuilds.set(app_id, process);

      process.stdout.on('data', (data) => {
        output += data.toString();
        logger.info(`[WorkspaceIsolation:${app_id}] ${data.toString().trim()}`);
      });

      process.stderr.on('data', (data) => {
        error += data.toString();
        logger.error(`[WorkspaceIsolation:${app_id}] ${data.toString().trim()}`);
      });

      process.on('exit', (code) => {
        this.activeBuilds.delete(app_id);
        const duration = Date.now() - startTime;

        resolve({
          app_id,
          success: code === 0,
          output,
          error,
          duration_ms: duration,
        });
      });

      // Set timeout
      setTimeout(() => {
        if (this.activeBuilds.has(app_id)) {
          process.kill('SIGTERM');
          this.activeBuilds.delete(app_id);
          reject(new Error(`Build timeout after ${timeout_seconds} seconds`));
        }
      }, timeout_seconds * 1000);
    });
  }

  /**
   * Cleanup expired worktrees
   */
  async cleanupExpiredWorktrees(timeout_minutes: number = 60): Promise<number> {
    const cutoffTime = new Date(Date.now() - timeout_minutes * 60 * 1000);
    const worktrees = await this.listWorktrees();
    let cleaned = 0;

    for (const worktree of worktrees) {
      if (worktree.created_at < cutoffTime && worktree.status === 'idle') {
        await this.removeWorktree(worktree.app_id);
        cleaned++;
      }
    }

    logger.info(`[WorkspaceIsolation] Cleaned up ${cleaned} expired worktrees`);
    return cleaned;
  }

  /**
   * Run a git command
   */
  private async runGitCommand(args: string[]): Promise<string> {
    return new Promise((resolve, reject) => {
      const process = spawn('git', args, {
        cwd: this.repoRoot,
        stdio: 'pipe',
      });

      let output = '';
      let error = '';

      process.stdout.on('data', (data) => {
        output += data.toString();
      });

      process.stderr.on('data', (data) => {
        error += data.toString();
      });

      process.on('exit', (code) => {
        if (code === 0) {
          resolve(output);
        } else {
          reject(new Error(`Git command failed: ${error}`));
        }
      });
    });
  }

  /**
   * Check if directory exists
   */
  private async directoryExists(path: string): Promise<boolean> {
    try {
      await fs.access(path);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Stop all active builds
   */
  async stopAllBuilds(): Promise<void> {
    for (const [app_id, process] of this.activeBuilds.entries()) {
      process.kill('SIGTERM');
      this.activeBuilds.delete(app_id);
      logger.info(`[WorkspaceIsolation] Stopped build for app ${app_id}`);
    }
  }
}

// Singleton instance
let workspaceIsolationManagerInstance: WorkspaceIsolationManager | null = null;

export function getWorkspaceIsolationManager(): WorkspaceIsolationManager {
  if (!workspaceIsolationManagerInstance) {
    workspaceIsolationManagerInstance = new WorkspaceIsolationManager();
  }
  return workspaceIsolationManagerInstance;
}
