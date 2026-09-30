/**
 * Verifiable Credentials Routes - Express endpoints for W3C VC management
 * 
 * Integrates with Rust Sidecar VC engine via vcBridge
 * Integrates with Supabase for credential storage
 */

import express, { Request, Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler, BadRequestError } from '../middleware/errorHandler.js';
import { getVcBridge, VcUnavailableError, VcTimeoutError } from '../services/vcBridge.js';
import { logger } from '../services/logger.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

const router = express.Router();

/**
 * POST /api/vc/issue
 * Issue a new Verifiable Credential
 * Requires: Authorization: Bearer <token>
 */
router.post(
  '/issue',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { 
      organization_id,
      vc_type,
      credential_subject,
      expiration_days 
    } = req.body;
    
    const user = req.user!;

    if (!vc_type || !credential_subject) {
      throw new BadRequestError('vc_type and credential_subject are required');
    }

    try {
      const vcBridge = getVcBridge();
      
      const result = await vcBridge.issueCredential(
        user.id,
        organization_id,
        vc_type,
        credential_subject,
        expiration_days
      );

      // Store VC in Supabase database
      const { error: dbError } = await supabaseAdmin
        .from('verifiable_credentials')
        .insert({
          vc_id: result.vc_id,
          user_id: user.id,
          organization_id: organization_id,
          vc_type: vc_type,
          credential_json: result.verifiable_credential,
          issuer_did: result.verifiable_credential.issuer,
          issuance_date: result.issued_at,
          expiration_date: result.verifiable_credential.expiration_date,
          status: 'active',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        });

      if (dbError) {
        logger.error('[VC] Database error storing credential:', dbError);
        throw new BadRequestError('Failed to store verifiable credential');
      }

      logger.info(`[VC] Credential issued for user ${user.id}: ${result.vc_id}`);
      
      res.status(200).json({
        success: true,
        data: result
      });
    } catch (error) {
      if (error instanceof VcUnavailableError) {
        throw new BadRequestError('VC service temporarily unavailable');
      }
      if (error instanceof VcTimeoutError) {
        throw new BadRequestError('VC service timeout');
      }
      throw error;
    }
  })
);

/**
 * POST /api/vc/verify
 * Verify a Verifiable Credential
 */
router.post(
  '/verify',
  asyncHandler(async (req: Request, res: Response) => {
    const { verifiable_credential } = req.body;

    if (!verifiable_credential) {
      throw new BadRequestError('verifiable_credential is required');
    }

    try {
      const vcBridge = getVcBridge();
      
      const result = await vcBridge.verifyCredential(verifiable_credential);
      
      res.status(200).json({
        success: true,
        data: result
      });
    } catch (error) {
      if (error instanceof VcUnavailableError) {
        throw new BadRequestError('VC service temporarily unavailable');
      }
      if (error instanceof VcTimeoutError) {
        throw new BadRequestError('VC service timeout');
      }
      throw error;
    }
  })
);

/**
 * GET /api/vc/:vcId
 * Get a specific Verifiable Credential by ID
 * Requires: Authorization: Bearer <token>
 */
router.get(
  '/:vcId',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const vcId = typeof req.params.vcId === 'string' ? req.params.vcId : undefined;
    const user = req.user!;

    if (!vcId) {
      throw new BadRequestError('vcId is required');
    }

    try {
      // First check if user has access to this VC
      const { data: vcData, error: accessError } = await supabaseAdmin
        .from('verifiable_credentials')
        .select('*')
        .eq('vc_id', vcId)
        .eq('user_id', user.id)
        .single();

      if (accessError || !vcData) {
        throw new BadRequestError('Verifiable credential not found or access denied');
      }

      const vcBridge = getVcBridge();
      
      const result = await vcBridge.getCredential(vcId);
      
      res.status(200).json({
        success: true,
        data: result
      });
    } catch (error) {
      if (error instanceof VcUnavailableError) {
        throw new BadRequestError('VC service temporarily unavailable');
      }
      if (error instanceof VcTimeoutError) {
        throw new BadRequestError('VC service timeout');
      }
      throw error;
    }
  })
);

/**
 * POST /api/vc/revoke
 * Revoke a Verifiable Credential
 * Requires: Authorization: Bearer <token>
 */
