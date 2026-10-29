import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { FileHandler } from './fileHandler.js';
import fs from 'fs';
import path from 'path';
import os from 'os';

describe('FileHandler', () => {
  let tempDir: string;
  let handler: FileHandler;

  beforeEach(() => {
    // Create temp directory for tests
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'filehandler-test-'));
    handler = new FileHandler(tempDir);
  });

  afterEach(() => {
    // Cleanup
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  describe('validatePath', () => {
    it('should reject paths outside workspace', () => {
      const handler = new FileHandler('/workspace');
      const invalidPath = '/etc/passwd';

      expect(() => {
        // Access private method via reflection for test
        (handler as any).validatePath(invalidPath);
      }).toThrow('Path outside workspace');
    });
  });

  describe('scaffold', () => {
    it('should create app directory structure', async () => {
      const appName = 'test-app';

      await handler.scaffold(appName, 'generic', {
        goal: 'Test app',
        features: 'test',
      });

      const appPath = path.join(tempDir, 'apps', appName);
      expect(fs.existsSync(appPath)).toBe(true);
      expect(fs.existsSync(path.join(appPath, 'package.json'))).toBe(true);
      expect(fs.existsSync(path.join(appPath, 'tsconfig.json'))).toBe(true);
    });

    it('should create package.json with correct structure', async () => {
      const appName = 'test-app-2';

      await handler.scaffold(appName, 'wellness', {
        goal: 'Wellness app',
      });

      const packageJsonPath = path.join(tempDir, 'apps', appName, 'package.json');
      const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));

      expect(packageJson.name).toBe(appName);
      expect(packageJson.scripts.dev).toBe('next dev');
      expect(packageJson.dependencies.react).toBeDefined();
    });
  });

  describe('patchFile', () => {
    it('should apply patch to file', async () => {
      const filePath = path.join(tempDir, 'test.txt');
      fs.writeFileSync(filePath, 'Hello World');

      await handler.patchFile(filePath, 'World', 'Universe');

      const content = fs.readFileSync(filePath, 'utf-8');
      expect(content).toBe('Hello Universe');
    });

    it('should fail if search pattern not found', async () => {
      const filePath = path.join(tempDir, 'test.txt');
      fs.writeFileSync(filePath, 'Hello World');

      await expect(handler.patchFile(filePath, 'NotFound', 'Replacement')).rejects.toThrow();
    });
  });

  describe('createMigration', () => {
    it('should create SQL migration file', async () => {
      const migrationPath = await handler.createMigration(
        'test_table',
        [
          { name: 'id', type: 'UUID PRIMARY KEY' },
          { name: 'name', type: 'TEXT', nullable: false },
        ],
        'Test migration'
      );

      expect(fs.existsSync(migrationPath)).toBe(true);

      const content = fs.readFileSync(migrationPath, 'utf-8');
      expect(content).toContain('CREATE TABLE IF NOT EXISTS test_table');
      expect(content).toContain('id UUID PRIMARY KEY');
      expect(content).toContain('name TEXT NOT NULL');
    });
  });

  describe('getChangeLog', () => {
    it('should track file changes', async () => {
      const appName = 'test-app-3';

      await handler.scaffold(appName, 'generic', {});

      const changeLog = handler.getChangeLog();
      expect(changeLog.length).toBeGreaterThan(0);
      expect(changeLog[0].action).toBe('created');
    });
  });

  describe('clearChangeLog', () => {
    it('should clear change log', async () => {
      const appName = 'test-app-4';

      await handler.scaffold(appName, 'generic', {});

      handler.clearChangeLog();
      const changeLog = handler.getChangeLog();

      expect(changeLog.length).toBe(0);
    });
  });
});
