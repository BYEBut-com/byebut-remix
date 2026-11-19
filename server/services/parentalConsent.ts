/**
 * Parental Consent Service - COPPA & GDPR Compliance
 *
 * Purpose:
 * - Manage parental consent for minors (under 18)
 * - Implement COPPA verifiable parental consent mechanisms
 * - Support GDPR parental consent requirements
 * - Handle consent revocation and renewal
 * - Provide audit trail for consent management
 *
 * Requirements: P0 - COPPA & GDPR Parental Consent
 */

import { createClient } from '@supabase/supabase-js';
import * as crypto from 'crypto';

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(supabaseUrl, supabaseServiceKey);

/**
 * Parental consent status
 */
export type ConsentStatus = 'pending' | 'granted' | 'revoked' | 'expired' | 'suspended';

/**
 * Consent method
 */
export type ConsentMethod =
  'digital_signature' | 'email_verification' | 'phone_verification' | 'identity_verification';

/**
 * Parental consent record
 */
export interface ParentalConsent {
  id?: string;
  user_id: string;
  parent_id?: string;
  parent_email: string;
  parent_name: string;
  consent_status: ConsentStatus;
  consent_method: ConsentMethod;
  granted_at?: string;
  expires_at?: string;
  revoked_at?: string;
  revoked_reason?: string;
  consent_document_url?: string;
  ip_address?: string;
  user_agent?: string;
  metadata?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

/**
 * Consent request for verification
 */
export interface ConsentRequest {
  user_id: string;
  parent_email: string;
  parent_name: string;
  consent_method: ConsentMethod;
  callback_url?: string;
  metadata?: Record<string, any>;
}

/**
 * Create a new parental consent request
 */
export async function createConsentRequest(
  request: ConsentRequest
): Promise<{ success: boolean; consent?: ParentalConsent; error?: string }> {
  try {
    // Generate verification token
    const verificationToken = generateVerificationToken();

    // Create consent record
    const { data, error } = await supabase
      .from('parental_consent')
      .insert({
        user_id: request.user_id,
        parent_email: request.parent_email,
        parent_name: request.parent_name,
        consent_status: 'pending',
        consent_method: request.consent_method,
        verification_token: verificationToken,
        expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(), // 7 days
        metadata: request.metadata || {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) {
      console.error('[Parental Consent] Failed to create consent request:', error);
      return {
        success: false,
        error: error.message,
      };
    }

    // Send verification based on method
    await sendConsentVerification(request, verificationToken);

    console.log(`[Parental Consent] ✅ Consent request created for user ${request.user_id}`);

    return {
      success: true,
      consent: data as ParentalConsent,
    };
  } catch (error: any) {
    console.error('[Parental Consent] Error creating consent request:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Verify parental consent with token
 */
export async function verifyConsentToken(
  token: string,
  parentIpAddress?: string,
  userAgent?: string
): Promise<{ success: boolean; consent?: ParentalConsent; error?: string }> {
  try {
    const { data, error } = await supabase
      .from('parental_consent')
      .select('*')
      .eq('verification_token', token)
      .eq('consent_status', 'pending')
      .single();

    if (error || !data) {
      return {
        success: false,
        error: 'Invalid or expired verification token',
      };
    }

    // Check if consent request has expired
    if (data.expires_at && new Date(data.expires_at) < new Date()) {
      await updateConsentStatus(data.id, 'expired');
      return {
        success: false,
        error: 'Consent request has expired',
      };
    }

    // Grant consent
    const updatedConsent = await grantConsent(data.id, parentIpAddress, userAgent);

    console.log(`[Parental Consent] ✅ Consent verified for user ${data.user_id}`);

    return {
      success: true,
      consent: updatedConsent,
    };
  } catch (error: any) {
    console.error('[Parental Consent] Error verifying consent token:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Grant parental consent
 */
async function grantConsent(
  consentId: string,
  ipAddress?: string,
  userAgent?: string
): Promise<ParentalConsent> {
  const updates: any = {
    consent_status: 'granted',
    granted_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  if (ipAddress) updates.ip_address = ipAddress;
  if (userAgent) updates.user_agent = userAgent;

  const { data, error } = await supabase
    .from('parental_consent')
    .update(updates)
    .eq('id', consentId)
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to grant consent: ${error.message}`);
  }

  return data as ParentalConsent;
}

/**
 * Revoke parental consent
 */
export async function revokeConsent(
  consentId: string,
  reason: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase
      .from('parental_consent')
      .update({
        consent_status: 'revoked',
        revoked_at: new Date().toISOString(),
        revoked_reason: reason,
        updated_at: new Date().toISOString(),
      })
      .eq('id', consentId);

    if (error) {
      console.error('[Parental Consent] Failed to revoke consent:', error);
      return {
        success: false,
        error: error.message,
      };
    }

    console.log(`[Parental Consent] ✅ Consent ${consentId} revoked: ${reason}`);

    return { success: true };
  } catch (error: any) {
    console.error('[Parental Consent] Error revoking consent:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Get consent status for a user
 */
export async function getUserConsentStatus(
  userId: string
): Promise<{ success: boolean; consent?: ParentalConsent; error?: string }> {
  try {
    const { data, error } = await supabase
      .from('parental_consent')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        // No consent found
        return {
          success: true,
          consent: undefined,
        };
      }
      return {
        success: false,
        error: error.message,
      };
    }

    // Check if consent has expired
    if (data.expires_at && new Date(data.expires_at) < new Date()) {
      await updateConsentStatus(data.id, 'expired');
      return {
        success: true,
        consent: { ...data, consent_status: 'expired' as ConsentStatus },
      };
    }

    return {
      success: true,
      consent: data as ParentalConsent,
    };
  } catch (error: any) {
    console.error('[Parental Consent] Error getting consent status:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Check if user has valid parental consent
 */
export async function hasValidParentalConsent(userId: string): Promise<boolean> {
  const result = await getUserConsentStatus(userId);

  if (!result.success || !result.consent) {
    return false;
  }

  const consent = result.consent;
  return (
    consent.consent_status === 'granted' &&
    (!consent.expires_at || new Date(consent.expires_at) > new Date())
  );
}

/**
 * Update consent status
 */
async function updateConsentStatus(consentId: string, status: ConsentStatus): Promise<void> {
  await supabase
    .from('parental_consent')
    .update({
      consent_status: status,
      updated_at: new Date().toISOString(),
    })
    .eq('id', consentId);
}

/**
 * Generate verification token
 */
function generateVerificationToken(): string {
  const timestamp = Date.now().toString(36);
  // CSPRNG: token de verificación de consentimiento — Math.random es
  // predecible y permitiría falsificar verificaciones parentales.
  const randomPart = crypto.randomBytes(12).toString('hex');
  return `${timestamp}-${randomPart}`.toUpperCase();
}

/**
 * Send consent verification based on method
 */
async function sendConsentVerification(request: ConsentRequest, token: string): Promise<void> {
  // Implementation would depend on the consent method
  // For email_verification: send email with verification link
  // For phone_verification: send SMS with verification code
  // For digital_signature: redirect to signature interface

  console.log(
    `[Parental Consent] 📧 Sending ${request.consent_method} verification to ${request.parent_email}`
  );

  // Send verification based on method
  if (request.consent_method === 'email_verification') {
    // Use emailService to send verification email
    const { sendParentalConsentEmail } = await import('./emailService.js');
    const verificationUrl = `${process.env.FRONTEND_URL}/consent/verify?token=${token}`;
    await sendParentalConsentEmail(
      request.parent_email,
      request.parent_name || 'Parent',
      verificationUrl
    );
  } else if (request.consent_method === 'phone_verification') {
    // Use SMS service (Twilio) when ready
    console.log(
      `[Parental Consent] ⚠️ SMS verification not implemented yet - would send to parent email`
    );
  } else if (request.consent_method === 'digital_signature') {
    // Digital signature: send email with link to signature interface
    const { sendParentalConsentEmail } = await import('./emailService.js');
    const signatureUrl = `${process.env.FRONTEND_URL}/consent/sign?token=${token}`;
    await sendParentalConsentEmail(
      request.parent_email,
      request.parent_name || 'Parent',
      signatureUrl
    );
  }
}

/**
 * Get consent audit trail for a user
 */
export async function getConsentAuditTrail(
  userId: string
): Promise<{ success: boolean; audit: any[]; error?: string }> {
  try {
    const { data, error } = await supabase
      .from('parental_consent_audit')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      return {
        success: false,
        audit: [],
        error: error.message,
      };
    }

    return {
      success: true,
      audit: data || [],
    };
  } catch (error: any) {
    console.error('[Parental Consent] Error getting audit trail:', error);
    return {
      success: false,
      audit: [],
      error: error.message,
    };
  }
}

/**
 * Log consent action to audit trail
 */
export async function logConsentAction(
  userId: string,
  action: string,
  details?: Record<string, any>
): Promise<void> {
  try {
    await supabase.from('parental_consent_audit').insert({
      user_id: userId,
      action,
      details: details || {},
      ip_address: details?.ip_address,
      user_agent: details?.user_agent,
      created_at: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Parental Consent] Error logging audit action:', error);
  }
}

/**
 * Check if consent renewal is needed
 */
export async function needsConsentRenewal(userId: string): Promise<boolean> {
  const result = await getUserConsentStatus(userId);

  if (!result.success || !result.consent) {
    return true; // No consent means renewal needed
  }

  const consent = result.consent;

  // Check if consent expires within 30 days
  if (consent.expires_at) {
    const expiryDate = new Date(consent.expires_at);
    const thirtyDaysFromNow = new Date();
    thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);

    return expiryDate <= thirtyDaysFromNow;
  }

  return false;
}

export default {
  createConsentRequest,
  verifyConsentToken,
  revokeConsent,
  getUserConsentStatus,
  hasValidParentalConsent,
  getConsentAuditTrail,
  logConsentAction,
  needsConsentRenewal,
};
