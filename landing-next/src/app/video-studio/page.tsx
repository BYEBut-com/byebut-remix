/**
 * Video Studio - Main Page
 * Tabbed interface with Video Library, Composer, and Scheduler
 */

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Play, Edit, Clock, Image as ImageIcon, Video, Loader2, Sparkles } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';
import {
  VideoPlayer,
  ScheduledVideoUploader,
  VideoSearch,
  OptimizedThumbnail,
  VideoComposerAdvanced,
} from '@/components/video';
import ImageGenerator from '@/components/video/ImageGenerator';
import { Header } from '@/components/sections/Header';

type TabName = 'library' | 'composer' | 'scheduler' | 'image-generator' | 'video-generator';

export default function VideoStudioPage() {
  const [activeTab, setActiveTab] = useState<TabName>('library');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Simulate loading delay
    const timer = setTimeout(() => setIsLoading(false), 500);
    return () => clearTimeout(timer);
  }, []);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#09090b] flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-white border-t-transparent" />
      </div>
    );
  }

  return (
    <main className="public-page min-h-screen bg-[#09090b]">
      <Header />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-zinc-100 mb-2">Estudio de Video</h1>
          <p className="text-zinc-400">
            Creá, editá y programá tus videos con herramientas profesionales
          </p>
        </div>

        {/* Tabs Navigation */}
        <div className="mb-6 bg-zinc-900 rounded-lg shadow">
          <div className="flex border-b border-white/10">
            {/* Library Tab */}
            <button
              onClick={() => setActiveTab('library')}
              className={`flex-1 flex items-center justify-center gap-2 px-6 py-4 font-medium transition-colors ${
                activeTab === 'library'
                  ? 'text-emerald-400 border-b-2 border-emerald-500'
                  : 'text-gray-400 hover:text-gray-100'
              }`}
            >
              <Play className="w-5 h-5" />
              Biblioteca
            </button>

            {/* Composer Tab */}
            <button
              onClick={() => setActiveTab('composer')}
              className={`flex-1 flex items-center justify-center gap-2 px-6 py-4 font-medium transition-colors ${
                activeTab === 'composer'
                  ? 'text-emerald-400 border-b-2 border-emerald-500'
                  : 'text-gray-400 hover:text-gray-100'
              }`}
            >
              <Edit className="w-5 h-5" />
              Editor
            </button>

            {/* Scheduler Tab */}
            <button
              onClick={() => setActiveTab('scheduler')}
              className={`flex-1 flex items-center justify-center gap-2 px-6 py-4 font-medium transition-colors ${
                activeTab === 'scheduler'
                  ? 'text-emerald-400 border-b-2 border-emerald-500'
                  : 'text-gray-400 hover:text-gray-100'
              }`}
            >
              <Clock className="w-5 h-5" />
              Schedule Publishing
            </button>

            <button
              onClick={() => setActiveTab('image-generator')}
              className={`flex-1 flex items-center justify-center gap-2 px-6 py-4 font-medium transition-colors ${
                activeTab === 'image-generator'
                  ? 'text-emerald-400 border-b-2 border-emerald-500'
                  : 'text-gray-400 hover:text-gray-100'
              }`}
            >
              <ImageIcon className="w-5 h-5" />
              Image Generator
            </button>

            {/* Video Generator Tab */}
            <button
              onClick={() => setActiveTab('video-generator')}
              className={`flex-1 flex items-center justify-center gap-2 px-6 py-4 font-medium transition-colors ${
                activeTab === 'video-generator'
                  ? 'text-emerald-400 border-b-2 border-emerald-500'
                  : 'text-gray-400 hover:text-gray-100'
              }`}
            >
              <Video className="w-5 h-5" />
              Video Generator
            </button>
          </div>
        </div>

        {/* Tab Content */}
        <div className="space-y-6">
          {/* Library Tab */}
          {activeTab === 'library' && (
            <div>
              <LibraryTabContent />
            </div>
          )}

          {/* Composer Tab */}
          {activeTab === 'composer' && (
            <div>
              <ComposerTabContent />
            </div>
          )}

          {/* Scheduler Tab */}
          {activeTab === 'scheduler' && (
            <div>
              <SchedulerTabContent />
            </div>
          )}

          {/* Image Generator Tab */}
          {activeTab === 'image-generator' && (
            <div>
              <ImageGeneratorTabContent />
            </div>
          )}

          {/* Video Generator Tab */}
          {activeTab === 'video-generator' && (
            <div>
              <VideoGeneratorTabContent />
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

/**
 * Video tal como lo devuelve GET /api/v1/video (server/routes/video.ts).
 * El endpoint exige sesión (optionalAuth → 401 si no hay JWT válido).
 */
interface VideoItem {
  id: string;
  title: string;
  description: string | null;
  storage_url: string;
  thumbnail_url: string | null;
  status: 'draft' | 'scheduled' | 'published' | 'failed' | 'archived';
  scheduled_at: string | null;
  created_at: string;
  duration_seconds: number | null;
  resolution: string | null;
  bitrate_kbps: number | null;
}

interface VideoFilters {
  query: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
}

const EMPTY_FILTERS: VideoFilters = { query: '' };

const STATUS_LABELS: Record<VideoItem['status'], string> = {
  draft: 'Borrador',
  scheduled: 'Programado',
  published: 'Publicado',
  failed: 'Error',
  archived: 'Archivado',
};

function formatVideoDate(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString();
}

/**
 * Library Tab Content
 *
 * Antes mostraba 4 items inventados con imágenes de Unsplash y reproducía un
 * video de prueba ajeno para cualquier selección (mock fabricado). Ahora
 * consulta GET /api/v1/video (videos reales del usuario) y muestra estados
 * honestos de carga / error / vacío.
 */
function LibraryTabContent() {
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [isLoadingVideos, setIsLoadingVideos] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filters, setFilters] = useState<VideoFilters>(EMPTY_FILTERS);

  const loadVideos = useCallback(async () => {
    setIsLoadingVideos(true);
    setFetchError(null);
    try {
      const res = await authenticatedFetch('/api/v1/video?limit=100', { cache: 'no-store' });
      if (res.status === 401 || res.status === 403) {
        setVideos([]);
        setFetchError('Iniciá sesión para ver tu biblioteca de videos.');
        return;
      }
      if (!res.ok) {
        setVideos([]);
        setFetchError(`No se pudo cargar la biblioteca de videos (HTTP ${res.status}).`);
        return;
      }
      const body = (await res.json()) as { data?: VideoItem[] };
      const list = Array.isArray(body.data) ? body.data : [];
      setVideos(list);
      setSelectedId((prev) =>
        prev && list.some((v) => v.id === prev) ? prev : (list[0]?.id ?? null)
      );
    } catch {
      setVideos([]);
      setFetchError('No se pudo conectar con el servicio de videos.');
    } finally {
      setIsLoadingVideos(false);
    }
  }, []);

  useEffect(() => {
    void loadVideos();
  }, [loadVideos]);

  // Filtrado client-side: el backend solo soporta status/limit/offset en el
  // query schema; la búsqueda por texto y rango de fechas se resuelven acá.
  const filteredItems = videos.filter((item) => {
    if (filters.query) {
      const q = filters.query.toLowerCase();
      const haystack = `${item.title} ${item.description ?? ''}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    if (filters.status && item.status !== filters.status) return false;
    if (filters.dateFrom && item.created_at < filters.dateFrom) return false;
    if (filters.dateTo && item.created_at > `${filters.dateTo}T23:59:59`) return false;
    return true;
  });

  const selectedItem = videos.find((v) => v.id === selectedId) ?? null;

  return (
    <div className="space-y-6">
      {/* Search and Filters */}
      <VideoSearch
        onSearch={(newFilters) => setFilters(newFilters as VideoFilters)}
        onClear={() => setFilters(EMPTY_FILTERS)}
      />

      {/* Video and Gallery */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Video Player */}
        <div className="lg:col-span-2">
          {selectedItem ? (
            <div className="bg-black rounded-lg overflow-hidden shadow-lg">
              <VideoPlayer
                src={selectedItem.storage_url}
                title={selectedItem.title}
                thumbnail={selectedItem.thumbnail_url ?? undefined}
                metadata={{
                  duration_seconds: selectedItem.duration_seconds ?? undefined,
                  resolution: selectedItem.resolution ?? undefined,
                  bitrate_kbps: selectedItem.bitrate_kbps ?? undefined,
                }}
              />
            </div>
          ) : (
            <div className="bg-black rounded-lg overflow-hidden shadow-lg aspect-video flex flex-col items-center justify-center gap-3 text-gray-400">
              <Video className="w-10 h-10" />
              <p className="text-sm">
                {isLoadingVideos
                  ? 'Cargando tus videos…'
                  : 'No hay videos para reproducir. Subí o generá uno desde las otras pestañas.'}
              </p>
            </div>
          )}
        </div>

        {/* Gallery Sidebar with Optimized Thumbnails */}
        <div>
          <h3 className="text-sm font-semibold text-gray-700 mb-3">Tus videos</h3>
          {fetchError && (
            <p className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              {fetchError}
            </p>
          )}
          {isLoadingVideos ? (
            <p className="text-sm text-zinc-400 py-8 text-center">Cargando biblioteca…</p>
          ) : (
            <div className="space-y-2 max-h-[600px] overflow-y-auto">
              {filteredItems.length === 0 ? (
                <div className="text-center text-zinc-400 py-8">
                  {videos.length === 0
                    ? 'Todavía no tenés videos. Generá uno en la pestaña «Video Generator» o subilo desde «Schedule Publishing».'
                    : 'No se encontraron videos con esos filtros.'}
                </div>
              ) : (
                filteredItems.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                    className={`rounded-lg overflow-hidden transition-all ${
                      selectedId === item.id
                        ? 'ring-2 ring-emerald-500 shadow-lg'
                        : 'hover:shadow-md'
                    }`}
                  >
                    {item.thumbnail_url ? (
                      <OptimizedThumbnail
                        src={item.thumbnail_url}
                        alt={item.title}
                        width={300}
                        height={225}
                        className="h-32 w-full cursor-pointer hover:opacity-90"
                        onClick={() => setSelectedId(item.id)}
                      />
                    ) : (
                      <div className="flex h-32 w-full cursor-pointer items-center justify-center bg-gray-800 text-zinc-400">
                        <Video className="w-8 h-8" aria-hidden="true" />
                      </div>
                    )}
                    <div className="p-2 bg-zinc-900">
                      <p className="text-xs font-medium text-zinc-100 truncate">{item.title}</p>
                      <p className="text-xs text-zinc-400">
                        {STATUS_LABELS[item.status] ?? item.status}
                        {item.scheduled_at ? ` · ${formatVideoDate(item.scheduled_at)}` : ''}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Composer Tab Content
 */
function ComposerTabContent() {
  return (
    <div className="bg-zinc-900 rounded-lg shadow-lg p-6">
      <h2 className="text-2xl font-bold text-zinc-100 mb-6">Editor Avanzado</h2>
      <VideoComposerAdvanced />
    </div>
  );
}

/**
 * Scheduler Tab Content
 */
function SchedulerTabContent() {
  return (
    <div>
      <ScheduledVideoUploader
        onUpload={(video) => {
          // Handle video upload
        }}
        onSchedule={(video, scheduledAt) => {
          // Handle video scheduling
        }}
      />
    </div>
  );
}

/**
 * Image Generator Tab Content
 */
function ImageGeneratorTabContent() {
  return (
    <div>
      <ImageGenerator />
    </div>
  );
}

/**
 * Video Generator Tab Content
 * UI para generar videos con prompt de texto.
 * Llama al Rust Sidecar a través del backend Express.
 */
function VideoGeneratorTabContent() {
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState<'cinematic' | 'animated' | 'documentary' | 'social'>(
    'cinematic'
  );
  const [duration, setDuration] = useState<'5s' | '10s' | '15s' | '30s'>('10s');
  const [isGenerating, setIsGenerating] = useState(false);
  const [result, setResult] = useState<{
    message: string;
    job_id?: string;
    video_url?: string | null;
    storage_url?: string | null;
    video_id?: string | null;
    file_size_bytes?: number;
    duration_seconds?: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    if (!prompt.trim()) {
      setError('Escribí un prompt para el video.');
      return;
    }
    setIsGenerating(true);
    setError(null);
    setResult(null);

    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3102';
      // Obtener token fresco de Supabase (sesión del cliente ya instanciado)
      const sbModule = await import('@/lib/supabase');
      const sb = sbModule.supabase;
      const token = sb ? (await sb.auth.getSession()).data.session?.access_token : null;

      const response = await fetch(`${apiUrl}/api/v1/video/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ prompt, style, duration }),
      });

      if (!response.ok) {
        // Error honesto según status — nunca reportar éxito simulado
        // (audit 2026-11-27: antes devolvía "✅ Video encolado (simulado)"
        // ante 401/404/405, un éxito falso).
        if (response.status === 401 || response.status === 403) {
          setError(
            'Tu sesión expiró o no tenés permisos. Iniciá sesión de nuevo e intentá otra vez.'
          );
          return;
        }
        if (response.status === 404 || response.status === 405) {
          setError(
            `El endpoint de generación de video no está disponible todavía (HTTP ${response.status}). El motor de video aún no está conectado en este entorno.`
          );
          return;
        }
        throw new Error(`Error ${response.status}: ${await response.text()}`);
      }

      const data = await response.json();
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido al generar el video.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="bg-zinc-900 rounded-lg shadow-lg p-8 space-y-6 max-w-3xl mx-auto">
      <div className="flex items-center gap-3 mb-2">
        <div className="p-2 bg-emerald-500/10 rounded-lg">
          <Video className="w-6 h-6 text-emerald-400" />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-zinc-100">Video Generator AI</h2>
          <p className="text-sm text-zinc-400">
            Describe el video que querés crear y el motor lo genera automáticamente.
          </p>
        </div>
      </div>

      {/* Prompt */}
      <div>
        <label htmlFor="video-prompt" className="block text-sm font-semibold text-gray-700 mb-2">
          Prompt del video *
        </label>
        <textarea
          id="video-prompt"
          rows={5}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ej: Un time-lapse de la ciudad de Buenos Aires al amanecer, con el obelisco en primer plano, estilo cinemático..."
          className="w-full border border-white/15 rounded-lg p-4 text-gray-100 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent resize-none transition-shadow"
        />
      </div>

      {/* Options */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="video-style" className="block text-sm font-semibold text-gray-700 mb-2">
            Estilo
          </label>
          <select
            id="video-style"
            value={style}
            onChange={(e) => setStyle(e.target.value as any)}
            className="w-full border border-white/15 rounded-lg p-3 text-gray-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="cinematic">Cinemático</option>
            <option value="animated">Animado</option>
            <option value="documentary">Documental</option>
            <option value="social">Social Media</option>
          </select>
        </div>
        <div>
          <label
            htmlFor="video-duration"
            className="block text-sm font-semibold text-gray-700 mb-2"
          >
            Duración
          </label>
          <select
            id="video-duration"
            value={duration}
            onChange={(e) => setDuration(e.target.value as any)}
            className="w-full border border-white/15 rounded-lg p-3 text-gray-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="5s">5 segundos</option>
            <option value="10s">10 segundos</option>
            <option value="15s">15 segundos</option>
            <option value="30s">30 segundos</option>
          </select>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-300 px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      {/* Result */}
      {result && (
        <div className="bg-green-500/10 border border-green-500/30 text-green-300 px-4 py-4 rounded-lg space-y-3">
          <p className="font-medium">{result.message}</p>
          {result.job_id && (
            <p className="text-sm text-green-400">
              Job ID: <code className="bg-green-500/10 px-1 rounded">{result.job_id}</code>
            </p>
          )}
          {(result.video_url || result.storage_url) && (
            <div className="space-y-2">
              <video
                controls
                preload="metadata"
                src={result.video_url || result.storage_url || ''}
                className="w-full max-h-96 rounded-lg bg-black"
              />
              <a
                href={result.video_url || result.storage_url || '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-emerald-400 underline"
              >
                Abrir video en pestaña nueva
              </a>
            </div>
          )}
        </div>
      )}

      {/* Button */}
      <button
        onClick={handleGenerate}
        disabled={isGenerating || !prompt.trim()}
        className="w-full flex items-center justify-center gap-3 py-4 bg-zinc-900 from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 disabled:from-zinc-700 disabled:to-zinc-700 disabled:cursor-not-allowed text-zinc-950 font-semibold rounded-xl transition-all shadow-lg hover:"
      >
        {isGenerating ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" /> Generando video...
          </>
        ) : (
          <>
            <Sparkles className="w-5 h-5" /> Generar Video
          </>
        )}
      </button>
    </div>
  );
}
