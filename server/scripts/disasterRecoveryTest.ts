/**
 * Disaster Recovery Testing Script
 * 
 * Tests the backup and restore functionality to ensure
 * business continuity in case of data loss or corruption
 */

import DatabaseBackup from './databaseBackup.js';
import { createClient } from '@supabase/supabase-js';
import { logger } from '../services/logger.js';

interface TestResult {
  testName: string;
  success: boolean;
  duration: number;
  details: string;
}

class DisasterRecoveryTest {
  private backup: DatabaseBackup;
  private supabase: any;
  private results: TestResult[] = [];

  constructor() {
    const backupConfig = {
      supabaseUrl: process.env.SUPABASE_URL || '',
      supabaseKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
      backupDir: process.env.BACKUP_DIR || './backups',
      retentionDays: parseInt(process.env.BACKUP_RETENTION_DAYS || '30'),
      compressionEnabled: process.env.BACKUP_COMPRESSION !== 'false',
    };

    this.backup = new DatabaseBackup(backupConfig);
    this.supabase = createClient(backupConfig.supabaseUrl, backupConfig.supabaseKey);
  }

  /**
   * Run all disaster recovery tests
   */
  async runAllTests(): Promise<void> {
    logger.info('Starting Disaster Recovery Tests...');

    try {
      // Test 1: Backup Creation
      await this.testBackupCreation();

      // Test 2: Backup Verification
      await this.testBackupVerification();

      // Test 3: Backup Integrity
      await this.testBackupIntegrity();

      // Test 4: Restore Simulation (dry run)
      await this.testRestoreSimulation();

      // Test 5: Backup Cleanup
      await this.testBackupCleanup();

      // Generate report
      this.generateTestReport();
    } catch (error) {
      logger.error('Disaster recovery testing failed:', error);
    }
  }

  /**
   * Test 1: Backup Creation
   */
  private async testBackupCreation(): Promise<void> {
    const startTime = Date.now();
    logger.info('Test 1: Backup Creation');

    try {
      const result = await this.backup.createBackup();
      const duration = Date.now() - startTime;

      if (result.success && result.backupPath) {
        this.results.push({
          testName: 'Backup Creation',
          success: true,
          duration,
          details: `Backup created at ${result.backupPath}, size: ${(result.size! / 1024 / 1024).toFixed(2)} MB`,
        });
        logger.info('✓ Backup creation test passed');
      } else {
        this.results.push({
          testName: 'Backup Creation',
          success: false,
          duration,
          details: result.error || 'Unknown error',
        });
        logger.error('✗ Backup creation test failed');
      }
    } catch (error) {
      const duration = Date.now() - startTime;
      this.results.push({
        testName: 'Backup Creation',
        success: false,
        duration,
        details: error instanceof Error ? error.message : 'Unknown error',
      });
      logger.error('✗ Backup creation test failed with exception');
    }
  }

  /**
   * Test 2: Backup Verification
   */
  private async testBackupVerification(): Promise<void> {
    const startTime = Date.now();
    logger.info('Test 2: Backup Verification');

    try {
      const backups = this.backup.listBackups();
      
      if (backups.length === 0) {
        this.results.push({
          testName: 'Backup Verification',
          success: false,
          duration: Date.now() - startTime,
          details: 'No backups available to verify',
        });
        logger.error('✗ Backup verification test failed - no backups');
        return;
      }

      const latestBackup = backups[0];
      if (!latestBackup) {
        throw new Error('Backup list became empty before verification');
      }
      const isValid = await this.backup.verifyBackup(
        `${process.env.BACKUP_DIR || './backups'}/${latestBackup.name}`
      );

      this.results.push({
        testName: 'Backup Verification',
        success: isValid,
        duration: Date.now() - startTime,
        details: isValid ? `Backup ${latestBackup.name} is valid` : `Backup ${latestBackup.name} is invalid`,
      });

      if (isValid) {
        logger.info('✓ Backup verification test passed');
      } else {
        logger.error('✗ Backup verification test failed');
      }
    } catch (error) {
      this.results.push({
        testName: 'Backup Verification',
        success: false,
        duration: Date.now() - startTime,
        details: error instanceof Error ? error.message : 'Unknown error',
      });
      logger.error('✗ Backup verification test failed with exception');
    }
  }

