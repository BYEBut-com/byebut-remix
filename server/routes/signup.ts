/**
 * ByeBut Backend - Signup + Subscription Orchestration
 *
 * Combined endpoint for user registration + subscription creation
 * Handles the complete onboarding flow from landing page
 *
 * Endpoints:
 *   POST /api/auth/signup          - Register + create trial subscription
 *   POST /api/auth/signup/checkout - Start paid subscription from trial
 *   GET  /api/auth/signup/plans    - Available plan tiers
 */

import express, { Request, Response } from 'express';
import { supabaseAdmin, supabaseAnon, verifySupabaseToken } from '../services/supabaseClient.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import {
  asyncHandler,
  ConflictError,
  UnauthorizedError,
  ValidationError,
} from '../middleware/errorHandler.js';
import { auditLog, extractIp } from '../services/auditLogger.js';
import type { AuditLogEntry } from '../services/auditLogger.js';
import {
  createFamilySubscription,
  createFamilySubscriptionWithCardToken,
  getPublicKey,
  isConfigured as isMercadoPagoConfigured,
  getTierPricing,
} from '../services/mercadoPago.js';
import {
  FAMILY_PRICING,
  TRIAL_DAYS_CONST as TRIAL_DAYS,
  TRIAL_PLAN_ID_CONST as TRIAL_PLAN_ID,
  getCorporateTier,
} from '../config/pricing.js';

const router = express.Router();

// ─── Types ──────────────────────────────────────────────────────────────────

interface SignupRequest {
  email: string;
  password: string;
  displayName?: string;
  country?: string;
  plan?: typeof TRIAL_PLAN_ID | 'trial-30' | 'family-9.99' | 'family-14.99';
  deviceCount?: number;
}

interface SignupResponse {
  success: boolean;
  userId: string;
  email: string;
  token: string;
  expiresAt: string | null;
  plan: {
    type: string;
    trialDays?: number;
    monthlyUSD?: number;
    status: 'trial' | 'active' | 'pending';
  };
  message: string;
}

// ─── POST /api/auth/signup ──────────────────────────────────────────────────

/**
 * Complete signup flow: register user + create trial subscription
 *
 * Body:
 *   {
 *     email: string,
 *     password: string,
 *     displayName?: string,
 *     country?: string,
 *     plan?: 'trial-7' | 'family-9.99' | 'family-14.99',
 *     deviceCount?: number
 *   }
 *
 * Response: {
 *   success: boolean,
 *   userId: string,
 *   email: string,
 *   token: string,
 *   expiresAt: string | null,
 *   plan: { type, trialDays, monthlyUSD, status }
 *   message: string
 * }
 */
