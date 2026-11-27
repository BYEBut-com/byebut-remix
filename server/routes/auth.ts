/**
 * ByeBut Backend - Authentication Routes (Supabase Auth)
 *
 * Replaces the JSON file authStore with Supabase Auth SDK.
 * Endpoints:
 *   POST /api/auth/register  - Register with Supabase Auth
 *   POST /api/auth/login     - Login via Supabase Auth
 *   GET  /api/auth/me        - Get current user from JWT
 *   POST /api/auth/logout    - Sign out (invalidate session)
 *   POST /api/auth/refresh   - Refresh session token
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 */

import express, { Request, Response } from 'express';
import { supabaseAdmin, supabaseAnon } from '../services/supabaseClient.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler, ConflictError, UnauthorizedError } from '../middleware/errorHandler.js';
import { validateBody, rules } from '../middleware/validation.js';
import { auditLog, extractIp } from '../services/auditLogger.js';
import type { AuditLogEntry } from '../services/auditLogger.js';
import { sendOtp, verifyOtp, resendOtp } from '../services/otpService.js';
import { generateDeviceJWT } from '../lib/device-jwt.js';
import { logger } from '../services/logger.js';

// Constants
const SESSION_COOKIE = 'byebut_session';
const COOKIE_DOMAIN_ENV = 'COOKIE_DOMAIN';
const PRODUCTION_ENV = 'production';
const DEFAULT_COOKIE_DOMAIN = '.byebut.com';
const router = express.Router();

function setSessionCookie(res: Response, accessToken: string, expiresAt?: number): void {
  const cookieOptions: Record<string, unknown> = {
    httpOnly: true,
    secure: process.env.NODE_ENV === PRODUCTION_ENV,
    sameSite: process.env.NODE_ENV === PRODUCTION_ENV ? 'strict' : 'lax',
    path: '/',
    maxAge: Math.max(
      0,
      ((expiresAt ?? Math.floor(Date.now() / 1000) + 3600) - Date.now() / 1000) * 1000
    ),
  };

  if (process.env.NODE_ENV === PRODUCTION_ENV) {
    cookieOptions.domain = process.env[COOKIE_DOMAIN_ENV] || DEFAULT_COOKIE_DOMAIN;
  }

  res.cookie(SESSION_COOKIE, accessToken, cookieOptions);
}

/**
 * POST /api/auth/register
 * Creates a new user via Supabase Auth
 * Body: { email, password, displayName? }
 */
router.post(
  '/register',
  asyncHandler(async (req: Request, res: Response) => {
    // Manual validation
    const { email, password, displayName } = req.body;
    const userType = req.body.userType ?? 'family';
    const country = req.body.country ?? 'UY';

    if (!email || !password) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Email and password are required',
      });
    }

    if (!email.includes('@') || !email.includes('.')) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Invalid email format',
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Password must be at least 8 characters',
      });
    }

    if (typeof userType !== 'string' || !/^[a-z][a-z0-9_-]{0,31}$/i.test(userType)) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Invalid user type',
      });
    }

    if (typeof country !== 'string' || !/^[a-z]{2}$/i.test(country.trim())) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Country must be a two-letter ISO code',
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedDisplayName =
      typeof displayName === 'string' && displayName.trim()
        ? displayName.trim().slice(0, 100)
        : normalizedEmail.split('@')[0];

    // Register with Supabase Auth
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email: normalizedEmail,
      password: password.trim(),
      email_confirm: true, // Auto-confirm for MVP
      user_metadata: {
        displayName: normalizedDisplayName,
        full_name: normalizedDisplayName,
        user_type: userType,
        country: country.trim().toUpperCase(),
        onboarding_completed: false,
      },
    });

    if (error) {
      if (
        error.message.includes('already registered') ||
        error.message.includes('already exists')
      ) {
        const auditEntry: AuditLogEntry = {
          eventType: 'register_failure',
          ipAddress: extractIp(req),
          userAgent: req.headers['user-agent'] ?? null,
          success: false,
          failureReason: 'EMAIL_ALREADY_EXISTS',
          additionalMetadata: { email: email.trim().toLowerCase() },
        };
        await auditLog(supabaseAdmin, auditEntry);
        throw new ConflictError('Email already registered', 'EMAIL_ALREADY_EXISTS');
      }
      const auditEntry: AuditLogEntry = {
        eventType: 'register_failure',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: false,
        failureReason: error.message,
      };
      await auditLog(supabaseAdmin, auditEntry);
      throw new Error(error.message);
    }

    if (!data.user) {
      throw new Error('User creation failed. Please try again.');
    }

    // Auto-provision admin role if email is in ADMIN_EMAILS list
    const adminEmails =
      process.env.ADMIN_EMAILS?.split(',').map((e) => e.trim().toLowerCase()) || [];
    if (adminEmails.includes(email.trim().toLowerCase())) {
      await supabaseAdmin.auth.admin.updateUserById(data.user.id, {
        app_metadata: {
          role: 'admin',
          ...data.user.app_metadata,
        },
      });
      logger.info('[Auth] Auto-provisioned admin role');
    }

    // Audit log: registro exitoso
    await auditLog(supabaseAdmin, {
      userId: data.user.id,
      eventType: 'register_success',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
    } satisfies AuditLogEntry);

    // Sign in to get a session token for immediate use.
    // OJO: usar supabaseAnon — signIn* setea sesión en el cliente; sobre
    // supabaseAdmin envenena todas las queries PostgREST posteriores (RLS del
    // último usuario logueado en vez de service_role).
    const { data: sessionData, error: sessionError } = await supabaseAnon.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password: password.trim(),
    });

    if (sessionError || !sessionData.session) {
      // User created but couldn't get session - return user info without token
      res.status(201).json({
        message: 'User registered successfully',
        userId: data.user.id,
        email: data.user.email,
        displayName:
          ((data.user.user_metadata as Record<string, unknown> | undefined)?.['displayName'] as
            string | undefined) || email.split('@')[0],
        userType,
        token: null,
        refreshToken: null,
        user: data.user,
        note: 'Please login to get a session token',
      });
      return;
    }

    setSessionCookie(res, sessionData.session.access_token, sessionData.session.expires_at);

    res.status(201).json({
      message: 'User registered successfully',
      userId: data.user.id,
      email: data.user.email,
      displayName: normalizedDisplayName,
      userType,
      token: sessionData.session.access_token,
      refreshToken: sessionData.session.refresh_token,
      expiresAt: sessionData.session.expires_at
        ? new Date(sessionData.session.expires_at * 1000).toISOString()
        : null,
      user: data.user,
    });

    return;
  })
);

