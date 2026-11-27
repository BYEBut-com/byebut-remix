/**
 * Hook para suscribirse a métricas de marketing en tiempo real
 *
 * Uso:
 * const metrics = useMarketingMetrics(campaign_id);
 *
 * Recibe updates cuando plataformas envían webhooks
 */

import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { PlatformMetrics } from '@/types/marketing';

interface UseMarketingMetricsOptions {
  campaignId?: string;
  platform?: string;
  pollInterval?: number; // ms, for historical fetches
}

interface UseMarketingMetricsResult {
  metrics: PlatformMetrics[];
  loading: boolean;
  error: Error | null;
  refresh: () => Promise<void>;
}

export function useMarketingMetrics(
  campaignId?: string,
  options?: UseMarketingMetricsOptions
): UseMarketingMetricsResult {
  const [metrics, setMetrics] = useState<PlatformMetrics[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  // post_ids de la campaña actual — platform_metrics no tiene campaign_id,
  // así que el realtime se filtra client-side con este set.
  const postIdsRef = useRef<Set<string>>(new Set());

  const finalCampaignId = options?.campaignId || campaignId;
  const platform = options?.platform;
  const pollInterval = options?.pollInterval || 0;

  // Fetch histórico
  const fetchMetrics = async () => {
    try {
      setLoading(true);
      setError(null);

      if (!finalCampaignId || !supabase) {
        postIdsRef.current = new Set();
        setMetrics([]);
        setLoading(false);
        return;
      }

      // Obtener post_ids del campaign
      const { data: posts, error: postsError } = await supabase
        .from('marketing_posts')
        .select('id')
        .eq('campaign_id', finalCampaignId);

      if (postsError) {
        throw new Error(`Failed to fetch marketing posts: ${postsError.message}`);
      }

      if (!posts || posts.length === 0) {
        postIdsRef.current = new Set();
        setMetrics([]);
        setLoading(false);
        return;
      }

      const postIds = posts.map((p: any) => p.id);
      postIdsRef.current = new Set(postIds);

      // Obtener métricas
      let query = supabase.from('platform_metrics').select('*').in('post_id', postIds);

      if (platform) {
        query = query.eq('platform', platform);
      }

      const { data: metricsData, error: metricsError } = await query.order('timestamp', {
        ascending: false,
      });

      if (metricsError) {
        throw new Error(`Failed to fetch metrics: ${metricsError.message}`);
      }

      setMetrics(metricsData || []);
    } catch (err) {
      const errorObj = err instanceof Error ? err : new Error(String(err));
      setError(errorObj);
      console.error('[useMarketingMetrics] Fetch failed:', errorObj);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMetrics();

    // Poll if requested
    if (pollInterval > 0) {
      const pollTimer = setInterval(fetchMetrics, pollInterval);
      return () => clearInterval(pollTimer);
    }
  }, [finalCampaignId, platform, pollInterval]);

  useEffect(() => {
    if (!finalCampaignId || !supabase) return;

    // Subscribe to real-time updates
    const subscription = supabase
      .channel(`metrics:campaign:${finalCampaignId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'platform_metrics',
        },
        (payload) => {
          const newMetric = payload.new as PlatformMetrics;

          // Solo métricas de posts de ESTA campaña — sin este filtro,
          // inserts de otras campañas se mezclaban en la vista.
          if (!postIdsRef.current.has(newMetric.post_id)) return;
          setMetrics((prev) => [newMetric, ...prev]);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'platform_metrics',
        },
        (payload) => {
          const updatedMetric = payload.new as PlatformMetrics;
          if (!postIdsRef.current.has(updatedMetric.post_id)) return;
          setMetrics((prev) => prev.map((m) => (m.id === updatedMetric.id ? updatedMetric : m)));
        }
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, [finalCampaignId]);

  return { metrics, loading, error, refresh: fetchMetrics };
}

/**
 * Alternative hook for tracking a single post's metrics
 */
export function usePostMetrics(postId: string) {
  const [metrics, setMetrics] = useState<PlatformMetrics[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!postId || !supabase) {
      setMetrics([]);
      setLoading(false);
      return;
    }

    const fetchMetrics = async () => {
      try {
        if (!supabase) return;
        const { data, error: fetchError } = await supabase
          .from('platform_metrics')
          .select('*')
          .eq('post_id', postId)
          .order('timestamp', { ascending: false });

        if (fetchError) {
          throw fetchError;
        }

        setMetrics(data || []);
      } catch (err) {
        const errorObj = err instanceof Error ? err : new Error(String(err));
        setError(errorObj);
      } finally {
        setLoading(false);
      }
    };

    fetchMetrics();

    // Subscribe to real-time updates
    const subscription = supabase
      .channel(`metrics:post:${postId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'platform_metrics',
          filter: `post_id=eq.${postId}`,
        },
        (payload) => {
          const newMetric = payload.new as PlatformMetrics;
          setMetrics((prev) => [newMetric, ...prev]);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'platform_metrics',
          filter: `post_id=eq.${postId}`,
        },
        (payload) => {
          const updatedMetric = payload.new as PlatformMetrics;
          setMetrics((prev) => prev.map((m) => (m.id === updatedMetric.id ? updatedMetric : m)));
        }
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, [postId]);

  return { metrics, loading, error };
}
