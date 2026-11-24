'use client';

import { useState, useEffect } from 'react';
import { useMarketingMetrics } from '@/hooks/useMarketingMetrics';
import { authenticatedFetch } from '@/lib/api';
import { useRealtime } from '@/hooks/useRealtime';
import type { PlatformMetrics } from '@/types/marketing';

interface Campaign {
  id: string;
  name: string;
}

interface FunnelData {
  funnel: {
    signups: number;
    api_keys_issued: number;
    api_keys_by_plan: Record<string, number>;
    paid_subscriptions: number;
    bot_events_30d: number;
  };
  factcheck: {
    totals?: { requests?: number; claims?: number };
    activated_keys?: number;
    billing?: {
      checkouts_pending?: number;
      paid?: number;
      cancelled_or_refunded?: number;
      total?: number;
      conversion_rate_pct?: number;
    } | null;
  } | null;
}

export default function MarketingDashboard() {
  const [campaignId, setCampaignId] = useState<string>('');
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [funnel, setFunnel] = useState<FunnelData | null>(null);
  const { metrics, loading, error, refresh } = useMarketingMetrics(campaignId);

  useEffect(() => {
    let active = true;
    authenticatedFetch('/api/v1/analytics/funnel')
      .then(async (res) => {
        if (!res.ok) return;
        const json = (await res.json()) as FunnelData;
        if (active) setFunnel(json);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadCampaigns = async () => {
      try {
        const res = await authenticatedFetch('/api/v1/marketing/campaigns', {
          method: 'GET',
        });
        if (!res.ok) return;
        const json = await res.json();
        const list = Array.isArray(json?.data) ? json.data : [];
        if (!active) return;
        setCampaigns(
          list
            .map((c: Record<string, unknown>) => ({
              id: String(c.id ?? ''),
              name: String(c.name ?? c.title ?? c.id ?? 'Campaña'),
            }))
            .filter((c: Campaign) => c.id)
        );
      } catch {
        // Campañas opcionales: si falla, el selector queda vacío
      }
    };
    loadCampaigns();
    return () => {
      active = false;
    };
  }, []);

  const getAverageEngagement = () => {
    if (metrics.length === 0) return 0;
    const sum = metrics.reduce((acc, m) => acc + m.engagement_rate, 0);
    return (sum / metrics.length).toFixed(2);
  };

  const getTotalImpressions = () => {
    return metrics.reduce((acc, m) => acc + m.impressions, 0).toLocaleString();
  };

  const getTotalClicks = () => {
    return metrics.reduce((acc, m) => acc + m.clicks, 0).toLocaleString();
  };

  const getMetricsByPlatform = () => {
    const platforms = new Map<
      string,
      { impressions: number; clicks: number; shares: number; count: number }
    >();

    metrics.forEach((m) => {
      const existing = platforms.get(m.platform) || {
        impressions: 0,
        clicks: 0,
        shares: 0,
        count: 0,
      };
      platforms.set(m.platform, {
        impressions: existing.impressions + m.impressions,
        clicks: existing.clicks + m.clicks,
        shares: existing.shares + m.shares,
        count: existing.count + 1,
      });
    });

    return Array.from(platforms.entries());
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-slate-100 mb-2">Marketing Metrics</h1>
          <p className="text-slate-400">Real-time campaign performance tracking</p>
        </div>

        {/* Campaign Selector */}
        <div className="mb-8 bg-[#151B2E] rounded-lg shadow-sm p-6">
          <label className="block text-sm font-medium text-slate-300 mb-3">Select Campaign</label>
          <select
            value={campaignId}
            onChange={(e) => setCampaignId(e.target.value)}
            className="w-full max-w-xs px-4 py-2 border border-white/[0.15] bg-[#0F1422] text-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Choose a campaign...</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {/* Funnel de producto (datos reales) */}
        {funnel && (
          <div className="mb-8 bg-[#151B2E] rounded-lg shadow-sm p-6">
            <h2 className="text-lg font-semibold text-slate-100 mb-1">
              Product Funnel — datos reales
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Signup → API key → uso FactCheck → pago. Actualizado en cada carga.
            </p>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              {[
                { label: 'Signups', value: funnel.funnel.signups },
                { label: 'API keys', value: funnel.funnel.api_keys_issued },
                {
                  label: 'Keys pagos',
                  value: Object.entries(funnel.funnel.api_keys_by_plan)
                    .filter(([p]) => p !== 'free' && p !== 'credits')
                    .reduce((a, [, v]) => a + v, 0),
                },
                { label: 'Subs activas', value: funnel.funnel.paid_subscriptions },
                { label: 'Bot eventos 30d', value: funnel.funnel.bot_events_30d },
              ].map((k) => (
                <div key={k.label} className="bg-[#0B0F19] rounded-lg p-4 text-center">
                  <p className="text-2xl font-bold text-slate-100">{k.value}</p>
                  <p className="text-xs text-slate-400 mt-1">{k.label}</p>
                </div>
              ))}
            </div>
            {funnel.factcheck?.billing && (
              <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  {
                    label: 'Checkouts MP',
                    value: funnel.factcheck.billing.total ?? 0,
                  },
                  { label: 'Pagos confirmados', value: funnel.factcheck.billing.paid ?? 0 },
                  {
                    label: 'Conversión billing',
                    value: `${funnel.factcheck.billing.conversion_rate_pct ?? 0}%`,
                  },
                  {
                    label: 'Keys activadas (uso)',
                    value: funnel.factcheck.activated_keys ?? 0,
                  },
                ].map((k) => (
                  <div key={k.label} className="bg-[#0B0F19] rounded-lg p-3 text-center">
                    <p className="text-lg font-bold text-emerald-300">{k.value}</p>
                    <p className="text-xs text-slate-400 mt-1">{k.label}</p>
                  </div>
                ))}
              </div>
            )}
            {funnel.factcheck === null && (
              <p className="mt-3 text-xs text-slate-500">
                FactCheck sidecar no disponible — métricas de uso/billing no cargadas.
              </p>
            )}
          </div>
        )}

        {/* KPI Cards */}
        {campaignId && !loading && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            <div className="bg-[#151B2E] rounded-lg shadow-sm p-6">
              <p className="text-sm font-medium text-slate-400 mb-2">Average Engagement</p>
              <p className="text-3xl font-bold text-slate-100">{getAverageEngagement()}%</p>
            </div>
            <div className="bg-[#151B2E] rounded-lg shadow-sm p-6">
              <p className="text-sm font-medium text-slate-400 mb-2">Total Impressions</p>
              <p className="text-3xl font-bold text-slate-100">{getTotalImpressions()}</p>
            </div>
            <div className="bg-[#151B2E] rounded-lg shadow-sm p-6">
              <p className="text-sm font-medium text-slate-400 mb-2">Total Clicks</p>
              <p className="text-3xl font-bold text-slate-100">{getTotalClicks()}</p>
            </div>
            <div className="bg-[#151B2E] rounded-lg shadow-sm p-6">
              <p className="text-sm font-medium text-slate-400 mb-2">Posts Tracked</p>
              <p className="text-3xl font-bold text-slate-100">{metrics.length}</p>
            </div>
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="bg-[#151B2E] rounded-lg shadow-sm p-8 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
            <p className="text-slate-400 mt-4">Loading metrics...</p>
          </div>
        )}

        {/* Error State */}
        {error && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-6 mb-8">
            <p className="text-red-300 font-medium">Error loading metrics</p>
            <p className="text-red-300/80 text-sm mt-1">{error.message}</p>
            <button
              onClick={refresh}
              className="mt-3 px-4 py-2 bg-red-500/20 hover:bg-red-500/30 border border-red-500/30 text-red-300 rounded-lg text-sm font-medium"
            >
              Retry
            </button>
          </div>
        )}

        {/* Metrics Table */}
        {campaignId && !loading && metrics.length > 0 && (
          <div className="bg-[#151B2E] rounded-lg shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-white/[0.08]">
              <h2 className="text-lg font-semibold text-slate-100">Live Metrics Feed</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-[#0B0F19] border-b border-white/[0.08]">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-400 uppercase">
                      Platform
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-400 uppercase">
                      Post ID
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-400 uppercase">
                      Impressions
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-400 uppercase">
                      Clicks
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-400 uppercase">
                      Shares
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-400 uppercase">
                      Engagement
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-400 uppercase">
                      Updated
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {metrics.map((metric) => (
                    <tr key={metric.id} className="hover:bg-white/[0.04] transition-colors">
                      <td className="px-6 py-4 text-sm font-medium text-slate-100">
                        <span className="inline-block px-2 py-1 bg-blue-500/15 text-blue-300 border border-blue-500/30 rounded text-xs">
                          {metric.platform.toUpperCase()}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-300 font-mono">
                        {metric.post_id}
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-300">
                        {metric.impressions.toLocaleString()}
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-300">
                        {metric.clicks.toLocaleString()}
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-300">
                        {metric.shares.toLocaleString()}
                      </td>
                      <td className="px-6 py-4 text-sm font-semibold">
                        <span
                          className={
                            metric.engagement_rate > 0.05 ? 'text-emerald-400' : 'text-amber-400'
                          }
                        >
                          {(metric.engagement_rate * 100).toFixed(2)}%
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-500">
                        {typeof metric.timestamp === 'string'
                          ? new Date(metric.timestamp).toLocaleTimeString()
                          : metric.timestamp.toLocaleTimeString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* No Data */}
        {campaignId && !loading && metrics.length === 0 && !error && (
          <div className="bg-[#151B2E] rounded-lg shadow-sm p-8 text-center">
            <p className="text-slate-400">No metrics available for this campaign yet.</p>
            <p className="text-slate-500 text-sm mt-2">
              Metrics will appear here as posts are published and data is received from platforms.
            </p>
          </div>
        )}

        {/* Platform Summary */}
        {campaignId && !loading && getMetricsByPlatform().length > 0 && (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-[#151B2E] rounded-lg shadow-sm p-6">
              <h3 className="text-lg font-semibold text-slate-100 mb-4">Performance by Platform</h3>
              <div className="space-y-3">
                {getMetricsByPlatform().map(([platform, stats]) => (
                  <div key={platform} className="border-b border-white/[0.08] pb-3 last:border-0">
                    <div className="flex justify-between items-center mb-2">
                      <span className="font-medium text-slate-200 capitalize">{platform}</span>
                      <span className="text-sm text-slate-400">{stats.count} posts</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-sm">
                      <div className="bg-[#0B0F19] p-2 rounded">
                        <p className="text-slate-400">Impressions</p>
                        <p className="font-semibold text-slate-100">
                          {stats.impressions.toLocaleString()}
                        </p>
                      </div>
                      <div className="bg-[#0B0F19] p-2 rounded">
                        <p className="text-slate-400">Clicks</p>
                        <p className="font-semibold text-slate-100">
                          {stats.clicks.toLocaleString()}
                        </p>
                      </div>
                      <div className="bg-[#0B0F19] p-2 rounded">
                        <p className="text-slate-400">Shares</p>
                        <p className="font-semibold text-slate-100">
                          {stats.shares.toLocaleString()}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
