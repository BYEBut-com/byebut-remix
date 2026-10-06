/**
 * Hook for interacting with Content Generation Engine
 *
 * This is the interface to the Content Generation System that:
 * - Generates content for multiple social media platforms
 * - Integrates with Legal Compliance automatically
 * - Detects trends and generates trend-based content
 * - Learns from results to improve future predictions
 */

import { useState, useCallback } from 'react';

const RUST_SIDECAR_URL = process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || 'http://localhost:8080';

export type Platform =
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

export type ContentType =
  | 'post'
  | 'story'
  | 'reel'
  | 'tweet'
  | 'thread'
  | 'video'
  | 'carousel'
  | 'article'
  | 'announcement'
  | 'tutorial';

export type ContentTone =
  | 'professional'
  | 'casual'
  | 'educational'
  | 'inspirational'
  | 'humorous'
  | 'urgent'
  | 'celebratory';

export type TargetAudience =
  | 'parents'
  | 'enterprises'
  | 'schools'
  | 'governments'
  | 'healthcare'
  | 'general'
  | 'developers'
  | 'investors';

export interface ContentIdea {
  id: string;
  timestamp: string;
  platform: Platform;
  content_type: ContentType;
  title: string;
  description: string;
  content: string;
  hashtags: string[];
  optimal_posting_time: string;
  estimated_engagement_pct: number;
  estimated_conversion_pct: number;
  compliance_check: {
    is_compliant: boolean;
    disclaimers: string[];
    warnings: string[];
    suggestions: string[];
  };
  tone: ContentTone;
  target_audience: TargetAudience;
  call_to_action: string;
  media_suggestions: Array<{
    media_type: string;
    description: string;
    optional: boolean;
  }>;
}

export interface Trend {
  id: string;
  platform: Platform;
  trend_name: string;
  description: string;
  relevance_score: number;
  hashtag: string;
  optimal_format: ContentType;
  estimated_viral_potential: number;
  expires_at: string;
}

export interface ContentHistory {
  id: string;
  content_idea_id: string;
  timestamp: string;
  posted: boolean;
  actual_engagement?: number;
  actual_conversion?: number;
  feedback?: string;
}

export function useContentGeneration() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Generate content idea
   */
  const generateContent = useCallback(
    async (
      platform: Platform,
      topic: string,
      targetAudience: TargetAudience,
      tone: ContentTone
    ): Promise<ContentIdea | null> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(`${RUST_SIDECAR_URL}/api/content-generation/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            platform,
            topic,
            target_audience: targetAudience,
            tone,
          }),
        });

        if (!response.ok) {
          throw new Error(`Failed to generate content: ${response.statusText}`);
        }

        const data = await response.json();
        return data.content_idea;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to generate content');
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  /**
   * Detect trend
   */
  const detectTrend = useCallback(
    async (platform: Platform, trendName: string): Promise<Trend | null> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(`${RUST_SIDECAR_URL}/api/content-generation/detect-trend`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            platform,
            trend_name: trendName,
          }),
        });

        if (!response.ok) {
          throw new Error(`Failed to detect trend: ${response.statusText}`);
        }

        const data = await response.json();
        return data.trend;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to detect trend');
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  /**
   * Generate trend-based content
   */
  const generateTrendContent = useCallback(
    async (
      trendId: string,
      targetAudience: TargetAudience,
      tone: ContentTone
    ): Promise<ContentIdea | null> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(`${RUST_SIDECAR_URL}/api/content-generation/trend-content`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            trend_id: trendId,
            target_audience: targetAudience,
            tone,
          }),
        });

        if (!response.ok) {
          throw new Error(`Failed to generate trend content: ${response.statusText}`);
        }

        const data = await response.json();
        return data.content_idea;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to generate trend content');
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  /**
   * Get active trends
   */
  const getActiveTrends = useCallback(async (): Promise<Trend[] | null> => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(`${RUST_SIDECAR_URL}/api/content-generation/trends`);

      if (!response.ok) {
        throw new Error(`Failed to get trends: ${response.statusText}`);
      }

      const data = await response.json();
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to get trends');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Register content posted (for learning)
   */
  const registerContentPosted = useCallback(
    async (
      contentIdeaId: string,
      actualEngagement: number,
      actualConversion: number,
      feedback?: string
    ): Promise<boolean> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(`${RUST_SIDECAR_URL}/api/content-generation/register-posted`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content_idea_id: contentIdeaId,
            actual_engagement: actualEngagement,
            actual_conversion: actualConversion,
            feedback,
          }),
        });

        if (!response.ok) {
          throw new Error(`Failed to register content: ${response.statusText}`);
        }

        const data = await response.json();
        return data.success;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to register content');
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  /**
   * Get content history
   */
  const getContentHistory = useCallback(async (): Promise<ContentHistory[] | null> => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(`${RUST_SIDECAR_URL}/api/content-generation/history`);

      if (!response.ok) {
        throw new Error(`Failed to get history: ${response.statusText}`);
      }

      const data = await response.json();
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to get history');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  return {
    isLoading,
    error,
    generateContent,
    detectTrend,
    generateTrendContent,
    getActiveTrends,
    registerContentPosted,
    getContentHistory,
    clearError: () => setError(null),
  };
}
