/**
 * DPA Validation Middleware - GDPR Art. 28
 *
 * Purpose:
 * - Validate that providers have signed DPAs before sensitive operations
 * - Block operations if DPA is unsigned or expired
 * - Cache DPA status in Redis for O(1) lookups
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 *
 * Requirements: P0 - GDPR Art. 28 (Data Processing Agreements)
 */

import { Request, Response, NextFunction } from 'express';
import { getCachedDPAStatus, cacheDPAStatus, invalidateDPACache } from '../utils/redis.js';
import { createClient } from '@supabase/supabase-js';

// Constants
const SUPABASE_URL_ENV = 'SUPABASE_URL';
const SUPABASE_SERVICE_KEY_ENV = 'SUPABASE_SERVICE_ROLE_KEY';
const DPA_PROVIDERS_TABLE = 'dpa_providers';

const supabaseUrl = process.env[SUPABASE_URL_ENV]!;
const supabaseServiceKey = process.env[SUPABASE_SERVICE_KEY_ENV]!;
const supabase = createClient(supabaseUrl, supabaseServiceKey);

/**
 * Middleware: Check DPA compliance for a provider
 */
export function requireDPACompliance(providerName: string) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      let dpaStatus = await getCachedDPAStatus(providerName);

      if (!dpaStatus) {
        const { data, error } = await supabase
          .from(DPA_PROVIDERS_TABLE)
          .select('name, status, dpa_expires_at')
          .eq('name', providerName)
          .single();

        if (error || !data) {
          console.error(`[DPA] ❌ Provider ${providerName} not found in registry`);
          res.status(500).json({
            success: false,
            error: `Provider ${providerName} not registered`,
          });
          return;
        }

        dpaStatus = {
          name: data.name,
          status: data.status,
          dpa_expires_at: data.dpa_expires_at,
          cached_at: new Date().toISOString(),
        };

        // Cache for 5 minutes
        await cacheDPAStatus(providerName, dpaStatus, 300);
      }

      // Check if DPA is unsigned
      if (dpaStatus.status === 'unsigned') {
        console.error(`[DPA] 🚫 Provider ${providerName} does not have a signed DPA`);
        res.status(403).json({
          success: false,
          error: `Provider ${providerName} does not have a signed Data Processing Agreement (GDPR Art. 28 violation)`,
          dpaStatus: 'unsigned',
        });
        return;
      }

      // Check if DPA is expired
      if (
        dpaStatus.status === 'expired' ||
        (dpaStatus.dpa_expires_at && new Date(dpaStatus.dpa_expires_at) < new Date())
      ) {
        console.error(`[DPA] ⚠️  Provider ${providerName} DPA has expired`);
        res.status(403).json({
          success: false,
          error: `Provider ${providerName} Data Processing Agreement has expired`,
          dpaStatus: 'expired',
          expiresAt: dpaStatus.dpa_expires_at,
        });
        return;
      }

      // Warn if DPA is pending renewal
      if (dpaStatus.status === 'pending_renewal') {
        console.warn(`[DPA] ⚠️  Provider ${providerName} DPA is pending renewal`);
        // Allow operation but log warning
      }

      console.log(`[DPA] ✅ Provider ${providerName} DPA is valid (status: ${dpaStatus.status})`);
      next();
    } catch (error: any) {
      console.error('[DPA] ❌ Validation middleware error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error',
      });
    }
  };
}

/**
 * Get DPA status for a provider (utility function)
 */
export async function getDPAStatus(providerName: string): Promise<{
  success: boolean;
  status?: string;
  expiresAt?: string | null;
  error?: string;
}> {
  try {
    // Try cache first
    let dpaStatus = await getCachedDPAStatus(providerName);

    if (!dpaStatus) {
      // Fetch from database
      const { data, error } = await supabase
        .from('dpa_providers')
        .select('name, status, dpa_expires_at, dpa_signed_at, dpa_version')
        .eq('name', providerName)
        .single();

      if (error || !data) {
        return {
          success: false,
          error: 'Provider not found',
        };
      }

      dpaStatus = {
        name: data.name,
        status: data.status,
        dpa_expires_at: data.dpa_expires_at,
        cached_at: new Date().toISOString(),
      };

      // Cache for 5 minutes
      await cacheDPAStatus(providerName, dpaStatus, 300);
    }

    return {
      success: true,
      status: dpaStatus.status,
      expiresAt: dpaStatus.dpa_expires_at,
    };
  } catch (error: any) {
    console.error('[DPA] ❌ Error getting DPA status:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Update DPA status (invalidates cache)
 */
export async function updateDPAStatus(
  providerName: string,
  status: 'signed' | 'expired' | 'unsigned' | 'pending_renewal',
  options?: {
    signedAt?: string;
    expiresAt?: string;
    version?: string;
    documentUrl?: string;
  }
): Promise<{ success: boolean; error?: string }> {
  try {
    const updates: any = {
      status,
      updated_at: new Date().toISOString(),
    };

    if (options) {
      if (options.signedAt) updates.dpa_signed_at = options.signedAt;
      if (options.expiresAt) updates.dpa_expires_at = options.expiresAt;
      if (options.version) updates.dpa_version = options.version;
      if (options.documentUrl) updates.dpa_document_url = options.documentUrl;
    }

    const { error } = await supabase
      .from('dpa_providers')
      .update(updates)
      .eq('name', providerName);

    if (error) {
      console.error(`[DPA] ❌ Failed to update DPA status for ${providerName}:`, error);
      return {
        success: false,
        error: error.message,
      };
    }

    // Invalidate cache
    await invalidateDPACache(providerName);

    console.log(`[DPA] ✅ Updated DPA status for ${providerName} to ${status}`);

    return {
      success: true,
    };
  } catch (error: any) {
    console.error('[DPA] ❌ Error updating DPA status:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * List all DPA providers
 */
export async function listDPAProviders(): Promise<{
  success: boolean;
  providers: any[];
  error?: string;
}> {
  try {
    const { data, error } = await supabase
      .from('dpa_providers')
      .select('*')
      .order('name', { ascending: true });

    if (error) {
      console.error('[DPA] ❌ Failed to list DPA providers:', error);
      return {
        success: false,
        providers: [],
        error: error.message,
      };
    }

    return {
      success: true,
      providers: data || [],
    };
  } catch (error: any) {
    console.error('[DPA] ❌ Error listing DPA providers:', error);
    return {
      success: false,
      providers: [],
      error: error.message,
    };
  }
}

/**
 * Get providers that need attention (unsigned, expired, pending_renewal)
 */
export async function getProvidersNeedingAttention(): Promise<{
  success: boolean;
  providers: any[];
  error?: string;
}> {
  try {
    const { data, error } = await supabase
      .from('dpa_providers')
      .select('*')
      .in('status', ['unsigned', 'expired', 'pending_renewal'])
      .order('dpa_expires_at', { ascending: true });

    if (error) {
      console.error('[DPA] ❌ Failed to get providers needing attention:', error);
      return {
        success: false,
        providers: [],
        error: error.message,
      };
    }

    return {
      success: true,
      providers: data || [],
    };
  } catch (error: any) {
    console.error('[DPA] ❌ Error getting providers needing attention:', error);
    return {
      success: false,
      providers: [],
      error: error.message,
    };
  }
}

export default {
  requireDPACompliance,
  getDPAStatus,
  updateDPAStatus,
  listDPAProviders,
  getProvidersNeedingAttention,
};
