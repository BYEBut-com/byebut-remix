/**
 * ByeBut Backend - Device Authentication Middleware
 *
 * Middleware for authenticating device agents using device tokens (JWT).
 * Device tokens are issued when a device agent registers itself.
 */

import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

const DEVICE_JWT_SECRET = process.env['DEVICE_JWT_SECRET'];
if (!DEVICE_JWT_SECRET) {
  throw new Error(
    'DEVICE_JWT_SECRET environment variable is required and must be different from JWT_SECRET. ' +
    'Generate with: openssl rand -base64 48'
  );
}

export interface DeviceTokenPayload {
  device_id: string;
  parent_user_id: string;
  platform: string;
  iat: number;
  exp: number;
}

// Extend Express Request type to include device property
declare global {
  namespace Express {
    interface Request {
      device?: DeviceTokenPayload;
    }
  }
}

/**
 * Middleware to authenticate device agents using JWT tokens
 */
export function requireDeviceAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ 
      error: 'MISSING_TOKEN',
      message: 'Device token is required' 
    });
  }

  const token = authHeader.substring(7);
  
  try {
    const decoded = jwt.verify(token, DEVICE_JWT_SECRET as string) as unknown as DeviceTokenPayload;
    req.device = decoded;
    next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      return res.status(401).json({ 
        error: 'TOKEN_EXPIRED',
        message: 'Device token has expired' 
      });
    }
    if (error instanceof jwt.JsonWebTokenError) {
      return res.status(401).json({ 
        error: 'INVALID_TOKEN',
        message: 'Invalid device token' 
      });
    }
    return res.status(401).json({ 
      error: 'AUTH_ERROR',
      message: 'Authentication failed' 
    });
  }
}
