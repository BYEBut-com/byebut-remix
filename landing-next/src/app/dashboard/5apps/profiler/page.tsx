'use client';

import React, { useEffect, useState } from 'react';

interface ProfilerMetrics {
  active_profilers: number;
  total_samples: number;
  avg_latency_ms?: number;
  p99_latency_ms?: number;
}

export default function ProfilerDashboard() {
  const [metrics, setMetrics] = useState<ProfilerMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchMetrics = async () => {
      try {
        const response = await fetch('http://localhost:8080/api/v1/apps/profiler/metrics');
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
      <h1 className="text-3xl font-bold text-white">⚡ Performance Profiler</h1>

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : error ? (
        <div className="bg-red-900 border border-red-700 rounded-lg p-6 text-red-100">
          <strong>Error:</strong> {error}
        </div>
      ) : metrics ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
            <h3 className="text-lg font-semibold text-purple-400 mb-4">Active Profilers</h3>
            <div className="text-4xl font-bold text-white">{metrics.active_profilers}</div>
          </div>

          <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
            <h3 className="text-lg font-semibold text-purple-400 mb-4">Total Samples</h3>
            <div className="text-4xl font-bold text-white">{metrics.total_samples}</div>
          </div>

          <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
            <h3 className="text-lg font-semibold text-purple-400 mb-4">Avg Latency</h3>
            <div className="text-4xl font-bold text-white">
              {(metrics.avg_latency_ms ?? 0).toFixed(2)}ms
            </div>
          </div>

          <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
            <h3 className="text-lg font-semibold text-purple-400 mb-4">P99 Latency</h3>
            <div className="text-4xl font-bold text-white">
              {(metrics.p99_latency_ms ?? 0).toFixed(2)}ms
            </div>
          </div>
        </div>
      ) : null}

      <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
        <h3 className="text-lg font-semibold text-white mb-4">ℹ️ About Performance Profiler</h3>
        <p className="text-gray-300">
          The Performance Profiler continuously monitors system performance, tracks latency
          percentiles, and collects detailed profiling data for optimization.
        </p>
      </div>
    </div>
  );
}
