'use client';

import React, { useEffect, useState } from 'react';

interface CacheMetrics {
  entries: number;
  evictions: number;
  hit_rate: number;
  hits: number;
  max_size_bytes: number;
  misses: number;
  policy: string;
  size_bytes: number;
}

export default function CacheManagerDashboard() {
  const [metrics, setMetrics] = useState<CacheMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchMetrics = async () => {
      try {
        const response = await fetch('http://localhost:8080/api/v1/apps/cache/metrics');
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        setMetrics(data.value || data);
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
      <h1 className="text-3xl font-bold text-white">💾 Cache Manager</h1>

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : error ? (
        <div className="bg-red-900 border border-red-700 rounded-lg p-6 text-red-100">
          <strong>Error:</strong> {error}
        </div>
      ) : metrics ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
            <h3 className="text-lg font-semibold text-blue-400 mb-4">Entries</h3>
            <div className="text-4xl font-bold text-white">{metrics.entries ?? 0}</div>
          </div>

          <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
            <h3 className="text-lg font-semibold text-blue-400 mb-4">Hit Rate</h3>
            <div className="text-4xl font-bold text-white">
              {((metrics.hit_rate ?? 0) * 100).toFixed(1)}%
            </div>
          </div>

          <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
            <h3 className="text-lg font-semibold text-blue-400 mb-4">Size Used</h3>
            <div className="text-4xl font-bold text-white">
              {((metrics.size_bytes ?? 0) / 1024 / 1024).toFixed(2)} MB
            </div>
            <div className="text-sm text-gray-400 mt-2">
              / {((metrics.max_size_bytes ?? 104857600) / 1024 / 1024).toFixed(0)} MB
            </div>
          </div>

          <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
            <h3 className="text-lg font-semibold text-blue-400 mb-4">Policy</h3>
            <div className="text-2xl font-bold text-white">{metrics.policy ?? 'LRU'}</div>
          </div>

          <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
            <h3 className="text-lg font-semibold text-blue-400 mb-4">Hits</h3>
            <div className="text-4xl font-bold text-white">{metrics.hits ?? 0}</div>
          </div>

          <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
            <h3 className="text-lg font-semibold text-blue-400 mb-4">Misses</h3>
            <div className="text-4xl font-bold text-white">{metrics.misses ?? 0}</div>
          </div>

          <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
            <h3 className="text-lg font-semibold text-blue-400 mb-4">Evictions</h3>
            <div className="text-4xl font-bold text-white">{metrics.evictions ?? 0}</div>
          </div>
        </div>
      ) : null}

      <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
        <h3 className="text-lg font-semibold text-white mb-4">ℹ️ About Cache Manager</h3>
        <p className="text-gray-300">
          The Cache Manager is a high-performance in-memory caching system built in Rust. It uses
          LRU eviction policy and provides real-time metrics on cache performance.
        </p>
      </div>
    </div>
  );
}
