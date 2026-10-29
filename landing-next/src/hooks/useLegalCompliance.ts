/**
 * Hook for interacting with Legal Compliance Engine
 *
 * This is the interface to the Legal Compliance System that:
 * - Checks content compliance automatically
 * - Consults legal frameworks proactively
 * - Generates disclaimers when needed
 * - Protects the project without blocking creativity
 */

import { useState, useCallback } from 'react';

const RUST_SIDECAR_URL = process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || 'http://localhost:8080';

export type ContentType =
  | 'social_media_post'
  | 'blog_post'
  | 'marketing_copy'
  | 'product_description'
  | 'privacy_policy'
  | 'terms_of_service'
  | 'about_us'
  | 'case_study'
  | 'whitepaper'
  | 'newsletter';

export type Platform =
  | 'website'
  | 'whatsapp'
  | 'youtube'
  | 'tiktok'
  | 'instagram'
  | 'linkedin'
  | 'x'
  | 'facebook'
  | 'discord'
  | 'telegram'
  | 'twitch';

export type LegalTopic =
  | 'data_privacy'
  | 'terms_of_service'
  | 'privacy_policy'
  | 'children_online'
  | 'ai_regulation'
  | 'advertising'
  | 'medical_claims'
  | 'financial_advice'
  | 'employment';

export interface ComplianceCheckResult {
  check_id: string;
  timestamp: string;
  content_type: ContentType;
  platform: Platform;
  is_compliant: boolean;
  confidence_pct: number;
  legal_frameworks: Array<{
    name: string;
    region: string;
    relevance: string;
    last_updated: string;
    description: string;
    url?: string;
  }>;
  disclaimers: string[];
  warnings: string[];
  suggestions: string[];
}

export interface LegalConsultation {
  consultation_id: string;
  question: string;
  topic: LegalTopic;
  framework: {
    name: string;
    region: string;
    relevance: string;
    last_updated: string;
    description: string;
    url?: string;
  };
  answer: string;
  disclaimer: string;
  recommendation: string;
  confidence_pct: number;
  source_url?: string;
}

export function useLegalCompliance() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Check content compliance
   */
  const checkCompliance = useCallback(
    async (
      content: string,
      contentType: ContentType,
      platform: Platform
    ): Promise<ComplianceCheckResult | null> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(`${RUST_SIDECAR_URL}/api/legal-compliance/check`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content,
            content_type: contentType,
            platform,
          }),
        });

        if (!response.ok) {
          throw new Error(`Failed to check compliance: ${response.statusText}`);
        }

        const data = await response.json();
        return data.result;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to check compliance');
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  /**
   * Consult legal question
   */
  const consultLegal = useCallback(
    async (question: string, topic: LegalTopic): Promise<LegalConsultation | null> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(`${RUST_SIDECAR_URL}/api/legal-compliance/consult`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question,
            topic,
          }),
        });

        if (!response.ok) {
          throw new Error(`Failed to consult legal: ${response.statusText}`);
        }

        const data = await response.json();
        return data.consultation;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to consult legal');
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  /**
   * Consult specific legal framework
   */
  const consultFramework = useCallback(async (frameworkName: string): Promise<any | null> => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `${RUST_SIDECAR_URL}/api/legal-compliance/framework/${frameworkName}`
      );

      if (!response.ok) {
        throw new Error(`Failed to consult framework: ${response.statusText}`);
      }

      const data = await response.json();
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to consult framework');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Get all legal consultations
   */
  const getConsultations = useCallback(async (): Promise<LegalConsultation[] | null> => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(`${RUST_SIDECAR_URL}/api/legal-compliance/consultations`);

      if (!response.ok) {
        throw new Error(`Failed to get consultations: ${response.statusText}`);
      }

      const data = await response.json();
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to get consultations');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Get frameworks by region
   */
  const getFrameworksByRegion = useCallback(async (region: string): Promise<any[] | null> => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `${RUST_SIDECAR_URL}/api/legal-compliance/frameworks/region/${region}`
      );

      if (!response.ok) {
        throw new Error(`Failed to get frameworks: ${response.statusText}`);
      }

      const data = await response.json();
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to get frameworks');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  return {
    isLoading,
    error,
    checkCompliance,
    consultLegal,
    consultFramework,
    getConsultations,
    getFrameworksByRegion,
    clearError: () => setError(null),
  };
}
