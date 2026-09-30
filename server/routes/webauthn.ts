/**
 * WebAuthn Routes - Express endpoints for passwordless authentication
 * 
 * Integrates with Rust Sidecar WebAuthn engine via webauthnBridge
 * Integrates with Supabase Auth for user management
 */

import express, { Request, Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler, UnauthorizedError, BadRequestError } from '../middleware/errorHandler.js';
import { validateBody, rules } from '../middleware/validation.js';
import { getWebAuthnBridge, WebAuthnUnavailableError, WebAuthnTimeoutError } from '../services/webauthnBridge.js';
import { logger } from '../services/logger.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

const router = express.Router();

/**
 * POST /api/auth/webauthn/register/start
 * Start WebAuthn registration process
 * Requires: Authorization: Bearer <token>
 */
router.post(
  '/register/start',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { device_name } = req.body;
    const user = req.user!;

    try {
      const webauthnBridge = getWebAuthnBridge();
      
      const result = await webauthnBridge.startRegistration(
        user.id,
        user.email || 'Unknown User',
        device_name
      );

      logger.info(`[WebAuthn] Registration started for user ${user.id}`);
      
      res.status(200).json({
        success: true,
        data: result
      });
    } catch (error) {
      if (error instanceof WebAuthnUnavailableError) {
        logger.error('[WebAuthn] Service unavailable');
        throw new BadRequestError('WebAuthn service temporarily unavailable');
      }
      if (error instanceof WebAuthnTimeoutError) {
        logger.error('[WebAuthn] Service timeout');
        throw new BadRequestError('WebAuthn service timeout');
      }
      throw error;
    }
  })
);

/**
 * POST /api/auth/webauthn/register/finish
 * Complete WebAuthn registration process
 * Requires: Authorization: Bearer <token>
 */
router.post(
  '/register/finish',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { 
      credential_id, 
      attestation_object, 
      client_data_json, 
      device_name 
    } = req.body;
    
    const user = req.user!;

    if (!credential_id || !attestation_object || !client_data_json) {
      throw new BadRequestError('Missing required WebAuthn registration data');
    }

    try {
      const webauthnBridge = getWebAuthnBridge();
      
      const result = await webauthnBridge.finishRegistration(
        user.id,
        credential_id,
        attestation_object,
        client_data_json,
        device_name
      );

      // Store credential in Supabase database
      const { error: dbError } = await supabaseAdmin
        .from('webauthn_passkeys')
        .insert({
          user_id: user.id,
          credential_id: credential_id,
          public_key: 'mock_public_key', // In production, extract from attestation
          device_name: device_name,
          created_at: new Date().toISOString()
        });

      if (dbError) {
        logger.error('[WebAuthn] Database error storing credential:', dbError);
        throw new BadRequestError('Failed to store passkey');
      }

      logger.info(`[WebAuthn] Registration completed for user ${user.id}, credential: ${credential_id}`);
      
      res.status(200).json({
        success: true,
        data: result
      });
    } catch (error) {
      if (error instanceof WebAuthnUnavailableError) {
        throw new BadRequestError('WebAuthn service temporarily unavailable');
      }
      if (error instanceof WebAuthnTimeoutError) {
        throw new BadRequestError('WebAuthn service timeout');
      }
      throw error;
    }
  })
);

/**
 * POST /api/auth/webauthn/login/start
 * Start WebAuthn authentication process
 * Requires: user_id in body (for login before auth)
 */
router.post(
  '/login/start',
  asyncHandler(async (req: Request, res: Response) => {
    const { user_id } = req.body;

    if (!user_id) {
      throw new BadRequestError('user_id is required');
    }

    try {
      const webauthnBridge = getWebAuthnBridge();
      
      const result = await webauthnBridge.startAuthentication(user_id);

      logger.info(`[WebAuthn] Authentication started for user ${user_id}`);
      
      res.status(200).json({
        success: true,
        data: result
      });
    } catch (error) {
      if (error instanceof WebAuthnUnavailableError) {
        throw new BadRequestError('WebAuthn service temporarily unavailable');
      }
      if (error instanceof WebAuthnTimeoutError) {
        throw new BadRequestError('WebAuthn service timeout');
      }
      throw error;
    }
  })
);

