/**
 * Code Clone Army - License Service
 *
 * Persistent license management backed by Supabase (cca_purchases + cca_licenses).
 *
 * Security properties:
 * - License keys are generated with crypto.randomBytes (CSPRNG, ~160 bits entropy)
 * - Only the SHA-256 hash of each key is stored — a DB leak does not expose usable keys
 * - Fulfillment is idempotent per purchase and per Mercado Pago payment id
 * - Refunds revoke the associated license
 */

import crypto from 'crypto';
import { supabaseAdmin } from './supabaseClient.js';
import { logger } from './logger.js';
import { sendEmail } from './emailService.js';
import { query } from './dbPool.js';

export const CCA_PRODUCT_NAME = 'Code Clone Army - Lifetime License';
export const CCA_PRICE_USD = 49.0;
export const CCA_EXTERNAL_REF_PREFIX = 'cca-';

// Crockford-ish alphabet: no ambiguous chars (0/O, 1/I/L)
const KEY_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const KEY_LENGTH = 32;

export interface CcaPurchase {
  id: string;
  email: string;
  external_reference: string;
  status: 'pending' | 'approved' | 'rejected' | 'refunded' | 'cancelled';
  mp_payment_id: string | null;
  amount_usd: number;
  currency: string;
  created_at: string;
  updated_at: string;
}

export interface CcaLicense {
  id: string;
  purchase_id: string;
  key_hash: string;
  key_prefix: string;
  email: string;
  status: 'active' | 'revoked';
  activated_at: string;
  revoked_at: string | null;
  revoke_reason: string | null;
}

export interface LicenseValidationResult {
  valid: boolean;
  email?: string;
  activatedAt?: string;
  revoked?: boolean;
  error?: string;
}

function generateLicenseKey(): string {
  const bytes = crypto.randomBytes(KEY_LENGTH);
  let key = '';
  for (let i = 0; i < KEY_LENGTH; i++) {
    key += KEY_ALPHABET[bytes[i] % KEY_ALPHABET.length];
  }
  return key;
}

export function hashLicenseKey(key: string): string {
  return crypto.createHash('sha256').update(normalizeLicenseKey(key)).digest('hex');
}

