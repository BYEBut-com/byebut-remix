/**
 * ByeBut Backend - Device Authentication Middleware
 * 
 * Middleware to validate Device JWT tokens (signed with DEVICE_JWT_SECRET).
 * Used by device-agent endpoints to authenticate devices.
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

// Extend Express Request type to include device
declare global {
  namespace Express {
    interface Request {
      device?: {
        device_id: string;
        user_id: string;
        device_uuid: string;
      };
    }
  }
}

/**
 * Device JWT payload interface
 */
interface DeviceJWTPayload {
  device_id: string;
  user_id: string;
  device_uuid: string;
  iat: number;
  exp: number;
  iss?: string;
  aud?: string;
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
    
    // Verify DEVICE_JWT_SECRET is configured
    const DEVICE_JWT_SECRET = process.env.DEVICE_JWT_SECRET;
    
    if (!DEVICE_JWT_SECRET) {
      console.error('[DeviceAuth] DEVICE_JWT_SECRET not configured');
      res.status(500).json({
        error: 'CONFIGURATION_ERROR',
        message: 'Device authentication is not configured on the server',
      });
      return;
    }
    
    // Verify and decode JWT token
    const decoded = jwt.verify(token, DEVICE_JWT_SECRET, {
      issuer: 'byebut-api',
      audience: 'device-agent',
    }) as DeviceJWTPayload;
    
    // Validate required fields
    if (!decoded.device_id || !decoded.user_id || !decoded.device_uuid) {
      res.status(401).json({
        error: 'INVALID_TOKEN',
        message: 'Token payload is missing required fields',
      });
      return;
    }
    
    // Attach device info to request
    req.device = {
      device_id: decoded.device_id,
      user_id: decoded.user_id,
      device_uuid: decoded.device_uuid,
    };
    
    next();
  } catch (error: any) {
    // Handle JWT errors
    if (error.name === 'TokenExpiredError') {
      res.status(401).json({
        error: 'TOKEN_EXPIRED',
        message: 'Device token has expired. Please re-register the device.',
      });
      return;
    }
    
    if (error.name === 'JsonWebTokenError') {
      res.status(401).json({
        error: 'INVALID_TOKEN',
        message: 'Invalid device token',
      });
      return;
    }
    
    if (error.name === 'NotBeforeError') {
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
export function requireUserOrDeviceAuth(
  req: Request,
  res: Response,
  next: NextFunction
): void {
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
    const decoded = jwt.decode(token) as any;
    
    if (decoded && decoded.device_id) {
      // This is a device token
      return requireDeviceAuth(req, res, next);
    }
  } catch {
    // Decode failed, try user auth
  }
  
  // Otherwise, use user auth
  const { requireAuth } = require('./auth.js');
  return requireAuth(req, res, next);
}
