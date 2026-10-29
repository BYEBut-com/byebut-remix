'use client';

import { Zap } from 'lucide-react';
import { EnergyMetrics } from '@/types/sector-shared';

interface EnergyMetricsCardProps {
  data: EnergyMetrics;
  title?: string;
  className?: string;
  compact?: boolean;
}

export function EnergyMetricsCard({
  data,
  title = 'Ahorro Energético',
  className = '',
  compact = false,
}: EnergyMetricsCardProps) {
  if (compact) {
    return (
      <div className={`bg-white rounded-lg shadow p-4 ${className}`}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-900 flex items-center">
            <Zap className="w-4 h-4 mr-2" />
            {title}
          </h3>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-green-50 rounded p-2">
            <div className="text-xs text-green-700">KWh</div>
            <div className="text-lg font-bold text-green-900">{data.kwhSaved}</div>
          </div>
          <div className="bg-blue-50 rounded p-2">
            <div className="text-xs text-blue-700">CO₂</div>
            <div className="text-lg font-bold text-blue-900">{data.co2Avoided} kg</div>
          </div>
          <div className="bg-yellow-50 rounded p-2">
            <div className="text-xs text-yellow-700">$</div>
            <div className="text-lg font-bold text-yellow-900">${data.costSavings}</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`bg-white rounded-lg shadow p-6 ${className}`}>
      <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
        <Zap className="w-5 h-5 mr-2" />
        {title}
      </h2>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="bg-green-50 rounded-lg p-4">
          <div className="text-sm text-green-700 mb-1">KWh Ahorrados (mes)</div>
          <div className="text-2xl font-bold text-green-900">{data.kwhSaved} kWh</div>
        </div>
        <div className="bg-blue-50 rounded-lg p-4">
          <div className="text-sm text-blue-700 mb-1">CO₂ Evitado (mes)</div>
          <div className="text-2xl font-bold text-blue-900">{data.co2Avoided} kg</div>
        </div>
        <div className="bg-yellow-50 rounded-lg p-4">
          <div className="text-sm text-yellow-700 mb-1">Ahorro $ (mes)</div>
          <div className="text-2xl font-bold text-yellow-900">${data.costSavings}</div>
        </div>
      </div>
    </div>
  );
}
