'use client';

import { useEffect, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';
import {
  DollarSign,
  TrendingUp,
  Zap,
  Target,
  BarChart3,
  ArrowUpRight,
  CheckCircle,
  AlertTriangle,
} from 'lucide-react';

interface PricingResult {
  vertical: string;
  recommendedPricing: {
    monthlyUSD: number;
    annualUSD: number;
    discountPct: number;
  };
  disruptionScore: number;
  competitivePosition: 'disruptor' | 'leader' | 'follower' | 'niche';
  reasoning: string;
  tier: 'entry' | 'growth' | 'scale';
}

export default function PricingIntelligencePage() {
  const [pricingData, setPricingData] = useState<PricingResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedVertical, setSelectedVertical] = useState<string | null>(null);
  const [seats, setSeats] = useState<number>(50);
  const [targetPosition, setTargetPosition] = useState<'disruptor' | 'leader' | 'follower' | 'niche'>('disruptor');

  useEffect(() => {
    fetchPricing();
  }, [seats, targetPosition]);

  const fetchPricing = async () => {
    setLoading(true);
    try {
      const response = await authenticatedFetch(
        `/api/v1/pricing/verticals?seats=${seats}&targetPosition=${targetPosition}`
      );
      const data = await response.json();
      setPricingData(data.data);
    } catch (error) {
      console.error('Failed to fetch pricing:', error);
    } finally {
      setLoading(false);
    }
  };

  const getPositionColor = (position: string) => {
    switch (position) {
      case 'disruptor': return 'text-purple-600 bg-purple-50';
      case 'leader': return 'text-green-600 bg-green-50';
      case 'follower': return 'text-yellow-600 bg-yellow-50';
      case 'niche': return 'text-blue-600 bg-blue-50';
      default: return 'text-gray-600 bg-gray-50';
    }
  };

  const getPositionIcon = (position: string) => {
    switch (position) {
      case 'disruptor': return <Zap className="w-4 h-4" />;
      case 'leader': return <TrendingUp className="w-4 h-4" />;
      case 'follower': return <BarChart3 className="w-4 h-4" />;
      case 'niche': return <Target className="w-4 h-4" />;
      default: return <CheckCircle className="w-4 h-4" />;
    }
  };

  const getDisruptionColor = (score: number) => {
    if (score >= 70) return 'bg-green-500';
    if (score >= 50) return 'bg-yellow-500';
    if (score >= 30) return 'bg-orange-500';
    return 'bg-red-500';
  };

  const selectedData = selectedVertical
    ? pricingData.find((p) => p.vertical === selectedVertical)
    : null;

  return (
    <div className="p-6">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">Vertical Pricing Intelligence</h1>
        <p className="text-gray-600">
          Algoritmo de pricing dinámico cuántico — combinación de tasador, predictores,
          análisis competitivo y disruption score
        </p>
      </div>

      {/* Controls */}
      <div className="bg-white rounded-lg shadow p-6 mb-8">
        <div className="grid grid-cols-3 gap-6">
          <div>
            <label className="block text-sm font-medium mb-2">Tamaño (seats)</label>
            <input
              type="number"
              value={seats}
              onChange={(e) => setSeats(parseInt(e.target.value) || 50)}
              className="w-full p-2 border rounded"
              min={1}
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-2">Posición objetivo</label>
            <select
              value={targetPosition}
              onChange={(e) => setTargetPosition(e.target.value as any)}
              className="w-full p-2 border rounded"
            >
              <option value="disruptor">Disruptor (premium)</option>
              <option value="leader">Leader</option>
              <option value="follower">Follower</option>
              <option value="niche">Niche</option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              onClick={fetchPricing}
              disabled={loading}
              className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Calculando...' : 'Recalcular'}
            </button>
          </div>
        </div>
      </div>

      {/* Grid de verticales */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
        {pricingData.map((item) => (
          <div
            key={item.vertical}
            onClick={() => setSelectedVertical(item.vertical)}
            className={`bg-white rounded-lg shadow p-6 cursor-pointer transition-all hover:shadow-lg ${
              selectedVertical === item.vertical ? 'ring-2 ring-blue-500' : ''
            }`}
          >
            <div className="flex justify-between items-start mb-4">
              <h3 className="text-lg font-bold capitalize">{item.vertical}</h3>
              <span className={`px-2 py-1 rounded text-xs font-medium ${getPositionColor(item.competitivePosition)}`}>
                {item.competitivePosition}
              </span>
            </div>

            <div className="mb-4">
              <div className="text-sm text-gray-600 mb-1">Monthly</div>
              <div className="text-2xl font-bold">${item.recommendedPricing.monthlyUSD}</div>
            </div>

            <div className="mb-4">
              <div className="text-sm text-gray-600 mb-1">Annual</div>
              <div className="text-xl font-bold">${item.recommendedPricing.annualUSD}</div>
            </div>

            <div className="mb-4">
              <div className="text-sm text-gray-600 mb-1">Disruption Score</div>
              <div className="flex items-center gap-2">
                <div className="flex-1 bg-gray-200 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full ${getDisruptionColor(item.disruptionScore)}`}
                    style={{ width: `${item.disruptionScore}%` }}
                  />
                </div>
                <span className="text-sm font-medium">{item.disruptionScore}</span>
              </div>
            </div>

            <div className="text-xs text-gray-500">
              Tier: {item.tier}
            </div>
          </div>
        ))}
      </div>

      {/* Detalle seleccionado */}
      {selectedData && (
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-2xl font-bold mb-4 capitalize">{selectedData.vertical} — Detalle</h2>

          <div className="grid grid-cols-2 gap-6 mb-6">
            <div>
              <h3 className="font-bold mb-2">Pricing</h3>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span>Monthly:</span>
                  <span className="font-bold">${selectedData.recommendedPricing.monthlyUSD}</span>
                </div>
                <div className="flex justify-between">
                  <span>Annual:</span>
                  <span className="font-bold">${selectedData.recommendedPricing.annualUSD}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tier:</span>
                  <span className="font-bold capitalize">{selectedData.tier}</span>
                </div>
              </div>
            </div>

            <div>
              <h3 className="font-bold mb-2">Posición Competitiva</h3>
              <div className={`inline-flex items-center gap-2 px-3 py-1 rounded ${getPositionColor(selectedData.competitivePosition)}`}>
                {getPositionIcon(selectedData.competitivePosition)}
                <span className="font-medium capitalize">{selectedData.competitivePosition}</span>
              </div>
            </div>
          </div>

          <div className="mb-6">
            <h3 className="font-bold mb-2">Disruption Score</h3>
            <div className="flex items-center gap-4">
              <div className="flex-1 bg-gray-200 rounded-full h-4">
                <div
                  className={`h-4 rounded-full ${getDisruptionColor(selectedData.disruptionScore)}`}
                  style={{ width: `${selectedData.disruptionScore}%` }}
                />
              </div>
              <span className="text-2xl font-bold">{selectedData.disruptionScore}/100</span>
            </div>
          </div>

          <div>
            <h3 className="font-bold mb-2">Razonamiento</h3>
            <p className="text-gray-600">{selectedData.reasoning}</p>
          </div>
        </div>
      )}
    </div>
  );
}
