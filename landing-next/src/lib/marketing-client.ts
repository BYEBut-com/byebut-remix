/**
 * ByeBut Frontend - Marketing Client
 *
 * Purpose:
 * - Supabase client methods for marketing campaign operations
 * - Campaign creation, retrieval, and publishing
 * - Queue management and metrics fetching
 *
 * Usage:
 * import { createCampaign, getCampaigns, publishCampaign } from '@/lib/marketing-client';
 *
 * const campaign = await createCampaign('families', brief, ['facebook', 'instagram']);
 */

import { supabase } from './supabase';
import { authenticatedFetch } from './api';
import type { ContentBrief } from '@/types/marketing';

/**
 * Create a new marketing campaign
 *
 * @param segment - Target segment ('families', 'businesses', 'enterprises', 'educational')
 * @param brief - ContentBrief object with campaign details
 * @param platforms - Array of target platforms
 * @returns Campaign object with ID
 *
 * @throws Error if campaign creation fails
 *
 * @example
 * const campaign = await createCampaign('families', {
 *   title: 'Holiday Campaign',
 *   description: 'Special offers for families',
 *   target_audience: 'Families with children',
 *   tone: 'friendly',
 *   call_to_action: 'Shop Now'
 * }, ['facebook', 'instagram']);
 */
export async function createCampaign(
  segment: 'families' | 'businesses' | 'enterprises' | 'educational',
  brief: ContentBrief,
  platforms: string[]
) {
  return authenticatedFetch('/api/v1/marketing/campaigns', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      segment,
      brief_json: brief,
      platforms,
    }),
  });
}

/**
 * Validate a ContentBrief against the schema
 *
 * @param brief - ContentBrief object to validate
 * @returns Validation result with normalized data or errors
 *
 * @example
 * const result = await validateBrief({
 *   title: 'Test',
 *   description: 'Test description',
 *   target_audience: 'Everyone',
 *   tone: 'friendly',
 *   call_to_action: 'Join us'
 * });
 *
 * if (result.success) {
 *   console.log('Brief is valid:', result.data);
 * } else {
 *   console.error('Validation errors:', result.details);
 * }
 */
export async function validateBrief(brief: Partial<ContentBrief>) {
  return authenticatedFetch('/api/v1/marketing/brief/validate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(brief),
  });
}

/**
 * Get a specific campaign by ID
 *
 * @param campaignId - Campaign ID
 * @returns Campaign object or null if not found
 *
 * @example
 * const campaign = await getCampaign('campaign-uuid-123');
 */
export async function getCampaign(campaignId: string) {
  return authenticatedFetch(`/api/v1/marketing/campaigns/${campaignId}`, {
    method: 'GET',
  });
}

/**
 * Get all campaigns for the authenticated user
 *
 * @param segment - Optional segment filter
 * @returns Array of campaign objects
 *
 * @example
 * const campaigns = await getCampaigns('families');
 * const allCampaigns = await getCampaigns();
 */
export async function getCampaigns(segment?: string) {
  const url = new URL('/api/v1/marketing/campaigns', window.location.origin);
  if (segment) {
    url.searchParams.set('segment', segment);
  }

  return authenticatedFetch(url.toString(), {
    method: 'GET',
  });
}

/**
 * Publish a campaign to the queue (enqueue posts to platform queues)
 *
 * @param campaignId - Campaign ID to publish
 * @returns Queue status with pending post count
 *
 * @example
 * const status = await publishCampaign('campaign-uuid-123');
 * console.log(`${status.queued_count} posts queued`);
 */
export async function publishCampaign(campaignId: string) {
  return authenticatedFetch(`/api/v1/marketing/campaigns/${campaignId}/publish`, {
    method: 'POST',
  });
}

/**
 * Get pending posts in the queue for the authenticated user
 *
 * @returns Array of pending queue items
 *
 * @example
 * const queue = await getMarketingQueue();
 * queue.forEach(item => {
 *   console.log(`Post for ${item.platform} is pending`);
 * });
 */
export async function getMarketingQueue() {
  return authenticatedFetch('/api/v1/marketing/queue', {
    method: 'GET',
  });
}

/**
 * Get metrics for a specific campaign
 *
 * @param campaignId - Campaign ID
 * @returns Metrics object with per-platform performance data
 *
 * @example
 * const metrics = await getCampaignMetrics('campaign-uuid-123');
 * console.log(`Total impressions: ${metrics.total_impressions}`);
 * metrics.metrics.forEach(m => {
 *   console.log(`${m.platform}: ${m.engagements} engagements`);
 * });
 */
export async function getCampaignMetrics(campaignId: string) {
  const url = new URL('/api/v1/marketing/metrics', window.location.origin);
  url.searchParams.set('campaign_id', campaignId);

  return authenticatedFetch(url.toString(), {
    method: 'GET',
  });
}

/**
 * Create a campaign using Supabase directly (if auth is already established)
 * This is an alternative to the HTTP API method - useful for client-side initialization
 *
 * @deprecated Use createCampaign() HTTP method instead for consistency
 */
export async function createCampaignDirectly(
  segment: string,
  brief: ContentBrief,
  platforms: string[]
) {
  if (!supabase) {
    throw new Error('Supabase is not configured');
  }
  const { data, error } = await supabase
    .from('marketing_campaigns')
    .insert({
      segment,
      brief_json: brief,
      platforms,
      status: 'draft',
      created_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to create campaign: ${error.message}`);
  }

  return data;
}

/**
 * Fetch campaigns using Supabase directly
 * This is an alternative to the HTTP API method
 *
 * @deprecated Use getCampaigns() HTTP method instead for consistency
 */
export async function getCampaignsDirectly(segment?: string) {
  if (!supabase) {
    throw new Error('Supabase is not configured');
  }
  let query = supabase.from('marketing_campaigns').select('*');

  if (segment) {
    query = query.eq('segment', segment);
  }

  const { data, error } = await query.order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Failed to fetch campaigns: ${error.message}`);
  }

  return data;
}
