/**
 * Device Agent Update Routes
 * 
 * Purpose:
 * - Serve device agent binaries with Ed25519 signature verification
 * - Validate SHA-256 checksums before download
 * - Return version metadata and update information
 * - Support multiple platforms and architectures
 * 
 * Requirements: P0 - Device Agent Security + Binary Integrity
 * 
 * Endpoints:
 *   GET  /api/device-updates/version          - Get current version info
 *   GET  /api/device-updates/download/:version - Download binary with checksum validation
 *   POST /api/device-updates/verify-integrity  - Verify downloaded binary integrity
 */

import express, { Request, Response } from 'express';
import { createClient } from '@supabase/supabase-js';
import { createReadStream } from 'fs';
import { computeFileChecksum, verifyChecksum } from '../utils/cryptoUtils.js';
import { getCachedChecksum, cacheChecksum } from '../utils/redis.js';
import { logger } from '../services/logger.js';
import { auditLog, extractIp } from '../services/auditLogger.js';

const router = express.Router();

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(supabaseUrl, supabaseServiceKey);

// ────────────────────────────────────────────────────────────────────────────
// Interfaces
// ────────────────────────────────────────────────────────────────────────────

interface VersionInfo {
  version: string;
  releaseDate: string;
  downloadUrl: string;
  checksum: string;
  signature: string;
  sizeMb: number;
  changelog: string;
  mandatory: boolean;
  platforms: {
    [key: string]: {
      architectures: string[];
    };
  };
}

interface DownloadRequest extends Request {
  query: {
    version: string;
    platform?: string;
    architecture?: string;
    deviceId?: string;
  };
}

// ────────────────────────────────────────────────────────────────────────────
// GET /api/device-updates/version
// Returns latest version information with Ed25519 signature
// ────────────────────────────────────────────────────────────────────────────

router.get('/version', async (req: Request, res: Response) => {
  try {
    const { deviceId, platform = 'windows', architecture = 'x64' } = req.query as Record<string, string>;

    logger.info('[DeviceUpdates] Version check', { deviceId, platform, architecture });

    // Fetch latest version from database
    const { data: versionData, error } = await supabase
      .from('device_agent_versions')
      .select('*')
      .eq('platform', platform)
      .eq('architecture', architecture)
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (error || !versionData) {
      logger.warn('[DeviceUpdates] No active version found', { platform, architecture });
      return res.status(404).json({
        error: 'NO_VERSION_AVAILABLE',
        message: 'No active version found for this platform',
      });
    }

    // Construct response with security metadata
    const response: VersionInfo = {
      version: versionData.version,
      releaseDate: versionData.release_date,
      downloadUrl: `/api/device-updates/download/${versionData.version}?platform=${platform}&architecture=${architecture}`,
      checksum: versionData.checksum_sha256,
      signature: versionData.ed25519_signature,
      sizeMb: versionData.size_bytes / 1024 / 1024,
      changelog: versionData.changelog,
      mandatory: versionData.mandatory,
      platforms: {
        windows: { architectures: ['x64', 'arm64'] },
        linux: { architectures: ['x64', 'arm64'] },
        macos: { architectures: ['x64', 'arm64'] },
      },
    };

    logger.info('[DeviceUpdates] Version info returned', { version: versionData.version });

    res.status(200).json({
      success: true,
      data: response,
    });
  } catch (error: any) {
    logger.error('[DeviceUpdates] Version check error', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'Failed to fetch version information',
    });
  }
});

// ────────────────────────────────────────────────────────────────────────────
// GET /api/device-updates/download/:version
// Download binary with SHA-256 checksum validation
// 
// Query params:
//   - platform: windows | linux | macos (required)
//   - architecture: x64 | arm64 (required)
//   - deviceId: device identifier for audit logging
// 
// Response headers:
//   - X-SHA256-Checksum: SHA-256 hash of binary
//   - X-Ed25519-Signature: Ed25519 signature of binary
//   - X-Download-Size: File size in bytes
// ────────────────────────────────────────────────────────────────────────────

