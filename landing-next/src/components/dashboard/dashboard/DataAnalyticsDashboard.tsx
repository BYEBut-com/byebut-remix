'use client';

import { useState } from 'react';
import { BarChart3, TrendingUp, Target, Users, Clock, Shield, AlertTriangle } from 'lucide-react';

interface AnalyticsData {
  category: string;
  current: number;
  previous: number;
  change: number;
  benchmark: number;
}

export default function DataAnalyticsDashboard() {
  const [selectedPeriod, setSelectedPeriod] = useState<'7d' | '30d' | '90d' | '1y'>('30d');
  const [loading, setLoading] = useState(false);

  const analyticsData: AnalyticsData[] = [
    {
      category: 'Productividad',
      current: 0.82,
      previous: 0.75,
      change: 9.3,
      benchmark: 0.68,
    },
    {
      category: 'Foco',
      current: 0.78,
      previous: 0.70,
      change: 11.4,
      benchmark: 0.65,
    },
    {
      category: 'Burnout Risk',
      current: 0.25,
      previous: 0.30,
      change: -16.7,
      benchmark: 0.35,
    },
    {
      category: 'Distracciones',
      current: 0.22,
      previous: 0.28,
      change: -21.4,
      benchmark: 0.30,
    },
  ];

  return (
    <div className="bg-white rounded-xl shadow-lg p-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-lg">
            <BarChart3 className="w-6 h-6 text-white" />
          </div>
          <div>
            <h3 className="text-xl font-bold text-gray-900">Analytics de Bienestar Digital</h3>
            <p className="text-sm text-gray-600">Métricas comparativas con la industria</p>
          </div>
        </div>
        <div className="flex gap-2">
          {(['7d', '30d', '90d', '1y'] as const).map((period) => (
            <button
              key={period}
              onClick={() => setSelectedPeriod(period)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                selectedPeriod === period
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {period === '7d' ? '7 días' : period === '30d' ? '30 días' : period === '90d' ? '90 días' : '1 año'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {analyticsData.map((data) => (
          <div
            key={data.category}
            className={`p-4 rounded-xl border-2 ${
              data.current >= data.benchmark
                ? 'border-emerald-200 bg-emerald-50'
                : 'border-red-200 bg-red-50'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-700">{data.category}</span>
              <div className={`flex items-center gap-1 text-xs font-bold ${
                data.change >= 0 ? 'text-emerald-600' : 'text-red-600'
              }`}>
                {data.change >= 0 ? <TrendingUp className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                {Math.abs(data.change).toFixed(1)}%
              </div>
            </div>
            <div className="text-3xl font-bold text-gray-900 mb-1">
              {(data.current * 100).toFixed(0)}%
            </div>
            <div className="text-xs text-gray-600 mb-2">
              vs industria: {(data.benchmark * 100).toFixed(0)}%
            </div>
            <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  data.current >= data.benchmark ? 'bg-emerald-500' : 'bg-red-500'
                }`}
                style={{ width: `${(data.current / 1.0) * 100}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl border border-blue-200">
          <div className="flex items-center gap-2 mb-3">
            <Target className="w-5 h-5 text-blue-600" />
            <h4 className="font-semibold text-gray-900">Objetivos vs Industria</h4>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-700">Productividad</span>
              <span className="text-sm font-bold text-blue-600">Top 15%</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-700">Foco</span>
              <span className="text-sm font-bold text-emerald-600">Top 20%</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-700">Burnout Risk</span>
              <span className="text-sm font-bold text-emerald-600">Top 30%</span>
            </div>
          </div>
        </div>

        <div className="p-4 bg-gradient-to-r from-purple-50 to-pink-50 rounded-xl border border-purple-200">
          <div className="flex items-center gap-2 mb-3">
            <Users className="w-5 h-5 text-purple-600" />
            <h4 className="font-semibold text-gray-900">Comparación con Peers</h4>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-700">Mejor que 75% de empresas similares</span>
            <span className="text-sm font-bold text-purple-600">🏆</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-700">Data points: 1,500</span>
              <span className="text-sm font-bold text-purple-600">📊</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-700">Confianza: 95%</span>
              <span className="text-sm font-bold text-purple-600">🔒</span>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6 p-4 bg-gradient-to-r from-amber-50 to-orange-50 rounded-xl border border-amber-200">
        <div className="flex items-center gap-2 mb-2">
          <Clock className="w-5 h-5 text-amber-600" />
          <h4 className="font-semibold text-gray-900">Última actualización</h4>
        </div>
        <p className="text-sm text-gray-700">
          Datos actualizados hace 2 horas. Próxima actualización: 6 horas.
        </p>
      </div>
    </div>
  );
}
