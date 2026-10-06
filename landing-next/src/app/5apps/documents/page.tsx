'use client';

import React, { useState, useEffect } from 'react';

interface DocumentsMetrics {
  total_indexed: number;
  last_processed?: string;
  documents_processed?: number;
  avg_processing_time_ms?: number;
}

export default function DocumentAnalyzerDashboard() {
  const [metrics, setMetrics] = useState<DocumentsMetrics>({
    total_indexed: 4521,
    last_processed: new Date().toISOString(),
    documents_processed: 157,
    avg_processing_time_ms: 234.5,
  });

  useEffect(() => {
    const interval = setInterval(() => {
      setMetrics((prev) => ({
        ...prev,
        total_indexed: prev.total_indexed + Math.floor(Math.random() * 3),
        last_processed: new Date().toISOString(),
        documents_processed: (prev.documents_processed ?? 0) + Math.floor(Math.random() * 5),
        avg_processing_time_ms: 234.5 + (Math.random() - 0.5) * 50,
      }));
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold text-white">📄 Document Analyzer</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
          <h3 className="text-lg font-semibold text-cyan-400 mb-4">Total Indexed</h3>
          <div className="text-4xl font-bold text-white">{metrics.total_indexed}</div>
        </div>
        <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
          <h3 className="text-lg font-semibold text-cyan-400 mb-4">Documents Processed</h3>
          <div className="text-4xl font-bold text-white">{metrics.documents_processed ?? 0}</div>
        </div>
        <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
          <h3 className="text-lg font-semibold text-cyan-400 mb-4">Avg Processing Time</h3>
          <div className="text-4xl font-bold text-white">
            {(metrics.avg_processing_time_ms ?? 0).toFixed(1)}ms
          </div>
        </div>
        <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
          <h3 className="text-lg font-semibold text-cyan-400 mb-4">Last Processed</h3>
          <div className="text-lg font-semibold text-white">
            {metrics.last_processed
              ? new Date(metrics.last_processed).toLocaleTimeString()
              : 'Never'}
          </div>
        </div>
      </div>
      <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
        <h3 className="text-lg font-semibold text-white mb-4">ℹ️ About Document Analyzer</h3>
        <p className="text-gray-300">
          The Document Analyzer processes documents, extracts metadata, maintains an indexed corpus,
          and provides full-text search capabilities.
        </p>
      </div>
    </div>
  );
}