router.post(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const {
      email,
      password,
      displayName,
      country,
      plan = TRIAL_PLAN_ID,
      deviceCount = 2,
    } = req.body as SignupRequest;

    // ─── Validation ─────────────────────────────────────────────────────────

    if (!email || !password) {
      throw new ValidationError('Email and password are required');
    }

    if (!email.includes('@') || !email.includes('.')) {
      throw new ValidationError('Invalid email format');
    }

    if (password.length < 8) {
      throw new ValidationError('Password must be at least 8 characters');
    }

    if (![TRIAL_PLAN_ID, 'trial-30', 'family-9.99', 'family-14.99'].includes(plan)) {
      throw new ValidationError('Invalid plan selected');
    }

    // ─── Create Supabase Auth User ──────────────────────────────────────────

    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: email.trim().toLowerCase(),
      password: password.trim(),
      email_confirm: true, // Auto-confirm for MVP (change to false in PROD for email verification)
      user_metadata: {
        displayName: displayName?.trim() || email.split('@')[0],
        country: country || 'UY',
        signupPlan: plan,
        deviceCount,
      },
    });

    if (authError) {
      // Audit: registration failed
      await auditLog(supabaseAdmin, {
        eventType: 'signup_failure',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: false,
        failureReason: authError.message,
        additionalMetadata: { email: email.trim().toLowerCase() },
      } satisfies AuditLogEntry);

      if (
        authError.message.includes('already registered') ||
        authError.message.includes('already exists')
      ) {
        throw new ConflictError('Email already registered', 'EMAIL_ALREADY_EXISTS');
      }
      throw new Error(authError.message);
    }

    if (!authData.user) {
      throw new Error('User creation failed');
    }

    const userId = authData.user.id;

    // ─── Create Trial Subscription in Supabase ──────────────────────────────

    const subscriptionStatus = 'trial';
    let subscriptionData = null;

    try {
      // Insert into subscriptions table
      const { data: subData, error: subError } = await supabaseAdmin
        .from('subscriptions')
        .insert({
          user_id: userId,
          plan_type: plan,
          status: 'trial',
          trial_start_date: new Date().toISOString(),
          trial_end_date: new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000).toISOString(),
          // trialAutomation (jobs/trialEndJob) filtra por trial_ends_at —
          // sin esta columna el trial nunca entra al job de expiración.
          trial_ends_at: new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000).toISOString(),
          auto_renew: false,
          payment_method: 'trial',
          device_count: deviceCount,
          country: country || 'UY',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (subError) {
        console.error('[Signup] Subscription creation error:', subError);
        // Don't throw - user is created, subscription just didn't register
      } else {
        subscriptionData = subData;
      }
    } catch (err) {
      console.error('[Signup] Exception creating subscription:', err);
      // Continue - trial user still created
    }

    // ─── Get Session Token ──────────────────────────────────────────────────

    const { data: sessionData, error: sessionError } = await supabaseAnon.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password: password.trim(),
    });

    if (sessionError || !sessionData.session) {
      throw new Error('Session creation failed after registration');
    }

    // ─── Audit Log ──────────────────────────────────────────────────────────

    await auditLog(supabaseAdmin, {
      userId,
      eventType: 'signup_success',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: { plan, country, deviceCount },
    } satisfies AuditLogEntry);

    // ─── Response ────────────────────────────────────────────────────────────

    const planInfo = {
      [TRIAL_PLAN_ID]: {
        type: 'trial',
        trialDays: TRIAL_DAYS,
        monthlyUSD: FAMILY_PRICING.premium.monthlyUSD,
      },
      'trial-30': {
        type: 'trial',
        trialDays: TRIAL_DAYS,
        monthlyUSD: FAMILY_PRICING.premium.monthlyUSD,
      },
      'family-9.99': {
        type: 'family',
        monthlyUSD: 9.99,
      },
      'family-14.99': {
        type: 'family-extended',
        monthlyUSD: 14.99,
      },
    };

    const response: SignupResponse = {
      success: true,
      userId,
      email: authData.user.email || email,
      token: sessionData.session.access_token,
      expiresAt: sessionData.session.expires_at
        ? new Date(sessionData.session.expires_at * 1000).toISOString()
        : null,
      plan: {
        ...planInfo[plan as keyof typeof planInfo],
        status: 'trial',
      },
      message: `Welcome! Your ${plan === TRIAL_PLAN_ID || plan === 'trial-30' ? `${TRIAL_DAYS}-day trial` : 'subscription'} is now active.`,
    };

    // Session token goes in an httpOnly cookie (XSS-safe); the response body
    // keeps `token` only as a migration fallback for clients not yet on cookies.
    res.cookie('byebut_session', sessionData.session.access_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days (in ms for express res.cookie)
    });

    res.status(201).json(response);
  })
);

// ─── POST /api/auth/signup/checkout ─────────────────────────────────────────

/**
 * Convert trial → paid subscription OR upgrade plan
 * Only available for authenticated users (has trial subscription)
 *
 * Body:
 *   {
 *     planId: 'family-9.99' | 'family-14.99',
 *     cardToken?: string (if paying with card directly),
 *     paymentMethod?: 'card' | 'mercado-pago'
 *   }
 *
 * Response:
 *   {
 *     success: boolean,
 *     subscriptionId: string,
 *     status: 'pending' | 'active' | 'failed',
 *     paymentUrl?: string (if requires user action),
 *     message: string
 *   }
 */
