/**
 * Carbon Dashboard Page
 *
 * Displays comprehensive carbon footprint tracking and metrics.
 * Task: 3.5 Create carbon dashboard page
 *
 * Features:
 * - Total CO₂ saved with animated counter
 * - Historical chart (line chart with recharts)
 * - Activity breakdown (pie chart)
 * - Device breakdown (table with progress bars)
 * - Recommendations section (placeholder for task 3.6)
 */

'use client';

import { Suspense, useState, useEffect } from 'react';
import { Metadata } from 'next';
import { fetchCarbonStats, CarbonPeriod, CarbonStatsResult } from '@/lib/carbon-client';
import { CarbonOverview } from '@/components/dashboard/carbon/CarbonOverview';
import { CarbonChart } from '@/components/dashboard/carbon/CarbonChart';
import { ActivityBreakdown } from '@/components/dashboard/carbon/ActivityBreakdown';
import { DeviceBreakdown } from '@/components/dashboard/carbon/DeviceBreakdown';
import { RecommendationsSection } from '@/components/dashboard/carbon/RecommendationsSection';
import CO2TrackingPanel from '@/components/dashboard/dashboard/CO2TrackingPanel';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { Leaf } from 'lucide-react';

// Note: Metadata export is not supported in client components
// This would need to be in a separate server component wrapper

/**
 * CarbonDashboardContent: Client component that manages state and data fetching
 */
function CarbonDashboardContent() {
  const [period, setPeriod] = useState<CarbonPeriod>('weekly');
  const [stats, setStats] = useState<CarbonStatsResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // account_id real: primera cuenta del usuario (misma fuente que /dashboard/family)
  const [accountId, setAccountId] = useState<string | null>(null);
  const [accountResolved, setAccountResolved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let resolvedId: string | null = null;
      try {
        const { authenticatedFetch } = await import('@/lib/api');
        const res = await authenticatedFetch('/api/v1/dashboard/accounts', { method: 'GET' });
        if (res.ok) {
          const json = await res.json();
          const first = json?.accounts?.[0];
          resolvedId = first?.account?.id ?? first?.id ?? null;
          if (!cancelled) setAccountId(resolvedId);
        }
      } catch {
        // sin cuenta → estado vacío honesto
      } finally {
        if (!cancelled) {
          setAccountResolved(true);
          if (!resolvedId) {
            setIsLoading(false);
            setError('No encontramos una cuenta familiar asociada a tu usuario.');
          }
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!accountResolved || !accountId) return;
    const loadStats = async () => {
      setIsLoading(true);
      setError(null);

      try {
        const data = await fetchCarbonStats(accountId, period);
        if (data) {
          setStats(data);
        } else {
          setError('No hay datos de carbono para este período todavía.');
        }
      } catch (err) {
        console.error('Failed to load carbon stats:', err);
        setError('No se pudieron cargar las estadísticas de carbono.');
      } finally {
        setIsLoading(false);
      }
    };

    loadStats();
  }, [period, accountId, accountResolved]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            <Leaf className="h-8 w-8 text-green-600" />
            Carbon Dashboard
          </h1>
          <p className="text-muted-foreground mt-1">
            Track your environmental impact and carbon footprint
          </p>
        </div>

        {/* Period selector */}
        <Select value={period} onValueChange={(value) => setPeriod(value as CarbonPeriod)}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="daily">Daily</SelectItem>
            <SelectItem value="weekly">Weekly</SelectItem>
            <SelectItem value="monthly">Monthly</SelectItem>
            <SelectItem value="yearly">Yearly</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Error message */}
      {error && (
        <Card className="border-red-200 bg-red-50 dark:bg-red-950 dark:border-red-800">
          <CardContent className="pt-6">
            <p className="text-sm text-red-800 dark:text-red-200">{error}</p>
          </CardContent>
        </Card>
      )}

      {/* Main Overview */}
      <CarbonOverview stats={stats} isLoading={isLoading} />

      {/* Charts Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Historical Chart */}
        <CarbonChart stats={stats} isLoading={isLoading} period={period} />

        {/* Activity Breakdown */}
        <ActivityBreakdown stats={stats} isLoading={isLoading} />
      </div>

      {/* Device Breakdown */}
      <DeviceBreakdown stats={stats} isLoading={isLoading} />

      {/* Recommendations */}
      <RecommendationsSection stats={stats} isLoading={isLoading} />

      {/* CO₂ Tracking Panel (tendencias, equivalencias, comparaciones) */}
      <CO2TrackingPanel />

      {/* Info Box */}
      <Card className="bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800">
        <CardContent className="pt-6">
          <div className="space-y-2">
            <h3 className="font-semibold text-blue-900 dark:text-blue-100">
              About Carbon Tracking
            </h3>
            <p className="text-sm text-blue-800 dark:text-blue-200">
              ByeBut tracks CO₂ saved through efficient device usage. When you reduce screen time,
              optimize brightness, or enable power-saving modes, we calculate the environmental
              impact compared to average usage. Every kilogram of CO₂ saved is equivalent to
              planting trees and reducing your carbon footprint.
            </p>
            <p className="text-xs text-blue-700 dark:text-blue-300 pt-2">
              Learn more about our carbon calculation methodology →
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function CarbonPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <CarbonDashboardContent />
    </Suspense>
  );
}

/**
 * Loading state while fetching data
 */
function LoadingState() {
  return (
    <div className="space-y-6">
      <div className="h-10 bg-muted rounded animate-pulse" />
      <div className="grid gap-6">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-80 bg-muted rounded animate-pulse" />
        ))}
      </div>
    </div>
  );
}
