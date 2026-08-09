/**
 * ByeBut Backend - Device Enrollment Routes
 * 
 * Endpoints para enrollment de dispositivos con QR code y código manual
 * 
 * Endpoints:
 *   POST   /api/devices/enrollment/start           - Start enrollment process
 *   POST   /api/devices/enrollment/verify          - Verify linking code
 *   GET    /api/devices/enrollment/status/:token    - Check device status
 *   POST   /api/devices/enrollment/complete       - Complete enrollment
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, NotFoundError } from '../middleware/errorHandler.js';
import { logger } from '../services/logger.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

/**
 * POST /api/devices/enrollment/start
 * Start enrollment process and generate enrollment token
 */
router.post(
  '/start',
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user as any;
    const { parent_id, platform } = req.body;
    
    try {
      // Generate enrollment token
      const token = `enroll_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      
      // Generate manual code (6 character uppercase)
      const manualCode = token.toUpperCase().substring(0, 6);
      
      // Generate QR code URL (using QR server API)
      const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?data=${token}&size=300`;
      
      // Store enrollment request in database
      const { data, error } = await supabaseAdmin
        .from('device_enrollments')
        .insert({
          enrollment_token: token,
          manual_code: manualCode,
          parent_id: parent_id || user.id,
          platform,
          status: 'pending',
          created_at: new Date().toISOString(),
          expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // 24 hours
        })
        .select()
        .single();
      
      if (error) {
        throw error;
      }
      
      logger.info(`[Enrollment] Started enrollment for ${platform} - token: ${token}`);
      
      return res.json({
        token,
        manual_code: manualCode,
        qr_code_url: qrCodeUrl,
        expires_at: data.expires_at,
      });
    } catch (err) {
      logger.error('[Enrollment] Error starting enrollment:', err);
      throw err;
    }
  })
);

/**
 * POST /api/devices/enrollment/verify
 * Verify linking code from device
 */
router.post(
  '/verify',
  asyncHandler(async (req: Request, res: Response) => {
    const { code, enrollment_token } = req.body;
    
    try {
      // Look up enrollment by code or token
      const { data: enrollment, error } = await supabaseAdmin
        .from('device_enrollments')
        .or('manual_code.eq.' + code + ',enrollment_token.eq.' + enrollment_token)
        .select('*')
        .single();
      
      if (error || !enrollment) {
        return res.json({ linked: false, error: 'Invalid code or token' });
      }
      
      // Check if expired
      if (new Date(enrollment.expires_at) < new Date()) {
        return res.json({ linked: false, error: 'Enrollment expired' });
      }
      
      // Update enrollment status to linked
      const { data: updated, error: updateError } = await supabaseAdmin
        .from('device_enrollments')
        .update({
          status: 'linked',
          linked_at: new Date().toISOString(),
        })
        .eq('id', enrollment.id)
        .select()
        .single();
      
      if (updateError) {
        throw updateError;
      }
      
      logger.info(`[Enrollment] Device linked - token: ${enrollment_token}`);
      
      return res.json({
        linked: true,
        device_info: {
          id: enrollment.id,
          platform: enrollment.platform,
          status: 'pending_verification',
        },
      });
    } catch (err) {
      logger.error('[Enrollment] Error verifying linking:', err);
      return res.json({ linked: false, error: 'Verification failed' });
    }
  })
);

/**
 * GET /api/devices/enrollment/status/:token
 * Check device enrollment status
 */
router.get(
  '/status/:token',
  asyncHandler(async (req: Request, res: Response) => {
    const { token } = req.params;
    
    try {
      const { data: enrollment, error } = await supabaseAdmin
        .from('device_enrollments')
        .select('*')
        .eq('enrollment_token', token)
        .single();
      
      if (error || !enrollment) {
        return res.json({ status: 'not_found' });
      }
      
      // Get device heartbeat if linked
      let deviceInfo = null;
      if (enrollment.status === 'linked' || enrollment.status === 'completed') {
        const { data: device } = await supabaseAdmin
          .from('child_devices')
          .select('*')
          .eq('enrollment_token', token)
          .single();
        
        if (device) {
          deviceInfo = {
            id: device.id,
            platform: device.platform,
            osVersion: device.os_version || 'unknown',
            agentVersion: device.agent_version || 'unknown',
            enrolledAt: device.registered_at,
            lastHeartbeat: device.last_heartbeat_at,
            status: device.is_active ? 'active' : 'offline',
          };
        }
      }
      
      return res.json({
        status: enrollment.status,
        verified: enrollment.status === 'completed',
        device_info: deviceInfo,
      });
    } catch (err) {
      logger.error('[Enrollment] Error checking status:', err);
      return res.json({ status: 'error' });
    }
  })
);

/**
 * POST /api/devices/enrollment/complete
 * Complete enrollment process
 */
router.post(
  '/complete',
  asyncHandler(async (req: Request, res: Response) => {
    const { enrollment_token, parent_id } = req.body;
    
    try {
      // Update enrollment to completed
      const { data: enrollment, error } = await supabaseAdmin
        .from('device_enrollments')
        .update({
          status: 'completed',
          completed_at: new Date().toISOString(),
        })
        .eq('enrollment_token', enrollment_token)
        .select()
        .single();
      
      if (error) {
        throw error;
      }
      
      // Get device info
      const { data: device } = await supabaseAdmin
        .from('child_devices')
        .select('*')
        .eq('enrollment_token', enrollment_token)
        .single();
      
      logger.info(`[Enrollment] Completed enrollment - token: ${enrollment_token}`);
      
      return res.json({
        success: true,
        device_info: {
          id: device?.id,
          platform: device?.platform,
          osVersion: device?.os_version,
          agentVersion: device?.agent_version,
          enrolledAt: device?.registered_at,
          lastHeartbeat: device?.last_heartbeat_at,
          status: device?.is_active ? 'active' : 'offline',
        },
      });
    } catch (err) {
      logger.error('[Enrollment] Error completing enrollment:', err);
      throw err;
    }
  })
);

export default router;