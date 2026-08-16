/**
 * ByeBut Backend - Enterprise SSO Service
 *
 * Integración SAML/OAuth enterprise para organizaciones.
 * Soporta: Azure AD, Okta, Keycloak, Google Workspace, etc.
 *
 * Usa passport-saml para SAML y Supabase Auth para OAuth.
 */

import { supabaseAdmin } from './supabaseClient.js';
import { auditLog, extractIp } from './auditLogger.js';
import type { AuditLogEntry } from './auditLogger.js';

// ─── Types ──────────────────────────────────────────────────────────────────

export type SSOProvider = 'azure' | 'okta' | 'keycloak' | 'google' | 'github' | 'gitlab';

export interface SSOConfig {
  provider: SSOProvider;
  organizationId: string;
  enabled: boolean;
  config: {
    // SAML config
    entryPoint?: string; // SAML entry point URL
    issuer?: string; // Issuer/Entity ID
    cert?: string; // SAML certificate
    callbackUrl?: string; // Callback URL for SAML
    
    // OAuth config
    clientId?: string;
    clientSecret?: string;
    domain?: string; // For Okta/Azure
    tenantId?: string; // For Azure AD
    issuerUrl?: string; // OIDC issuer URL
  };
}

export interface SSOProviderMetadata {
  provider: SSOProvider;
  name: string;
  description: string;
  type: 'saml' | 'oauth';
  documentationUrl: string;
  requiredFields: string[];
}

// ─── Provider Metadata ─────────────────────────────────────────────────────

const PROVIDER_METADATA: Record<SSOProvider, SSOProviderMetadata> = {
  azure: {
    provider: 'azure',
    name: 'Microsoft Entra ID (Azure AD)',
    description: 'Enterprise SSO using Microsoft Entra ID',
    type: 'saml',
    documentationUrl: 'https://learn.microsoft.com/azure/active-directory/',
    requiredFields: ['entryPoint', 'issuer', 'cert', 'clientId', 'clientSecret', 'tenantId'],
  },
  okta: {
    provider: 'okta',
    name: 'Okta SAML/OIDC',
    description: 'Enterprise SSO using Okta',
    type: 'saml',
    documentationUrl: 'https://developer.okta.com/docs/',
    requiredFields: ['entryPoint', 'issuer', 'cert', 'clientId', 'clientSecret', 'domain'],
  },
  keycloak: {
    provider: 'keycloak',
    name: 'Keycloak SAML/OIDC',
    description: 'Self-hosted SSO using Keycloak',
    type: 'saml',
    documentationUrl: 'https://www.keycloak.org/documentation',
    requiredFields: ['entryPoint', 'issuer', 'cert', 'clientId', 'clientSecret', 'issuerUrl'],
  },
  google: {
    provider: 'google',
    name: 'Google Workspace',
    description: 'Enterprise SSO using Google Workspace',
    type: 'oauth',
    documentationUrl: 'https://developers.google.com/identity',
    requiredFields: ['clientId', 'clientSecret'],
  },
  github: {
    provider: 'github',
    name: 'GitHub Enterprise',
    description: 'Enterprise SSO using GitHub',
    type: 'oauth',
    documentationUrl: 'https://docs.github.com/en/developers/apps',
    requiredFields: ['clientId', 'clientSecret'],
  },
  gitlab: {
    provider: 'gitlab',
    name: 'GitLab Enterprise',
    description: 'Enterprise SSO using GitLab',
    type: 'oauth',
    documentationUrl: 'https://docs.gitlab.com/ee/integration/',
    requiredFields: ['clientId', 'clientSecret'],
  },
};

// ─── SSO Configuration Management ───────────────────────────────────────────

/**
 * Configure SSO for an organization
 */
export async function configureSSO(
  organizationId: string,
  config: SSOConfig,
  auditContext?: { ipAddress?: string; userAgent?: string; userId?: string }
): Promise<{ success: boolean; error?: string }> {
  try {
    // Validate required fields
    const metadata = PROVIDER_METADATA[config.provider];
    const missingFields = metadata.requiredFields.filter(field => 
      !config.config[field as keyof typeof config.config]
    );

    if (missingFields.length > 0) {
      return { 
        success: false, 
        error: `Missing required fields: ${missingFields.join(', ')}` 
      };
    }

    // Store SSO configuration in organization metadata
    const { error } = await supabaseAdmin
      .from('organizations')
      .update({
        sso_config: {
          provider: config.provider,
          enabled: config.enabled,
          config: config.config,
          configured_at: new Date().toISOString(),
          configured_by: auditContext?.userId,
        },
      })
      .eq('id', organizationId);

    if (error) {
      console.error('[EnterpriseSSO] Error configuring SSO:', error);
      return { success: false, error: error.message };
    }

    // Audit log
    if (auditContext) {
      await auditLog(supabaseAdmin, {
        userId: auditContext.userId,
        eventType: 'sso_configured',
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent,
        success: true,
        additionalMetadata: {
          organizationId,
          provider: config.provider,
        },
      } satisfies AuditLogEntry);
    }

    console.log(`[EnterpriseSSO] Configured ${config.provider} SSO for organization ${organizationId}`);
    return { success: true };
  } catch (error: any) {
    console.error('[EnterpriseSSO] Error configuring SSO:', error);
    return { success: false, error: error.message || 'Failed to configure SSO' };
  }
}

/**
 * Get SSO configuration for an organization
 */