/**
 * POST /api/auth/webauthn/login/finish
 * Complete WebAuthn authentication process
 * Requires: user_id and credential data in body
 */
router.post(
  '/login/finish',
  asyncHandler(async (req: Request, res: Response) => {
    const { 
      user_id,
      credential_id,
      authenticator_data,
      client_data_json,
      signature
    } = req.body;

    if (!user_id || !credential_id || !authenticator_data || !client_data_json || !signature) {
      throw new BadRequestError('Missing required WebAuthn authentication data');
    }

    try {
      const webauthnBridge = getWebAuthnBridge();
      
      const result = await webauthnBridge.finishAuthentication(
        user_id,
        credential_id,
        authenticator_data,
        client_data_json,
        signature
      );

      // Update last_used_at in Supabase
      const { error: dbError } = await supabaseAdmin
        .from('webauthn_passkeys')
        .update({ last_used_at: new Date().toISOString() })
        .eq('credential_id', credential_id);

      if (dbError) {
        logger.error('[WebAuthn] Database error updating credential:', dbError);
      }

      // In production, here you would generate a Supabase session token
      // For now, return the authentication result
      logger.info(`[WebAuthn] Authentication completed for user ${user_id}`);
      
      res.status(200).json({
        success: true,
        data: result
      });
    } catch (error) {
      if (error instanceof WebAuthnUnavailableError) {
        throw new BadRequestError('WebAuthn service temporarily unavailable');
      }
      if (error instanceof WebAuthnTimeoutError) {
        throw new BadRequestError('WebAuthn service timeout');
      }
      throw error;
    }
  })
);

/**
 * GET /api/auth/webauthn/credentials
 * List user's passkeys
 * Requires: Authorization: Bearer <token>
 */
router.get(
  '/credentials',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;

    try {
      const webauthnBridge = getWebAuthnBridge();
      
      const result = await webauthnBridge.listCredentials(user.id);
      
      res.status(200).json({
        success: true,
        data: result
      });
    } catch (error) {
      if (error instanceof WebAuthnUnavailableError) {
        throw new BadRequestError('WebAuthn service temporarily unavailable');
      }
      if (error instanceof WebAuthnTimeoutError) {
        throw new BadRequestError('WebAuthn service timeout');
      }
      throw error;
    }
  })
);

/**
 * DELETE /api/auth/webauthn/credentials/:credentialId
 * Delete a passkey
 * Requires: Authorization: Bearer <token>
 */
router.delete(
  '/credentials/:credentialId',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const credentialId = typeof req.params.credentialId === 'string'
      ? req.params.credentialId
      : undefined;
    const user = req.user!;

    if (!credentialId) {
      throw new BadRequestError('credentialId is required');
    }

    try {
      const webauthnBridge = getWebAuthnBridge();
      
      await webauthnBridge.deleteCredential(user.id, credentialId);

      // Delete from Supabase
      const { error: dbError } = await supabaseAdmin
        .from('webauthn_passkeys')
        .delete()
        .eq('credential_id', credentialId)
        .eq('user_id', user.id);

      if (dbError) {
        logger.error('[WebAuthn] Database error deleting credential:', dbError);
        throw new BadRequestError('Failed to delete passkey');
      }

      logger.info(`[WebAuthn] Credential deleted for user ${user.id}: ${credentialId}`);
      
      res.status(200).json({
        success: true,
        message: 'Passkey deleted successfully'
      });
    } catch (error) {
      if (error instanceof WebAuthnUnavailableError) {
        throw new BadRequestError('WebAuthn service temporarily unavailable');
      }
      if (error instanceof WebAuthnTimeoutError) {
        throw new BadRequestError('WebAuthn service timeout');
      }
      throw error;
    }
  })
);

/**
 * GET /api/auth/webauthn/health
 * Health check for WebAuthn service
 */
router.get(
  '/health',
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const webauthnBridge = getWebAuthnBridge();
      
      const result = await webauthnBridge.healthCheck();
      
      res.status(200).json({
        success: true,
        data: result
      });
    } catch (error) {
      res.status(503).json({
        success: false,
        error: 'WebAuthn service unavailable'
      });
    }
  })
);

export default router;
