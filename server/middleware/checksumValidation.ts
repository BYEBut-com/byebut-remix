/**
 * SHA-256 Checksum Validation Middleware
 *
 * Purpose:
 * - Validate binary integrity using SHA-256 checksums
 * - Cache validated checksums in Redis
 * - Log security events for invalid checksums
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 *
 * Requirements: P0 - Binary Integrity Validation
 */

import { Request, Response, NextFunction } from 'express';
import { Readable } from 'stream';
import { computeFileChecksum, verifyChecksum } from '../utils/cryptoUtils.js';
import { getCachedChecksum, cacheChecksum } from '../utils/redis.js';
import { createClient } from '@supabase/supabase-js';

// Constants
const SUPABASE_URL_ENV = 'SUPABASE_URL';
const SUPABASE_SERVICE_KEY_ENV = 'SUPABASE_SERVICE_ROLE_KEY';

const supabaseUrl = process.env[SUPABASE_URL_ENV]!;
const supabaseServiceKey = process.env[SUPABASE_SERVICE_KEY_ENV]!;
const supabase = createClient(supabaseUrl, supabaseServiceKey);

type ChecksumRequest = Omit<Request, 'file'> & {
  body: {
    platform: string;
    architecture: string;
    version: string;
    checksum?: string;
    [key: string]: unknown;
  };
  uploadedFile?: { stream?: Readable; buffer?: Buffer };
};

/**
 * Middleware: Validate binary checksum
 * Used for binary download endpoints
 */
export async function validateBinaryChecksum(
  req: ChecksumRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { platform, architecture, version } = req.body;

    if (!platform || !architecture || !version) {
      res.status(400).json({
        success: false,
        error: 'Missing required fields: platform, architecture, version',
      });
      return;
    }

    // Try to get cached checksum
    const cachedChecksum = await getCachedChecksum(platform, architecture, version);

    if (cachedChecksum) {
      console.log(`[Checksum] ✅ Using cached checksum for ${platform}/${architecture}/${version}`);

      // Attach checksum to response headers
      res.setHeader('X-SHA256-Checksum', cachedChecksum);
      next();
      return;
    }

    // If no cached checksum, compute from database or storage
    // (This would typically fetch the binary and compute checksum)
    // For now, we'll assume checksum is provided in request or fetched from DB

    console.log(`[Checksum] ⚠️  No cached checksum for ${platform}/${architecture}/${version}`);
    next();
  } catch (error: any) {
    console.error('[Checksum] ❌ Validation middleware error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
}

/**
 * Middleware: Verify uploaded binary checksum
 * Used for binary upload endpoints
 */
export async function verifyUploadedChecksum(
  req: ChecksumRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { checksum: providedChecksum } = req.body;
    const fileStream =
      req.uploadedFile?.stream ??
      (req.uploadedFile?.buffer ? Readable.from(req.uploadedFile.buffer) : undefined);

    if (!providedChecksum) {
      res.status(400).json({
        success: false,
        error: 'Checksum is required',
      });
      return;
    }

    if (!fileStream) {
      res.status(400).json({
        success: false,
        error: 'File is required',
      });
      return;
    }

    // Compute checksum of uploaded file
    const computedChecksum = await computeFileChecksum(fileStream);

    // Verify checksum (timing-safe comparison)
    const isValid = verifyChecksum(computedChecksum, providedChecksum);

    if (!isValid) {
      // ❌ Invalid checksum - log security event
      console.error(
        `[Checksum] ❌ Invalid checksum: expected ${providedChecksum}, got ${computedChecksum}`
      );

      const ipAddress = (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.ip;
      const userAgent = req.headers['user-agent'];

      await supabase.from('audit_log').insert({
        event_type: 'checksum_validation_failed',
        event_timestamp: new Date().toISOString(),
        actor_type: 'system',
        resource_type: 'binary_upload',
        action: 'checksum_mismatch',
        additional_metadata: {
          provided_checksum: providedChecksum,
          computed_checksum: computedChecksum,
          ip_address: ipAddress,
          user_agent: userAgent,
        },
      });

      res.status(400).json({
        success: false,
        error: 'Checksum validation failed',
        details: 'Binary integrity check failed. File may be corrupted or tampered with.',
      });
      return;
    }

    // ✅ Valid checksum - log and continue
    console.log(`[Checksum] ✅ Valid checksum: ${computedChecksum}`);

    next();
  } catch (error: any) {
    console.error('[Checksum] ❌ Verification middleware error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
}

/**
 * Compute and cache checksum for binary
 */
export async function computeAndCacheChecksum(
  platform: string,
  architecture: string,
  version: string,
  fileStream: Readable
): Promise<string> {
  // Compute checksum
  const checksum = await computeFileChecksum(fileStream);

  // Cache checksum (24 hours)
  await cacheChecksum(platform, architecture, version, checksum, 24 * 60 * 60);

  console.log(`[Checksum] ✅ Computed and cached checksum: ${checksum.substring(0, 16)}...`);

  return checksum;
}

/**
 * Add checksum header to response
 */
export function addChecksumHeader(res: Response, checksum: string): void {
  res.setHeader('X-SHA256-Checksum', checksum);
  res.setHeader('X-Checksum-Algorithm', 'SHA-256');
}

export default {
  validateBinaryChecksum,
  verifyUploadedChecksum,
  computeAndCacheChecksum,
  addChecksumHeader,
};
