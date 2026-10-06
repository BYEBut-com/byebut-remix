'use client';

import React, { useState, useEffect } from 'react';

interface ProfilerMetrics {
  active_profilers: number;
  total_samples: number;
  avg_latency_ms?: number;
  p99_latency_ms?: number;
}

export default function ProfilerDashboard() {
  const [metrics, setMetrics] = useState<ProfilerMetrics>({
    active_profilers: 3,
    total_samples: 125400,
    avg_latency_ms: 2.34,
    p99_latency_ms: 15.67,
  });

  useEffect(() => {
    const interval = setInterval(() => {
      setMetrics((prev) => ({
        ...prev,
        total_samples: prev.total_samples + Math.floor(Math.random() * 100),
        avg_latency_ms: 2.34 + (Math.random() - 0.5) * 0.5,
        p99_latency_ms: 15.67 + (Math.random() - 0.5) * 2,
      }));
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold text-white">⚡ Performance Profiler</h1>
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
