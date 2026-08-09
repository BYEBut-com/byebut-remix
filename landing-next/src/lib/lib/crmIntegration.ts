/**
 * CRM Integration - Lead Management for Corporate Segment
 *
 * Sends qualified corporate leads to CRM systems (Salesforce, HubSpot, etc.)
 * Tracks lead quality and conversion metrics.
 */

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
export async function sendLeadToCRM(leadData: LeadData): Promise<{ success: boolean; error?: string }> {
  const config: CRMConfig = {
    enabled: process.env.NEXT_PUBLIC_CRM_ENABLED === 'true',
    provider: (process.env.NEXT_PUBLIC_CRM_PROVIDER as CRMConfig['provider']) || 'none',
    apiKey: process.env.NEXT_PUBLIC_CRM_API_KEY,
    endpoint: process.env.NEXT_PUBLIC_CRM_ENDPOINT
  };

  if (!config.enabled || config.provider === 'none') {
    console.log('[CRM] CRM integration disabled, lead not sent');
    return { success: false, error: 'CRM integration disabled' };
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
async function sendToHubSpot(leadData: LeadData, config: CRMConfig): Promise<{ success: boolean; error?: string }> {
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
    hs_lead_status: 'NEW'
  };

  const response = await fetch('https://api.hubapi.com/crm/v3/objects/contacts', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      properties: hubSpotData
    })
  });

  if (!response.ok) {
    throw new Error(`HubSpot API error: ${response.status}`);
  }

  return { success: true };
}

/**
 * Send to Salesforce CRM
 */
async function sendToSalesforce(leadData: LeadData, config: CRMConfig): Promise<{ success: boolean; error?: string }> {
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
    Status: 'New'
  };

  const response = await fetch(`${config.endpoint}/services/data/v56.0/sobjects/Lead`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(salesforceData)
  });

  if (!response.ok) {
    throw new Error(`Salesforce API error: ${response.status}`);
  }

  return { success: true };
}

/**
 * Send to custom endpoint
 */
async function sendToCustomEndpoint(leadData: LeadData, config: CRMConfig): Promise<{ success: boolean; error?: string }> {
  if (!config.endpoint) {
    return { success: false, error: 'Custom endpoint not configured' };
  }

  const response = await fetch(config.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(config.apiKey && { 'Authorization': `Bearer ${config.apiKey}` })
    },
    body: JSON.stringify(leadData)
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
    timestamp: new Date().toISOString()
  };
}

/**
 * Clear corporate lead data
 */
export function clearCorporateLeadData(): void {
  localStorage.removeItem('byebut_corporate_interests');
  localStorage.removeItem('byebut_demo_features_viewed');
}

export default {
  sendLeadToCRM,
  trackCorporateInterest,
  getCorporateLeadData,
  clearCorporateLeadData
};
