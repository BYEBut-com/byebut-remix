/**
 * Dashboard de analytics para Studio 3D (Admin)
 *
 * Métricas:
 * - Sessions por día
 * - Prompts por sesión
 * - Tasa de éxito de generación
 * - Exports por formato
 * - Herramientas más usadas
 * - Errores más comunes
 */

'use client';

import React, { useState, useEffect } from 'react';

interface AnalyticsData {
  summary?: {
    total_sessions: number;
    logged_in_users: number;
    total_events: number;
    models_generated: number;
    total_exports: number;
    error_count: number;
    generation_success_rate: number;
  };
  sessions?: Array<{
    date: string;
    sessions: number;
    logged_in_users: number;
    anonymous_sessions: number;
    total_events: number;
  }>;
  prompts?: {
    total_prompts: number;
    sessions_with_prompts: number;
    avg_prompts_per_session: number;
    max_prompts_in_session: number;
  };
  exports?: Array<{
    format: string;
    count: number;
    avg_file_size_kb: number;
    min_file_size_kb: number;
    max_file_size_kb: number;
  }>;
  tools?: Array<{
    tool_name: string;
    usage_count: number;
    sessions_using_tool: number;
    usage_percentage: number;
  }>;
  errors?: Array<{
    error_type: string;
    error_message: string;
    error_count: number;
    affected_sessions: number;
    last_occurrence: string;
  }>;
}

export default function AnalyticsDashboard() {
  const [data, setData] = useState<AnalyticsData>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState('30d');

  // Cargar datos al iniciar
  useEffect(() => {
    loadAnalytics();
  }, [dateRange]);

  const loadAnalytics = async () => {
    setLoading(true);
    setError(null);

    try {
      const queries = [
        '/admin/internal/studio-3d/analytics/summary',
        '/admin/internal/studio-3d/analytics/sessions',
        '/admin/internal/studio-3d/analytics/prompts',
        '/admin/internal/studio-3d/analytics/exports',
        '/admin/internal/studio-3d/analytics/tools',
        '/admin/internal/studio-3d/analytics/errors',
      ];

      const results = await Promise.all(
        queries.map((q) =>
          fetch(q).then((r) => r.json())
        )
      );

      setData({
        summary: results[0],
        sessions: results[1],
        prompts: results[2],
        exports: results[3],
        tools: results[4],
        errors: results[5],
      });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center">
        <div className="inline-block animate-spin">⏳</div>
        <p className="mt-4 text-gray-600">Cargando analytics...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 bg-red-50 border border-red-200 text-red-800 rounded">
        Error: {error}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Studio 3D Analytics</h1>
        <div className="flex gap-2">
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            className="border rounded px-3 py-2 text-sm"
          >
            <option value="7d">Últimos 7 días</option>
            <option value="30d">Últimos 30 días</option>
            <option value="90d">Últimos 90 días</option>
          </select>
          <button
            onClick={loadAnalytics}
            className="px-4 py-2 bg-blue-600 text-white rounded text-sm hover:bg-blue-700"
          >
            Actualizar
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      {data.summary && (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
          <Card
            title="Sesiones"
            value={data.summary.total_sessions.toLocaleString()}
          />
          <Card
            title="Usuarios"
            value={data.summary.logged_in_users.toLocaleString()}
          />
          <Card
            title="Modelos"
            value={data.summary.models_generated.toLocaleString()}
          />
          <Card
            title="Exports"
            value={data.summary.total_exports.toLocaleString()}
          />
          <Card title="Errores" value={data.summary.error_count.toLocaleString()} />
          <Card
            title="Tasa Éxito"
            value={`${data.summary.generation_success_rate.toFixed(1)}%`}
          />
        </div>
      )}

      {/* Rows */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Prompts */}
        {data.prompts && (
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold mb-4">Prompts</h2>
            <div className="space-y-2 text-sm">
              <p>
                <span className="text-gray-600">Total:</span>
                <span className="font-bold float-right">
                  {data.prompts.total_prompts.toLocaleString()}
                </span>
              </p>
              <p>
                <span className="text-gray-600">Promedio por sesión:</span>
                <span className="font-bold float-right">
                  {data.prompts.avg_prompts_per_session.toFixed(2)}
                </span>
              </p>
              <p>
                <span className="text-gray-600">Máximo en sesión:</span>
                <span className="font-bold float-right">
                  {data.prompts.max_prompts_in_session}
                </span>
              </p>
            </div>
          </div>
        )}

        {/* Exports por formato */}
        {data.exports && (
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold mb-4">Formatos de Export</h2>
            <div className="space-y-3">
              {data.exports.map((exp) => (
                <div
                  key={exp.format}
                  className="flex items-center justify-between text-sm"
                >
                  <span>{exp.format}</span>
                  <span className="text-gray-600">
                    {exp.count} exports (~{exp.avg_file_size_kb.toFixed(0)} KB)
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Herramientas más usadas */}
        {data.tools && (
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold mb-4">Herramientas</h2>
            <div className="space-y-3">
              {data.tools.slice(0, 5).map((tool) => (
                <div key={tool.tool_name}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span>{tool.tool_name}</span>
                    <span className="text-gray-600">{tool.usage_percentage.toFixed(1)}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded h-2">
                    <div
                      className="bg-blue-600 h-2 rounded"
                      style={{ width: `${tool.usage_percentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Errores más comunes */}
        {data.errors && (
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold mb-4">Errores Comunes</h2>
            <div className="space-y-3">
              {data.errors.slice(0, 5).map((err, idx) => (
                <div
                  key={idx}
                  className="text-sm border-l-4 border-red-500 pl-3 py-1"
                >
                  <p className="font-medium text-red-900">{err.error_type}</p>
                  <p className="text-gray-600 text-xs">
                    {err.error_count} ocurrencias • {err.affected_sessions} sesiones
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Sessions over time */}
      {data.sessions && (
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold mb-4">Sesiones por Día</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-2">Fecha</th>
                  <th className="text-right py-2">Sesiones</th>
                  <th className="text-right py-2">Usuarios</th>
                  <th className="text-right py-2">Anónimas</th>
                  <th className="text-right py-2">Eventos</th>
                </tr>
              </thead>
              <tbody>
                {data.sessions.slice(0, 10).map((session) => (
                  <tr key={session.date} className="border-b hover:bg-gray-50">
                    <td className="py-2">{session.date}</td>
                    <td className="text-right">{session.sessions}</td>
                    <td className="text-right">{session.logged_in_users}</td>
                    <td className="text-right">{session.anonymous_sessions}</td>
                    <td className="text-right text-gray-600">{session.total_events}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Card componente
 */
function Card({ title, value }: { title: string; value: string }) {
  return (
    <div className="bg-white rounded-lg shadow p-4">
      <p className="text-gray-600 text-xs font-medium mb-1">{title}</p>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
    </div>
  );
}
