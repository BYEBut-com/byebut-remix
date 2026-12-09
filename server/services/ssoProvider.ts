/**
 * ByeBut Backend - SSO Provider Service
 *
 * Integración con SSO providers usando Supabase Auth OAuth.
 * Soporta: Google, GitHub, Azure AD, Okta, Keycloak, etc.
 *
 * Supabase Auth maneja nativamente el flujo OAuth. Este servicio
 * proporciona helpers para configuración y gestión de providers.
 */

import { supabaseAdmin } from './supabaseClient.js';

// ─── Types ──────────────────────────────────────────────────────────────────

export type SSOProvider =
  'google' | 'github' | 'azure' | 'okta' | 'keycloak' | 'gitlab' | 'bitbucket';

export interface SSOProviderConfig {
  provider: SSOProvider;
  clientId: string;
  clientSecret: string;
  enabled: boolean;
  scopes?: string[];
}

export interface SSOProviderStatus {
  provider: SSOProvider;
  enabled: boolean;
  configured: boolean;
  description: string;
}

// ─── Supported Providers ─────────────────────────────────────────────────────

const PROVIDER_DESCRIPTIONS: Record<SSOProvider, string> = {
  google: 'Google OAuth 2.0 - Sign in with Google',
  github: 'GitHub OAuth 2.0 - Sign in with GitHub',
  azure: 'Azure AD / Microsoft Entra ID - Enterprise SSO',
  okta: 'Okta SAML/OIDC - Enterprise SSO',
  keycloak: 'Keycloak SAML/OIDC - Self-hosted SSO',
  gitlab: 'GitLab OAuth 2.0 - Sign in with GitLab',
  bitbucket: 'Bitbucket OAuth 2.0 - Sign in with Bitbucket',
};

// ─── Provider Status Check ───────────────────────────────────────────────────

/**
 * Check if an SSO provider is configured in Supabase
 */
export async function getProviderStatus(provider: SSOProvider): Promise<SSOProviderStatus> {
  try {
    // Check if provider is enabled in Supabase
    // Note: This is a simplified check. In production, you would query Supabase's auth configuration
    const isConfigured = process.env[`SUPABASE_${provider.toUpperCase()}_CLIENT_ID`] !== undefined;

    return {
      provider,
      enabled: isConfigured,
      configured: isConfigured,
      description: PROVIDER_DESCRIPTIONS[provider],
    };
  } catch (error) {
    console.error(`[SSO] Error checking provider ${provider}:`, error);
    return {
      provider,
      enabled: false,
      configured: false,
      description: PROVIDER_DESCRIPTIONS[provider],
    };
  }
}

/**
 * Get status of all supported SSO providers
 */
export async function getAllProviderStatuses(): Promise<SSOProviderStatus[]> {
  const providers: SSOProvider[] = [
    'google',
    'github',
    'azure',
    'okta',
    'keycloak',
    'gitlab',
    'bitbucket',
  ];

  const statuses = await Promise.all(providers.map((provider) => getProviderStatus(provider)));

  return statuses;
}

// ─── OAuth URL Generation ─────────────────────────────────────────────────────

/**
 * Generate OAuth URL for a provider
 * This is handled by Supabase Auth, but we provide a helper for custom flows
 */
export function generateOAuthUrl(
  provider: SSOProvider,
  redirectTo: string,
  options?: {
    scopes?: string[];
    state?: string;
  }
): string {
  const supabaseUrl = process.env.SUPABASE_URL || '';
  const redirectUrl = encodeURIComponent(redirectTo);

  // Supabase Auth OAuth URL format
  const oauthUrl = `${supabaseUrl}/auth/v1/authorize?provider=${provider}&redirect_to=${redirectUrl}`;

  if (options?.scopes) {
    return `${oauthUrl}&scopes=${options.scopes.join(',')}`;
  }

  if (options?.state) {
    return `${oauthUrl}&state=${options.state}`;
  }

  return oauthUrl;
}

// ─── User Linking ────────────────────────────────────────────────────────────

/**
 * Link an SSO provider to an existing user account
 */
