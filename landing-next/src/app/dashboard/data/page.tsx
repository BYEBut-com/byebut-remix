'use client';

import { useState, type FormEvent } from 'react';
import { Database, Download } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export default function DataDashboardPage() {
  const [format, setFormat] = useState<'json' | 'csv'>('json');
  const [includeAuditLogs, setIncludeAuditLogs] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const requestExport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setMessage(null);
    setError(null);
    try {
      const response = await authenticatedFetch('/api/v1/data/export', {
        method: 'POST',
        body: JSON.stringify({ format, includeAuditLogs }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const reason =
          isRecord(payload) && typeof payload.error === 'string'
            ? payload.error
            : `La solicitud falló (HTTP ${response.status})`;
        throw new Error(reason);
      }
      if (!isRecord(payload) || payload.success !== true || typeof payload.exportId !== 'string') {
        throw new Error('La respuesta de exportación no tiene un formato válido.');
      }
      setMessage(`Solicitud de exportación creada. Identificador: ${payload.exportId}`);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'No se pudo solicitar la exportación.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen space-y-8 bg-neutral-950 p-6 text-neutral-100 md:p-8">
      <header className="border-b border-neutral-800 pb-6">
        <div className="mb-1 flex items-center gap-2 text-neutral-300">
          <Database className="h-5 w-5" />
          <span className="text-sm font-medium">Operaciones de datos personales</span>
        </div>
        <h1 className="text-3xl font-bold text-white">Exportación de datos</h1>
        <p className="mt-2 max-w-3xl text-sm text-neutral-400">
          Este backend permite solicitar una exportación de los datos de tu cuenta. No hay una API
          verificada de pipelines, fuentes externas o sincronización de Data Hub conectada a esta
          pantalla.
        </p>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300"
        >
          {error}
        </div>
      )}
      {message && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300"
        >
          {message}
        </div>
      )}

      <form
        onSubmit={requestExport}
        className="max-w-2xl space-y-5 rounded-xl border border-neutral-800 bg-neutral-900/60 p-6"
      >
        <h2 className="font-semibold text-white">Solicitar una exportación</h2>
        <label className="block space-y-2 text-sm text-neutral-300">
          Formato
          <select
            value={format}
            onChange={(event) => setFormat(event.target.value as 'json' | 'csv')}
            className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-white"
          >
            <option value="json">JSON</option>
            <option value="csv">CSV</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-neutral-300">
          <input
            type="checkbox"
            checked={includeAuditLogs}
            onChange={(event) => setIncludeAuditLogs(event.target.checked)}
          />
          Incluir registros de auditoría
        </label>
        <p className="text-xs text-neutral-500">
          La solicitud se procesa solo si las verificaciones de cumplimiento del backend están
          habilitadas.
        </p>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-neutral-950 hover:bg-neutral-200 disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          {submitting ? 'Solicitando…' : 'Solicitar exportación'}
        </button>
      </form>

      <p className="max-w-3xl text-xs text-neutral-500">
        El seguimiento y la descarga no se muestran aquí: el endpoint de estado disponible no
        verifica la propiedad de la solicitud contra la sesión actual. No se consulta un
        identificador sin esa validación.
      </p>
    </main>
  );
}
