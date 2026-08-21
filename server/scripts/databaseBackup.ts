/**
 * Database Backup Script
 * 
 * Automated database backup system for Supabase PostgreSQL
 * Features:
 * - Scheduled automated backups
 * - Backup verification
 * - Backup retention management
 * - Disaster recovery support
 */

import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

interface BackupConfig {
  supabaseUrl: string;
  supabaseKey: string;
  backupDir: string;
  retentionDays: number;
  compressionEnabled: boolean;
}

interface BackupResult {
  success: boolean;
  backupPath?: string;
  size?: number;
  timestamp: string;
  error?: string;
}

class DatabaseBackup {
  private config: BackupConfig;
  private supabase: any;

  constructor(config: BackupConfig) {
    this.config = config;
    this.supabase = createClient(config.supabaseUrl, config.supabaseKey);
  }

  /**
   * Create a full database backup
   */
  async createBackup(): Promise<BackupResult> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFileName = `backup-${timestamp}.sql`;
    const backupPath = path.join(this.config.backupDir, backupFileName);

    try {
      // Ensure backup directory exists
      if (!fs.existsSync(this.config.backupDir)) {
        fs.mkdirSync(this.config.backupDir, { recursive: true });
      }

      // Extract database connection info from Supabase URL
      const dbUrl = process.env.DATABASE_URL;
      if (!dbUrl) {
        throw new Error('DATABASE_URL environment variable is required');
      }

      // Use pg_dump for PostgreSQL backup
      const command = `pg_dump ${dbUrl} > ${backupPath}`;
      
      console.log(`Creating backup: ${backupFileName}`);
      await execAsync(command);

      // Compress if enabled
      let finalPath = backupPath;
      let size = fs.statSync(backupPath).size;

      if (this.config.compressionEnabled) {
        const compressedPath = `${backupPath}.gz`;
        await execAsync(`gzip ${backupPath}`);
        finalPath = compressedPath;
        size = fs.statSync(compressedPath).size;
      }

      console.log(`Backup created successfully: ${finalPath} (${(size / 1024 / 1024).toFixed(2)} MB)`);

      return {
        success: true,
        backupPath: finalPath,
        size,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      console.error('Backup failed:', error);
      return {
        success: false,
        timestamp: new Date().toISOString(),
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Verify backup integrity
   */
  async verifyBackup(backupPath: string): Promise<boolean> {
    try {
      console.log(`Verifying backup: ${backupPath}`);

      // Check if file exists
      if (!fs.existsSync(backupPath)) {
        console.error('Backup file does not exist');
        return false;
      }

      // Check file size (should be > 0)
      const stats = fs.statSync(backupPath);
      if (stats.size === 0) {
        console.error('Backup file is empty');
        return false;
      }

      // If compressed, try to decompress and verify
      if (backupPath.endsWith('.gz')) {
        const tempPath = backupPath.replace('.gz', '.temp');
        await execAsync(`gunzip -c ${backupPath} > ${tempPath}`);
        
        // Check if decompressed file is valid SQL
        const content = fs.readFileSync(tempPath, 'utf-8');
        fs.unlinkSync(tempPath);

        // Basic SQL validation
        if (!content.includes('CREATE TABLE') && !content.includes('INSERT INTO')) {
          console.error('Backup does not contain valid SQL');
          return false;
        }
      } else {
        // Check if uncompressed file is valid SQL
        const content = fs.readFileSync(backupPath, 'utf-8');
        if (!content.includes('CREATE TABLE') && !content.includes('INSERT INTO')) {
          console.error('Backup does not contain valid SQL');
          return false;
        }
      }

      console.log('Backup verification passed');
      return true;
    } catch (error) {
      console.error('Backup verification failed:', error);
      return false;
    }
  }

  /**
   * Clean up old backups based on retention policy
   */
  async cleanupOldBackups(): Promise<void> {
    try {
      console.log('Cleaning up old backups...');

      const files = fs.readdirSync(this.config.backupDir);
      const now = Date.now();
      const retentionMs = this.config.retentionDays * 24 * 60 * 60 * 1000;

      let deletedCount = 0;

      for (const file of files) {
        const filePath = path.join(this.config.backupDir, file);
        const stats = fs.statSync(filePath);
        const age = now - stats.mtimeMs;

        if (age > retentionMs) {
          fs.unlinkSync(filePath);
          console.log(`Deleted old backup: ${file}`);
          deletedCount++;
        }
      }

      console.log(`Cleanup complete. Deleted ${deletedCount} old backups.`);
    } catch (error) {
      console.error('Backup cleanup failed:', error);
    }
  }

  /**
   * List all available backups
   */
  listBackups(): Array<{ name: string; size: number; date: Date }> {
    try {
      const files = fs.readdirSync(this.config.backupDir);
      
      return files.map(file => {
        const filePath = path.join(this.config.backupDir, file);
        const stats = fs.statSync(filePath);
        
        return {
          name: file,
          size: stats.size,
          date: stats.mtime,
        };
      }).sort((a, b) => b.date.getTime() - a.date.getTime());
    } catch (error) {
      console.error('Failed to list backups:', error);
      return [];
    }
  }

  /**
   * Restore from backup
   */
  async restoreBackup(backupPath: string): Promise<boolean> {
    try {
      console.log(`Restoring from backup: ${backupPath}`);

      const dbUrl = process.env.DATABASE_URL;
      if (!dbUrl) {
        throw new Error('DATABASE_URL environment variable is required');
      }

      let command: string;
      if (backupPath.endsWith('.gz')) {
        command = `gunzip -c ${backupPath} | psql ${dbUrl}`;
      } else {
        command = `psql ${dbUrl} < ${backupPath}`;
      }

      await execAsync(command);
      console.log('Restore completed successfully');
      return true;
    } catch (error) {
      console.error('Restore failed:', error);
      return false;
    }
  }
}

// Export for use in other scripts
export default DatabaseBackup;

// CLI execution
if (import.meta.url === `file://${process.argv[1]}`) {
  const config: BackupConfig = {
    supabaseUrl: process.env.SUPABASE_URL || '',
    supabaseKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
    backupDir: process.env.BACKUP_DIR || './backups',
    retentionDays: parseInt(process.env.BACKUP_RETENTION_DAYS || '30'),
    compressionEnabled: process.env.BACKUP_COMPRESSION !== 'false',
  };

  const backup = new DatabaseBackup(config);

  const command = process.argv[2];

  switch (command) {
    case 'create':
      backup.createBackup()
        .then(result => {
          if (result.success) {
            console.log('Backup created successfully');
            process.exit(0);
          } else {
            console.error('Backup failed:', result.error);
            process.exit(1);
          }
        });
      break;

    case 'verify':
      const backupPath = process.argv[3];
      if (!backupPath) {
        console.error('Please provide backup path');
        process.exit(1);
      }
      backup.verifyBackup(backupPath)
        .then(valid => {
          if (valid) {
            console.log('Backup is valid');
            process.exit(0);
          } else {
            console.error('Backup is invalid');
            process.exit(1);
          }
        });
      break;

    case 'cleanup':
      backup.cleanupOldBackups()
        .then(() => {
          console.log('Cleanup completed');
          process.exit(0);
        });
      break;

    case 'list':
      const backups = backup.listBackups();
      console.log('Available backups:');
      backups.forEach(b => {
        console.log(`- ${b.name} (${(b.size / 1024 / 1024).toFixed(2)} MB) - ${b.date.toISOString()}`);
      });
      process.exit(0);
      break;

    case 'restore':
      const restorePath = process.argv[3];
      if (!restorePath) {
        console.error('Please provide backup path');
        process.exit(1);
      }
      backup.restoreBackup(restorePath)
        .then(success => {
          if (success) {
            console.log('Restore completed successfully');
            process.exit(0);
          } else {
            console.error('Restore failed');
            process.exit(1);
          }
        });
      break;

    default:
      console.log('Usage: node databaseBackup.ts [create|verify|cleanup|list|restore] [backupPath]');
      process.exit(1);
  }
}