router.post(
  '/checkout',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as any).userId;
    const { planId, cardToken, paymentMethod = 'mercado-pago' } = req.body;

    if (!planId || !['family-9.99', 'family-14.99'].includes(planId)) {
      throw new ValidationError('Valid planId required');
    }

    // ─── Get User Current Subscription ──────────────────────────────────────

    const { data: currentSub, error: subError } = await supabaseAdmin
      .from('subscriptions')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (subError || !currentSub) {
      throw new ValidationError('No active trial subscription found');
    }

    // ─── Get User Email ─────────────────────────────────────────────────────

    const { data: userData, error: userError } = await supabaseAdmin.auth.admin.getUserById(userId);
    if (userError || !userData.user) {
      throw new UnauthorizedError('User not found');
    }

    const email = userData.user.email || '';

    // ─── Get Pricing ────────────────────────────────────────────────────────

    const planPricing = {
      'family-9.99': { monthlyUSD: 9.99, description: 'Plan Familiar' },
      'family-14.99': { monthlyUSD: 14.99, description: 'Plan Familiar Extendido' },
    };

    const pricing = planPricing[planId as keyof typeof planPricing];
    if (!pricing) {
      throw new ValidationError('Invalid plan');
    }

    // ─── Create Mercado Pago Subscription ────────────────────────────────────
    // external_reference propio: el webhook de MP (handleApprovedPayment /
    // handlePreapprovalEvent) upserta por esta key — necesario para que el
    // cargo automático del preapproval reconcilie esta misma fila.
    const externalReference = `signup-${userId}-${planId}-${Date.now()}`;

    // Doble trial: el trial local (TRIAL_DAYS otorgado en /signup) y el
    // free_trial del plan de MP son independientes — si el usuario ya
    // tuvo trial, MP no debe regalar otro período gratis. trial_start_date
    // queda persistido aunque el trial se haya activado/cancelado después,
    // así que su presencia marca "trial ya consumido".
    const alreadyHadTrial = Boolean(
      currentSub.trial_start_date || currentSub.trial_end_date || currentSub.trial_ends_at
    );
    const trialDays = alreadyHadTrial ? 0 : undefined; // undefined → default premium.trialDays

    let mercadoPagoResult = null;
    let status = 'pending';

    try {
      if (cardToken) {
        // Direct payment with card token
        mercadoPagoResult = await createFamilySubscriptionWithCardToken({
          cardTokenId: cardToken,
          payerEmail: email,
          billingCycle: 'monthly',
          currency: 'USD',
          externalReference,
          trialDays,
        });
      } else {
        // Create subscription preference (user needs to approve).
        // Mercado Pago preapproval_plan: el usuario autoriza UNA vez en
        // init_point y MP cobra solo al vencer el ciclo (auto_recurring) —
        // no necesitamos persistir cardToken propio (PCI).
        mercadoPagoResult = await createFamilySubscription({
          payerEmail: email,
          billingCycle: 'monthly',
          currency: 'USD',
          externalReference,
          trialDays,
        });
      }

      // 'authorized' = MP ya tiene la tarjeta y va a debitar solo.
      // 'pending' = falta que el usuario apruebe en init_point.
      status = mercadoPagoResult?.status === 'authorized' ? 'active' : 'pending';
    } catch (mpError) {
      console.error('[Signup Checkout] Mercado Pago error:', mpError);
      status = 'failed';
      // Continue - update DB with failed status for audit
    }

    // ─── Update Subscription in Supabase ─────────────────────────────────────

    const { data: updatedSub, error: updateError } = await supabaseAdmin
      .from('subscriptions')
      .update({
        plan_type: planId,
        // 'active' solo cuando MP ya autorizó el cobro recurrente.
        // 'pending' (falta init_point) y 'failed' quedan en 'trial': el
        // trial sigue vivo y trialAutomation lo expira/convierte a free si
        // el usuario nunca autoriza — evita suscripciones premium colgadas.
        status: status === 'active' ? 'active' : 'trial',
        // Solo cortar el trial cuando MP ya autorizó el cobro recurrente.
        ...(status === 'active' ? { trial_end_date: null, trial_ends_at: null } : {}),
        auto_renew: status !== 'failed',
        payment_method: 'mercado-pago',
        // Columnas de reconciliación con MP (webhook + trialAutomation).
        ...(status !== 'failed'
          ? {
              payment_provider: 'mercadopago',
              external_reference: externalReference,
            }
          : {}),
        mercado_pago_id: mercadoPagoResult?.id || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', currentSub.id)
      .select()
      .single();

    if (updateError) {
      console.error('[Signup Checkout] DB update error:', updateError);
      // Still return success - payment processed, DB just didn't update
    }

    // ─── Audit Log ──────────────────────────────────────────────────────────

    await auditLog(supabaseAdmin, {
      userId,
      eventType: 'checkout_success',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: {
        planId,
        amount: pricing.monthlyUSD,
        mercadoPagoId: mercadoPagoResult?.id,
      },
    } satisfies AuditLogEntry);

    // ─── Response ────────────────────────────────────────────────────────────

    res.status(200).json({
      success: status !== 'failed',
      subscriptionId: currentSub.id,
      status,
      paymentUrl: mercadoPagoResult?.initPoint,
      mercadoPagoId: mercadoPagoResult?.id,
      message:
        status === 'active'
          ? `Subscription to ${pricing.description} confirmed!`
          : status === 'pending'
            ? 'Please complete payment on Mercado Pago'
            : 'Payment failed. Please try again.',
    });
  })
);

