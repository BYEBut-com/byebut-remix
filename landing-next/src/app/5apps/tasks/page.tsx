'use client';

import React, { useState, useEffect } from 'react';

interface TasksMetrics {
  pending_tasks: number;
  running_tasks: number;
  total_completed: number;
  total_failed: number;
  total_submitted: number;
}

export default function TaskExecutorDashboard() {
  const [metrics, setMetrics] = useState<TasksMetrics>({
    running_tasks: 5,
    pending_tasks: 12,
    total_completed: 2847,
    total_failed: 23,
    total_submitted: 2882,
  });

  useEffect(() => {
    const interval = setInterval(() => {
      setMetrics((prev) => {
        const newRunning = Math.max(0, prev.running_tasks + Math.floor(Math.random() * 3) - 1);
        const newPending = Math.max(0, prev.pending_tasks + Math.floor(Math.random() * 4) - 1);
        return {
          ...prev,
          running_tasks: newRunning,
          pending_tasks: newPending,
          total_completed: prev.total_completed + (newRunning > 0 ? 1 : 0),
          total_submitted: prev.total_submitted + Math.floor(Math.random() * 2),
        };
      });
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold text-white">✅ Task Executor</h1>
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