/**
 * POST /api/auth/login
 * Authenticates user via Supabase Auth
 * Body: { email, password }
 */
router.post(
  '/login',
  asyncHandler(async (req: Request, res: Response) => {
    const { email, password } = req.body;

    // Validación básica manual
    if (!email || !password) {
      throw new Error('Email and password are required');
    }

    const { data, error } = await supabaseAnon.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password: password.trim(),
    });

    if (error) {
      const auditEntry: AuditLogEntry = {
        eventType: 'login_failure',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: false,
        failureReason: error.message.includes('Invalid login credentials')
          ? 'INVALID_CREDENTIALS'
          : error.message,
        additionalMetadata: { email: email.trim().toLowerCase() },
      };
      await auditLog(supabaseAdmin, auditEntry);
      throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    if (!data.session || !data.user) {
      throw new UnauthorizedError('Authentication failed. Please try again.', 'LOGIN_FAILED');
    }

    // MFA challenge (opt-in): si el usuario habilitó TOTP o SMS en
    // mfa_settings, NO se emiten tokens todavía — se devuelve un mfa_token
    // (JWT 5min) y la sesión queda retenida server-side hasta que
    // POST /api/v1/auth/mfa/challenge/verify valide el segundo factor.
    // Dynamic import: mfaService lanza al importarse si falta ENCRYPTION_KEY
    // → en ese caso se degrada a login normal (MFA no está configurado).
    // Si el usuario TIENE MFA habilitado pero el challenge no puede crearse
    // (falta MFA_CHALLENGE_SECRET/DEVICE_JWT_SECRET), createMfaChallenge
    // lanza → 500 fail-closed (nunca se emite sesión sin segundo factor).
    let mfaStatus: { totpEnabled: boolean; smsEnabled: boolean } | null = null;
    try {
      const mfaModule = await import('../services/mfaService.js');
      mfaStatus = await mfaModule.getMFAStatus(data.user.id);
    } catch {
      mfaStatus = null; // ENCRYPTION_KEY ausente u otro fallo de carga → login normal
    }

    if (mfaStatus && (mfaStatus.totpEnabled || mfaStatus.smsEnabled)) {
      const { createMfaChallenge } = await import('../services/mfaChallenge.js');
      const methods: Array<'totp' | 'sms' | 'recovery'> = [];
      if (mfaStatus.totpEnabled) methods.push('totp', 'recovery');
      if (mfaStatus.smsEnabled) methods.push('sms');
      const challenge = createMfaChallenge({
        session: data.session,
        user: data.user,
        methods,
      });

      await auditLog(supabaseAdmin, {
        userId: data.user.id,
        eventType: 'login_mfa_challenge',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { methods },
      } satisfies AuditLogEntry);

      return res.status(200).json({
        mfa_required: true,
        mfa_token: challenge.mfaToken,
        methods: challenge.methods,
        message: 'Second factor required',
      });
    }

    // Audit log: login exitoso
    await auditLog(supabaseAdmin, {
      userId: data.user.id,
      eventType: 'login_success',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
    } satisfies AuditLogEntry);

    setSessionCookie(res, data.session.access_token, data.session.expires_at);

    return res.status(200).json({
      message: 'Login successful',
      userId: data.user.id,
      email: data.user.email,
      displayName:
        ((data.user.user_metadata as Record<string, unknown> | undefined)?.['displayName'] as
          string | undefined) || email.split('@')[0],
      token: data.session.access_token,
      refreshToken: data.session.refresh_token,
      user: data.user,
      expiresAt: data.session.expires_at
        ? new Date(data.session.expires_at * 1000).toISOString()
        : null,
    });
  })
);