export async function linkProviderToUser(
  userId: string,
  provider: SSOProvider,
  providerUserId: string,
  providerEmail: string
): Promise<{ success: boolean; error?: string }> {
  try {
    // Store the provider linkage in user metadata.
    // OJO: updateUserById REEMPLAZA user_metadata entero — mergear con el
    // actual o se borran user_type/onboarding_completed/linked_providers previos.
    const { data: existing, error: getError } = await supabaseAdmin.auth.admin.getUserById(userId);
    if (getError || !existing?.user) {
      return { success: false, error: 'User not found' };
    }
    const existingMetadata = (existing.user.user_metadata ?? {}) as Record<string, unknown>;
    const existingProviders =
      (existingMetadata.linked_providers as Record<string, unknown> | undefined) ?? {};

    const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      user_metadata: {
        ...existingMetadata,
        linked_providers: {
          ...existingProviders,
          [provider]: {
            provider_user_id: providerUserId,
            provider_email: providerEmail,
            linked_at: new Date().toISOString(),
          },
        },
      },
    });

    if (error) {
      console.error('[SSO] Error linking provider:', error);
      return { success: false, error: error.message };
    }

    return { success: true };
  } catch (error) {
    console.error('[SSO] Error linking provider:', error);
    return { success: false, error: 'Failed to link provider' };
  }
}

// ─── Provider Configuration Helper ──────────────────────────────────────────

/**
 * Get environment variable names for a provider
 */
export function getProviderEnvVars(provider: SSOProvider): string[] {
  const envVars: Record<SSOProvider, string[]> = {
    google: ['SUPABASE_GOOGLE_CLIENT_ID', 'SUPABASE_GOOGLE_CLIENT_SECRET'],
    github: ['SUPABASE_GITHUB_CLIENT_ID', 'SUPABASE_GITHUB_CLIENT_SECRET'],
    azure: ['SUPABASE_AZURE_CLIENT_ID', 'SUPABASE_AZURE_CLIENT_SECRET'],
    okta: ['SUPABASE_OKTA_CLIENT_ID', 'SUPABASE_OKTA_CLIENT_SECRET', 'SUPABASE_OKTA_DOMAIN'],
    keycloak: [
      'SUPABASE_KEYCLOAK_CLIENT_ID',
      'SUPABASE_KEYCLOAK_CLIENT_SECRET',
      'SUPABASE_KEYCLOAK_URL',
    ],
    gitlab: ['SUPABASE_GITLAB_CLIENT_ID', 'SUPABASE_GITLAB_CLIENT_SECRET'],
    bitbucket: ['SUPABASE_BITBUCKET_CLIENT_ID', 'SUPABASE_BITBUCKET_CLIENT_SECRET'],
  };

  return envVars[provider] || [];
}

/**
 * Check if provider environment variables are configured
 */
export function isProviderConfigured(provider: SSOProvider): boolean {
  const envVars = getProviderEnvVars(provider);
  return envVars.every((varName) => process.env[varName] !== undefined);
}

// ─── Enterprise SSO Configuration ─────────────────────────────────────────────

/**
 * Configure enterprise SSO (SAML/OIDC) for organizations
 * This is a placeholder for future implementation
 */
export async function configureEnterpriseSSO(
  organizationId: string,
  provider: 'azure' | 'okta' | 'keycloak',
  config: {
    clientId: string;
    clientSecret: string;
    domain?: string;
    issuerUrl?: string;
  }
): Promise<{ success: boolean; error?: string }> {
  try {
    // Store enterprise SSO configuration in organization metadata
    const { error } = await supabaseAdmin
      .from('organizations')
      .update({
        sso_config: {
          provider,
          client_id: config.clientId,
          domain: config.domain,
          issuer_url: config.issuerUrl,
          configured_at: new Date().toISOString(),
        },
      })
      .eq('id', organizationId);

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true };
  } catch (error) {
    console.error('[SSO] Error configuring enterprise SSO:', error);
    return { success: false, error: 'Failed to configure enterprise SSO' };
  }
}

export default {
  getProviderStatus,
  getAllProviderStatuses,
  generateOAuthUrl,
  linkProviderToUser,
  getProviderEnvVars,
  isProviderConfigured,
  configureEnterpriseSSO,
};