router.get('/download/:version', async (req: DownloadRequest, res: Response) => {
  try {
    const {
      version,
      platform = 'windows',
      architecture = 'x64',
      deviceId,
    } = {
      ...req.params,
      ...req.query,
    };

    logger.info('[DeviceUpdates] Download requested', {
      version,
      platform,
      architecture,
      deviceId,
    });

    // Validate inputs
    if (!version || !platform || !architecture) {
      return res.status(400).json({
        error: 'INVALID_REQUEST',
        message: 'Missing required parameters: version, platform, architecture',
      });
    }

    // Fetch binary metadata from database
    const { data: binaryData, error } = await supabase
      .from('device_agent_versions')
      .select('*')
      .eq('version', version)
      .eq('platform', platform)
      .eq('architecture', architecture)
      .eq('is_active', true)
      .single();

    if (error || !binaryData) {
      logger.warn('[DeviceUpdates] Binary not found', { version, platform, architecture });
      return res.status(404).json({
        error: 'BINARY_NOT_FOUND',
        message: `Binary not found for version ${version}`,
      });
    }

    // Check if binary file exists in Supabase Storage
    const bucketName = 'device-agent-binaries';
    const filePath = `${platform}/${architecture}/${binaryData.file_name}`;

    // Download from storage
    const { data: fileData, error: downloadError } = await supabase.storage
      .from(bucketName)
      .download(filePath);

    if (downloadError || !fileData) {
      logger.error('[DeviceUpdates] Failed to download binary', downloadError, { filePath });
      return res.status(500).json({
        error: 'DOWNLOAD_FAILED',
        message: 'Failed to retrieve binary from storage',
      });
    }

    // Verify integrity: compute checksum of downloaded file
    const fileBuffer = await fileData.arrayBuffer();
    const computedChecksum = await computeFileChecksum(
      Buffer.from(fileBuffer)
    );

    // Validate checksum against stored value (timing-safe)
    const checksumValid = verifyChecksum(computedChecksum, binaryData.checksum_sha256);

    if (!checksumValid) {
      logger.error('[DeviceUpdates] Checksum mismatch', {
        version,
        expected: binaryData.checksum_sha256,
        computed: computedChecksum,
      });

      // Log security event
      await auditLog(supabase, {
        eventType: 'binary_checksum_mismatch',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: false,
        additionalMetadata: {
          version,
          platform,
          architecture,
          expected_checksum: binaryData.checksum_sha256,
          computed_checksum: computedChecksum,
        },
      });

      return res.status(400).json({
        error: 'CHECKSUM_MISMATCH',
        message: 'Binary integrity check failed. File may be corrupted or tampered with.',
      });
    }

    logger.info('[DeviceUpdates] Checksum verified', {
      version,
      checksum: computedChecksum.substring(0, 16) + '...',
    });

    // Set response headers with cryptographic metadata
    res.setHeader('X-SHA256-Checksum', computedChecksum);
    res.setHeader('X-Ed25519-Signature', binaryData.ed25519_signature);
    res.setHeader('X-Download-Size', binaryData.size_bytes);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="agent_${version}.bin"`);

    // Log successful download
    await auditLog(supabase, {
      eventType: 'binary_downloaded',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: {
        version,
        platform,
        architecture,
        device_id: deviceId,
        checksum: computedChecksum.substring(0, 16),
      },
    });

    logger.info('[DeviceUpdates] Binary served', { version, size: binaryData.size_bytes });

    // Send binary data
    res.status(200).send(Buffer.from(fileBuffer));
  } catch (error: any) {
    logger.error('[DeviceUpdates] Download error', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'Failed to download binary',
    });
  }
});

// ────────────────────────────────────────────────────────────────────────────
// POST /api/device-updates/verify-integrity
// Device reports successful binary integrity verification
// Used to confirm device received valid binary and verified signature
// 
// Body:
//   - version: binary version
//   - platform: windows | linux | macos
//   - architecture: x64 | arm64
//   - checksum: computed SHA-256 checksum
//   - signatureValid: whether Ed25519 signature verified
//   - deviceId: device identifier
// ────────────────────────────────────────────────────────────────────────────

router.post('/verify-integrity', async (req: Request, res: Response) => {
  try {
    const {
      version,
      platform,
      architecture,
      checksum,
      signatureValid,
      deviceId,
    } = req.body;

    // Validate inputs
    if (!version || !platform || !architecture || !checksum) {
      return res.status(400).json({
        error: 'INVALID_REQUEST',
        message: 'Missing required fields: version, platform, architecture, checksum',
      });
    }

    logger.info('[DeviceUpdates] Integrity verification report', {
      version,
      platform,
      architecture,
      deviceId,
      signatureValid,
    });

    // Log verification result
    await auditLog(supabase, {
      eventType: 'binary_integrity_verified',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: signatureValid,
      additionalMetadata: {
        version,
        platform,
        architecture,
        device_id: deviceId,
        checksum: checksum.substring(0, 16),
        signature_valid: signatureValid,
      },
    });

    if (!signatureValid) {
      logger.warn('[DeviceUpdates] Signature verification failed', {
        version,
        deviceId,
      });

      return res.status(400).json({
        error: 'SIGNATURE_INVALID',
        message: 'Binary signature verification failed',
      });
    }

    logger.info('[DeviceUpdates] Integrity verification successful', { version, deviceId });

    res.status(200).json({
      success: true,
      message: 'Integrity verification recorded',
    });
  } catch (error: any) {
    logger.error('[DeviceUpdates] Verify integrity error', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'Failed to record integrity verification',
    });
  }
});

export default router;