export async function getSSOConfig(organizationId: string): Promise<SSOConfig | null> {
  try {
    const { data, error } = await supabaseAdmin
      .from('organizations')
      .select('sso_config')
      .eq('id', organizationId)
      .single();

    if (error || !data || !data.sso_config) {
      return null;
    }

    return data.sso_config as SSOConfig;
  } catch (error) {
    console.error('[EnterpriseSSO] Error getting SSO config:', error);
    return null;
  }
}

/**
 * Disable SSO for an organization
 */
export async function disableSSO(
  organizationId: string,
  auditContext?: { ipAddress?: string; userAgent?: string; userId?: string }
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabaseAdmin
      .from('organizations')
      .update({
        sso_config: null,
      })
      .eq('id', organizationId);

    if (error) {
      return { success: false, error: error.message };
    }

    // Audit log
    if (auditContext) {
      await auditLog(supabaseAdmin, {
        userId: auditContext.userId,
        eventType: 'sso_disabled',
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent,
        success: true,
        additionalMetadata: {
          organizationId,
        },
      } satisfies AuditLogEntry);
    }

    console.log(`[EnterpriseSSO] Disabled SSO for organization ${organizationId}`);
    return { success: true };
  } catch (error: any) {
    console.error('[EnterpriseSSO] Error disabling SSO:', error);
    return { success: false, error: error.message || 'Failed to disable SSO' };
  }
}

// ─── SSO Authentication Flow ───────────────────────────────────────────────

/**
 * Generate SSO login URL for an organization
 */
export async function generateSSOLoginURL(
  organizationId: string,
  redirectUrl: string
): Promise<{ success: boolean; url?: string; error?: string }> {
  try {
    const ssoConfig = await getSSOConfig(organizationId);

    if (!ssoConfig || !ssoConfig.enabled) {
      return { success: false, error: 'SSO not configured for this organization' };
    }

    const metadata = PROVIDER_METADATA[ssoConfig.provider];

    if (metadata.type === 'oauth') {
      // Use Supabase Auth OAuth
      const supabaseUrl = process.env.SUPABASE_URL || '';
      const oauthUrl = `${supabaseUrl}/auth/v1/authorize?provider=${ssoConfig.provider}&redirect_to=${encodeURIComponent(redirectUrl)}&skip_http_redirect=true`;
      
      return { success: true, url: oauthUrl };
    } else {
      // SAML - Generate SAML request URL
      // This would use passport-saml to generate the SAML request
      // For now, return the entry point
      return { 
        success: true, 
        url: ssoConfig.config.entryPoint 
      };
    }
  } catch (error: any) {
    console.error('[EnterpriseSSO] Error generating SSO login URL:', error);
    return { success: false, error: error.message || 'Failed to generate SSO login URL' };
  }
}

/**
 * Handle SAML assertion (SAML response from IdP)
 */
export async function handleSAMLAssertion(
  organizationId: string,
  samlResponse: string,
  auditContext?: { ipAddress?: string; userAgent?: string }
): Promise<{ success: boolean; userId?: string; error?: string }> {
  try {
    const ssoConfig = await getSSOConfig(organizationId);

    if (!ssoConfig || !ssoConfig.enabled) {
      return { success: false, error: 'SSO not configured for this organization' };
    }

    // TODO: Implement SAML assertion validation using passport-saml
    // This would:
    // 1. Validate the SAML response
    // 2. Extract user attributes (email, name, etc.)
    // 3. Create or update user in Supabase
    // 4. Add user to organization
    // 5. Return session token

    console.log('[EnterpriseSSO] SAML assertion handling not fully implemented yet');
    return { success: false, error: 'SAML assertion handling not implemented' };
  } catch (error: any) {
    console.error('[EnterpriseSSO] Error handling SAML assertion:', error);
    return { success: false, error: error.message || 'Failed to handle SAML assertion' };
  }
}

// ─── Provider Metadata ─────────────────────────────────────────────────────

/**
 * Get metadata for all SSO providers
 */
export function getAllProviderMetadata(): SSOProviderMetadata[] {
  return Object.values(PROVIDER_METADATA);
}

/**
 * Get metadata for a specific provider
 */
export function getProviderMetadata(provider: SSOProvider): SSOProviderMetadata | null {
  return PROVIDER_METADATA[provider] || null;
}

// ─── LDAP Integration (Placeholder) ───────────────────────────────────────

/**
 * LDAP authentication for organizations
 * This is a placeholder for future implementation
 */
export async function authenticateWithLDAP(
  organizationId: string,
  username: string,
  password: string
): Promise<{ success: boolean; userId?: string; error?: string }> {
  try {
    // TODO: Implement LDAP authentication using ldapjs
    // This would:
    // 1. Get LDAP config from organization
    // 2. Connect to LDAP server
    // 3. Authenticate user
    // 4. Sync user to Supabase
    // 5. Add user to organization
    // 6. Return session token

    console.log('[EnterpriseSSO] LDAP authentication not implemented yet');
    return { success: false, error: 'LDAP authentication not implemented' };
  } catch (error: any) {
    console.error('[EnterpriseSSO] Error authenticating with LDAP:', error);
    return { success: false, error: error.message || 'Failed to authenticate with LDAP' };
  }
}

export default {
  configureSSO,
  getSSOConfig,
  disableSSO,
  generateSSOLoginURL,
  handleSAMLAssertion,
  getAllProviderMetadata,
  getProviderMetadata,
  authenticateWithLDAP,
};