/**
 * GET /api/auth/me
 * Returns current user info from JWT token
 * Requires: Authorization: Bearer <token>
 */
router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    // User is attached by requireAuth middleware
    const user = req.user!;

    // Fetch full profile from Supabase if needed (using 'profiles' table per migration 012+)
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    res.status(200).json({
      user: {
        id: user.id,
        email: user.email,
        displayName:
          profile?.display_name ||
          profile?.full_name ||
          ((user.metadata as Record<string, unknown> | undefined)?.['displayName'] as
            string | undefined) ||
          user.email?.split('@')[0] ||
          'Usuario',
        timezone: profile?.timezone || 'UTC',
        language: profile?.language || 'es',
        createdAt: profile?.created_at || null,
        lastLoginAt: profile?.updated_at || null,
      },
    });
  })
);

/**
 * POST /api/auth/logout
 * Signs out the current session
 */
router.post(
  '/logout',
  asyncHandler(async (req: Request, res: Response) => {
    const token =
      req.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1] ||
      (req as Request & { cookies?: Record<string, string> }).cookies?.[SESSION_COOKIE];

    let sessionRevoked = false;
    if (token) {
      const { error } = await supabaseAdmin.auth.admin.signOut(token);
      if (error) {
        logger.error('[Auth] Server session revocation failed', { error: error.message });
        res.clearCookie(SESSION_COOKIE, { path: '/' });
        return res.status(502).json({
          success: false,
          sessionRevoked: false,
          message: 'No se pudo revocar la sesión del servidor',
        });
      }
      sessionRevoked = true;
    }

    res.clearCookie(SESSION_COOKIE, { path: '/' });

    const logoutAudit: AuditLogEntry = {
      eventType: 'logout',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: { sessionRevoked },
    };
    await auditLog(supabaseAdmin, logoutAudit);

    return res.status(200).json({
      success: true,
      message: 'Logged out successfully',
      sessionRevoked,
    });
  })
);

/**
 * POST /api/auth/refresh
 * Refreshes the session token
 * Body: { refreshToken }
 */
router.post(
  '/refresh',
  validateBody([rules.string('refreshToken', true, 20, 500)]),
  asyncHandler(async (req: Request, res: Response) => {
    const { refreshToken } = req.body;

    const { data, error } = await supabaseAnon.auth.refreshSession({
      refresh_token: refreshToken,
    });

    if (error || !data.session) {
      const auditEntry: AuditLogEntry = {
        eventType: 'token_refresh_failure',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: false,
        failureReason: error?.message ?? 'Session expired',
      };
      await auditLog(supabaseAdmin, auditEntry);
      throw new UnauthorizedError('Invalid or expired refresh token', 'REFRESH_FAILED');
    }

    // Audit log: refresh exitoso
    const refreshAudit: AuditLogEntry = {
      ...(data.user?.id ? { userId: data.user.id } : {}),
      eventType: 'token_refresh',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
    };
    await auditLog(supabaseAdmin, refreshAudit);

    setSessionCookie(res, data.session.access_token);

    res.status(200).json({
      token: data.session.access_token,
      refreshToken: data.session.refresh_token,
      expiresAt: data.session.expires_at
        ? new Date(data.session.expires_at * 1000).toISOString()
        : null,
    });
  })
);

/**
 * POST /api/auth/otp/send
 * Send OTP to phone number
 * Body: { phoneNumber, purpose?, userId?, deviceId? }
 */
