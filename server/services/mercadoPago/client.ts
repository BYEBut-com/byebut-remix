/**
 * Mercado Pago Client Module
 *
 * Handles OAuth, token management, and SDK configuration.
 * This is a low-risk module focused on authentication and configuration.
 */

import { MercadoPagoConfig } from 'mercadopago';
import { supabaseAdmin } from '../supabaseClient.js';

// ─── Config ─────────────────────────────────────────────────────────────────

// Access Token (SaaS Client Credentials Flow)
// CRITICAL: This token expires every 6 hours and must be renewed automatically
let mpAccessToken = process.env.MERCADOPAGO_ACCESS_TOKEN || '';
let tokenExpirationTime: Date | null = null;
const TOKEN_REFRESH_THRESHOLD_HOURS = 5; // Refresh 1 hour before expiration

const mpPublicKey = process.env.MERCADOPAGO_PUBLIC_KEY || '';

// PRODUCTION MODE CONTROL
// MERCADOPAGO_ACCESS_TOKEN required for production.
// Simulation mode is only allowed in local/test environments.
const isProduction = process.env.NODE_ENV === 'production';
const FORCE_SIMULATION = process.env.FORCE_SIMULATION_MODE === 'true';
const PAYMENT_SIMULATION_MODE = FORCE_SIMULATION;

if (isProduction && FORCE_SIMULATION) {
  throw new Error('MercadoPago: FORCE_SIMULATION_MODE must be disabled in production');
}

// Check if we need to use dynamic token from database
const USE_DYNAMIC_TOKEN = process.env.USE_DYNAMIC_MERCADOPAGO_TOKEN === 'true';

// Validate Mercado Pago configuration
if (!mpAccessToken && !FORCE_SIMULATION) {
  const errorMsg =
    '[MercadoPago] ❌ CRITICAL: MERCADOPAGO_ACCESS_TOKEN is not configured. ' +
    'Real payments cannot proceed without proper configuration. ' +
    'This is a required environment variable for production deployments.';
  console.error(errorMsg);
  if (isProduction) {
    throw new Error('MercadoPago: Missing MERCADOPAGO_ACCESS_TOKEN in production');
  }
}

// Advertir claramente el modo activo al inicio
if (FORCE_SIMULATION) {
  console.warn(
    '[MercadoPago] ⚠️  SIMULATION MODE ACTIVE — payments will be simulated (testing only).'
  );
} else if (mpAccessToken) {
  console.info('[MercadoPago] ✅ PRODUCTION MODE — real payments are enabled.');
}

const client = new MercadoPagoConfig({
  accessToken: mpAccessToken || 'SIMULATION_TOKEN_PLACEHOLDER',
  options: {
    timeout: 15000,
    // Idempotency key único por proceso para evitar colisiones entre reinicios
    idempotencyKey: `byebut-${process.pid}-${Date.now()}`,
  },
});

// ─── OAuth / Client Credentials Functions ────────────────────────────────────

/**
 * Get client credentials token from Mercado Pago
 * This token is used to access ByeBut's own resources (SaaS model)
 * Token expires in 6 hours
 */