export function normalizeLicenseKey(key: string): string {
  return key.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

// ============================================================================
// SCHEMA AUTO-MIGRATION (idempotent)
// Canonical DDL: server/supabase/migrations/20261108_code_clone_army_licenses.sql
// ============================================================================

const CCA_SCHEMA_DDL = `
CREATE TABLE IF NOT EXISTS cca_purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  external_reference TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'refunded', 'cancelled')),
  mp_payment_id TEXT,
  amount_usd NUMERIC(10,2) NOT NULL DEFAULT 49.00,
  currency TEXT NOT NULL DEFAULT 'USD',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_cca_purchases_email ON cca_purchases(email);
CREATE INDEX IF NOT EXISTS idx_cca_purchases_status ON cca_purchases(status);
CREATE INDEX IF NOT EXISTS idx_cca_purchases_mp_payment ON cca_purchases(mp_payment_id);

CREATE TABLE IF NOT EXISTS cca_licenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id UUID NOT NULL REFERENCES cca_purchases(id) ON DELETE CASCADE,
  key_hash TEXT NOT NULL UNIQUE,
  key_prefix TEXT NOT NULL,
  email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  activated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  revoked_at TIMESTAMP WITH TIME ZONE,
  revoke_reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_cca_licenses_key_hash ON cca_licenses(key_hash);
CREATE INDEX IF NOT EXISTS idx_cca_licenses_email ON cca_licenses(email);
CREATE INDEX IF NOT EXISTS idx_cca_licenses_purchase ON cca_licenses(purchase_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_cca_licenses_one_per_purchase
  ON cca_licenses(purchase_id) WHERE status = 'active';
`;

let schemaEnsured: Promise<void> | null = null;

/**
 * Ensure CCA tables exist. Runs once per process; retries on next call if it failed.
 * Uses the direct Postgres pool (dbPool) since Supabase JS cannot run DDL.
 */
function ensureSchema(): Promise<void> {
  if (!schemaEnsured) {
    schemaEnsured = query(CCA_SCHEMA_DDL)
      .then(() => {
        logger.info('[CCA] Schema ensured (cca_purchases, cca_licenses)');
      })
      .catch((err) => {
        schemaEnsured = null; // allow retry on next call
        logger.error('[CCA] Schema auto-migration failed', err);
      });
  }
  return schemaEnsured;
}

/**
 * Create a pending purchase and return its Mercado Pago external_reference.
 */
export async function createPurchase(email: string): Promise<CcaPurchase> {
  await ensureSchema();
  const externalReference = `${CCA_EXTERNAL_REF_PREFIX}${crypto.randomUUID()}`;

  const { data, error } = await supabaseAdmin
    .from('cca_purchases')
    .insert({
      email,
      external_reference: externalReference,
      status: 'pending',
      amount_usd: CCA_PRICE_USD,
      currency: 'USD',
    })
    .select()
    .single();

  if (error || !data) {
    logger.error('[CCA] Failed to create purchase', { email, error: error?.message });
    throw new Error(`Failed to create purchase: ${error?.message || 'unknown'}`);
  }

  logger.info('[CCA] Purchase created', { purchaseId: data.id, externalReference });
  return data as CcaPurchase;
}

export async function getPurchaseByExternalReference(
  externalReference: string
): Promise<CcaPurchase | null> {
  await ensureSchema();
  const { data, error } = await supabaseAdmin
    .from('cca_purchases')
    .select('*')
    .eq('external_reference', externalReference)
    .maybeSingle();

  if (error) {
    logger.error('[CCA] Purchase lookup failed', { externalReference, error: error.message });
    throw new Error(`Purchase lookup failed: ${error.message}`);
  }
  return (data as CcaPurchase) ?? null;
}

export async function getPurchaseByPaymentId(paymentId: string): Promise<CcaPurchase | null> {
  await ensureSchema();
  const { data, error } = await supabaseAdmin
    .from('cca_purchases')
    .select('*')
    .eq('mp_payment_id', paymentId)
    .maybeSingle();

  if (error) {
    logger.error('[CCA] Purchase lookup by payment failed', { paymentId, error: error.message });
    throw new Error(`Purchase lookup failed: ${error.message}`);
  }
  return (data as CcaPurchase) ?? null;
}

/**
 * Fulfill a purchase: issue (or return existing) license key.
 * Idempotent — safe to call multiple times for the same payment.
 * Returns the plaintext key ONLY on first issuance; on replay returns null key
 * but still reports success (the key was already delivered/emailed).
 */
export async function fulfillPurchase(params: {
  externalReference: string;
  paymentId: string;
  payerEmail?: string;
  amount?: number;
  currency?: string;
}): Promise<{ purchase: CcaPurchase; licenseKey: string | null; alreadyIssued: boolean }> {
  const { externalReference, paymentId } = params;

  const purchase = await getPurchaseByExternalReference(externalReference);
  if (!purchase) {
    throw new Error(`CCA purchase not found for reference: ${externalReference}`);
  }

  // Already fulfilled? Return existing state without re-issuing.
  const { data: existingLicense } = await supabaseAdmin
    .from('cca_licenses')
    .select('*')
    .eq('purchase_id', purchase.id)
    .eq('status', 'active')
    .maybeSingle();

  if (existingLicense) {
    await supabaseAdmin
      .from('cca_purchases')
      .update({ status: 'approved', mp_payment_id: paymentId, updated_at: new Date().toISOString() })
      .eq('id', purchase.id);
    return { purchase, licenseKey: null, alreadyIssued: true };
  }

  // Generate key, store only its hash
  const licenseKey = generateLicenseKey();
  const keyHash = hashLicenseKey(licenseKey);
  const keyPrefix = licenseKey.slice(0, 8);
  const email = purchase.email || params.payerEmail || '';

  const { data: license, error: licenseError } = await supabaseAdmin
    .from('cca_licenses')
    .insert({
      purchase_id: purchase.id,
      key_hash: keyHash,
      key_prefix: keyPrefix,
      email,
    })
    .select()
    .single();

  if (licenseError || !license) {
    // Unique violation on (purchase_id) partial index → concurrent fulfillment; re-read
    if (licenseError?.code === '23505') {
      const { data: raced } = await supabaseAdmin
        .from('cca_licenses')
        .select('*')
        .eq('purchase_id', purchase.id)
        .eq('status', 'active')
        .maybeSingle();
      if (raced) {
        await supabaseAdmin
          .from('cca_purchases')
          .update({
            status: 'approved',
            mp_payment_id: paymentId,
            updated_at: new Date().toISOString(),
          })
          .eq('id', purchase.id);
        return { purchase, licenseKey: null, alreadyIssued: true };
      }
    }
    logger.error('[CCA] License insert failed', { purchaseId: purchase.id, error: licenseError?.message });
    throw new Error(`License issuance failed: ${licenseError?.message || 'unknown'}`);
  }

  await supabaseAdmin
    .from('cca_purchases')
    .update({
      status: 'approved',
      mp_payment_id: paymentId,
      updated_at: new Date().toISOString(),
    })
    .eq('id', purchase.id);

  logger.info('[CCA] License issued', {
    purchaseId: purchase.id,
    licenseId: license.id,
    keyPrefix,
    paymentId,
  });

  // Best-effort email delivery — never block fulfillment on email failure
  if (email) {
    sendLicenseEmail(email, licenseKey).catch((err) =>
      logger.warn('[CCA] License email failed', { email, error: String(err) })
    );
  }

  return { purchase, licenseKey, alreadyIssued: false };
}

async function sendLicenseEmail(email: string, licenseKey: string): Promise<void> {
  const html = `
    <h2>Welcome to Code Clone Army!</h2>
    <p>Your lifetime license is ready. Activate it with:</p>
    <pre style="background:#f4f4f4;padding:12px;border-radius:6px;font-size:16px;">${licenseKey}</pre>
    <p>Then run: <code>cca license --key ${licenseKey}</code></p>
    <p>Price: $${CCA_PRICE_USD} USD — one-time payment, lifetime access.</p>
  `;
  await sendEmail({
    to: email,
    subject: 'Your Code Clone Army License Key',
    htmlContent: html,
    textContent: `Your Code Clone Army license key: ${licenseKey}\nActivate with: cca license --key ${licenseKey}`,
  });
}

/**
 * Validate a license key. Returns license info if active.
 */
export async function validateLicense(key: string): Promise<LicenseValidationResult> {
  const normalized = normalizeLicenseKey(key);
  if (normalized.length !== KEY_LENGTH) {
    return { valid: false, error: 'Invalid key format' };
  }
  await ensureSchema();

  const keyHash = hashLicenseKey(normalized);
  const { data, error } = await supabaseAdmin
    .from('cca_licenses')
    .select('email, status, activated_at')
    .eq('key_hash', keyHash)
    .maybeSingle();

  if (error) {
    logger.error('[CCA] License validation query failed', { error: error.message });
    return { valid: false, error: 'Validation unavailable' };
  }

  if (!data) {
    return { valid: false, error: 'License key not found' };
  }

  if (data.status !== 'active') {
    return { valid: false, revoked: true, email: data.email, error: 'License revoked' };
  }

  return {
    valid: true,
    email: data.email,
    activatedAt: data.activated_at,
  };
}

/**
 * Revoke the license associated with a refunded/cancelled payment.
 */
export async function revokeLicenseForPayment(
  paymentId: string,
  reason: string
): Promise<boolean> {
  await ensureSchema();
  const purchase = await getPurchaseByPaymentId(paymentId);
  if (!purchase) return false;

  const { error } = await supabaseAdmin
    .from('cca_licenses')
    .update({
      status: 'revoked',
      revoked_at: new Date().toISOString(),
      revoke_reason: reason,
    })
    .eq('purchase_id', purchase.id)
    .eq('status', 'active');

  if (error) {
    logger.error('[CCA] License revoke failed', { paymentId, error: error.message });
    return false;
  }

  await supabaseAdmin
    .from('cca_purchases')
    .update({ status: 'refunded', updated_at: new Date().toISOString() })
    .eq('id', purchase.id);

  logger.info('[CCA] License revoked', { paymentId, purchaseId: purchase.id, reason });
  return true;
}

/**
 * Update purchase status for non-approved payment events.
 * Called by the Mercado Pago webhook pipeline for "cca-*" references.
 */
export async function handleCcaPaymentStatus(
  externalReference: string,
  mpStatus: string,
  paymentId: string
): Promise<void> {
  if (!externalReference.startsWith(CCA_EXTERNAL_REF_PREFIX)) return;

  const statusMap: Record<string, CcaPurchase['status']> = {
    approved: 'approved',
    rejected: 'rejected',
    refunded: 'refunded',
    cancelled: 'cancelled',
    pending: 'pending',
    in_process: 'pending',
    authorized: 'pending',
  };

  const mapped = statusMap[mpStatus];
  if (!mapped || mapped === 'approved') return; // approved is handled by fulfillPurchase
  await updatePurchaseStatus(externalReference, mapped, paymentId);
}

/**
 * Update purchase status for non-approved payment events.
 */
export async function updatePurchaseStatus(
  externalReference: string,
  status: CcaPurchase['status'],
  paymentId?: string
): Promise<void> {
  await ensureSchema();
  const { error } = await supabaseAdmin
    .from('cca_purchases')
    .update({
      status,
      ...(paymentId ? { mp_payment_id: paymentId } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('external_reference', externalReference);

  if (error) {
    logger.warn('[CCA] Purchase status update failed', { externalReference, status, error: error.message });
  }
}
