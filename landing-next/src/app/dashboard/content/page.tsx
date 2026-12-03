'use client';

import { useCallback, useEffect, useState } from 'react';
import { FileText, RefreshCw } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

interface PublishedPost {
  id: string;
  title: string;
  excerpt: string;
  slug: string;
  published_at: string | null;
  view_count: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parsePost(value: unknown): PublishedPost | null {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.title !== 'string' ||
    typeof value.slug !== 'string' ||
    (value.published_at !== null && typeof value.published_at !== 'string')
  ) {
    return null;
  }
  const viewCount = Number(value.view_count ?? 0);
  if (!Number.isFinite(viewCount)) return null;
  return {
    id: value.id,
    title: value.title,
    excerpt: typeof value.excerpt === 'string' ? value.excerpt : '',
    slug: value.slug,
    published_at: typeof value.published_at === 'string' ? value.published_at : null,
    view_count: viewCount,
  };
}

export default function ContentHubPage() {
  const [posts, setPosts] = useState<PublishedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPosts = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const response = await authenticatedFetch(
        '/api/v1/content/blog/posts?published=true&limit=100',
        { signal }
      );
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        const message =
          isRecord(payload) && typeof payload.message === 'string'
            ? payload.message
            : `La solicitud falló (HTTP ${response.status})`;
        throw new Error(message);
      }
      const payload: unknown = await response.json();
      if (!isRecord(payload) || !Array.isArray(payload.posts)) {
        throw new Error('La respuesta del CMS no tiene un formato válido.');
      }
      const parsed = payload.posts.map(parsePost);
      if (parsed.some((post) => post === null)) {
        throw new Error('El CMS devolvió publicaciones con formato inválido.');
      }
      setPosts(parsed.filter((post): post is PublishedPost => post !== null));
    } catch (loadError) {
      if (!signal?.aborted) {
        setPosts([]);
        setError(
          loadError instanceof Error ? loadError.message : 'No se pudo cargar el contenido.'
        );
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadPosts(controller.signal);
    return () => controller.abort();
  }, [loadPosts]);

  const totalViews = posts.reduce((total, post) => total + post.view_count, 0);

  return (
    <main className="min-h-screen space-y-8 bg-slate-950 p-6 text-slate-100 md:p-8">
      <header className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 md:flex-row md:items-center">
        <div>
          <div className="mb-1 flex items-center gap-2 text-orange-400">
            <FileText className="h-5 w-5" />
            <span className="text-sm font-medium">CMS</span>
          </div>
          <h1 className="text-3xl font-bold text-white">Contenido publicado</h1>
          <p className="mt-1 text-sm text-slate-400">
            Publicaciones reales del CMS. No se muestran métricas de conversión ni sincronizaciones
            externas.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadPosts()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300"
        >
          {error}
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <p className="text-sm text-slate-400">Publicaciones devueltas por el CMS</p>
          <p className="mt-3 text-2xl font-semibold text-white">{loading ? '—' : posts.length}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <p className="text-sm text-slate-400">Vistas registradas en esos posts</p>
          <p className="mt-3 text-2xl font-semibold text-white">
            {loading ? '—' : totalViews.toLocaleString('es-UY')}
          </p>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
        <div className="border-b border-slate-800 p-5">
          <h2 className="font-semibold text-white">Publicaciones</h2>
          <p className="mt-1 text-xs text-slate-400">
            Listado público, de solo lectura en este panel.
          </p>
        </div>
        <div className="divide-y divide-slate-800">
          {loading ? (
            <p className="p-6 text-center text-sm text-slate-400">Cargando publicaciones…</p>
          ) : posts.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-400">
              El CMS no devolvió publicaciones publicadas.
            </p>
          ) : (
            posts.map((post) => (
              <article key={post.id} className="p-5">
                <h3 className="font-medium text-white">{post.title}</h3>
                {post.excerpt && <p className="mt-2 text-sm text-slate-400">{post.excerpt}</p>}
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span>/{post.slug}</span>
                  <span>{post.view_count.toLocaleString('es-UY')} vistas registradas</span>
                  <span>
                    {post.published_at
                      ? new Date(post.published_at).toLocaleDateString('es-UY')
                      : 'Fecha no informada'}
                  </span>
                </div>
              </article>
            ))
          )}
        </div>
      </section>
    </main>
  );
}
