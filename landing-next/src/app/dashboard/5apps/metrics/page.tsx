'use client';

import React, { useEffect, useState } from 'react';

interface MetricsData {
  error_rate: number;
  metrics_count: number;
  total_errors: number;
  total_requests: number;
}

export default function MetricsDashboard() {
  const [metrics, setMetrics] = useState<MetricsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchMetrics = async () => {
      try {
        const response = await fetch('http://localhost:8080/api/v1/apps/metrics/list');
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        setMetrics(data);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error');
      } finally {
        setLoading(false);
      }
    };

    fetchMetrics();
    const interval = setInterval(fetchMetrics, 3000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold text-white">📈 Metrics Dashboard</h1>

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : error ? (
        <div className="bg-red-900 border border-red-700 rounded-lg p-6 text-red-100">
          <strong>Error:</strong> {error}
        </div>
      ) : metrics ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
            <h3 className="text-lg font-semibold text-green-400 mb-4">Total Requests</h3>
            <div className="text-4xl font-bold text-white">{metrics.total_requests}</div>
          </div>

          <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
            <h3 className="text-lg font-semibold text-green-400 mb-4">Error Rate</h3>
            <div className="text-4xl font-bold text-white">
              {(metrics.error_rate * 100).toFixed(2)}%
            </div>
          </div>

          <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
            <h3 className="text-lg font-semibold text-green-400 mb-4">Total Errors</h3>
            <div className="text-4xl font-bold text-white">{metrics.total_errors}</div>
          </div>

          <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
            <h3 className="text-lg font-semibold text-green-400 mb-4">Metrics Count</h3>
            <div className="text-4xl font-bold text-white">{metrics.metrics_count}</div>
          </div>
        </div>
      ) : null}

      <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
        <h3 className="text-lg font-semibold text-white mb-4">ℹ️ About Metrics Dashboard</h3>
        <p className="text-gray-300">
          The Metrics Dashboard aggregates telemetry from all system components, tracking request
          volumes, error rates, and custom application metrics.
        </p>
      </div>
    </div>
  );
}
