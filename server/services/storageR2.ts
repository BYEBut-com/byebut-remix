/**
 * ByeBut Storage - Cloudflare R2 (S3-compatible)
 *
 * Configuración:
 *   R2_ACCOUNT_ID              → ID de cuenta Cloudflare (ej: 3855e5c720be5faa832a4e663172a56e)
 *   R2_ACCESS_KEY_ID           → Access Key ID (S3 API)
 *   R2_SECRET_ACCESS_KEY       → Secret Access Key (S3 API)
 *   R2_BUCKET                  → Nombre del bucket (ej: byebut)
 *   R2_ENDPOINT                → Endpoint S3 (ej: https://<ACCOUNT_ID>.r2.cloudflarestorage.com)
 *   R2_PUBLIC_BASE_URL         → (opcional) URL pública del bucket (custom domain)
 *
 * El bucket debe estar creado en Cloudflare Dashboard → R2.
 * El token API debe tener permiso "Object Read & Write" sobre R2.
 */

import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
  HeadObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { logger } from './logger.js';

const accountId = process.env.R2_ACCOUNT_ID || '';
// Canonical: R2_BUCKET (ver server/README.md). R2_BUCKET_NAME se acepta
// por compatibilidad con configs legacy que solo definen esa var.
const bucket = process.env.R2_BUCKET || process.env.R2_BUCKET_NAME || 'byebut';

const s3Client = new S3Client({
  region: 'auto',
  endpoint: process.env.R2_ENDPOINT || `https://${accountId}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '',
  },
});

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

export const r2Config = {
  accountId,
  bucket,
  endpoint: process.env.R2_ENDPOINT || `https://${accountId}.r2.cloudflarestorage.com`,
  isConfigured: Boolean(
    accountId &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      !isPlaceholder(accountId) &&
      !isPlaceholder(process.env.R2_ACCESS_KEY_ID) &&
      !isPlaceholder(process.env.R2_SECRET_ACCESS_KEY) &&
      // Un R2_ENDPOINT placeholder (ej. https://your-endpoint...) también
      // produce fallos TLS aunque las credenciales sean válidas.
      (!process.env.R2_ENDPOINT || !isPlaceholder(process.env.R2_ENDPOINT))
  ),
};

function keyFromUrl(pathOrKey: string): string {
  // Acepta tanto "folder/file.png" como "https://.../folder/file.png"
  const clean = pathOrKey.replace(/^https?:\/\/[^/]+\//, '');
  return clean.startsWith(`${bucket}/`) ? clean.slice(bucket.length + 1) : clean;
}

/** Sube un archivo al bucket. Devuelve la key. */
export async function uploadFile(
  key: string,
  body: Buffer | Uint8Array | string,
  contentType: string,
  options: { metadata?: Record<string, string> } = {}
): Promise<string> {
  const normalizedKey = keyFromUrl(key);
  await s3Client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: normalizedKey,
      Body: body,
      ContentType: contentType,
      Metadata: options.metadata,
    })
  );
  logger.info('r2_upload', { key: normalizedKey, bucket, contentType });
  return normalizedKey;
}

/** Descarga un archivo y devuelve su contenido como Buffer. */
export async function getFile(key: string): Promise<Buffer> {
  const normalizedKey = keyFromUrl(key);
  const res = await s3Client.send(new GetObjectCommand({ Bucket: bucket, Key: normalizedKey }));
  const bytes = await res.Body?.transformToByteArray();
  return Buffer.from(bytes ?? []);
}

/** Genera una URL firmada para subida directa desde el navegador. */
export async function getUploadUrl(
  key: string,
  contentType: string,
  expiresIn = 3600
): Promise<string> {
  const normalizedKey = keyFromUrl(key);
  return getSignedUrl(
    s3Client,
    new PutObjectCommand({
      Bucket: bucket,
      Key: normalizedKey,
      ContentType: contentType,
    }),
    { expiresIn }
  );
}

