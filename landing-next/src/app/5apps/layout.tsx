'use client';

import React from 'react';
import Link from 'next/link';

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen bg-gray-900">
      {/* Sidebar */}
      <nav className="w-64 bg-gray-800 border-r border-gray-700 overflow-y-auto">
        <div className="p-6">
          <h2 className="text-xl font-bold text-white mb-8">5 Rust Apps</h2>
          <div className="space-y-2">
            <Link
              href="/5apps"
              className="block px-4 py-2 rounded text-gray-300 hover:bg-gray-700 hover:text-white transition"
            >
              📊 Overview
            </Link>
            <Link
              href="/5apps/cache"
              className="block px-4 py-2 rounded text-gray-300 hover:bg-gray-700 hover:text-white transition"
            >
              💾 Cache Manager
            </Link>
            <Link
              href="/5apps/profiler"
              className="block px-4 py-2 rounded text-gray-300 hover:bg-gray-700 hover:text-white transition"
            >
              ⚡ Performance Profiler
            </Link>
            <Link
              href="/5apps/metrics"
              className="block px-4 py-2 rounded text-gray-300 hover:bg-gray-700 hover:text-white transition"
            >
              📈 Metrics Dashboard
            </Link>
            <Link
              href="/5apps/tasks"
              className="block px-4 py-2 rounded text-gray-300 hover:bg-gray-700 hover:text-white transition"
            >
              ✅ Task Executor
            </Link>
            <Link
              href="/5apps/documents"
              className="block px-4 py-2 rounded text-gray-300 hover:bg-gray-700 hover:text-white transition"
            >
              📄 Document Analyzer
            </Link>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto">
        <div className="p-8">{children}</div>
      </main>
    </div>
  );
}
