/**
 * Cloudflare R2 Storage Configuration
 *
 * Purpose:
 * - Binary distribution (device agent executables)
 * - Data export storage (GDPR Art. 20)
 * - Signed URLs for secure downloads
 *
 * Requirements: P0 - GDPR compliance
 */

import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createReadStream } from 'fs';
import { Readable } from 'stream';

// R2 Client configuration
let r2Client: S3Client | null = null;

interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

function isPlaceholder(value: string | undefined): boolean {
  if (!value) return true;
  const v = value.trim().toLowerCase();
  return (
    v.startsWith('your-') ||
    v.startsWith('your_') ||
    v === 'xxx' ||
    v === 'changeme' ||
    v === 'todo' ||
    v === 'placeholder' ||
    v.includes('example')
  );
}

/**
 * Initialize R2 client
 */
export function initializeR2(config?: R2Config): S3Client {
  if (r2Client) {
    return r2Client;
  }

  const accountId = config?.accountId || process.env.R2_ACCOUNT_ID;
  const accessKeyId = config?.accessKeyId || process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = config?.secretAccessKey || process.env.R2_SECRET_ACCESS_KEY;

  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error(
      'R2 credentials not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY'
    );
  }

  // Placeholder values (ej. "your-r2-account-id") producen un endpoint
  // https://your-r2-account-id.r2.cloudflarestorage.com que falla el handshake
  // TLS con SSL alert 40 (EPROTO) antes de llegar a autenticación.
  if (isPlaceholder(accountId) || isPlaceholder(accessKeyId) || isPlaceholder(secretAccessKey)) {
    throw new Error('R2 credentials are placeholder values. Set real Cloudflare R2 credentials.');
  }

  const endpoint =
    process.env.R2_ENDPOINT && !isPlaceholder(process.env.R2_ENDPOINT)
      ? process.env.R2_ENDPOINT
      : `https://${accountId}.r2.cloudflarestorage.com`;

  r2Client = new S3Client({
    region: 'auto',
    endpoint,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });

  console.log('[R2] ✅ Client initialized');
  return r2Client;
}

/**
 * Get R2 client (lazy initialization)
 */
export function getR2Client(): S3Client {
  if (!r2Client) {
    return initializeR2();
  }
  return r2Client;
}

/**
 * Get bucket name from environment
 */
function getBucketName(): string {
  // Canonical: R2_BUCKET (ver server/README.md). R2_BUCKET_NAME se acepta
  // por compatibilidad con configs legacy que solo definen esa var.
  const bucket = process.env.R2_BUCKET || process.env.R2_BUCKET_NAME || 'byebut-storage';
  return bucket;
}

// ============================================
// BINARY DISTRIBUTION (Device Agent)
// ============================================

/**
 * Upload binary to R2
 */
export async function uploadBinary(
  filePath: string,
  key: string,
  metadata?: Record<string, string>
): Promise<{ success: boolean; key: string; etag?: string }> {
  try {
    const client = getR2Client();
    const bucket = getBucketName();
    const fileStream = createReadStream(filePath);

    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: fileStream,
      ContentType: 'application/octet-stream',
      Metadata: metadata,
    });

    const response = await client.send(command);

    console.log(`[R2] ✅ Uploaded binary: ${key} (ETag: ${response.ETag})`);

    return {
      success: true,
      key,
      etag: response.ETag,
    };
  } catch (error: any) {
    console.error(`[R2] ❌ Failed to upload binary: ${error.message}`);
    return {
      success: false,
      key,
    };
  }
}

/**
 * Generate signed URL for binary download
 */
export async function generateBinaryDownloadUrl(
  key: string,
  expiresInSeconds: number = 300 // 5 minutes
): Promise<string | null> {
  try {
    const client = getR2Client();
    const bucket = getBucketName();

    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    });

    const signedUrl = await getSignedUrl(client, command, {
      expiresIn: expiresInSeconds,
    });

    console.log(`[R2] ✅ Generated signed URL for: ${key} (expires in ${expiresInSeconds}s)`);
    return signedUrl;
  } catch (error: any) {
    console.error(`[R2] ❌ Failed to generate signed URL: ${error.message}`);
    return null;
  }
}

/**
 * Check if binary exists in R2
 */
export async function binaryExists(key: string): Promise<boolean> {
  try {
    const client = getR2Client();
    const bucket = getBucketName();

    const command = new HeadObjectCommand({
      Bucket: bucket,
      Key: key,
    });

    await client.send(command);
    return true;
  } catch (error: any) {
    if (error.name === 'NotFound') {
      return false;
    }
    throw error;
  }
}

// ============================================
// DATA EXPORT STORAGE (GDPR Art. 20)
// ============================================

/**
 * Upload data export to R2
 */
export async function uploadDataExport(
  userId: string,
  exportId: string,
  format: 'json' | 'csv',
  data: Buffer | Readable,
  metadata?: Record<string, string>
): Promise<{ success: boolean; key: string; size?: number }> {
  try {
    const client = getR2Client();
    const bucket = getBucketName();
    const key = `exports/${userId}/${exportId}.${format}`;

    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: data,
      ContentType: format === 'json' ? 'application/json' : 'text/csv',
      Metadata: {
        user_id: userId,
        export_id: exportId,
        format,
        created_at: new Date().toISOString(),
        ...metadata,
      },
    });

    const response = await client.send(command);

    console.log(`[R2] ✅ Uploaded data export: ${key}`);

    return {
      success: true,
      key,
    };
  } catch (error: any) {
    console.error(`[R2] ❌ Failed to upload data export: ${error.message}`);
    return {
      success: false,
      key: `exports/${userId}/${exportId}.${format}`,
    };
  }
}