/** Genera una URL firmada de descarga (objetos privados). */
export async function getDownloadUrl(key: string, expiresIn = 3600): Promise<string> {
  const normalizedKey = keyFromUrl(key);
  return getSignedUrl(s3Client, new GetObjectCommand({ Bucket: bucket, Key: normalizedKey }), {
    expiresIn,
  });
}

/** Elimina un objeto. */
export async function deleteFile(key: string): Promise<void> {
  const normalizedKey = keyFromUrl(key);
  await s3Client.send(new DeleteObjectCommand({ Bucket: bucket, Key: normalizedKey }));
  logger.info('r2_delete', { key: normalizedKey, bucket });
}

/** Lista los objetos bajo un prefijo (carpeta). */
export async function listFiles(prefix = '', limit = 1000) {
  const res = await s3Client.send(
    new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, MaxKeys: limit })
  );
  return (res.Contents ?? []).map((c) => ({
    key: c.Key ?? '',
    size: c.Size ?? 0,
    lastModified: c.LastModified?.toISOString() ?? '',
    etag: c.ETag ?? '',
  }));
}

/** Chequea si existe un objeto. */
export async function fileExists(key: string): Promise<boolean> {
  const normalizedKey = keyFromUrl(key);
  try {
    await s3Client.send(new HeadObjectCommand({ Bucket: bucket, Key: normalizedKey }));
    return true;
  } catch {
    return false;
  }
}

/**
 * Clasifica el error del health check (tls_handshake / auth / dns / timeout / unknown).
 * Un endpoint con account id placeholder (ej. "your-r2-account-id") produce
 * SSL alert 40 / EPROTO antes de autenticación — la causa raíz típica del
 * "R2 unhealthy" críptico.
 */
