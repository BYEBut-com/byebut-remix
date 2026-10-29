'use client';

import { Leaf, Download } from 'lucide-react';
import { ESGMetrics } from '@/types/sector-shared';

interface ESGMetricsCardProps {
  data: ESGMetrics;
  title?: string;
  showDownloadButton?: boolean;
  onDownloadReport?: () => void;
  className?: string;
  compact?: boolean;
}

export function ESGMetricsCard({
  data,
  title = 'ESG Reporting',
  showDownloadButton = true,
  onDownloadReport,
  className = '',
  compact = false,
}: ESGMetricsCardProps) {
  const complianceColor = {
    compliant: 'text-green-900 bg-green-50',
    'non-compliant': 'text-red-900 bg-red-50',
    pending: 'text-yellow-900 bg-yellow-50',
    certified: 'text-emerald-900 bg-emerald-50',
  }[data.complianceStatus];

  if (compact) {
    return (
      <div className={`bg-white rounded-lg shadow p-4 ${className}`}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-900 flex items-center">
            <Leaf className="w-4 h-4 mr-2" />
            {title}
          </h3>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-green-50 rounded p-2">
            <div className="text-xs text-green-700">ESG Score</div>
            <div className="text-lg font-bold text-green-900">{data.score}/100</div>
          </div>
          <div className="bg-blue-50 rounded p-2">
            <div className="text-xs text-blue-700">Carbon</div>
            <div className="text-lg font-bold text-blue-900">{data.carbonFootprint}t</div>
          </div>
          <div className={`rounded p-2 ${complianceColor}`}>
            <div className="text-xs opacity-70">Status</div>
            <div className="text-lg font-bold capitalize">{data.complianceStatus}</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`bg-white rounded-lg shadow p-6 ${className}`}>
      <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
        <Leaf className="w-5 h-5 mr-2" />
        {title}
      </h2>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="bg-green-50 rounded-lg p-4">
          <div className="text-sm text-green-700 mb-1">ESG Score</div>
          <div className="text-2xl font-bold text-green-900">{data.score}/100</div>
        </div>
        <div className="bg-blue-50 rounded-lg p-4">
          <div className="text-sm text-blue-700 mb-1">Carbon Footprint</div>
          <div className="text-2xl font-bold text-blue-900">
            {data.carbonFootprint} tons CO₂
          </div>
        </div>
        <div className={`rounded-lg p-4 ${complianceColor}`}>
          <div className="text-sm mb-1 opacity-70">Compliance Status</div>
          <div className="text-2xl font-bold capitalize">{data.complianceStatus}</div>
        </div>
      </div>
      {showDownloadButton && (
        <button
          onClick={onDownloadReport}
          className="mt-4 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 flex items-center gap-2"
        >
          <Download className="w-4 h-4" />
          Download ESG Report (PDF)
        </button>
      )}
    </div>
  );
}
