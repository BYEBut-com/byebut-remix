/**
 * ByeBut Backend - Device Authentication Middleware
 *
 * Middleware to validate Device JWT tokens (signed with DEVICE_JWT_SECRET).
 * Used by device-agent endpoints to authenticate devices.
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 *
 * Usage:
 *   import { requireDeviceAuth } from '../middleware/deviceAuth.js';
 *   router.post('/heartbeat', requireDeviceAuth, async (req, res) => { ... });
 *
 * Attaches device info to req.device:
 *   req.device = { device_id, user_id, device_uuid }
 */

import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { verifyDeviceJWT } from '../lib/device-jwt.js';
import { requireAuth, type AuthenticatedRequest } from './auth.js';

// Constants
const AUTH_HEADER = 'authorization';
const BEARER_PREFIX = 'Bearer ';
const DEVICE_JWT_SECRET_ENV = 'DEVICE_JWT_SECRET';

declare module 'express-serve-static-core' {
  interface Request {
    device?: {
      device_id: string;
      user_id: string;
      device_uuid: string;
    };
  }
}

/**
 * Device JWT payload interface
 */
interface DeviceJWTPayload {
  device_id: string;
  user_id: string;
  device_uuid: string;
}

/**
 * Middleware: Require device authentication via JWT token
 *
 * Extracts token from Authorization header: "Bearer <token>"
 * Verifies token with DEVICE_JWT_SECRET
 * Attaches device info to req.device
 *
 * Returns 401 Unauthorized if:
 * - No token provided
 * - Token is invalid or expired
 * - DEVICE_JWT_SECRET is not configured
 */
export function requireDeviceAuth(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  try {
    // Extract token from Authorization header
    const authHeader = req.headers.authorization;
    
    if (!authHeader) {
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Authorization header is required',
      });
      return;
    }
    
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Authorization header must use Bearer scheme',
      });
      return;
    }
    
    const token = authHeader.slice(7); // Remove "Bearer " prefix
    
    if (!token) {
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Token is required',
      });
      return;
    }
    
    const decoded = verifyDeviceJWT(token);
    
    // Attach device info to request
    req.device = {
      device_id: decoded.device_id,
      user_id: decoded.user_id,
      device_uuid: decoded.device_uuid,
    };
    
    next();
  } catch (error: unknown) {
    const errorName = error instanceof Error ? error.name : '';
    const errorMessage = error instanceof Error ? error.message : '';

    // Handle JWT errors
    if (errorName === 'TokenExpiredError') {
      res.status(401).json({
        error: 'TOKEN_EXPIRED',
        message: 'Device token has expired. Please re-register the device.',
      });
      return;
    }
    
    if (errorName === 'JsonWebTokenError' || errorMessage === 'Invalid JWT token' ||
      errorMessage === 'Device JWT payload is missing required claims') {
      res.status(401).json({
        error: 'INVALID_TOKEN',
        message: 'Invalid device token',
      });
      return;
    }
    
    if (errorName === 'NotBeforeError') {
      res.status(401).json({
        error: 'INVALID_TOKEN',
        message: 'Token not yet valid',
      });
      return;
    }
    
    console.error('[DeviceAuth] Unexpected error:', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred during authentication',
    });
  }
}

/**
 * Optional: Middleware to allow both user JWT and device JWT
 * Tries user auth first, falls back to device auth
 */
export async function requireUserOrDeviceAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  // Try user auth first (checks for Supabase JWT)
  const authHeader = req.headers.authorization;
  
  if (!authHeader) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Authorization header is required',
    });
    return;
  }
  
  // If it looks like a device token (contains device_id in payload), use device auth
  try {
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    const decoded = token ? jwt.decode(token) as { device_id?: string } | null : null;
    if (decoded?.device_id) {
      requireDeviceAuth(req, res, next);
      return;
    }
  } catch {
    // Decode failed, try user auth
  }
  
  // Otherwise, use user auth
  await requireAuth(req as AuthenticatedRequest, res, next);
}