function classifyR2Error(error: any): string {
  const msg = String(error?.message || error || '').toLowerCase();
  const code = String(error?.code || error?.name || error?.Code || '').toLowerCase();
  const httpStatus = error?.$metadata?.httpStatusCode;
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

/** Health check simple: verifica credenciales y acceso al bucket. */
export async function checkR2Health() {
  if (!r2Config.isConfigured) {
    return {
      status: 'unconfigured',
      reason: 'not_configured',
      message: 'R2 variables not set or still placeholder values',
    };
  }
  try {
    const files = await listFiles('', 1);
    return {
      status: 'ok',
      bucket,
      accountId,
      endpoint: r2Config.endpoint,
      sample: files[0]?.key ?? '(empty bucket)',
    };
  } catch (error) {
    logger.warn('r2_health_check_failed', {
      bucket,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return {
      status: 'error',
      reason: classifyR2Error(error),
      bucket,
      accountId,
      endpoint: r2Config.endpoint,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

// ─── Binary Distribution Service ───────────────────────────────────────────────

interface BinaryVersion {
  version: string;
  platform: 'windows' | 'macos' | 'linux';
  architecture: 'x64' | 'arm64';
  buildDate: string;
  checksum: string;
  size: number;
  downloadUrl: string;
}

interface BinaryMetadata {
  versions: BinaryVersion[];
  latest: {
    windows: BinaryVersion;
    macos: BinaryVersion;
    linux: BinaryVersion;
  };
}

/**
 * Upload a signed binary with CDN-optimized headers
 */
export async function uploadBinary(
  binaryPath: string,
  version: string,
  platform: 'windows' | 'macos' | 'linux',
  architecture: 'x64' | 'arm64' = 'x64'
): Promise<BinaryVersion> {
  const { readFile } = await import('node:fs/promises');
  const crypto = await import('crypto');

  const fileBuffer = await readFile(binaryPath);
  const checksum = crypto.createHash('sha256').update(fileBuffer).digest('hex');
  const fileExtension = platform === 'windows' ? '.exe' : platform === 'macos' ? '.dmg' : '.bin';
  const key = `binaries/${platform}/${architecture}/byebut-agent-${version}-${platform}-${architecture}${fileExtension}`;

  // Upload with CDN-optimized headers
  await s3Client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: fileBuffer,
      ContentType: platform === 'windows' ? 'application/octet-stream' : 'application/x-binary',
      CacheControl: 'public, max-age=31536000, immutable', // 1 year cache
      Metadata: {
        version,
        platform,
        architecture,
        checksum,
        buildDate: new Date().toISOString(),
      },
    })
  );

  // Generate CDN URL (assuming custom domain or R2 public URL)
  const publicUrl =
    process.env.R2_PUBLIC_BASE_URL ||
    process.env.R2_PUBLIC_URL ||
    `${process.env.R2_ENDPOINT}/${bucket}/${key}`;

  const binaryVersion: BinaryVersion = {
    version,
    platform,
    architecture,
    buildDate: new Date().toISOString(),
    checksum,
    size: fileBuffer.length,
    downloadUrl: publicUrl,
  };

  logger.info('r2_binary_upload', {
    key,
    version,
    platform,
    architecture,
    size: fileBuffer.length,
    checksum,
  });

  return binaryVersion;
}

/**
 * Get latest binary version for a platform
 */
export async function getLatestBinary(
  platform: 'windows' | 'macos' | 'linux',
  architecture: 'x64' | 'arm64' = 'x64'
): Promise<BinaryVersion | null> {
  try {
    const prefix = `binaries/${platform}/${architecture}/`;
    const files = await listFiles(prefix, 10);

    if (files.length === 0) return null;

    // Sort by last modified date descending
    const sortedFiles = files.sort(
      (a, b) => new Date(b.lastModified).getTime() - new Date(a.lastModified).getTime()
    );

    const latestFile = sortedFiles[0];
    if (
      !latestFile?.key ||
      !latestFile.lastModified ||
      !latestFile.etag ||
      latestFile.size === undefined
    ) {
      return null;
    }
    const publicUrl =
      process.env.R2_PUBLIC_BASE_URL ||
      process.env.R2_PUBLIC_URL ||
      `${process.env.R2_ENDPOINT}/${bucket}/${latestFile.key}`;

    // Extract version from filename
    const versionMatch = latestFile.key.match(/byebut-agent-([0-9.]+)/);
    const version = versionMatch?.[1] ?? 'unknown';

    return {
      version,
      platform,
      architecture,
      buildDate: latestFile.lastModified,
      checksum: latestFile.etag.replace(/"/g, ''),
      size: latestFile.size,
      downloadUrl: publicUrl,
    };
  } catch (error) {
    logger.error('r2_get_latest_binary', {
      platform,
      architecture,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return null;
  }
}

/**
 * Generate presigned download URL with short TTL for security
 */
export async function getBinaryDownloadUrl(
  version: string,
  platform: 'windows' | 'macos' | 'linux',
  architecture: 'x64' | 'arm64' = 'x64',
  expiresIn = 300 // 5 minutes default
): Promise<string | null> {
  const fileExtension = platform === 'windows' ? '.exe' : platform === 'macos' ? '.dmg' : '.bin';
  const key = `binaries/${platform}/${architecture}/byebut-agent-${version}-${platform}-${architecture}${fileExtension}`;

  if (!(await fileExists(key))) {
    return null;
  }

  return getDownloadUrl(key, expiresIn);
}

/**
 * Update binary version metadata manifest
 */
export async function updateBinaryManifest(): Promise<BinaryMetadata> {
  const [windowsLatest, macosLatest, linuxLatest] = await Promise.all([
    getLatestBinary('windows', 'x64'),
    getLatestBinary('macos', 'arm64'),
    getLatestBinary('linux', 'x64'),
  ]);

  const manifest: BinaryMetadata = {
    versions: [windowsLatest, macosLatest, linuxLatest].filter(
      (v): v is BinaryVersion => v !== null
    ),
    latest: {
      windows: windowsLatest || ({} as BinaryVersion),
      macos: macosLatest || ({} as BinaryVersion),
      linux: linuxLatest || ({} as BinaryVersion),
    },
  };

  // Upload manifest
  await uploadFile(
    'binaries/manifest.json',
    JSON.stringify(manifest, null, 2),
    'application/json',
    {
      metadata: {
        lastUpdated: new Date().toISOString(),
      },
    }
  );

  return manifest;
}

export default s3Client;