export async function getClientCredentialsToken(): Promise<{
  accessToken: string;
  expiresIn: number;
  scope: string;
}> {
  const appId = process.env.MERCADOPAGO_APP_ID;
  const appSecret = process.env.MERCADOPAGO_APP_SECRET;

  if (!appId || !appSecret) {
    throw new Error(
      'MERCADOPAGO_APP_ID and MERCADOPAGO_APP_SECRET are required for client credentials flow'
    );
  }

  try {
    const response = await fetch('https://api.mercadopago.com/oauth/token', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        client_id: appId,
        client_secret: appSecret,
        grant_type: 'client_credentials',
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Failed to get client credentials token: ${error}`);
    }

    const data: any = await response.json();

    console.log('[OAuth] Client credentials token obtained successfully');

    return {
      accessToken: data.access_token,
      expiresIn: data.expires_in, // Typically 6 hours (21600 seconds)
      scope: data.scope,
    };
  } catch (error) {
    console.error('[OAuth] Error getting client credentials token:', error);
    throw error;
  }
}

/**
 * Ensure we have a valid access token
 * Checks if token is about to expire and refreshes if necessary
 */
export async function ensureValidAccessToken(): Promise<string> {
  // If simulation mode, return dummy token
  if (FORCE_SIMULATION) {
    return 'SIMULATION_TOKEN';
  }

  // If using environment variable (legacy mode), check if it exists
  if (!USE_DYNAMIC_TOKEN && mpAccessToken) {
    return mpAccessToken;
  }

  // Check if we need to refresh the token
  const now = new Date();
  const needsRefresh = !tokenExpirationTime || now >= tokenExpirationTime;

  if (needsRefresh) {
    console.log('[OAuth] Access token expired or missing, refreshing...');
    await refreshAccessToken();
  }

  return mpAccessToken;
}

/**
 * Refresh the access token automatically
 * This should be called before the token expires (every 5 hours)
 */
export async function refreshAccessToken(): Promise<void> {
  try {
    const tokenData = await getClientCredentialsToken();

    // Update the in-memory token
    mpAccessToken = tokenData.accessToken;

    // Set expiration time (5 hours from now to be safe)
    tokenExpirationTime = new Date(Date.now() + TOKEN_REFRESH_THRESHOLD_HOURS * 60 * 60 * 1000);

    // Store in database for persistence across restarts
    await storeAccessTokenInDatabase(tokenData);

    console.log('[OAuth] Access token refreshed successfully, expires at:', tokenExpirationTime);
  } catch (error) {
    console.error('[OAuth] Error refreshing access token:', error);
    throw error;
  }
}

/**
 * Store access token in database for persistence
 */
async function storeAccessTokenInDatabase(tokenData: {
  accessToken: string;
  expiresIn: number;
  scope: string;
}): Promise<void> {
  try {
    const expiresAt = new Date(Date.now() + tokenData.expiresIn * 1000);

    await supabaseAdmin.from('client_credentials_token').upsert(
      {
        id: 'current', // Single row for the current token
        access_token: tokenData.accessToken,
        expires_in: tokenData.expiresIn,
        scope: tokenData.scope,
        expires_at: expiresAt.toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: 'id',
      }
    );

    console.log('[OAuth] Access token stored in database');
  } catch (error) {
    console.error('[OAuth] Error storing access token in database:', error);
    // Don't throw here, continue with in-memory token
  }
}

/**
 * Load access token from database on startup
 */
export async function loadAccessTokenFromDatabase(): Promise<void> {
  try {
    const { data: tokenRecord, error } = await supabaseAdmin
      .from('client_credentials_token')
      .select('*')
      .eq('id', 'current')
      .single();

    if (error || !tokenRecord) {
      console.log('[OAuth] No token found in database, will refresh on first use');
      return;
    }

    const expiresAt = new Date(tokenRecord.expires_at);
    const now = new Date();

    // Check if token is still valid (with 1 hour buffer)
    if (expiresAt > new Date(now.getTime() + 60 * 60 * 1000)) {
      mpAccessToken = tokenRecord.access_token;
      tokenExpirationTime = new Date(
        now.getTime() + TOKEN_REFRESH_THRESHOLD_HOURS * 60 * 60 * 1000
      );
      console.log('[OAuth] Access token loaded from database, valid until:', expiresAt);
    } else {
      console.log('[OAuth] Token in database is expired, will refresh on first use');
    }
  } catch (error) {
    console.error('[OAuth] Error loading access token from database:', error);
  }
}

/**
 * Get current access token status
 */
export async function getAccessTokenStatus(): Promise<{
  valid: boolean;
  expiresAt: Date | null;
  usingDynamic: boolean;
}> {
  const now = new Date();
  const valid = tokenExpirationTime ? now < tokenExpirationTime : false;

  return {
    valid,
    expiresAt: tokenExpirationTime,
    usingDynamic: USE_DYNAMIC_TOKEN || mpAccessToken !== process.env.MERCADOPAGO_ACCESS_TOKEN,
  };
}

// ─── Mode & Configuration Functions ────────────────────────────────────────

export function isProductionMode(): boolean {
  return !!mpAccessToken && !FORCE_SIMULATION;
}

export function isSimulationMode(): boolean {
  return FORCE_SIMULATION;
}

export function getPublicKey(): string {
  return mpPublicKey;
}

export function isConfigured(): boolean {
  return !!mpAccessToken && !PAYMENT_SIMULATION_MODE;
}

// ─── SDK Client Export ─────────────────────────────────────────────────────

export { client };

// Export configuration variables for internal use
export { FORCE_SIMULATION, PAYMENT_SIMULATION_MODE };
