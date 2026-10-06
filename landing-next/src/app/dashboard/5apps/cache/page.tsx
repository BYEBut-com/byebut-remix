'use client';

import React, { useEffect, useState } from 'react';
import { Activity, Database, Zap, Shield, TrendingUp } from 'lucide-react';
import { COLORS } from '@/lib/design-constants';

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

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  };

  const getHealthColor = (value: number, good: number, warning: number) => {
    if (value >= good) return COLORS.families.primary;
    if (value >= warning) return COLORS.luxury;
    return '#EF4444';
  };

  return (
    <div className="space-y-8">
      {/* Header con branding consistente */}
      <div className="flex items-center gap-4">
        <div className="p-3 rounded-xl" style={{ backgroundColor: `${COLORS.families.primary}20` }}>
          <Database className="w-6 h-6" style={{ color: COLORS.families.primary }} />
        </div>
        <div>
          <h1 className="text-3xl font-bold text-white">Cache Manager</h1>
          <p className="text-sm text-gray-400">Sistema de caché de alto rendimiento en Rust</p>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-400">
          <div className="inline-flex items-center gap-2">
            <Activity className="w-5 h-5 animate-spin" />
            <span>Cargando métricas...</span>
          </div>
        </div>
      ) : error ? (
        <div
          className="rounded-xl border p-6"
          style={{ backgroundColor: '#7F1D1D20', borderColor: '#DC262640' }}
        >
          <div className="flex items-center gap-3">
            <Shield className="w-5 h-5 text-red-400" />
            <div>
              <strong className="text-red-400">Error:</strong> {error}
            </div>
          </div>
        </div>
      ) : metrics ? (
        <>
          {/* Métricas principales con diseño consistente */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div
              className="rounded-xl border p-6 transition-all duration-300 hover:scale-105"
              style={{ backgroundColor: '#1F2937', borderColor: '#374151' }}
            >
              <div className="flex items-center gap-3 mb-4">
                <Database className="w-5 h-5" style={{ color: COLORS.families.primary }} />
                <h3 className="text-sm font-semibold text-gray-400">Entries</h3>
              </div>
              <div className="text-4xl font-bold text-white">{metrics.entries}</div>
            </div>

            <div
              className="rounded-xl border p-6 transition-all duration-300 hover:scale-105"
              style={{ backgroundColor: '#1F2937', borderColor: '#374151' }}
            >
              <div className="flex items-center gap-3 mb-4">
                <TrendingUp
                  className="w-5 h-5"
                  style={{ color: getHealthColor(metrics.hit_rate * 100, 80, 60) }}
                />
                <h3 className="text-sm font-semibold text-gray-400">Hit Rate</h3>
              </div>
              <div
                className="text-4xl font-bold"
                style={{ color: getHealthColor(metrics.hit_rate * 100, 80, 60) }}
              >
                {(metrics.hit_rate * 100).toFixed(1)}%
              </div>
            </div>

            <div
              className="rounded-xl border p-6 transition-all duration-300 hover:scale-105"
              style={{ backgroundColor: '#1F2937', borderColor: '#374151' }}
            >
              <div className="flex items-center gap-3 mb-4">
                <Zap className="w-5 h-5" style={{ color: COLORS.luxury }} />
                <h3 className="text-sm font-semibold text-gray-400">Size Used</h3>
              </div>
              <div className="text-4xl font-bold text-white">{formatBytes(metrics.size_bytes)}</div>
              <div className="text-sm text-gray-400 mt-2">
                / {formatBytes(metrics.max_size_bytes)}
              </div>
            </div>

            <div
              className="rounded-xl border p-6 transition-all duration-300 hover:scale-105"
              style={{ backgroundColor: '#1F2937', borderColor: '#374151' }}
            >
              <div className="flex items-center gap-3 mb-4">
                <Activity className="w-5 h-5" style={{ color: COLORS.families.primary }} />
                <h3 className="text-sm font-semibold text-gray-400">Policy</h3>
              </div>
              <div className="text-2xl font-bold text-white">{metrics.policy}</div>
            </div>
          </div>

          {/* Métricas secundarias */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div
              className="rounded-xl border p-6"
              style={{ backgroundColor: '#1F2937', borderColor: '#374151' }}
            >
              <h3 className="text-sm font-semibold text-gray-400 mb-4">Hits</h3>
              <div className="text-3xl font-bold text-white">{metrics.hits}</div>
            </div>

            <div
              className="rounded-xl border p-6"
              style={{ backgroundColor: '#1F2937', borderColor: '#374151' }}
            >
              <h3 className="text-sm font-semibold text-gray-400 mb-4">Misses</h3>
              <div className="text-3xl font-bold text-white">{metrics.misses}</div>
            </div>

            <div
              className="rounded-xl border p-6"
              style={{ backgroundColor: '#1F2937', borderColor: '#374151' }}
            >
              <h3 className="text-sm font-semibold text-gray-400 mb-4">Evictions</h3>
              <div className="text-3xl font-bold text-white">{metrics.evictions}</div>
            </div>
          </div>

          {/* Información del sistema */}
          <div
            className="rounded-xl border p-6"
            style={{ backgroundColor: '#1F2937', borderColor: '#374151' }}
          >
            <div className="flex items-start gap-4">
              <div
                className="p-3 rounded-xl mt-1"
                style={{ backgroundColor: `${COLORS.families.primary}20` }}
              >
                <Shield className="w-6 h-6" style={{ color: COLORS.families.primary }} />
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-white mb-2">Sobre Cache Manager</h3>
                <p className="text-gray-300 leading-relaxed">
                  El Cache Manager es un sistema de caché en memoria de alto rendimiento construido
                  en Rust. Utiliza política de evicción LRU y proporciona métricas en tiempo real
                  sobre el rendimiento de la caché. Diseñado para escalabilidad y eficiencia en
                  operaciones de lectura intensivas.
                </p>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