// ─── GET /api/auth/signup/plans ──────────────────────────────────────────────

/**
 * Get available signup plans (public endpoint)
 * Returns pricing, features, and trial info
 */
router.get(
  '/plans',
  asyncHandler(async (_req: Request, res: Response) => {
    res.json({
      trial: {
        id: TRIAL_PLAN_ID,
        name: 'Premium Trial',
        description: `${TRIAL_DAYS}-day free trial of all premium features`,
        durationDays: TRIAL_DAYS,
        monthlyUSD: FAMILY_PRICING.premium.monthlyUSD,
        features: [
          'Hasta 2 dispositivos',
          'Límites de tiempo de pantalla',
          'Filtrado de contenido',
          'Reportes semanales',
          'App de control',
        ],
        autoChargeAfter: TRIAL_DAYS,
      },
      familyBasic: {
        id: 'family-9.99',
        name: 'Plan Familiar',
        description: 'Para familias pequeñas',
        monthlyUSD: 9.99,
        monthlyARS: 9.99 * 240, // Approximate conversion (adjust based on current rate)
        features: [
          'Hasta 4 dispositivos',
          'Límites de tiempo de pantalla',
          'Filtrado de contenido',
          'Reportes diarios + alertas',
          'Soporte prioritario',
        ],
        billingCycle: 'monthly',
      },
      familyExtended: {
        id: 'family-14.99',
        name: 'Plan Familiar Extendido',
        description: 'Para familias grandes',
        monthlyUSD: 14.99,
        monthlyARS: 14.99 * 240,
        features: [
          'Hasta 6 dispositivos',
          'Todo en Familiar',
          'Gestión multi-hogar',
          'Análisis avanzados',
          'Coaching de bienestar',
        ],
        billingCycle: 'monthly',
      },
      meta: {
        currencyDefault: 'USD',
        merchantConfigured: isMercadoPagoConfigured(),
        supportedCountries: ['AR', 'BR', 'MX', 'CO', 'CL', 'PE', 'UY'],
      },
    });
  })
);

export default router;
