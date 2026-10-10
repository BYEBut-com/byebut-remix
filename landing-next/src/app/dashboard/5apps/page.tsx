'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';

interface HealthData {
  cache?: { entries: number; hit_rate: number; size_bytes: number };
  profiler?: { active_profilers: number; total_samples: number };
  metrics?: { metrics_count: number; error_rate: number };
  tasks?: { pending_tasks: number; running_tasks: number; total_completed: number };
  documents?: { total_indexed: number; last_processed: string };
  status?: string;
}

export default function Dashboard5AppsOverview() {
  const [health, setHealth] = useState<HealthData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchHealth = async () => {
      try {
        const response = await fetch('/api/v1/apps/health');
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        setHealth(data);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error');
        setHealth(null);
      } finally {
        setLoading(false);
      }
    };

    fetchHealth();
    const interval = setInterval(fetchHealth, 3000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="space-y-8">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold text-white">5 Rust Sidecar Apps</h1>
        <div
          className={`px-4 py-2 rounded-lg font-semibold ${health ? 'bg-green-900 text-green-100' : 'bg-red-900 text-red-100'}`}
        >
          {health ? '🟢 All Systems Operational' : '🔴 Connection Failed'}
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : error ? (
        <div className="bg-red-900 border border-red-700 rounded-lg p-6 text-red-100">
          <strong>Error:</strong> Failed to connect to Rust Sidecar - {error}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <Link href="/dashboard/5apps/cache">
            <div className="bg-gray-800 border border-gray-700 rounded-lg p-6 hover:border-blue-500 hover:shadow-lg hover:shadow-blue-500/20 cursor-pointer transition">
              <div className="flex justify-between items-start mb-4">
                <h2 className="text-xl font-bold text-white">💾 Cache Manager</h2>
                <span className="text-2xl">📊</span>
              </div>
              <div className="space-y-2 text-gray-300">
                <p>
                  Entries:{' '}
                  <span className="font-semibold text-blue-400">{health?.cache?.entries ?? 0}</span>
                </p>
                <p>
                  Hit Rate:{' '}
                  <span className="font-semibold text-blue-400">
                    {((health?.cache?.hit_rate ?? 0) * 100).toFixed(1)}%
                  </span>
                </p>
                <p>
                  Size:{' '}
                  <span className="font-semibold text-blue-400">
                    {((health?.cache?.size_bytes ?? 0) / 1024 / 1024).toFixed(2)} MB
                  </span>
                </p>
              </div>
            </div>
          </Link>

          <Link href="/dashboard/5apps/profiler">
            <div className="bg-gray-800 border border-gray-700 rounded-lg p-6 hover:border-purple-500 hover:shadow-lg hover:shadow-purple-500/20 cursor-pointer transition">
              <div className="flex justify-between items-start mb-4">
                <h2 className="text-xl font-bold text-white">⚡ Performance Profiler</h2>
                <span className="text-2xl">🚀</span>
              </div>
              <div className="space-y-2 text-gray-300">
                <p>
                  Active Profilers:{' '}
                  <span className="font-semibold text-purple-400">
                    {health?.profiler?.active_profilers ?? 0}
                  </span>
                </p>
                <p>
                  Total Samples:{' '}
                  <span className="font-semibold text-purple-400">
                    {health?.profiler?.total_samples ?? 0}
                  </span>
                </p>
                <p>
                  Status: <span className="font-semibold text-purple-400">Ready</span>
                </p>
              </div>
            </div>
          </Link>

          <Link href="/dashboard/5apps/metrics">
            <div className="bg-gray-800 border border-gray-700 rounded-lg p-6 hover:border-green-500 hover:shadow-lg hover:shadow-green-500/20 cursor-pointer transition">
              <div className="flex justify-between items-start mb-4">
                <h2 className="text-xl font-bold text-white">📈 Metrics Dashboard</h2>
                <span className="text-2xl">📊</span>
              </div>
              <div className="space-y-2 text-gray-300">
                <p>
                  Metrics:{' '}
                  <span className="font-semibold text-green-400">
                    {health?.metrics?.metrics_count ?? 0}
                  </span>
                </p>
                <p>
                  Error Rate:{' '}
                  <span className="font-semibold text-green-400">
                    {((health?.metrics?.error_rate ?? 0) * 100).toFixed(2)}%
                  </span>
                </p>
                <p>
                  Status: <span className="font-semibold text-green-400">Tracking</span>
                </p>
              </div>
            </div>
          </Link>

          <Link href="/dashboard/5apps/tasks">
            <div className="bg-gray-800 border border-gray-700 rounded-lg p-6 hover:border-orange-500 hover:shadow-lg hover:shadow-orange-500/20 cursor-pointer transition">
              <div className="flex justify-between items-start mb-4">
                <h2 className="text-xl font-bold text-white">✅ Task Executor</h2>
                <span className="text-2xl">⚙️</span>
              </div>
              <div className="space-y-2 text-gray-300">
                <p>
                  Running:{' '}
                  <span className="font-semibold text-orange-400">
                    {health?.tasks?.running_tasks ?? 0}
                  </span>
                </p>
                <p>
                  Pending:{' '}
                  <span className="font-semibold text-orange-400">
                    {health?.tasks?.pending_tasks ?? 0}
                  </span>
                </p>
                <p>
                  Completed:{' '}
                  <span className="font-semibold text-orange-400">
                    {health?.tasks?.total_completed ?? 0}
                  </span>
                </p>
              </div>
            </div>
          </Link>

          <Link href="/dashboard/5apps/documents">
            <div className="bg-gray-800 border border-gray-700 rounded-lg p-6 hover:border-cyan-500 hover:shadow-lg hover:shadow-cyan-500/20 cursor-pointer transition">
              <div className="flex justify-between items-start mb-4">
                <h2 className="text-xl font-bold text-white">📄 Document Analyzer</h2>
                <span className="text-2xl">🔍</span>
              </div>
              <div className="space-y-2 text-gray-300">
                <p>
                  Indexed:{' '}
                  <span className="font-semibold text-cyan-400">
                    {health?.documents?.total_indexed ?? 0}
                  </span>
                </p>
                <p>
                  Last:{' '}
                  <span className="font-semibold text-cyan-400">
                    {health?.documents?.last_processed
                      ? new Date(health.documents.last_processed).toLocaleString()
                      : 'Never'}
                  </span>
                </p>
                <p>
                  Status: <span className="font-semibold text-cyan-400">Ready</span>
                </p>
              </div>
            </div>
          </Link>
        </div>
      )}

      <div className="bg-gray-800 border border-gray-700 rounded-lg p-6 mt-8">
        <h3 className="text-lg font-semibold text-white mb-4">📡 Rust Sidecar Status</h3>
        <div className="text-gray-300 text-sm space-y-2">
          <p>
            <strong>URL:</strong>{' '}
            <code className="bg-gray-900 px-2 py-1 rounded">
              {process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || 'http://localhost:8080'}
            </code>
          </p>
          <p>
            <strong>Status:</strong> {health ? '✅ Connected' : '❌ Disconnected'}
          </p>
          <p>
            <strong>Health Endpoint:</strong>{' '}
            <code className="bg-gray-900 px-2 py-1 rounded">GET /api/v1/apps/health</code>
          </p>
        </div>
      </div>
    </div>
  );
}
