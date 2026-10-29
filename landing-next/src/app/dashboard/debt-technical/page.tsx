// BYEBUT PROPRIETARY - TRADE SECRET
// Technical Debt Dashboard

'use client';

import { useState, useEffect } from 'react';

interface DebtMetrics {
  total_debt_items: number;
  crash_risk_count: number;
  performance_count: number;
  security_count: number;
  maintainability_count: number;
  estimated_remediation_roi: number;
  estimated_hours: number;
  business_hours_at_risk: number;
}

interface DebtItem {
  file_path: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  category: string;
  description: string;
  auto_applicable: boolean;
  roi: number;
}

export default function TechnicalDebtDashboard() {
  const [metrics, setMetrics] = useState<DebtMetrics | null>(null);
  const [debtItems, setDebtItems] = useState<DebtItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDebtMetrics();
  }, []);

  const fetchDebtMetrics = async () => {
    try {
      // En producción, esto llamaría al prediction sidecar
      // Por ahora, simulamos datos
      const mockMetrics: DebtMetrics = {
        total_debt_items: 33,
        crash_risk_count: 32,
        performance_count: 1,
        security_count: 0,
        maintainability_count: 0,
        estimated_remediation_roi: 8.75,
        estimated_hours: 8.75,
        business_hours_at_risk: 49.5,
      };

      const mockItems: DebtItem[] = [
        {
          file_path: 'prediction_hub/src/prediction_engine.rs',
          severity: 'high',
          category: 'crash_risk',
          description: 'unwrap() usage in test path',
          auto_applicable: true,
          roi: 6.5,
        },
        {
          file_path: 'sidecar_core/src/main.rs',
          severity: 'medium',
          category: 'crash_risk',
          description: 'unwrap() in authentication flow',
          auto_applicable: true,
          roi: 5.2,
        },
      ];

      setMetrics(mockMetrics);
      setDebtItems(mockItems);
    } catch (error) {
      console.error('Error fetching debt metrics:', error);
    } finally {
      setLoading(false);
    }
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical':
        return 'text-red-600 bg-red-100';
      case 'high':
        return 'text-orange-600 bg-orange-100';
      case 'medium':
        return 'text-yellow-600 bg-yellow-100';
      case 'low':
        return 'text-green-600 bg-green-100';
      default:
        return 'text-gray-600 bg-gray-100';
    }
  };

  if (loading) {
    return (
      <div className="p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-200 rounded w-1/4"></div>
          <div className="h-32 bg-gray-200 rounded"></div>
        </div>
      </div>
    );
  }

  if (!metrics) {
    return (
      <div className="p-8">
        <div className="text-red-600">Error loading debt metrics</div>
      </div>
    );
  }

  return (
    <div className="p-8 space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Technical Debt Dashboard</h1>
        <p className="text-gray-600 mt-2">DIANA - Debt Intelligence & Remediation Analysis</p>
      </div>

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-blue-500">
          <div className="text-sm text-gray-600">Total Debt Items</div>
          <div className="text-3xl font-bold text-gray-900">{metrics.total_debt_items}</div>
        </div>

        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-red-500">
          <div className="text-sm text-gray-600">Crash Risk</div>
          <div className="text-3xl font-bold text-red-600">{metrics.crash_risk_count}</div>
        </div>

        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-green-500">
          <div className="text-sm text-gray-600">Remediation ROI</div>
          <div className="text-3xl font-bold text-green-600">
            {metrics.estimated_remediation_roi.toFixed(2)}
          </div>
        </div>

        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-purple-500">
          <div className="text-sm text-gray-600">Est. Hours</div>
          <div className="text-3xl font-bold text-purple-600">
            {metrics.estimated_hours.toFixed(1)}
          </div>
        </div>
      </div>

      {/* Debt Items Table */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b">
          <h2 className="text-xl font-semibold">High ROI Debt Items</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  File
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Severity
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Category
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  ROI
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Auto-Applicable
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {debtItems.map((item, index) => (
                <tr key={index}>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {item.file_path}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span
                      className={`px-2 py-1 rounded-full text-xs font-medium ${getSeverityColor(item.severity)}`}
                    >
                      {item.severity}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {item.category}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-green-600">
                    {item.roi.toFixed(2)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {item.auto_applicable ? (
                      <span className="text-green-600">✓ Yes</span>
                    ) : (
                      <span className="text-gray-400">No</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recommendations */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
        <h3 className="text-lg font-semibold text-blue-900 mb-2">Recommendations</h3>
        <ul className="list-disc list-inside space-y-2 text-blue-800">
          <li>Auto-apply patches for items with ROI &gt; 5.0</li>
          <li>Prioritize crash risk items first</li>
          <li>Schedule technical debt sprint for {metrics.estimated_hours.toFixed(1)} hours</li>
          <li>Enable DIANA auto-remediation in CI/CD</li>
        </ul>
      </div>
    </div>
  );
}
