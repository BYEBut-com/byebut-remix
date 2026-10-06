'use client';

import { useState, useEffect } from 'react';
import { Search, AlertTriangle, CheckCircle, XCircle, Play, RefreshCw } from 'lucide-react';

interface DiscoveredNeed {
  id: string;
  need_type: string;
  severity: string;
  description: string;
  impact: number;
  auto_fixable: boolean;
  suggested_action: string;
  location?: string;
}

interface DiscoverySummary {
  total: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
}

export default function AutoDiscoveryPanel() {
  const [needs, setNeeds] = useState<DiscoveredNeed[]>([]);
  const [summary, setSummary] = useState<DiscoverySummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>('all');

  const apiUrl = process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || 'http://localhost:8080';

  const runAutoDiscovery = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`${apiUrl}/api/v1/autonomous/auto-discover`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target_path: '.' }),
      });

      if (!response.ok) throw new Error('Auto-discovery failed');

      const data = await response.json();
      if (data.success && data.result) {
        setNeeds(data.result.needs || []);
        setSummary(data.result.summary || null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run auto-discovery');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runAutoDiscovery();
  }, []);

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical':
        return 'bg-red-900 text-red-100 border-red-700';
      case 'high':
        return 'bg-orange-900 text-orange-100 border-orange-700';
      case 'medium':
        return 'bg-yellow-900 text-yellow-100 border-yellow-700';
      case 'low':
        return 'bg-blue-900 text-blue-100 border-blue-700';
      default:
        return 'bg-gray-900 text-gray-100 border-gray-700';
    }
  };

  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case 'critical':
      case 'high':
        return <AlertTriangle size={16} />;
      case 'medium':
        return <AlertTriangle size={16} />;
      case 'low':
        return <CheckCircle size={16} />;
      default:
        return <XCircle size={16} />;
    }
  };

  const filteredNeeds = needs.filter((need) =>
    filter === 'all' ? true : need.severity === filter
  );

  return (
    <div className="p-6 bg-gray-900 text-gray-100 min-h-screen">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-3">
              <Search className="text-purple-400" />
              Auto-Discovery
            </h1>
            <p className="text-gray-400 mt-2">
              Automatically detect needs, gaps, and technical debt
            </p>
          </div>
          <button
            onClick={runAutoDiscovery}
            disabled={loading}
            className="bg-purple-600 hover:bg-purple-700 disabled:bg-purple-800 text-white px-6 py-3 rounded-lg font-semibold transition flex items-center gap-2"
          >
            {loading ? <RefreshCw size={18} className="animate-spin" /> : <Play size={18} />}
            {loading ? 'Scanning...' : 'Run Discovery'}
          </button>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-900 border border-red-700 text-red-100 rounded">
            {error}
          </div>
        )}

        {/* Summary Cards */}
        {summary && (
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-8">
            <div className="bg-gray-800 rounded-lg border border-gray-700 p-4">
              <div className="text-2xl font-bold text-gray-100">{summary.total}</div>
              <div className="text-sm text-gray-400">Total</div>
            </div>
            <div className="bg-red-900 rounded-lg border border-red-700 p-4">
              <div className="text-2xl font-bold text-red-100">{summary.critical}</div>
              <div className="text-sm text-red-200">Critical</div>
            </div>
            <div className="bg-orange-900 rounded-lg border border-orange-700 p-4">
              <div className="text-2xl font-bold text-orange-100">{summary.high}</div>
              <div className="text-sm text-orange-200">High</div>
            </div>
            <div className="bg-yellow-900 rounded-lg border border-yellow-700 p-4">
              <div className="text-2xl font-bold text-yellow-100">{summary.medium}</div>
              <div className="text-sm text-yellow-200">Medium</div>
            </div>
            <div className="bg-blue-900 rounded-lg border border-blue-700 p-4">
              <div className="text-2xl font-bold text-blue-100">{summary.low}</div>
              <div className="text-sm text-blue-200">Low</div>
            </div>
          </div>
        )}

        {/* Filter */}
        <div className="mb-6 flex gap-2">
          {['all', 'critical', 'high', 'medium', 'low'].map((severity) => (
            <button
              key={severity}
              onClick={() => setFilter(severity)}
              className={`px-4 py-2 rounded-lg font-semibold transition ${
                filter === severity
                  ? 'bg-purple-600 text-white'
                  : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
              }`}
            >
              {severity.charAt(0).toUpperCase() + severity.slice(1)}
            </button>
          ))}
        </div>

        {/* Needs List */}
        {filteredNeeds.length === 0 ? (
          <div className="bg-gray-800 rounded-lg border border-gray-700 p-12 text-center">
            <Search size={48} className="mx-auto text-gray-600 mb-4" />
            <p className="text-gray-400">No needs detected</p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredNeeds.map((need, index) => (
              <div
                key={`${need.location ?? need.id}:${need.id}:${index}`}
                className="bg-gray-800 rounded-lg border border-gray-700 hover:border-gray-600 transition overflow-hidden"
              >
                <div className="p-6">
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <span
                          className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-semibold border ${getSeverityColor(
                            need.severity
                          )}`}
                        >
                          {getSeverityIcon(need.severity)} {need.severity}
                        </span>
                        <span className="text-sm text-gray-400 bg-gray-900 px-2 py-1 rounded">
                          {need.need_type}
                        </span>
                      </div>
                      <p className="text-gray-200">{need.description}</p>
                    </div>
                    <div className="ml-4 text-right">
                      <p className="text-sm text-gray-400">
                        Impact:{' '}
                        <span className="font-semibold text-gray-200">
                          {(need.impact * 100).toFixed(0)}%
                        </span>
                      </p>
                      {need.location && (
                        <p className="text-xs text-gray-500 mt-1">{need.location}</p>
                      )}
                    </div>
                  </div>

                  {/* Suggested Action */}
                  <div className="p-3 bg-gray-900 rounded text-sm">
                    <p className="text-gray-300">
                      💡 <span className="font-semibold">Suggested:</span> {need.suggested_action}
                    </p>
                  </div>

                  {/* Auto-Fixable Badge */}
                  {need.auto_fixable && (
                    <div className="mt-3">
                      <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-semibold bg-green-900 text-green-100 border border-green-700">
                        <CheckCircle size={14} />
                        Auto-Fixable
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
