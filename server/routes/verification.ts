/**
 * Verification Routes - Parental Consent Verification
 *
 * Purpose:
 * - REST endpoints for verification code generation and validation
 * - GDPR Art. 8 compliance for parental consent
 *
 * Requirements: P0 - GDPR Art. 8 compliance
 */

import { Router, Request, Response } from 'express';
import {
  generateVerificationCode,
  verifyCode,
  checkLockoutStatus,
  getAttemptsRemaining,
} from '../services/verificationCodeService.js';
import { sendEmail } from '../services/emailService.js';

const router = Router();

// ============================================
// POST /api/verification/generate
// Generate and send verification code
// ============================================

interface GenerateCodeRequest {
  email: string;
  purpose?: 'parental_verification' | 'account_recovery' | 'email_change';
  deviceId?: string;
  userId?: string;
  recipientName?: string;
  childName?: string;
}

router.post('/generate', async (req: Request, res: Response) => {
  try {
    const {
      email,
      purpose = 'parental_verification',
      deviceId,
      userId,
      recipientName,
      childName,
    } = req.body as GenerateCodeRequest;

    // Validate email
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid email address',
      });
    }

    // Check if email is locked out
    const lockoutStatus = await checkLockoutStatus(email, purpose);
    if (lockoutStatus.isLocked) {
      const lockedMinutes = lockoutStatus.lockedUntil
        ? Math.ceil((new Date(lockoutStatus.lockedUntil).getTime() - Date.now()) / 60000)
        : 5;

      return res.status(429).json({
        success: false,
        error: `Too many failed attempts. Please try again in ${lockedMinutes} minutes.`,
        lockedUntil: lockoutStatus.lockedUntil,
      });
    }

    // Get client metadata
    const ipAddress = (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.ip;
    const userAgent = req.headers['user-agent'];

    // Generate verification code
    const codeResult = await generateVerificationCode({
      email,
      purpose,
      deviceId,
      userId,
      ipAddress,
      userAgent,
    });

    if (!codeResult.success) {
      return res.status(500).json({
        success: false,
        error: codeResult.error || 'Failed to generate verification code',
      });
    }

    // Send email with verification code
    const emailResult = await sendEmail({
      to: email,
      subject: `Código de verificación - ${purpose}`,
      textContent: `Tu código de verificación es: ${codeResult.code}`,
      htmlContent: `<p>Tu código de verificación es: <strong>${codeResult.code}</strong></p>`,
    });

    if (!emailResult) {
      console.error('[Verification] Failed to send email');
      return res.status(500).json({
        success: false,
        error: 'Failed to send verification email',
      });
    }

    // Return success (don't expose the code in response)
    res.json({
      success: true,
      message: 'Verification code sent successfully',
      expiresAt: codeResult.expiresAt,
      expiresInMinutes: 15,
    });
  } catch (error: any) {
    console.error('[Verification] Error generating code:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }

  return;
});

// ============================================
// POST /api/verification/verify
// Verify code with timing-safe comparison
// ============================================

interface VerifyCodeRequest {
  email: string;
  code: string;
  purpose?: 'parental_verification' | 'account_recovery' | 'email_change';
}

router.post('/verify', async (req: Request, res: Response) => {
  try {
    const { email, code, purpose = 'parental_verification' } = req.body as VerifyCodeRequest;

    // Validate inputs
    if (!email || !code) {
      return res.status(400).json({
        success: false,
        error: 'Email and code are required',
      });
    }

    // Validate code format (6 digits)
    if (!/^\d{6}$/.test(code)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid code format',
      });
    }

    // Check lockout status
    const lockoutStatus = await checkLockoutStatus(email, purpose);
    if (lockoutStatus.isLocked) {
      const lockedMinutes = lockoutStatus.lockedUntil
        ? Math.ceil((new Date(lockoutStatus.lockedUntil).getTime() - Date.now()) / 60000)
        : 5;

      return res.status(429).json({
        success: false,
        error: `Account locked due to too many failed attempts. Try again in ${lockedMinutes} minutes.`,
        lockedUntil: lockoutStatus.lockedUntil,
      });
    }

    // Verify code (timing-safe comparison in service)
    const result = await verifyCode({
      email,
      code,
      purpose,
    });

    if (result.success) {
      return res.json({
        success: true,
        message: 'Verification successful',
        verificationId: result.verificationId,
      });
    } else {
      // Get attempts remaining
      const attemptsRemaining = await getAttemptsRemaining(email, purpose);

      return res.status(400).json({
        success: false,
        error: result.message,
        attemptsRemaining,
      });
    }
  } catch (error: any) {
    console.error('[Verification] Error verifying code:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }

  return;
});

// ============================================
// GET /api/verification/status/:email
// Check verification status and lockout
// ============================================

router.get('/status/:email', async (req: Request, res: Response) => {
  try {
    const email = req.params.email as string;
    const purpose = (req.query.purpose as string) || 'parental_verification';

    if (!email) {
      return res.status(400).json({
        success: false,
        error: 'Email is required',
      });
    }

    const lockoutStatus = await checkLockoutStatus(email, purpose);
    const attemptsRemaining = await getAttemptsRemaining(email, purpose);

    res.json({
      success: true,
      isLocked: lockoutStatus.isLocked,
      lockedUntil: lockoutStatus.lockedUntil,
      failedAttempts: lockoutStatus.failedAttempts,
      attemptsRemaining,
    });
  } catch (error: any) {
    console.error('[Verification] Error checking status:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }

  return;
});

export default router;
