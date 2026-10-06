'use client';

import React, { useEffect, useState } from 'react';

interface TasksMetrics {
  pending_tasks: number;
  running_tasks: number;
  total_completed: number;
  total_failed: number;
  total_submitted: number;
}

export default function TaskExecutorDashboard() {
  const [metrics, setMetrics] = useState<TasksMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchMetrics = async () => {
      try {
        const response = await fetch('http://localhost:8080/api/v1/apps/tasks/list');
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
      <h1 className="text-3xl font-bold text-white">✅ Task Executor</h1>

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : error ? (
        <div className="bg-red-900 border border-red-700 rounded-lg p-6 text-red-100">
          <strong>Error:</strong> {error}
        </div>
      ) : metrics ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
            <h3 className="text-lg font-semibold text-orange-400 mb-4">Running Tasks</h3>
            <div className="text-4xl font-bold text-white">{metrics.running_tasks}</div>
          </div>

          <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
            <h3 className="text-lg font-semibold text-orange-400 mb-4">Pending Tasks</h3>
            <div className="text-4xl font-bold text-white">{metrics.pending_tasks}</div>
          </div>

          <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
            <h3 className="text-lg font-semibold text-orange-400 mb-4">Completed</h3>
            <div className="text-4xl font-bold text-white">{metrics.total_completed}</div>
          </div>

          <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
            <h3 className="text-lg font-semibold text-orange-400 mb-4">Failed</h3>
            <div className="text-4xl font-bold text-white">{metrics.total_failed}</div>
          </div>

          <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
            <h3 className="text-lg font-semibold text-orange-400 mb-4">Total Submitted</h3>
            <div className="text-4xl font-bold text-white">{metrics.total_submitted}</div>
          </div>
        </div>
      ) : null}

      <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
        <h3 className="text-lg font-semibold text-white mb-4">ℹ️ About Task Executor</h3>
        <p className="text-gray-300">
          The Task Executor manages asynchronous task processing, scheduling, and coordination. It
          tracks task lifecycle from submission through completion.
        </p>
      </div>
    </div>
  );
}