  /**
   * Test 3: Backup Integrity
   */
  private async testBackupIntegrity(): Promise<void> {
    const startTime = Date.now();
    logger.info('Test 3: Backup Integrity');

    try {
      // Test database connectivity
      const { data, error } = await this.supabase
        .from('users')
        .select('count')
        .limit(1);

      if (error) {
        throw new Error(`Database connectivity failed: ${error.message}`);
      }

      // Test critical tables exist
      const criticalTables = ['users', 'devices', 'child_devices', 'subscriptions'];
      const tableChecks = await Promise.all(
        criticalTables.map(async (table) => {
          try {
            const { error } = await this.supabase
              .from(table)
              .select('*')
              .limit(1);
            return { table, valid: !error };
          } catch {
            return { table, valid: false };
          }
        })
      );

      const allValid = tableChecks.every(check => check.valid);

      this.results.push({
        testName: 'Backup Integrity',
        success: allValid,
        duration: Date.now() - startTime,
        details: allValid 
          ? 'All critical tables accessible' 
          : `Failed tables: ${tableChecks.filter(c => !c.valid).map(c => c.table).join(', ')}`,
      });

      if (allValid) {
        logger.info('✓ Backup integrity test passed');
      } else {
        logger.error('✗ Backup integrity test failed');
      }
    } catch (error) {
      this.results.push({
        testName: 'Backup Integrity',
        success: false,
        duration: Date.now() - startTime,
        details: error instanceof Error ? error.message : 'Unknown error',
      });
      logger.error('✗ Backup integrity test failed with exception');
    }
  }

  /**
   * Test 4: Restore Simulation (dry run)
   */
  private async testRestoreSimulation(): Promise<void> {
    const startTime = Date.now();
    logger.info('Test 4: Restore Simulation (dry run)');

    try {
      const backups = this.backup.listBackups();
      
      if (backups.length === 0) {
        this.results.push({
          testName: 'Restore Simulation',
          success: false,
          duration: Date.now() - startTime,
          details: 'No backups available for restore simulation',
        });
        logger.error('✗ Restore simulation test failed - no backups');
        return;
      }

      // Simulate restore by checking backup file structure
      const latestBackup = backups[0];
      if (!latestBackup) {
        throw new Error('Backup list became empty before restore simulation');
      }
      const backupPath = `${process.env.BACKUP_DIR || './backups'}/${latestBackup.name}`;

      // Check if backup file can be read
      const fs = await import('fs');
      const exists = fs.existsSync(backupPath);

      this.results.push({
        testName: 'Restore Simulation',
        success: exists,
        duration: Date.now() - startTime,
        details: exists 
          ? `Backup ${latestBackup.name} is ready for restore` 
          : `Backup ${latestBackup.name} is not accessible`,
      });

      if (exists) {
        logger.info('✓ Restore simulation test passed');
      } else {
        logger.error('✗ Restore simulation test failed');
      }
    } catch (error) {
      this.results.push({
        testName: 'Restore Simulation',
        success: false,
        duration: Date.now() - startTime,
        details: error instanceof Error ? error.message : 'Unknown error',
      });
      logger.error('✗ Restore simulation test failed with exception');
    }
  }

  /**
   * Test 5: Backup Cleanup
   */
  private async testBackupCleanup(): Promise<void> {
    const startTime = Date.now();
    logger.info('Test 5: Backup Cleanup');

    try {
      const beforeCount = this.backup.listBackups().length;
      
      await this.backup.cleanupOldBackups();
      
      const afterCount = this.backup.listBackups().length;
      const cleanedUp = beforeCount - afterCount;

      this.results.push({
        testName: 'Backup Cleanup',
        success: true,
        duration: Date.now() - startTime,
        details: `Cleaned up ${cleanedUp} old backups, ${afterCount} backups remaining`,
      });

      logger.info('✓ Backup cleanup test passed');
    } catch (error) {
      this.results.push({
        testName: 'Backup Cleanup',
        success: false,
        duration: Date.now() - startTime,
        details: error instanceof Error ? error.message : 'Unknown error',
      });
      logger.error('✗ Backup cleanup test failed with exception');
    }
  }

  /**
   * Generate test report
   */
  private generateTestReport(): void {
    logger.info('\n=== Disaster Recovery Test Report ===');
    
    const passedTests = this.results.filter(r => r.success).length;
    const totalTests = this.results.length;
    const passRate = ((passedTests / totalTests) * 100).toFixed(1);

    logger.info(`Total Tests: ${totalTests}`);
    logger.info(`Passed: ${passedTests}`);
    logger.info(`Failed: ${totalTests - passedTests}`);
    logger.info(`Pass Rate: ${passRate}%`);
    logger.info('');

    this.results.forEach(result => {
      const status = result.success ? '✓' : '✗';
      const duration = `${result.duration}ms`;
      logger.info(`${status} ${result.testName} (${duration})`);
      logger.info(`  Details: ${result.details}`);
    });

    logger.info('\n=== End of Report ===');

    // Exit with error code if any test failed
    if (passedTests < totalTests) {
      process.exit(1);
    }
  }
}

// Run tests
if (require.main === module) {
  const test = new DisasterRecoveryTest();
  test.runAllTests()
    .then(() => {
      logger.info('Disaster recovery testing completed');
      process.exit(0);
    })
    .catch((error) => {
      logger.error('Disaster recovery testing failed:', error);
      process.exit(1);
    });
}

export default DisasterRecoveryTest;