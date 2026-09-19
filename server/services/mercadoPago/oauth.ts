/**
 * Mercado Pago OAuth / Authentication Module
 * 
 * Handles:
 * - Client credentials token management
 * - Token refresh and validation
 * - OAuth flow for SaaS model
 */

import crypto from 'crypto';

// Access Token (SaaS Client Credentials Flow)
// CRITICAL: This token expires every 6 hours and must be renewed automatically
let mpAccessToken = process.env.MERCADOPAGO_ACCESS_TOKEN || '';
let tokenExpirationTime: Date | null = null;
const TOKEN_REFRESH_THRESHOLD_HOURS = 5; // Refresh 1 hour before expiration

// PRODUCTION MODE CONTROL
const isProduction = process.env.NODE_ENV === 'production';
const FORCE_SIMULATION = process.env.FORCE_SIMULATION_MODE === 'true';
const PAYMENT_SIMULATION_MODE = FORCE_SIMULATION;

if (isProduction && FORCE_SIMULATION) {
  throw new Error('MercadoPago: FORCE_SIMULATION_MODE must be disabled in production');
}

// Check if we need to use dynamic token from database
const USE_DYNAMIC_TOKEN = process.env.USE_DYNAMIC_MERCADOPAGO_TOKEN === 'true';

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
    throw new Error('MERCADOPAGO_APP_ID and MERCADOPAGO_APP_SECRET are required for client credentials flow');
  }

  try {
    const response = await fetch('https://api.mercadopago.com/oauth/token', {
      method: 'POST',
      headers: {
        'accept': 'application/json',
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
  if (!USE_DYNAMIC_TOKEN) return;

  try {
    const { supabaseAdmin } = await import('../supabaseClient.js');
    
    const expiresAt = new Date(Date.now() + tokenData.expiresIn * 1000);
    
    const { error } = await supabaseAdmin
      .from('oauth_tokens')
      .upsert({
        provider: 'mercadopago',
        access_token: tokenData.accessToken,
        expires_at: expiresAt.toISOString(),
        scope: tokenData.scope,
        updated_at: new Date().toISOString(),
      }, {
        onConflict: 'provider'
      });

    if (error) {
      console.error('[OAuth] Error storing token in database:', error);
    }
  } catch (error) {
    console.error('[OAuth] Error importing supabase client:', error);
  }
}

/**
 * Load access token from database
 */
export async function loadAccessTokenFromDatabase(): Promise<void> {
  if (!USE_DYNAMIC_TOKEN) return;

  try {
    const { supabaseAdmin } = await import('../supabaseClient.js');
    
    const { data, error } = await supabaseAdmin
      .from('oauth_tokens')
      .select('access_token, expires_at')
      .eq('provider', 'mercadopago')
      .single();

    if (error) {
      console.error('[OAuth] Error loading access token from database:', error);
      return;
    }

    if (data && data.access_token) {
      const expiresAt = new Date(data.expires_at);
      const now = new Date();
      
      if (expiresAt > now) {
        mpAccessToken = data.access_token;
        tokenExpirationTime = expiresAt;
        console.log('[OAuth] Access token loaded from database, expires at:', expiresAt);
      } else {
        console.log('[OAuth] Token from database is expired, will refresh');
      }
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

export function isProductionMode(): boolean {
  return !!mpAccessToken && !FORCE_SIMULATION;
}

export function isSimulationMode(): boolean {
  return FORCE_SIMULATION;
}

export function isConfigured(): boolean {
  return !!mpAccessToken && !PAYMENT_SIMULATION_MODE;
}