/**
 * Device JWT Authentication
 * 
 * Handles device JWT generation, signing, and verification.
 * Devices use JWTs for heartbeat and telemetry endpoints.
 * 
 * Task: 1.9 Implement device JWT authentication
 * Spec: .kiro/specs/unified-platform-dashboard/design.md §6.2 API Authentication (Device JWT)
 */

import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';

declare module 'express-serve-static-core' {
  interface Request {
    deviceAuth?: DeviceJWTPayload;
  }
}
import { logger } from '../services/logger';

// ============================================
// TYPES
// ============================================

export interface DeviceJWTPayload {
  device_id: string; // Unique device identifier
  user_id: string; // Owner user UUID
  device_uuid: string; // Hardware UUID
  account_id?: string; // Optional organization/account UUID
  device_type?: string; // Device type
  iat: number;
  exp: number;
}

export interface DeviceJWTVerifyOptions {
  device_id?: string; // Optional: verify device_id matches
  account_id?: string; // Optional: verify account_id matches
}

// ============================================
// CONFIGURATION
// ============================================

const JWT_SECRET = process.env.DEVICE_JWT_SECRET;
const JWT_ALGORITHM = 'HS256';
export const DEVICE_JWT_ISSUER = 'byebut-api';
export const DEVICE_JWT_AUDIENCE = 'device-agent';
const JWT_EXPIRY = 86400 * 30; // 30 days in seconds

if (!JWT_SECRET) {
  throw new Error(
    'DEVICE_JWT_SECRET environment variable is not set. ' +
    'Generate a 32+ byte hex string and set it in your .env file.'
  );
}

// ============================================
// JWT GENERATION
// ============================================

/**
 * Generate device JWT token
 * 
 * @param payload - Device JWT payload
 * @param expiresIn - Token expiry in seconds (default: 30 days)
 * 
 * @returns Signed JWT token
 * 
 * @throws Error if JWT generation fails
 * 
 * @example
 * const token = generateDeviceJWT({
 *   device_id: 'dev-123',
 *   account_id: 'acc-uuid',
 *   user_id: 'user-uuid',
 *   device_uuid: 'hardware-uuid',
 *   device_type: 'phone'
 * });
 */
export function generateDeviceJWT(
  payload: Omit<DeviceJWTPayload, 'iat' | 'exp'>,
  expiresIn: number = JWT_EXPIRY
): string {
  try {
    const token = jwt.sign(payload, JWT_SECRET!, {
      algorithm: JWT_ALGORITHM,
      expiresIn,
      issuer: DEVICE_JWT_ISSUER,
      audience: DEVICE_JWT_AUDIENCE,
    });

    logger.debug(`✓ Device JWT generated for device: ${payload.device_id}`);
    return token;
  } catch (error) {
    logger.error('Failed to generate device JWT:', { error: String(error) });
    throw new Error('JWT generation failed');
  }
}

/**
 * Verify device JWT token
 * 
 * @param token - JWT token to verify
 * @param options - Optional verification options
 * 
 * @returns Decoded JWT payload if valid
 * @throws Error if token is invalid or expired
 * 
 * @example
 * const payload = verifyDeviceJWT(token, { device_id: 'dev-123' });
 */
export function verifyDeviceJWT(
  token: string,
  options?: DeviceJWTVerifyOptions
): DeviceJWTPayload {
  try {
    const payload = jwt.verify(token, JWT_SECRET!, {
      algorithms: [JWT_ALGORITHM],
      issuer: DEVICE_JWT_ISSUER,
      audience: DEVICE_JWT_AUDIENCE,
    }) as DeviceJWTPayload;

    if (!payload.device_id || !payload.user_id || !payload.device_uuid ||
        typeof payload.iat !== 'number' || typeof payload.exp !== 'number') {
      throw new Error('Device JWT payload is missing required claims');
    }

    // Verify optional constraints
    if (options?.device_id && payload.device_id !== options.device_id) {
      throw new Error('Device ID mismatch');
    }

    if (options?.account_id && payload.account_id !== options.account_id) {
      throw new Error('Account ID mismatch');
    }

    logger.debug(`✓ Device JWT verified for device: ${payload.device_id}`);
    return payload;
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      logger.warn(`✗ Invalid device JWT: ${error.message}`);
      throw new Error('Invalid JWT token');
    }
    if (error instanceof jwt.TokenExpiredError) {
      logger.warn(`✗ Device JWT expired: ${error.message}`);
      throw new Error('JWT token expired');
    }
    logger.error('JWT verification failed:', { error: String(error) });
    throw error;
  }
}