/**
 * Generate signed URL for data export download
 */
export async function generateExportDownloadUrl(
  userId: string,
  exportId: string,
  format: 'json' | 'csv',
  expiresInSeconds: number = 300 // 5 minutes
): Promise<string | null> {
  const key = `exports/${userId}/${exportId}.${format}`;
  return generateBinaryDownloadUrl(key, expiresInSeconds);
}

/**
 * Delete data export from R2 (after download or expiration)
 */
export async function deleteDataExport(
  userId: string,
  exportId: string,
  format: 'json' | 'csv'
): Promise<boolean> {
  try {
    const client = getR2Client();
    const bucket = getBucketName();
    const key = `exports/${userId}/${exportId}.${format}`;

    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
    });

    await client.send(command);
    console.log(`[R2] ✅ Deleted data export: ${key}`);
    return true;
  } catch (error: any) {
    console.error(`[R2] ❌ Failed to delete data export: ${error.message}`);
    return false;
  }
}

// ============================================
// HEALTH CHECK
// ============================================

export function isR2Configured(): boolean {
  return !(
    isPlaceholder(process.env.R2_ACCOUNT_ID) ||
    isPlaceholder(process.env.R2_ACCESS_KEY_ID) ||
    isPlaceholder(process.env.R2_SECRET_ACCESS_KEY)
  );
}

/**
 * Clasifica el error del health check para distinguir "configurado pero
 * fallando" de problemas de infraestructura vs credenciales.
 */
export function classifyR2Error(error: any): string {
  const msg = String(error?.message || error || '').toLowerCase();
  const code = String(error?.code || error?.name || error?.Code || '').toLowerCase();
  const httpStatus = error?.$metadata?.httpStatusCode;
  // AWS SDK v3 a veces envuelve el error real en UnknownError — el status
  // HTTP de la response es la señal más confiable para auth.
  if (httpStatus === 401 || httpStatus === 403) {
    return 'auth';
  }
  if (
    msg.includes('eproto') ||
    msg.includes('ssl') ||
    msg.includes('tls') ||
    msg.includes('certificate') ||
    msg.includes('alert number') ||
    code.includes('eproto') ||
    code.includes('cert_') ||
    code.includes('depth_zero')
  ) {
    return 'tls_handshake';
  }
  if (
    msg.includes('accessdenied') ||
    msg.includes('access denied') ||
    msg.includes('signaturedoesnotmatch') ||
    msg.includes('invalidaccesskey') ||
    msg.includes('invalid token') ||
    msg.includes('credential') ||
    code.includes('forbidden') ||
    code.includes('unauthorized') ||
    code.includes('accessdenied') ||
    code.includes('signaturedoesnotmatch') ||
    code.includes('invalidaccesskey')
  ) {
    return 'auth';
  }
  if (msg.includes('enotfound') || msg.includes('getaddrinfo') || msg.includes('dns')) {
    return 'dns';
  }
  if (msg.includes('timeout') || msg.includes('etimedout') || code.includes('abort')) {
    return 'timeout';
  }
  return 'unknown';
}

/**
 * Check R2 connection health
 */
export async function checkR2Health(): Promise<{
  status: 'healthy' | 'unhealthy' | 'not_configured';
  bucket?: string;
  reason?: string;
  error?: string;
}> {
  if (!isR2Configured()) {
    return {
      status: 'not_configured',
      error: 'R2 credentials missing or still placeholder values',
    };
  }
  try {
    const client = getR2Client();
    const bucket = getBucketName();

    const command = new HeadObjectCommand({
      Bucket: bucket,
      Key: '.health-check',
    });

    await client.send(command);

    return {
      status: 'healthy',
      bucket,
    };
  } catch (error: any) {
    // NotFound is expected for .health-check file
    if (error.name === 'NotFound') {
      return {
        status: 'healthy',
        bucket: getBucketName(),
      };
    }

    return {
      status: 'unhealthy',
      reason: classifyR2Error(error),
      error: error.message,
    };
  }
}

// ============================================
// UTILITY FUNCTIONS
// ============================================

/**
 * Generate safe storage key
 */
export function generateStorageKey(
  prefix: string,
  filename: string,
  sanitize: boolean = true
): string {
  let safeName = filename;

  if (sanitize) {
    // Remove unsafe characters
    safeName = filename
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/_{2,}/g, '_')
      .toLowerCase();
  }

  return `${prefix}/${safeName}`;
}

/**
 * Get file extension from content type
 */
export function getExtensionFromContentType(contentType: string): string {
  const extensions: Record<string, string> = {
    'application/json': 'json',
    'text/csv': 'csv',
    'application/octet-stream': 'bin',
    'application/zip': 'zip',
    'text/plain': 'txt',
  };

  return extensions[contentType] || 'bin';
}

export default {
  initializeR2,
  getR2Client,
  uploadBinary,
  generateBinaryDownloadUrl,
  binaryExists,
  uploadDataExport,
  generateExportDownloadUrl,
  deleteDataExport,
  checkR2Health,
  generateStorageKey,
  getExtensionFromContentType,
};
