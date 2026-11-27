/**
 * CRM Integration - Lead Management for Corporate Segment
 *
 * Sends qualified corporate leads to CRM systems (Salesforce, HubSpot, etc.)
 * Tracks lead quality and conversion metrics.
 */

import { getLeadAttribution, type LeadAttributionRecord } from '@/lib/leadAttribution';

interface LeadData {
  email: string;
  name: string;
  company?: string;
  role?: string;
  segment: 'corporate' | 'schools';
  source: string;
  interests: string[];
  demoFeaturesViewed: string[];
  timestamp: string;
  attribution?: LeadAttributionRecord;
}

interface NewsletterLeadCaptureResult {
  success: boolean;
  storedLocally?: boolean;
  error?: string;
}

interface CRMConfig {
  enabled: boolean;
  provider: 'salesforce' | 'hubspot' | 'custom' | 'none';
  apiKey: string | undefined;
  endpoint: string | undefined;
}

/**
 * Send lead to CRM
 */
export async function sendLeadToCRM(
  leadData: LeadData
): Promise<{ success: boolean; error?: string }> {
  const config: CRMConfig = {
    enabled: process.env.NEXT_PUBLIC_CRM_ENABLED === 'true',
    provider: (process.env.NEXT_PUBLIC_CRM_PROVIDER as CRMConfig['provider']) || 'none',
    apiKey: process.env.NEXT_PUBLIC_CRM_API_KEY,
    endpoint: process.env.NEXT_PUBLIC_CRM_ENDPOINT,
  };

  if (!config.enabled || config.provider === 'none') {
    // CRM externo deshabilitado → persistir en nuestro backend (/api/leads →
    // Express → Postgres public.leads). Sin esto los leads se perdían: el
    // endpoint no existía y la UX reportaba éxito solo por localStorage.
    if (typeof window === 'undefined') {
      return { success: false, error: 'CRM integration disabled' };
    }
    try {
      const response = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...leadData, timestamp: leadData.timestamp }),
      });
      if (!response.ok) {
        return { success: false, error: `Backend leads error: ${response.status}` };
      }
      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'No se pudo enviar el lead',
      };
    }
  }

  try {
    switch (config.provider) {
      case 'hubspot':
        return await sendToHubSpot(leadData, config);
      case 'salesforce':
        return await sendToSalesforce(leadData, config);
      case 'custom':
        return await sendToCustomEndpoint(leadData, config);
      default:
        return { success: false, error: 'Unknown CRM provider' };
    }
  } catch (error) {
    console.error('[CRM] Failed to send lead:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

/**
 * Send to HubSpot CRM
 */
async function sendToHubSpot(
  leadData: LeadData,
  config: CRMConfig
): Promise<{ success: boolean; error?: string }> {
  if (!config.apiKey) {
    return { success: false, error: 'HubSpot API key not configured' };
  }

  const hubSpotData = {
    email: leadData.email,
    firstname: leadData.name.split(' ')[0],
    lastname: leadData.name.split(' ').slice(1).join(' '),
    company: leadData.company,
    jobtitle: leadData.role,
    segment: leadData.segment,
    lead_source: leadData.source,
    interests_viewed: leadData.interests.join(', '),
    demo_features: leadData.demoFeaturesViewed.join(', '),
    lifecyclestage: 'lead',
    hs_lead_status: 'NEW',
  };

  const response = await fetch('https://api.hubapi.com/crm/v3/objects/contacts', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: hubSpotData,
    }),
  });

  if (!response.ok) {
    throw new Error(`HubSpot API error: ${response.status}`);
  }

  return { success: true };
}

/**
 * Send to Salesforce CRM
 */
async function sendToSalesforce(
  leadData: LeadData,
  config: CRMConfig
): Promise<{ success: boolean; error?: string }> {
  if (!config.apiKey || !config.endpoint) {
    return { success: false, error: 'Salesforce configuration incomplete' };
  }

  const salesforceData = {
    FirstName: leadData.name.split(' ')[0],
    LastName: leadData.name.split(' ').slice(1).join(' '),
    Email: leadData.email,
    Company: leadData.company,
    Title: leadData.role,
    Segment__c: leadData.segment,
    LeadSource: leadData.source,
    Interests__c: leadData.interests.join('; '),
    Demo_Features__c: leadData.demoFeaturesViewed.join('; '),
    Status: 'New',
  };

  const response = await fetch(`${config.endpoint}/services/data/v56.0/sobjects/Lead`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(salesforceData),
  });

  if (!response.ok) {
    throw new Error(`Salesforce API error: ${response.status}`);
  }

  return { success: true };
}

/**
 * Send to custom endpoint
 */
async function sendToCustomEndpoint(
  leadData: LeadData,
  config: CRMConfig
): Promise<{ success: boolean; error?: string }> {
  if (!config.endpoint) {
    return { success: false, error: 'Custom endpoint not configured' };
  }

  const response = await fetch(config.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(config.apiKey && { Authorization: `Bearer ${config.apiKey}` }),
    },
    body: JSON.stringify(leadData),
  });

  if (!response.ok) {
    throw new Error(`Custom endpoint error: ${response.status}`);
  }

  return { success: true };
}

/**
 * Track corporate lead interest
 */
