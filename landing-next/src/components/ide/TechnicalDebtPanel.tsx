'use client';

import { useState, useEffect } from 'react';
import { TrendingUp, AlertTriangle, Clock, DollarSign, BarChart3 } from 'lucide-react';

interface DebtItem {
  id: string;
  category: string;
  severity: string;
  description: string;
  location: string;
  estimated_effort_hours: number;
  estimated_cost: number;
  impact: number;
  detected_at: string;
  status: string;
}

interface DebtSummary {
  total_items: number;
  total_effort_hours: number;
  total_cost: number;
  by_severity: Record<string, number>;
  by_category: Record<string, number>;
}

interface ModuleDebt {
  module_name: string;
  debt_count: number;
  total_effort_hours: number;
  debt_score: number;
}

export default function TechnicalDebtPanel() {
  const [debtItems, setDebtItems] = useState<DebtItem[]>([]);
  const [summary, setSummary] = useState<DebtSummary | null>(null);
  const [byModule, setByModule] = useState<ModuleDebt[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apiUrl = process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || 'http://localhost:8080';

  const trackTechnicalDebt = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`${apiUrl}/api/v1/autonomous/technical-debt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target_path: '.' }),
      });

      if (!response.ok) throw new Error('Technical debt tracking failed');

      const data = await response.json();
      if (data.success && data.result) {
        setDebtItems(data.result.debt_items || []);
        setSummary(data.result.summary || null);
        setByModule(Object.values(data.result.by_module || {}));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to track technical debt');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    trackTechnicalDebt();
  }, []);

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'high':
        return 'bg-red-900 text-red-100 border-red-700';
      case 'medium':
        return 'bg-yellow-900 text-yellow-100 border-yellow-700';
      case 'low':
        return 'bg-blue-900 text-blue-100 border-blue-700';
      default:
        return 'bg-gray-900 text-gray-100 border-gray-700';
    }
  };

  return (
    <div className="p-6 bg-gray-900 text-gray-100 min-h-screen">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-3">
              <TrendingUp className="text-orange-400" />
              Technical Debt Tracker
            </h1>
            <p className="text-gray-400 mt-2">
              Track and prioritize technical debt across the codebase
            </p>
          </div>
          <button
            onClick={trackTechnicalDebt}
            disabled={loading}
            className="bg-orange-600 hover:bg-orange-700 disabled:bg-orange-800 text-white px-6 py-3 rounded-lg font-semibold transition"
          >
            {loading ? 'Tracking...' : 'Refresh Debt'}
          </button>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-900 border border-red-700 text-red-100 rounded">
            {error}
          </div>
        )}

        {/* Summary Cards */}
        {summary && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
            <div className="bg-gray-800 rounded-lg border border-gray-700 p-4">
              <div className="flex items-center gap-2 mb-2">
                <AlertTriangle className="text-orange-400" size={20} />
                <div className="text-sm text-gray-400">Total Items</div>
              </div>
              <div className="text-2xl font-bold text-gray-100">{summary.total_items}</div>
            </div>
            <div className="bg-gray-800 rounded-lg border border-gray-700 p-4">
              <div className="flex items-center gap-2 mb-2">
                <Clock className="text-blue-400" size={20} />
                <div className="text-sm text-gray-400">Effort Hours</div>
              </div>
              <div className="text-2xl font-bold text-gray-100">
                {summary.total_effort_hours.toFixed(1)}h
              </div>
            </div>
            <div className="bg-gray-800 rounded-lg border border-gray-700 p-4">
              <div className="flex items-center gap-2 mb-2">
                <DollarSign className="text-green-400" size={20} />
                <div className="text-sm text-gray-400">Est. Cost</div>
              </div>
              <div className="text-2xl font-bold text-gray-100">
                ${summary.total_cost.toFixed(0)}
              </div>
            </div>
            <div className="bg-gray-800 rounded-lg border border-gray-700 p-4">
              <div className="flex items-center gap-2 mb-2">
                <BarChart3 className="text-purple-400" size={20} />
                <div className="text-sm text-gray-400">Avg Impact</div>
              </div>
              <div className="text-2xl font-bold text-gray-100">
                {debtItems.length > 0
                  ? (
                      (debtItems.reduce((acc, item) => acc + item.impact, 0) / debtItems.length) *
                      100
                    ).toFixed(0)
                  : 0}
                %
              </div>
            </div>
          </div>
        )}

        {/* By Module */}
        {byModule.length > 0 && (
          <div className="mb-8">
            <h2 className="text-xl font-bold mb-4 text-gray-200">Debt by Module</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {byModule.map((module) => (
                <div
                  key={module.module_name}
                  className="bg-gray-800 rounded-lg border border-gray-700 p-4"
                >
                  <div className="flex justify-between items-center mb-2">
                    <h3 className="font-semibold text-gray-200">{module.module_name}</h3>
                    <span
                      className={`px-2 py-1 rounded text-sm ${
                        module.debt_score > 50
                          ? 'bg-red-900 text-red-100'
                          : module.debt_score > 25
                            ? 'bg-yellow-900 text-yellow-100'
                            : 'bg-green-900 text-green-100'
                      }`}
                    >
                      Score: {module.debt_score.toFixed(0)}
                    </span>
                  </div>
                  <div className="text-sm text-gray-400">
                    {module.debt_count} items • {module.total_effort_hours.toFixed(1)}h
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Debt Items List */}
        {debtItems.length === 0 ? (
          <div className="bg-gray-800 rounded-lg border border-gray-700 p-12 text-center">
            <TrendingUp size={48} className="mx-auto text-gray-600 mb-4" />
            <p className="text-gray-400">No technical debt detected</p>
          </div>
        ) : (
          <div>
            <h2 className="text-xl font-bold mb-4 text-gray-200">Debt Items</h2>
            <div className="space-y-4">
              {debtItems.map((item, index) => (
                <div
                  key={`${item.id}:${index}`}
                  className="bg-gray-800 rounded-lg border border-gray-700 hover:border-gray-600 transition overflow-hidden"
                >
                  <div className="p-6">
                    <div className="flex justify-between items-start mb-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <span
                            className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-semibold border ${getSeverityColor(
                              item.severity
                            )}`}
                          >
                            {item.severity}
                          </span>
                          <span className="text-sm text-gray-400 bg-gray-900 px-2 py-1 rounded">
                            {item.category}
                          </span>
                        </div>
                        <p className="text-gray-200">{item.description}</p>
                      </div>
                      <div className="ml-4 text-right">
                        <p className="text-sm text-gray-400">
                          <Clock size={14} className="inline mr-1" />
                          {item.estimated_effort_hours.toFixed(1)}h
                        </p>
                        <p className="text-sm text-gray-400 mt-1">
                          <DollarSign size={14} className="inline mr-1" />$
                          {item.estimated_cost.toFixed(0)}
                        </p>
                      </div>
                    </div>

                    <div className="text-xs text-gray-500">{item.location}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
