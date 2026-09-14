/**
 * Data Export Service - GDPR Art. 20
 * 
 * Purpose:
 * - Export user data in JSON or CSV format (streaming)
 * - Progress tracking via WebSocket or polling
 * - Store exports in R2 with signed URLs
 * 
 * Requirements: P0 - GDPR Art. 20 (Right to Data Portability)
 */

import { createClient } from '@supabase/supabase-js';
import { Readable } from 'stream';
import { uploadDataExport, generateExportDownloadUrl } from '../utils/r2Storage.js';

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(supabaseUrl, supabaseServiceKey);

export interface ExportOptions {
  userId: string;
  format: 'json' | 'csv';
  includeAuditLogs?: boolean;
  maxAuditLogs?: number;
}

export interface ExportResult {
  success: boolean;
  exportId: string;
  downloadUrl?: string;
  expiresAt?: string;
  error?: string;
}

export interface ExportProgress {
  exportId: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress: number; // 0-100
  currentStep?: string;
  error?: string;
}

/**
 * Create data export request
 */
export async function createExportRequest(
  options: ExportOptions
): Promise<{ success: boolean; exportId: string; error?: string }> {
  try {
    const { userId, format } = options;
    const exportId = `export_${Date.now()}_${Math.random().toString(36).substring(7)}`;

    // Create export record in database
    const { error } = await supabase.from('data_exports').insert({
      id: exportId,
      user_id: userId,
      format,
      status: 'pending',
      progress: 0,
      created_at: new Date().toISOString(),
    });

    if (error) {
      console.error('[DataExport] ❌ Failed to create export record:', error);
      return {
        success: false,
        exportId: '',
        error: error.message,
      };
    }

    console.log(`[DataExport] ✅ Created export request: ${exportId}`);

    // Start export process asynchronously
    processExport(exportId, options).catch((error) => {
      console.error(`[DataExport] ❌ Export processing failed for ${exportId}:`, error);
    });

    return {
      success: true,
      exportId,
    };
  } catch (error: any) {
    console.error('[DataExport] ❌ Error creating export request:', error);
    return {
      success: false,
      exportId: '',
      error: error.message,
    };
  }
}

/**
 * Process data export (async)
 */
async function processExport(exportId: string, options: ExportOptions): Promise<void> {
  try {
    const { userId, format, includeAuditLogs = true, maxAuditLogs = 500 } = options;

    // Update status to processing
    await updateExportProgress(exportId, 'processing', 0, 'Fetching user data...');

    // Fetch user data
    const userData = await fetchUserData(userId);
    await updateExportProgress(exportId, 'processing', 20, 'Fetching profile data...');

    const profileData = await fetchProfileData(userId);
    await updateExportProgress(exportId, 'processing', 40, 'Fetching devices...');

    const devicesData = await fetchDevicesData(userId);
    await updateExportProgress(exportId, 'processing', 60, 'Fetching subscriptions...');

    const subscriptionsData = await fetchSubscriptionsData(userId);
    await updateExportProgress(exportId, 'processing', 70, 'Fetching consents...');

    const consentsData = await fetchConsentsData(userId);

    let auditLogsData: any[] = [];
    if (includeAuditLogs) {
      await updateExportProgress(exportId, 'processing', 80, 'Fetching audit logs...');
      auditLogsData = await fetchAuditLogsData(userId, maxAuditLogs);
    }

    await updateExportProgress(exportId, 'processing', 90, 'Generating export file...');

    // Combine all data
    const exportData = {
      user: userData,
      profile: profileData,
      devices: devicesData,
      subscriptions: subscriptionsData,
      consents: consentsData,
      audit_logs: auditLogsData,
      exported_at: new Date().toISOString(),
      export_id: exportId,
    };

    // Generate file based on format
    let fileBuffer: Buffer;
    if (format === 'json') {
      fileBuffer = Buffer.from(JSON.stringify(exportData, null, 2), 'utf-8');
    } else {
      fileBuffer = Buffer.from(generateCSV(exportData), 'utf-8');
    }

    // Upload to R2
    const uploadResult = await uploadDataExport(
      userId,
      exportId,
      format,
      fileBuffer,
      {
        user_id: userId,
        format,
        size_bytes: fileBuffer.length.toString(),
      }
    );

    if (!uploadResult.success) {
      throw new Error('Failed to upload export file');
    }

    // Generate signed download URL (5 minutes)
    const downloadUrl = await generateExportDownloadUrl(userId, exportId, format, 300);

    if (!downloadUrl) {
      throw new Error('Failed to generate download URL');
    }

    // Update export record
    await supabase
      .from('data_exports')
      .update({
        status: 'completed',
        progress: 100,
        download_url: downloadUrl,
        expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
        completed_at: new Date().toISOString(),
      })
      .eq('id', exportId);

    console.log(`[DataExport] ✅ Export completed: ${exportId}`);

    // Send notification email
    const { sendNotification } = await import('./notifications.js');
    await sendNotification({
      userId,
      channels: ['email'],
      type: 'data_export_ready',
      title: 'Your data export is ready',
      body: `Your data export is ready for download. The link will expire in 5 minutes.`,
      data: { downloadUrl },
      priority: 'normal',
    });
  } catch (error: any) {
    console.error(`[DataExport] ❌ Export failed for ${exportId}:`, error);

    // Update export record with error
    await supabase
      .from('data_exports')
      .update({
        status: 'failed',
        error_message: error.message,
        completed_at: new Date().toISOString(),
      })
      .eq('id', exportId);

    // Log error to audit log
    await supabase.from('audit_log').insert({
      event_type: 'data_export_failed',
      event_timestamp: new Date().toISOString(),
      actor_type: 'system',
      resource_type: 'data_export',
      resource_id: exportId,
      action: 'export_failed',
      additional_metadata: {
        error: error.message,
      },
    });
  }
}

