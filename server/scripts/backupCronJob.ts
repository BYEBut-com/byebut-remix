/**
 * Backup Cron Job
 * 
 * Scheduled task for automated database backups
 * Runs automatically based on BACKUP_SCHEDULE environment variable
 */

import DatabaseBackup from './databaseBackup.js';
import { logger } from '../services/logger.js';

const backupConfig = {
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  backupDir: process.env.BACKUP_DIR || './backups',
  retentionDays: parseInt(process.env.BACKUP_RETENTION_DAYS || '30'),
  compressionEnabled: process.env.BACKUP_COMPRESSION !== 'false',
};

async function runBackupJob() {
  logger.info('Starting scheduled backup job...');
  
  const backup = new DatabaseBackup(backupConfig);

  try {
    // Create backup
    const result = await backup.createBackup();
    
    if (result.success) {
      logger.info(`Backup created successfully: ${result.backupPath}`);
      
      // Verify backup
      if (result.backupPath) {
        const isValid = await backup.verifyBackup(result.backupPath);
        
        if (isValid) {
          logger.info('Backup verification passed');
        } else {
          logger.error('Backup verification failed');
          // Send alert notification
          await sendAlert('Backup verification failed', `Backup ${result.backupPath} is invalid`);
        }
      }
      
      // Cleanup old backups
      await backup.cleanupOldBackups();
      
      logger.info('Backup job completed successfully');
    } else {
      logger.error(`Backup creation failed: ${result.error}`);
      await sendAlert('Backup creation failed', result.error || 'Unknown error');
    }
  } catch (error) {
    logger.error('Backup job error:', error);
    await sendAlert('Backup job error', error instanceof Error ? error.message : 'Unknown error');
  }
}

async function sendAlert(subject: string, message: string) {
  // Implementation for sending alerts (email, Slack, etc.)
  logger.error(`ALERT: ${subject} - ${message}`);
  
  // TODO: Integrate with email service or webhook notifications
  // Example: await emailService.sendAlert(subject, message);
}

// Run the backup job
runBackupJob()
  .then(() => {
    logger.info('Backup job finished');
    process.exit(0);
  })
  .catch((error) => {
    logger.error('Backup job failed:', error);
    process.exit(1);
  });