router.post(
  '/otp/send',
  asyncHandler(async (req: Request, res: Response) => {
    const { phoneNumber, purpose = 'phone_verification', userId, deviceId } = req.body;

    if (!phoneNumber) {
      throw new Error('Phone number is required');
    }

    const result = await sendOtp(phoneNumber, purpose, userId, deviceId);

    if (!result.success) {
      const auditEntry: AuditLogEntry = {
        eventType: 'otp_send_failure',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: false,
        failureReason: result.error,
        additionalMetadata: { phoneNumber, purpose },
      };
      await auditLog(supabaseAdmin, auditEntry);
      return res.status(400).json(result);
    }

    const auditEntry: AuditLogEntry = {
      eventType: 'otp_send_success',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: { phoneNumber, purpose },
    };
    await auditLog(supabaseAdmin, auditEntry);

    res.status(200).json(result);

    return;
  })
);

/**
 * POST /api/auth/otp/verify
 * Verify OTP code
 * Body: { phoneNumber, code, purpose? }
 */
router.post(
  '/otp/verify',
  asyncHandler(async (req: Request, res: Response) => {
    const { phoneNumber, code, purpose = 'phone_verification' } = req.body;

    if (!phoneNumber || !code) {
      throw new Error('Phone number and code are required');
    }

    const result = await verifyOtp(phoneNumber, code, purpose);

    if (!result.success) {
      const auditEntry: AuditLogEntry = {
        eventType: 'otp_verify_failure',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: false,
        failureReason: result.error,
        additionalMetadata: { phoneNumber, purpose },
      };
      await auditLog(supabaseAdmin, auditEntry);
      return res.status(400).json(result);
    }

    const auditEntry: AuditLogEntry = {
      eventType: 'otp_verify_success',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: { phoneNumber, purpose, userId: result.userId },
    };
    await auditLog(supabaseAdmin, auditEntry);

    res.status(200).json(result);

    return;
  })
);

/**
 * POST /api/auth/otp/resend
 * Resend OTP (rate limited)
 * Body: { phoneNumber, purpose?, userId?, deviceId? }
 */
router.post(
  '/otp/resend',
  asyncHandler(async (req: Request, res: Response) => {
    const { phoneNumber, purpose = 'phone_verification', userId, deviceId } = req.body;

    if (!phoneNumber) {
      throw new Error('Phone number is required');
    }

    const result = await resendOtp(phoneNumber, purpose, userId, deviceId);

    if (!result.success) {
      const auditEntry: AuditLogEntry = {
        eventType: 'otp_resend_failure',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: false,
        failureReason: result.error,
        additionalMetadata: { phoneNumber, purpose },
      };
      await auditLog(supabaseAdmin, auditEntry);
      return res.status(400).json(result);
    }

    const auditEntry: AuditLogEntry = {
      eventType: 'otp_resend_success',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: { phoneNumber, purpose },
    };
    await auditLog(supabaseAdmin, auditEntry);

    res.status(200).json(result);

    return;
  })
);

// ─── OAuth Endpoints ─────────────────────────────────────────────────────────

/**
 * GET /api/auth/oauth/:provider
 * Redirect to OAuth provider (Google, GitHub, etc.)
 */
router.get(
  '/oauth/:provider',
  asyncHandler(async (req: Request, res: Response) => {
    const { provider } = req.params;
    const { redirect_to, mode = 'login' } = req.query;

    if (!redirect_to || typeof redirect_to !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'redirect_to parameter is required',
      });
    }

    const providerStr = Array.isArray(provider) ? provider[0] : provider;
    if (!providerStr) {
      return res.status(400).json({ success: false, error: 'provider is required' });
    }

    const validProviders = ['google', 'github', 'gitlab', 'bitbucket'];
    if (!validProviders.includes(providerStr)) {
      return res.status(400).json({
        success: false,
        error: `Invalid provider. Supported: ${validProviders.join(', ')}`,
      });
    }

    try {
      // Generate OAuth URL using Supabase Auth
      const supabaseUrl = process.env.SUPABASE_URL;
      if (!supabaseUrl) {
        throw new Error('SUPABASE_URL not configured');
      }

      // Supabase Auth OAuth URL
      const oauthUrl = `${supabaseUrl}/auth/v1/authorize?provider=${provider}&redirect_to=${encodeURIComponent(redirect_to)}&skip_http_redirect=true`;

      // Add mode to metadata via state parameter
      const state = JSON.stringify({ mode });
      const finalUrl = `${oauthUrl}&state=${encodeURIComponent(state)}`;

      res.redirect(finalUrl);
    } catch (error: unknown) {
      logger.error('[Auth] OAuth error:', error);
      const message = error instanceof Error ? error.message : 'Failed to generate OAuth URL';
      res.status(500).json({
        success: false,
        error: message,
      });
    }

    return;
  })
);