router.post(
  '/revoke',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { vc_id, reason } = req.body;
    const user = req.user!;

    if (!vc_id) {
      throw new BadRequestError('vc_id is required');
    }

    try {
      // Check if user has access to this VC
      const { data: vcData, error: accessError } = await supabaseAdmin
        .from('verifiable_credentials')
        .select('*')
        .eq('vc_id', vc_id)
        .eq('user_id', user.id)
        .single();

      if (accessError || !vcData) {
        throw new BadRequestError('Verifiable credential not found or access denied');
      }

      const vcBridge = getVcBridge();
      
      const result = await vcBridge.revokeCredential(vc_id, reason);

      // Update in Supabase
      const { error: dbError } = await supabaseAdmin
        .from('verifiable_credentials')
        .update({
          status: 'revoked',
          revocation_reason: reason,
          revocation_date: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('vc_id', vc_id);

      if (dbError) {
        logger.error('[VC] Database error revoking credential:', dbError);
        throw new BadRequestError('Failed to revoke credential');
      }

      logger.info(`[VC] Credential revoked for user ${user.id}: ${vc_id}`);
      
      res.status(200).json({
        success: true,
        data: result
      });
    } catch (error) {
      if (error instanceof VcUnavailableError) {
        throw new BadRequestError('VC service temporarily unavailable');
      }
      if (error instanceof VcTimeoutError) {
        throw new BadRequestError('VC service timeout');
      }
      throw error;
    }
  })
);

/**
 * GET /api/vc/my
 * List all Verifiable Credentials for the current user
 * Requires: Authorization: Bearer <token>
 */
router.get(
  '/my',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;

    try {
      const vcBridge = getVcBridge();
      
      const result = await vcBridge.listUserCredentials(user.id);
      
      res.status(200).json({
        success: true,
        data: result
      });
    } catch (error) {
      if (error instanceof VcUnavailableError) {
        throw new BadRequestError('VC service temporarily unavailable');
      }
      if (error instanceof VcTimeoutError) {
        throw new BadRequestError('VC service timeout');
      }
      throw error;
    }
  })
);

/**
 * GET /api/vc/did/document
 * Get DID document
 */
router.get(
  '/did/document',
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const vcBridge = getVcBridge();
      
      const result = await vcBridge.getDidDocument();
      
      res.status(200).json({
        success: true,
        data: result
      });
    } catch (error) {
      if (error instanceof VcUnavailableError) {
        throw new BadRequestError('VC service temporarily unavailable');
      }
      if (error instanceof VcTimeoutError) {
        throw new BadRequestError('VC service timeout');
      }
      throw error;
    }
  })
);

/**
 * POST /api/vc/carbon
 * Generate Carbon VC (integration with CO2 Tracker)
 * Requires: Authorization: Bearer <token>
 */
router.post(
  '/carbon',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { 
      organization_id,
      co2_saved_kg,
      energy_saved_kwh,
      merkle_root,
      certificate_id
    } = req.body;
    
    const user = req.user!;

    if (!co2_saved_kg || !energy_saved_kwh || !merkle_root || !certificate_id) {
      throw new BadRequestError('co2_saved_kg, energy_saved_kwh, merkle_root, and certificate_id are required');
    }

    try {
      const vcBridge = getVcBridge();
      
      const result = await vcBridge.generateCarbonVc(
        user.id,
        organization_id,
        co2_saved_kg,
        energy_saved_kwh,
        merkle_root,
        certificate_id
      );

      // Store Carbon VC in Supabase with additional metadata
      const { error: dbError } = await supabaseAdmin
        .from('verifiable_credentials')
        .insert({
          vc_id: result.vc_id,
          user_id: user.id,
          organization_id: organization_id,
          vc_type: 'CarbonCredit',
          credential_json: result.verifiable_credential,
          issuer_did: result.verifiable_credential.issuer,
          issuance_date: result.issued_at,
          expiration_date: result.verifiable_credential.expiration_date,
          status: 'active',
          merkle_root: merkle_root,
          certificate_id: certificate_id,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        });

      if (dbError) {
        logger.error('[VC] Database error storing carbon credential:', dbError);
        throw new BadRequestError('Failed to store carbon credential');
      }

      logger.info(`[VC] Carbon VC generated for user ${user.id}: ${result.vc_id}`);
      
      res.status(200).json({
        success: true,
        data: result
      });
    } catch (error) {
      if (error instanceof VcUnavailableError) {
        throw new BadRequestError('VC service temporarily unavailable');
      }
      if (error instanceof VcTimeoutError) {
        throw new BadRequestError('VC service timeout');
      }
      throw error;
    }
  })
);

/**
 * GET /api/vc/health
 * Health check for VC service
 */
router.get(
  '/health',
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const vcBridge = getVcBridge();
      
      const result = await vcBridge.healthCheck();
      
      res.status(200).json({
        success: true,
        data: result
      });
    } catch (error) {
      res.status(503).json({
        success: false,
        error: 'VC service unavailable'
      });
    }
  })
);

export default router;