/**
 * Decode JWT without verification (for debugging only)
 * 
 * WARNING: Do not use this for actual authorization!
 * 
 * @param token - JWT token to decode
 * 
 * @returns Decoded payload or null if invalid
 */
export function decodeDeviceJWT(token: string): DeviceJWTPayload | null {
  try {
    const decoded = jwt.decode(token) as DeviceJWTPayload | null;
    return decoded;
  } catch (error) {
    logger.warn('Failed to decode device JWT:', { error: String(error) });
    return null;
  }
}

// ============================================
// MIDDLEWARE
// ============================================

/**
 * Express middleware to verify device JWT from Authorization header
 * 
 * Expected header format: "Bearer <token>"
 * 
 * Adds payload to req.deviceAuth
 * 
 * @example
 * app.post('/devices/heartbeat', verifyDeviceJWTMiddleware(), (req, res) => {
 *   const { device_id } = req.deviceAuth;
 *   // ...
 * });
 */
export function verifyDeviceJWTMiddleware(options?: DeviceJWTVerifyOptions) {
  return (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      logger.warn('Missing or malformed Authorization header');
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Missing or invalid device JWT',
      });
    }

    const token = authHeader.substring(7); // Remove "Bearer " prefix

    try {
      const payload = verifyDeviceJWT(token, options);
      req.deviceAuth = payload;
      next();
    } catch (error) {
      logger.warn('Device JWT verification failed:', { error: String(error) });
      return res.status(401).json({
        error: 'Unauthorized',
        message: error instanceof Error ? error.message : 'JWT verification failed',
      });
    }
  };
}

// ============================================
// REFRESH TOKEN
// ============================================

/**
 * Refresh device JWT token
 * 
 * Issues a new token for an existing device
 * 
 * @param oldToken - Current device JWT token
 * @param newExpiresIn - New expiry time in seconds
 * 
 * @returns New JWT token
 * @throws Error if old token is invalid
 * 
 * @example
 * const newToken = refreshDeviceJWT(oldToken);
 */
export function refreshDeviceJWT(
  oldToken: string,
  newExpiresIn: number = JWT_EXPIRY
): string {
  try {
    const payload = verifyDeviceJWT(oldToken);

    // Issue new token with same payload but new expiry
    const newToken = generateDeviceJWT(
      {
        device_id: payload.device_id,
        user_id: payload.user_id,
        device_uuid: payload.device_uuid,
        device_type: payload.device_type,
      },
      newExpiresIn
    );

    logger.debug(`✓ Device JWT refreshed for device: ${payload.device_id}`);
    return newToken;
  } catch (error) {
    logger.error('Failed to refresh device JWT:', { error: String(error) });
    throw error;
  }
}

// ============================================
// VALIDATION
// ============================================

/**
 * Check if device JWT is expiring soon
 * 
 * Useful for client-side refresh logic
 * 
 * @param token - Device JWT token
 * @param thresholdSeconds - Seconds before expiry (default: 3600 = 1 hour)
 * 
 * @returns true if token expires within threshold
 */
export function isDeviceJWTExpiringSoon(
  token: string,
  thresholdSeconds: number = 3600
): boolean {
  const payload = decodeDeviceJWT(token);
  if (!payload) return true; // Invalid token is "expiring"

  const now = Math.floor(Date.now() / 1000);
  const secondsUntilExpiry = payload.exp - now;

  return secondsUntilExpiry < thresholdSeconds;
}

/**
 * Get remaining lifetime of device JWT
 * 
 * @param token - Device JWT token
 * 
 * @returns Seconds remaining, or 0 if expired/invalid
 */
export function getDeviceJWTRemainingTime(token: string): number {
  const payload = decodeDeviceJWT(token);
  if (!payload) return 0;

  const now = Math.floor(Date.now() / 1000);
  const remaining = payload.exp - now;

  return Math.max(0, remaining);
}

// ============================================
// EXPORT
// ============================================

export const deviceJWTService = {
  generate: generateDeviceJWT,
  verify: verifyDeviceJWT,
  decode: decodeDeviceJWT,
  middleware: verifyDeviceJWTMiddleware,
  refresh: refreshDeviceJWT,
  isExpiringSoon: isDeviceJWTExpiringSoon,
  getRemainingTime: getDeviceJWTRemainingTime,
};

export default deviceJWTService;
