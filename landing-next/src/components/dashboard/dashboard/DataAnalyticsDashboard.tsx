'use client';

import { useEffect, useState } from 'react';
import { BarChart3, TrendingUp, AlertTriangle } from 'lucide-react';

interface AnalyticsData {
  category: string;
  value: number;
  unit: string;
  trend: 'improving' | 'declining' | 'stable';
}

interface DataAnalyticsDashboardProps {
  organizationId?: string;
}

interface AnalyticsSummary {
  productivity?: { productivityScore: number; trend: AnalyticsData['trend'] };
  burnout?: { score: number; riskLevel: string };
  esg?: { overallScore: number; trend: AnalyticsData['trend'] };
}

export default function DataAnalyticsDashboard({ organizationId }: DataAnalyticsDashboardProps) {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadSummary = async () => {
      if (!organizationId) {
        setError('No hay una organización seleccionada.');
        setLoading(false);
        return;
      }

      try {
        const token = localStorage.getItem('token');
        if (!token) throw new Error('Sesión no disponible');

        const response = await fetch(`/api/dashboard-analytics/${organizationId}/summary`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok) throw new Error('No se pudieron cargar las métricas');

        setSummary(await response.json());
      } catch (loadError) {
        console.error('[DataAnalyticsDashboard] Error loading metrics:', loadError);
        setError('No se pudieron cargar las métricas desde el backend.');
      } finally {
        setLoading(false);
      }
    };

    loadSummary();
  }, [organizationId]);

  if (loading) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-6">Cargando métricas...</div>
    );
  }

  if (error || !summary) {
    return (
      <div className="rounded-xl border border-red-200 bg-white p-6">
        <h3 className="text-lg font-semibold text-red-700">Analytics no disponibles</h3>
        <p className="mt-2 text-sm text-gray-600">{error || 'No hay datos para mostrar.'}</p>
      </div>
    );
  }

  const analyticsData: AnalyticsData[] = [
    ...(summary.productivity
      ? [
          {
            category: 'Productividad',
            value: summary.productivity.productivityScore,
            unit: '%',
            trend: summary.productivity.trend,
          },
        ]
      : []),
    ...(summary.burnout
      ? [
          {
            category: `Riesgo de burnout (${summary.burnout.riskLevel})`,
            value: summary.burnout.score,
            unit: '%',
            trend: summary.burnout.score > 50 ? ('declining' as const) : ('stable' as const),
          },
        ]
      : []),
    ...(summary.esg
      ? [{ category: 'ESG', value: summary.esg.overallScore, unit: '%', trend: summary.esg.trend }]
      : []),
  ];

  if (analyticsData.length === 0) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-6">
        No hay métricas disponibles para este período.
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl shadow-lg p-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-lg">
            <BarChart3 className="w-6 h-6 text-white" />
          </div>
          <div>
            <h3 className="text-xl font-bold text-gray-900">Analytics de Bienestar Digital</h3>
            <p className="text-sm text-gray-600">Métricas calculadas con tus datos disponibles</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {analyticsData.map((data) => (
          <div key={data.category} className="rounded-xl border-2 border-gray-200 bg-gray-50 p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-700">{data.category}</span>
              <div
                className={`flex items-center gap-1 text-xs font-bold ${
                  data.trend === 'improving' ? 'text-emerald-600' : 'text-gray-500'
                }`}
              >
                {data.trend === 'improving' ? (
                  <TrendingUp className="w-4 h-4" />
                ) : (
                  <AlertTriangle className="w-4 h-4" />
                )}
                {data.trend}
              </div>
            </div>
            <div className="text-3xl font-bold text-gray-900 mb-1">
              {data.value.toFixed(0)}
              {data.unit}
            </div>
            <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{ width: `${Math.min(Math.max(data.value, 0), 100)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