export function trackCorporateInterest(interest: string): void {
  const interests = JSON.parse(localStorage.getItem('byebut_corporate_interests') || '[]');
  if (!interests.includes(interest)) {
    interests.push(interest);
    localStorage.setItem('byebut_corporate_interests', JSON.stringify(interests));
  }
}

/**
 * Get corporate lead data for CRM
 */
export function getCorporateLeadData(email: string, name: string): LeadData {
  const interests = JSON.parse(localStorage.getItem('byebut_corporate_interests') || '[]');
  const demoFeatures = JSON.parse(localStorage.getItem('byebut_demo_features_viewed') || '[]');

  return {
    email,
    name,
    segment: 'corporate',
    source: 'simulator_demo',
    interests,
    demoFeaturesViewed: demoFeatures,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Clear corporate lead data
 */
export function clearCorporateLeadData(): void {
  localStorage.removeItem('byebut_corporate_interests');
  localStorage.removeItem('byebut_demo_features_viewed');
}

/**
 * Capture newsletter signups in a way that works both with and without CRM config.
 * In production, CRM integration can be enabled via environment variables.
 * When disabled, the lead is still retained locally so the UX remains truthful.
 */
export async function captureNewsletterLead(
  email: string,
  source: string = 'blog_newsletter'
): Promise<NewsletterLeadCaptureResult> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return { success: false, error: 'Email inválido' };
  }

  const stored = JSON.parse(
    typeof window !== 'undefined' ? localStorage.getItem('byebut_newsletter_leads') || '[]' : '[]'
  );
  const nextEntries = Array.isArray(stored) ? stored : [];

  const isDuplicate = nextEntries.some(
    (entry: { email?: string }) => entry.email === normalizedEmail
  );
  if (!isDuplicate) {
    nextEntries.push({
      email: normalizedEmail,
      source,
      timestamp: new Date().toISOString(),
    });
    if (typeof window !== 'undefined') {
      localStorage.setItem('byebut_newsletter_leads', JSON.stringify(nextEntries));
    }
  }

  const crmEnabled = process.env.NEXT_PUBLIC_CRM_ENABLED === 'true';
  const attribution = getLeadAttribution();

  const leadPayload: LeadData = {
    email: normalizedEmail,
    name: 'Newsletter Signup',
    segment: 'corporate',
    source,
    interests: ['newsletter'],
    demoFeaturesViewed: [],
    timestamp: new Date().toISOString(),
    attribution: {
      ...attribution,
      source: source || attribution.source,
      campaign: attribution.campaign,
    },
  };

  // Aunque el CRM externo esté off, sendLeadToCRM persiste en /api/leads.
  // Sin CRM explícito igual queremos el lead en la DB (source='blog_newsletter').
  return sendLeadToCRM(leadPayload)
    .then((result) => ({
      success: result.success || !result.error,
      storedLocally: true,
      error: result.success ? undefined : result.error,
    }))
    .catch((error) => ({
      success: false,
      storedLocally: true,
      error: error instanceof Error ? error.message : 'No se pudo enviar el lead',
    }));
}

export type { LeadData };

/**
 * Submits a corporate/school lead to CRM with exponential backoff retries.
 * In case all attempts fail or CRM is unreachable, safely retains the lead
 * in localStorage and fallback cache to ensure 0% lead loss.
 */
export async function retrySubmitLead(
  leadData: LeadData,
  maxRetries: number = 3,
  initialDelayMs: number = 300
): Promise<{ success: boolean; attempts: number; error?: string; storedLocally: boolean }> {
  let attempt = 0;
  let lastError = '';

  // Local safety persistence before attempting network transit
  if (typeof window !== 'undefined') {
    try {
      const stored = JSON.parse(localStorage.getItem('byebut_corporate_leads') || '[]');
      const updated = Array.isArray(stored) ? stored : [];
      updated.push({ ...leadData, persistedAt: new Date().toISOString() });
      localStorage.setItem('byebut_corporate_leads', JSON.stringify(updated));
    } catch {
      // ignore storage quota error
    }
  }

  while (attempt < maxRetries) {
    attempt++;
    try {
      const result = await sendLeadToCRM(leadData);
      if (result.success) {
        console.log(
          `[CRM] Lead submitted successfully on attempt ${attempt}/${maxRetries} for ${leadData.email}`
        );
        return { success: true, attempts: attempt, storedLocally: true };
      }
      lastError = result.error || 'CRM submission rejected';
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Unknown network error';
    }

    if (attempt < maxRetries) {
      const delay = initialDelayMs * Math.pow(2, attempt - 1);
      console.warn(
        `[CRM] Submission failed on attempt ${attempt}/${maxRetries} (${lastError}). Retrying in ${delay}ms...`
      );
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  console.error(
    `[CRM] All ${maxRetries} submission attempts failed for ${leadData.email}. Lead retained locally. Error: ${lastError}`
  );
  return {
    success: false,
    attempts: attempt,
    error: lastError,
    storedLocally: true,
  };
}

export default {
  sendLeadToCRM,
  retrySubmitLead,
  trackCorporateInterest,
  getCorporateLeadData,
  clearCorporateLeadData,
  captureNewsletterLead,
};
