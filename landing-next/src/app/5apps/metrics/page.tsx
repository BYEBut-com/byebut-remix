'use client';

import React, { useState, useEffect } from 'react';

interface MetricsData {
  error_rate: number;
  metrics_count: number;
  total_errors: number;
  total_requests: number;
}

export default function MetricsDashboard() {
  const [metrics, setMetrics] = useState<MetricsData>({
    total_requests: 45320,
    error_rate: 0.0023,
    total_errors: 104,
    metrics_count: 1247,
  });

  useEffect(() => {
    const interval = setInterval(() => {
      setMetrics((prev) => ({
        ...prev,
        total_requests: prev.total_requests + Math.floor(Math.random() * 50),
        total_errors: Math.random() > 0.95 ? prev.total_errors + 1 : prev.total_errors,
        metrics_count: prev.metrics_count + Math.floor(Math.random() * 5),
        error_rate: Math.random() * 0.005,
      }));
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold text-white">📈 Metrics Dashboard</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
          <h3 className="text-lg font-semibold text-green-400 mb-4">Total Requests</h3>
          <div className="text-4xl font-bold text-white">{metrics.total_requests}</div>
        </div>
        <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
          <h3 className="text-lg font-semibold text-green-400 mb-4">Error Rate</h3>
          <div className="text-4xl font-bold text-white">
            {(metrics.error_rate * 100).toFixed(3)}%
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
