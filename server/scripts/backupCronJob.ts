/**
 * Backup Cron Job
 * 
 * Scheduled task for automated database backups
 * Runs automatically based on BACKUP_SCHEDULE environment variable
 */

import cron from 'node-cron';
import DatabaseBackup from './databaseBackup.js';
import { logger } from '../services/logger.js';

const backupConfig = {
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  backupDir: process.env.BACKUP_DIR || './backups',
  retentionDays: parseInt(process.env.BACKUP_RETENTION_DAYS || '30'),
  compressionEnabled: process.env.BACKUP_COMPRESSION !== 'false',
};

/**
 * Execute backup job
 */
async function runBackupJob() {
  logger.info('[Backup Cron] Starting scheduled backup job...');
  
  const backup = new DatabaseBackup(backupConfig);

  try {
    // Create backup
    const result = await backup.createBackup();
    
    if (result.success) {
      logger.info(`[Backup Cron] Backup created successfully: ${result.backupPath}`);
      
      // Verify backup
      if (result.backupPath) {
        const isValid = await backup.verifyBackup(result.backupPath);
        
        if (isValid) {
          logger.info('[Backup Cron] Backup verification passed');
        } else {
          logger.error('[Backup Cron] Backup verification failed');
          // Send alert notification
          await sendAlert('Backup verification failed', `Backup ${result.backupPath} is invalid`);
        }
      }
      
      // Cleanup old backups
      await backup.cleanupOldBackups();
      
      logger.info('[Backup Cron] Backup job completed successfully');
    } else {
      logger.error(`[Backup Cron] Backup creation failed: ${result.error}`);
      await sendAlert('Backup creation failed', result.error || 'Unknown error');
    }
  } catch (error) {
    logger.error('[Backup Cron] Backup job error:', error);
    await sendAlert('Backup job error', error instanceof Error ? error.message : 'Unknown error');
  }
}

async function sendAlert(subject: string, message: string) {
  // Send alerts via email and log
  logger.error(`[Backup Cron] ALERT: ${subject} - ${message}`);
  
  // Send alert via email service
  try {
    const { sendEmail } = await import('../services/emailService.js');
    const alertEmails = process.env.ALERT_EMAIL_TO?.split(',') || [];
    
    if (alertEmails.length > 0) {
      for (const email of alertEmails) {
        await sendEmail({
          to: email.trim(),
          subject: `🚨 ByeBut Alert: ${subject}`,
          htmlContent: `
            <div style="font-family: monospace; padding: 20px; background: #fef2f2; border-left: 4px solid #dc2626;">
              <h3 style="color: #dc2626;">⚠️ ${subject}</h3>
              <p>${message}</p>
              <hr />
              <p style="color: #6b7280; font-size: 12px;">
                Timestamp: ${new Date().toISOString()}<br />
                Environment: ${process.env.NODE_ENV || 'production'}
              </p>
            </div>
          `,
          textContent: `ALERT: ${subject}\n\n${message}\n\nTimestamp: ${new Date().toISOString()}`,
        });
      }
      logger.info(`[Backup Cron] Alert sent to ${alertEmails.length} recipients`);
    } else {
      logger.warn('[Backup Cron] No ALERT_EMAIL_TO configured - alert logged only');
    }
  } catch (error) {
    logger.error('[Backup Cron] Failed to send alert email:', error);
  }
}

/**
 * Start the backup cron job
 * Default schedule: Daily at 3 AM UTC
 * Can be customized via BACKUP_SCHEDULE environment variable
 */
export function startBackupCron() {
  const schedule = process.env.BACKUP_SCHEDULE || '0 3 * * *'; // Default: 3 AM daily
  
  logger.info(`[Backup Cron] Starting backup cron job with schedule: ${schedule}`);
  
  // Schedule the backup job
  cron.schedule(schedule, async () => {
    try {
      await runBackupJob();
    } catch (error) {
      logger.error('[Backup Cron] Scheduled backup failed:', error);
    }
  });
  
  logger.info('[Backup Cron] Backup cron job scheduled successfully');
}

/**
 * Manual trigger for backup job (for testing or emergency backup)
 */
export async function manualBackup(): Promise<void> {
  try {
    logger.info('[Backup Cron] Manual backup triggered');
    await runBackupJob();
    logger.info('[Backup Cron] Manual backup completed');
  } catch (error) {
    logger.error('[Backup Cron] Manual backup failed:', error);
    throw error;
  }
}

// Run standalone if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  runBackupJob()
    .then(() => {
      logger.info('[Backup Cron] Backup job finished');
      process.exit(0);
    })
    .catch((error) => {
      logger.error('[Backup Cron] Backup job failed:', error);
      process.exit(1);
    });
}

export default { startBackupCron, manualBackup, runBackupJob };