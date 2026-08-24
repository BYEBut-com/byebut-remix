/**
 * Database Backup Tests
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import path from 'path';

const mockFs = vi.hoisted(() => ({
  existsSync: vi.fn(),
  mkdirSync: vi.fn(),
  statSync: vi.fn(),
  readdirSync: vi.fn(),
  unlinkSync: vi.fn(),
  readFileSync: vi.fn(),
}));

const mockExec = vi.hoisted(() => {
  const fn: any = vi.fn((cmd: string, cb: any) => {
    if (typeof cb === 'function') {
      cb(null, { stdout: '', stderr: '' });
    }
  });
  return fn;
});

vi.mock('fs', () => ({
  default: mockFs,
  ...mockFs,
}));

vi.mock('child_process', () => ({
  default: { exec: mockExec },
  exec: mockExec,
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({})),
}));

import DatabaseBackup from './databaseBackup.js';

describe('Database Backup', () => {
  let backup: DatabaseBackup;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:54322/postgres';

    mockFs.existsSync.mockReset();
    mockFs.mkdirSync.mockReset();
    mockFs.statSync.mockReset();
    mockFs.readdirSync.mockReset();
    mockFs.unlinkSync.mockReset();
    mockFs.readFileSync.mockReset();

    mockExec.mockImplementation((cmd: string, cb: any) => {
      if (typeof cb === 'function') {
        cb(null, { stdout: '', stderr: '' });
      }
    });

    backup = new DatabaseBackup({
      supabaseUrl: 'https://localhost:54321',
      supabaseKey: 'test-key',
      backupDir: './test-backups',
      retentionDays: 30,
      compressionEnabled: true,
    });
  });

  describe('createBackup', () => {
    it('should create backup successfully', async () => {
      mockFs.existsSync.mockReturnValue(false);
      mockFs.mkdirSync.mockImplementation(() => {});
      mockFs.statSync.mockReturnValue({ size: 1024 * 1024 }); // 1MB

      const result = await backup.createBackup();

      expect(result.success).toBe(true);
      expect(result.backupPath).toBeDefined();
      expect(result.size).toBeGreaterThan(0);
    });

    it('should handle backup directory creation', async () => {
      mockFs.existsSync.mockReturnValue(false);
      mockFs.mkdirSync.mockImplementation(() => {});
      mockFs.statSync.mockReturnValue({ size: 1024 * 1024 });

      await backup.createBackup();

      expect(mockFs.mkdirSync).toHaveBeenCalledWith('./test-backups', { recursive: true });
    });

    it('should handle backup failure', async () => {
      mockFs.existsSync.mockReturnValue(true);
      mockExec.mockImplementation((cmd: string, cb: any) => {
        if (typeof cb === 'function') {
          cb(new Error('Backup failed'), { stdout: '', stderr: 'Error' });
        }
      });

      const result = await backup.createBackup();

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });

  describe('verifyBackup', () => {
    it('should verify valid backup', async () => {
      mockFs.existsSync.mockReturnValue(true);
      mockFs.statSync.mockReturnValue({ size: 1024 * 1024 });
      mockFs.readFileSync.mockReturnValue('CREATE TABLE test (id INT);');

      const result = await backup.verifyBackup('./test-backups/backup.sql');

      expect(result).toBe(true);
    });

    it('should reject non-existent backup', async () => {
      mockFs.existsSync.mockReturnValue(false);

      const result = await backup.verifyBackup('./test-backups/backup.sql');

      expect(result).toBe(false);
    });

    it('should reject empty backup', async () => {
      mockFs.existsSync.mockReturnValue(true);
      mockFs.statSync.mockReturnValue({ size: 0 });

      const result = await backup.verifyBackup('./test-backups/backup.sql');

      expect(result).toBe(false);
    });
  });

  describe('cleanupOldBackups', () => {
    it('should remove old backups based on retention policy', async () => {
      const oldTime = Date.now() - 40 * 24 * 60 * 60 * 1000; // 40 days ago
      const recentTime = Date.now();

      mockFs.readdirSync.mockReturnValue([
        'old-backup.sql',
        'recent-backup.sql',
      ]);

      mockFs.statSync
        .mockReturnValueOnce({ mtimeMs: oldTime, size: 1024 })
        .mockReturnValueOnce({ mtimeMs: recentTime, size: 1024 });

      mockFs.unlinkSync.mockImplementation(() => {});

      await backup.cleanupOldBackups();

      const expectedOldPath = path.join('./test-backups', 'old-backup.sql');
      const expectedRecentPath = path.join('./test-backups', 'recent-backup.sql');

      expect(mockFs.unlinkSync).toHaveBeenCalledWith(expectedOldPath);
      expect(mockFs.unlinkSync).not.toHaveBeenCalledWith(expectedRecentPath);
    });
  });

  describe('listBackups', () => {
    it('should list all available backups', () => {
      const testDate = new Date();

      mockFs.readdirSync.mockReturnValue(['backup1.sql', 'backup2.sql.gz']);
      mockFs.statSync
        .mockReturnValueOnce({ mtime: testDate, size: 1024 })
        .mockReturnValueOnce({ mtime: testDate, size: 2048 });

      const backups = backup.listBackups();

      expect(backups).toHaveLength(2);
      expect(backups[0].name).toBe('backup1.sql');
      expect(backups[1].name).toBe('backup2.sql.gz');
    });

    it('should return empty array when backup directory is empty', () => {
      mockFs.readdirSync.mockReturnValue([]);

      const backups = backup.listBackups();

      expect(backups).toHaveLength(0);
    });
  });
});