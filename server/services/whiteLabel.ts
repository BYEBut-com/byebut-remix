/**
 * ByeBut Backend - White-Label / ISP / Telco Service
 *
 * Manages brand configuration for reseller partners (ISPs, telcos, educational institutions).
 * Each tenant gets isolated branding, feature toggles, and custom domain support.
 *
 * Storage: Supabase `white_label_configs` table with row-level security by org_id.
 */

import { supabaseAdmin } from './supabaseClient.js';

// ─── Types ──────────────────────────────────────────────────────────────────

export interface WhiteLabelFeatures {
  carbonCredits: boolean;
  swarmAI: boolean;
  parentalControls: boolean;
  enterpriseSso: boolean;
  publicApi: boolean;
  customReports: boolean;
  deviceEnforcement: boolean;
}

export interface WhiteLabelConfig {
  tenantId: string;
  organizationId: string;
  brandName: string;
  logoUrl?: string;
  faviconUrl?: string;
  primaryColor: string;
  accentColor: string;
  supportEmail: string;
  supportPhone?: string;
  domain?: string; // e.g. control.isp.com
  privacyPolicyUrl?: string;
  termsUrl?: string;
  features: WhiteLabelFeatures;
  customCss?: string; // injected into the app's <head>
  planTier: 'reseller' | 'enterprise' | 'gov';
  maxSeats: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateWhiteLabelConfigInput {
  organizationId: string;
  brandName: string;
  logoUrl?: string;
  faviconUrl?: string;
  primaryColor?: string;
  accentColor?: string;
  supportEmail: string;
  supportPhone?: string;
  domain?: string;
  privacyPolicyUrl?: string;
  termsUrl?: string;
  features?: Partial<WhiteLabelFeatures>;
  customCss?: string;
  planTier?: WhiteLabelConfig['planTier'];
  maxSeats?: number;
}

// ─── Default values ──────────────────────────────────────────────────────────

const DEFAULT_FEATURES: WhiteLabelFeatures = {
  carbonCredits: true,
  swarmAI: true,
  parentalControls: true,
  enterpriseSso: false,
  publicApi: false,
  customReports: true,
  deviceEnforcement: true,
};

// ─── CRUD ────────────────────────────────────────────────────────────────────

/**
 * Create a new white-label config for a tenant (ISP, telco, school)
 */
export async function createWhiteLabelConfig(
  input: CreateWhiteLabelConfigInput
): Promise<WhiteLabelConfig> {
  const now = new Date().toISOString();

  const record = {
    organization_id: input.organizationId,
    brand_name: input.brandName,
    logo_url: input.logoUrl || null,
    favicon_url: input.faviconUrl || null,
    primary_color: input.primaryColor || '#0EA5E9',
    accent_color: input.accentColor || '#F59E0B',
    support_email: input.supportEmail,
    support_phone: input.supportPhone || null,
    domain: input.domain || null,
    privacy_policy_url: input.privacyPolicyUrl || null,
    terms_url: input.termsUrl || null,
    features: { ...DEFAULT_FEATURES, ...(input.features || {}) },
    custom_css: input.customCss || null,
    plan_tier: input.planTier || 'reseller',
    max_seats: input.maxSeats || 500,
    is_active: true,
    created_at: now,
    updated_at: now,
  };

  const { data, error } = await supabaseAdmin
    .from('white_label_configs')
    .insert(record)
    .select()
    .single();

  if (error) {
    console.error('[WhiteLabel] Create error:', error);
    throw new Error(`Failed to create white-label config: ${error.message}`);
  }

  return mapRowToConfig(data);
}

/**
 * Get white-label config by tenant (org) ID
 */
export async function getWhiteLabelConfig(
  organizationId: string
): Promise<WhiteLabelConfig | null> {
  const { data, error } = await supabaseAdmin
    .from('white_label_configs')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('is_active', true)
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null; // not found
    throw new Error(`Failed to fetch white-label config: ${error.message}`);
  }

  return data ? mapRowToConfig(data) : null;
}

/**
 * Get config by custom domain (used for domain-based routing)
 */
export async function getWhiteLabelConfigByDomain(
  domain: string
): Promise<WhiteLabelConfig | null> {
  const { data, error } = await supabaseAdmin
    .from('white_label_configs')
    .select('*')
    .eq('domain', domain)
    .eq('is_active', true)
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    throw new Error(`Failed to fetch config by domain: ${error.message}`);
  }

  return data ? mapRowToConfig(data) : null;
}

/**
 * Update an existing white-label config
 */
export async function updateWhiteLabelConfig(
  organizationId: string,
  updates: Partial<CreateWhiteLabelConfigInput>
): Promise<WhiteLabelConfig> {
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };

  if (updates.brandName !== undefined) patch.brand_name = updates.brandName;
  if (updates.logoUrl !== undefined) patch.logo_url = updates.logoUrl;
  if (updates.faviconUrl !== undefined) patch.favicon_url = updates.faviconUrl;
  if (updates.primaryColor !== undefined) patch.primary_color = updates.primaryColor;
  if (updates.accentColor !== undefined) patch.accent_color = updates.accentColor;
  if (updates.supportEmail !== undefined) patch.support_email = updates.supportEmail;
  if (updates.supportPhone !== undefined) patch.support_phone = updates.supportPhone;
  if (updates.domain !== undefined) patch.domain = updates.domain;
  if (updates.privacyPolicyUrl !== undefined) patch.privacy_policy_url = updates.privacyPolicyUrl;
  if (updates.termsUrl !== undefined) patch.terms_url = updates.termsUrl;
  if (updates.customCss !== undefined) patch.custom_css = updates.customCss;
  if (updates.planTier !== undefined) patch.plan_tier = updates.planTier;
  if (updates.maxSeats !== undefined) patch.max_seats = updates.maxSeats;
  if (updates.features !== undefined) {
    // Merge features rather than replace
    const { data: existing } = await supabaseAdmin
      .from('white_label_configs')
      .select('features')
      .eq('organization_id', organizationId)
      .single();
    patch.features = { ...(existing?.features || DEFAULT_FEATURES), ...updates.features };
  }

  const { data, error } = await supabaseAdmin
    .from('white_label_configs')
    .update(patch)
    .eq('organization_id', organizationId)
    .select()
    .single();

  if (error) throw new Error(`Failed to update config: ${error.message}`);
  return mapRowToConfig(data);
}

/**
 * Deactivate a white-label config
 */
export async function deactivateWhiteLabelConfig(organizationId: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from('white_label_configs')
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq('organization_id', organizationId);

  if (error) throw new Error(`Failed to deactivate config: ${error.message}`);
}

// ─── Mapper ──────────────────────────────────────────────────────────────────

function mapRowToConfig(row: any): WhiteLabelConfig {
  return {
    tenantId: row.id,
    organizationId: row.organization_id,
    brandName: row.brand_name,
    logoUrl: row.logo_url || undefined,
    faviconUrl: row.favicon_url || undefined,
    primaryColor: row.primary_color,
    accentColor: row.accent_color,
    supportEmail: row.support_email,
    supportPhone: row.support_phone || undefined,
    domain: row.domain || undefined,
    privacyPolicyUrl: row.privacy_policy_url || undefined,
    termsUrl: row.terms_url || undefined,
    features: row.features || DEFAULT_FEATURES,
    customCss: row.custom_css || undefined,
    planTier: row.plan_tier,
    maxSeats: row.max_seats,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export default {
  createWhiteLabelConfig,
  getWhiteLabelConfig,
  getWhiteLabelConfigByDomain,
  updateWhiteLabelConfig,
  deactivateWhiteLabelConfig,
};