/**
 * Update export progress
 */
async function updateExportProgress(
  exportId: string,
  status: string,
  progress: number,
  currentStep?: string
): Promise<void> {
  await supabase
    .from('data_exports')
    .update({
      status,
      progress,
      current_step: currentStep,
      updated_at: new Date().toISOString(),
    })
    .eq('id', exportId);
}

/**
 * Get export progress
 */
export async function getExportProgress(exportId: string): Promise<ExportProgress | null> {
  const { data, error } = await supabase
    .from('data_exports')
    .select('id, status, progress, current_step, error_message')
    .eq('id', exportId)
    .single();

  if (error || !data) {
    return null;
  }

  return {
    exportId: data.id,
    status: data.status,
    progress: data.progress,
    currentStep: data.current_step,
    error: data.error_message,
  };
}

/**
 * Get export download URL
 */
export async function getExportDownloadUrl(exportId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('data_exports')
    .select('download_url, expires_at, status')
    .eq('id', exportId)
    .single();

  if (error || !data || data.status !== 'completed') {
    return null;
  }

  // Check if URL is still valid
  if (data.expires_at && new Date(data.expires_at) < new Date()) {
    // Regenerate URL
    const userId = exportId.split('_')[1]; // Extract from exportId
    if (!userId) return null;
    const format = exportId.endsWith('json') ? 'json' : 'csv';
    return await generateExportDownloadUrl(userId, exportId, format as 'json' | 'csv', 300);
  }

  return data.download_url;
}

// ============================================
// DATA FETCHING FUNCTIONS
// ============================================

async function fetchUserData(userId: string): Promise<any> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, created_at, updated_at')
    .eq('id', userId)
    .single();

  if (error) throw error;
  return data;
}

async function fetchProfileData(userId: string): Promise<any> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('user_id', userId)
    .single();

  if (error && error.code !== 'PGRST116') throw error; // Ignore not found
  return data || {};
}

async function fetchDevicesData(userId: string): Promise<any[]> {
  const { data, error } = await supabase
    .from('devices_unified')
    .select('*')
    .eq('owner_id', userId);

  if (error) throw error;
  return data || [];
}

async function fetchSubscriptionsData(userId: string): Promise<any[]> {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('user_id', userId);

  if (error) throw error;
  return data || [];
}

async function fetchConsentsData(userId: string): Promise<any[]> {
  const { data, error } = await supabase
    .from('consents')
    .select('*')
    .eq('user_id', userId);

  if (error) throw error;
  return data || [];
}

async function fetchAuditLogsData(userId: string, limit: number): Promise<any[]> {
  const { data, error } = await supabase
    .from('audit_log')
    .select('*')
    .eq('actor_id', userId)
    .order('event_timestamp', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data || [];
}

// ============================================
// CSV GENERATION
// ============================================

function generateCSV(data: any): string {
  const rows: string[] = [];

  // User section
  rows.push('# USER DATA');
  rows.push('Field,Value');
  Object.entries(data.user).forEach(([key, value]) => {
    rows.push(`${key},"${String(value).replace(/"/g, '""')}"`);
  });
  rows.push('');

  // Profile section
  rows.push('# PROFILE DATA');
  rows.push('Field,Value');
  Object.entries(data.profile).forEach(([key, value]) => {
    rows.push(`${key},"${String(value).replace(/"/g, '""')}"`);
  });
  rows.push('');

  // Devices section
  if (data.devices.length > 0) {
    rows.push('# DEVICES');
    const deviceHeaders = Object.keys(data.devices[0]);
    rows.push(deviceHeaders.join(','));
    data.devices.forEach((device: any) => {
      const values = deviceHeaders.map(h => `"${String(device[h] || '').replace(/"/g, '""')}"`);
      rows.push(values.join(','));
    });
    rows.push('');
  }

  // Add more sections as needed...

  return rows.join('\n');
}

export default {
  createExportRequest,
  getExportProgress,
  getExportDownloadUrl,
};