/**
 * GET /api/auth/oauth/callback
 * Handle OAuth callback from provider
 */
router.get(
  '/oauth/callback',
  asyncHandler(async (req: Request, res: Response) => {
    const { code, state, provider } = req.query;

    if (!code) {
      return res.status(400).json({
        success: false,
        error: 'Authorization code is required',
      });
    }

    try {
      // Exchange code for session with Supabase
      const { data, error } = await supabaseAnon.auth.exchangeCodeForSession(code as string);

      if (error) {
        console.error('[Auth] OAuth callback error:', error);
        return res.status(400).json({
          success: false,
          error: error.message,
        });
      }

      if (!data.user || !data.session) {
        return res.status(400).json({
          success: false,
          error: 'Failed to create session',
        });
      }

      // Parse state to get mode
      let mode = 'login';
      try {
        if (state && typeof state === 'string') {
          const parsedState = JSON.parse(state);
          mode = parsedState.mode || 'login';
        }
      } catch {
        // State parsing failed, default to login
      }

      // Audit log
      await auditLog(supabaseAdmin, {
        userId: data.user.id,
        eventType: mode === 'register' ? 'oauth_register_success' : 'oauth_login_success',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { provider },
      });

      // Redirect to frontend with session token
      const redirectUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/auth/callback?token=${data.session.access_token}&refresh_token=${data.session.refresh_token}&mode=${mode}`;

      res.redirect(redirectUrl);
    } catch (error: unknown) {
      logger.error('[Auth] OAuth callback error:', error);
      const message = error instanceof Error ? error.message : 'OAuth callback failed';
      res.status(500).json({
        success: false,
        error: message,
      });
    }

    return;
  })
);

/**
 * POST /api/auth/device-token
 * Generate JWT token for device authentication
 * Body: { device_id: string, user_id?: string }
 *
 * This endpoint generates a JWT token signed with DEVICE_JWT_SECRET
 * for device-to-server authentication (used by device-agent).
 *
 * The token subject always comes from requireAuth. If user_id is provided, it must match that subject.
 */
router.post(
  '/device-token',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { device_id, user_id: bodyUserId } = req.body;

    // Validation
    if (!device_id || typeof device_id !== 'string') {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'device_id is required and must be a string',
      });
    }

    const userId = req.user!.id;

    if (bodyUserId && bodyUserId !== userId) {
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'device_token_unauthorized',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: false,
        failureReason: 'AUTHENTICATED_USER_MISMATCH',
        additionalMetadata: { device_id, requested_user_id: bodyUserId },
      });

      return res.status(403).json({
        error: 'FORBIDDEN',
        message: 'user_id must match the authenticated user',
      });
    }

    // Verify device exists and belongs to user
    const { data: device, error: deviceError } = await supabaseAdmin
      .from('devices_unified')
      .select('id, device_id, owner_id')
      .eq('device_id', device_id)
      .single();

    if (deviceError || !device) {
      return res.status(404).json({
        error: 'DEVICE_NOT_FOUND',
        message: `Device ${device_id} not found. Please register the device first.`,
      });
    }

    // Verify ownership
    if (device.owner_id !== userId) {
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'device_token_unauthorized',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: false,
        failureReason: 'DEVICE_OWNERSHIP_MISMATCH',
        additionalMetadata: {
          device_id,
          requested_user_id: userId,
          actual_owner_id: device.owner_id,
        },
      });

      return res.status(403).json({
        error: 'FORBIDDEN',
        message: `Device ${device_id} does not belong to you`,
      });
    }

    const payload = {
      device_id: device.device_id,
      user_id: userId,
      device_uuid: device.id,
    };

    // Expiration: 30 days (devices are long-lived)
    const expiresIn = 30 * 24 * 60 * 60; // seconds
    const token = generateDeviceJWT(payload, expiresIn);
    const issuedAt = Math.floor(Date.now() / 1000);

    // Audit log: device token generated
    await auditLog(supabaseAdmin, {
      userId,
      eventType: 'device_token_generated',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: { device_id, device_uuid: device.id },
    });

    res.status(200).json({
      device_token: token,
      expires_in: expiresIn,
      issued_at: issuedAt,
      expires_at: issuedAt + expiresIn,
      device: {
        id: device.id,
        device_id: device.device_id,
      },
    });

    return;
  })
);

export default router;
