'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Download, Loader2, XCircle } from 'lucide-react';
import { authenticatedFetch, authenticatedDownload } from '@/lib/api';

interface GalleryEntry {
  id: string;
  app_name: string;
  description: string | null;
  domain: string | null;
  file_count: number | null;
  published_at: string | null;
  generated_at: string | null;
  verification: { passed: boolean | null; summary: string | null } | null;
  download_url: string;
}

export default function StudioGalleryPage() {
  const [apps, setApps] = useState<GalleryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await authenticatedFetch('/api/v1/studio/gallery?limit=100');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'No se pudo cargar la galería');
        setApps(data.gallery ?? []);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Error al cargar');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="pb-6 border-b border-slate-800">
          <h1 className="text-3xl font-bold">Galería de Studio</h1>
          <p className="text-slate-400 mt-2">
            Apps generadas por la comunidad con ByeBut Studio. Descargá cualquier proyecto como ZIP.
          </p>
        </div>

        {loading && (
          <div className="flex items-center gap-2 text-slate-400">
            <Loader2 size={18} className="animate-spin" /> Cargando…
          </div>
        )}

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 text-sm text-red-300">
            {error}
          </div>
        )}

        {!loading && !error && apps.length === 0 && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-slate-400">
            Todavía no hay apps publicadas.{' '}
            <a href="/ide/studio" className="text-emerald-400 hover:underline">
              Generá la primera
            </a>
            .
          </div>
        )}

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {apps.map((app) => (
            <div
              key={app.id}
              className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3 flex flex-col"
            >
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold text-sm leading-tight">{app.app_name}</h2>
                {app.verification?.passed === true ? (
                  <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                ) : app.verification?.passed === false ? (
                  <XCircle size={16} className="text-amber-400 shrink-0" />
                ) : null}
              </div>
              {app.description && (
                <p className="text-xs text-slate-400 line-clamp-2">{app.description}</p>
              )}
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {app.domain && (
                  <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                    {app.domain}
                  </span>
                )}
                {app.file_count != null && (
                  <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                    {app.file_count} archivos
                  </span>
                )}
              </div>
              <button
                onClick={() =>
                  authenticatedDownload(app.download_url, `${app.app_name}.zip`).catch((e) =>
                    setError(e instanceof Error ? e.message : 'Error al descargar')
                  )
                }
                className="mt-auto inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold transition-colors"
              >
                <Download size={14} />
                Descargar ZIP
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
