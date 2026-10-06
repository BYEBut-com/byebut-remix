/**
 * Consent API Client
 *
 * Functions for managing user consents via the backend API
 */

import { supabase } from '../supabase';

const CONSENT_API_URL = '/api/consent';

export type ConsentType =
  'privacy_policy' | 'terms_of_service' | 'parental_consent' | 'data_sharing' | 'marketing_emails';

export interface ConsentStatus {
  id: string;
  consentType: ConsentType;
  label: string;
  documentVersion: string;
  acceptedAt: string;
  additionalMetadata?: Record<string, unknown>;
}

export interface ConsentHistory {
  id: string;
  consentType: ConsentType;
  label: string;
  documentVersion: string;
  acceptedAt: string;
  revokedAt?: string;
}

export interface ConsentSummary {
  totalActive: number;
  totalHistorical: number;
  allAccepted: boolean;
}

export interface ConsentStatusResponse {
  consents: {
    active: ConsentStatus[];
    history: ConsentHistory[];
    summary: ConsentSummary;
  };
}

export interface AcceptConsentRequest {
  consentType: ConsentType;
  documentVersion: string;
  additionalMetadata?: Record<string, unknown>;
}

export interface AcceptConsentResponse {
  message: string;
  consent: {
    id: string;
    consentType: ConsentType;
    label: string;
    documentVersion: string;
    acceptedAt: string;
  };
}

export interface RevokeConsentRequest {
  consentType: ConsentType;
}

export interface RevokeConsentResponse {
  message: string;
  consent: {
    id: string;
    consentType: ConsentType;
    revokedAt: string;
  };
}

/**
 * Get current consent status for the authenticated user
 */
export async function getConsentStatus(): Promise<{
  data: ConsentStatusResponse | null;
  error: string | null;
  status: number;
}> {
  try {
    if (!supabase) {
      return { data: null, error: 'Supabase not configured', status: 500 };
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      return { data: null, error: 'Not authenticated', status: 401 };
    }

    const response = await fetch(`${CONSENT_API_URL}/status`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
      },
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        data: null,
        error: data.message || 'Failed to fetch consent status',
        status: response.status,
      };
    }

    return { data, error: null, status: response.status };
  } catch (error) {
    return {
      data: null,
      error: error instanceof Error ? error.message : 'Failed to fetch consent status',
      status: 500,
    };
  }
}

/**
 * Accept a consent (or re-accept a newer version)
 */
export async function acceptConsent(
  request: AcceptConsentRequest
): Promise<{ data: AcceptConsentResponse | null; error: string | null; status: number }> {
  try {
    if (!supabase) {
      return { data: null, error: 'Supabase not configured', status: 500 };
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      return { data: null, error: 'Not authenticated', status: 401 };
    }

    const response = await fetch(`${CONSENT_API_URL}/accept`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request),
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        data: null,
        error: data.message || 'Failed to accept consent',
        status: response.status,
      };
    }

    return { data, error: null, status: response.status };
  } catch (error) {
    return {
      data: null,
      error: error instanceof Error ? error.message : 'Failed to accept consent',
      status: 500,
    };
  }
}

/**
 * Revoke a previously accepted consent
 */
export async function revokeConsent(
  request: RevokeConsentRequest
): Promise<{ data: RevokeConsentResponse | null; error: string | null; status: number }> {
  try {
    if (!supabase) {
      return { data: null, error: 'Supabase not configured', status: 500 };
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      return { data: null, error: 'Not authenticated', status: 401 };
    }

    const response = await fetch(`${CONSENT_API_URL}/revoke`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request),
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        data: null,
        error: data.message || 'Failed to revoke consent',
        status: response.status,
      };
    }

    return { data, error: null, status: response.status };
  } catch (error) {
    return {
      data: null,
      error: error instanceof Error ? error.message : 'Failed to revoke consent',
      status: 500,
    };
  }
}

/**
 * Accept multiple consents at once (convenience function)
 */
export async function acceptMultipleConsents(
  consents: Omit<AcceptConsentRequest, 'documentVersion'>[],
  documentVersion: string = '1.0'
): Promise<{
  data: AcceptConsentResponse[];
  errors: Array<{ consentType: ConsentType; error: string }>;
}> {
  const results: AcceptConsentResponse[] = [];
  const errors: Array<{ consentType: ConsentType; error: string }> = [];

  for (const consent of consents) {
    const result = await acceptConsent({ ...consent, documentVersion });

    if (result.error) {
      errors.push({ consentType: consent.consentType, error: result.error });
    } else if (result.data) {
      results.push(result.data);
    }
  }

  return { data: results, errors };
}

/**
 * Get consents for a specific user (admin/system function)
 */
export async function getUserConsents(
  userId: string
): Promise<{ consents: Array<{ consent_type: ConsentType; status: 'accepted' | 'revoked' }> }> {
  try {
    const response = await fetch(`${CONSENT_API_URL}/user/${userId}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    const data = await response.json();

    if (!response.ok) {
      console.error('Failed to fetch user consents:', data);
      return { consents: [] };
    }

    return { consents: data.consents || [] };
  } catch (error) {
    console.error('Error fetching user consents:', error);
    return { consents: [] };
  }
}
