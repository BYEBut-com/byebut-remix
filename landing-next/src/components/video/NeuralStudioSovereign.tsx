'use client';

import React, { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import {
  Wand2,
  Film,
  Sparkles,
  Download,
  RefreshCw,
  Sliders,
  Palette,
  Layers,
  Clock,
  Play,
  CheckCircle2,
  Clapperboard,
} from 'lucide-react';
import { MetricCard } from '@/components/dashboard/widgets/MetricCard';
import { DASHBOARD_TOKENS } from '@/lib/design-tokens';
import { SovereignTimelineAndMotionBrush } from './SovereignTimelineAndMotionBrush';
import { authenticatedFetch } from '@/lib/api';

// Fase 2: Timeline + Motion Brush (lazy para no afectar bundle inicial)
const TimelineTab = lazy(() => import('@/components/ide/NeuralMediaStudioPanel/TimelineTab'));

interface GenerationResult {
  id: string;
  prompt: string;
  status: string;
  image_base64?: string;
  video_base64?: string;
  execution_time_ms: number;
}

interface AdaptiveVideoJob {
  job_id: string;
  status: string;
  prompt: string;
  adapted_config: {
    resolution: string;
    quality: string;
    fps: number;
  };
  duration_seconds: number;
  adaptation_source: string;
  adaptation_reason: string;
  created_at: string;
  execution_time_ms: number;
  width: number;
  height: number;
  video_base64: string;
}

interface LibraryAsset {
  id: string;
  project_id: string | null;
  kind: 'image' | 'video' | 'audio' | 'thumbnail' | 'other';
  prompt: string | null;
  provider: string | null;
  mime_type: string;
  size_bytes: number | null;
  width: number | null;
  height: number | null;
  duration_seconds: number | null;
  created_at: string;
}

export default function NeuralStudioSovereign() {
  const [prompt, setPrompt] = useState('Cyberpunk neon metropolis with rain reflections');
  const [activeTab, setActiveTab] = useState<
    'image' | 'video' | 'timeline' | 'adaptive' | 'library'
  >('image');
  const [confidenceScore, setConfidenceScore] = useState(0.85);
  const [adaptiveJob, setAdaptiveJob] = useState<AdaptiveVideoJob | null>(null);
  const [style, setStyle] = useState('cyberpunk');
  const [size, setSize] = useState('512x512');
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentResult, setCurrentResult] = useState<GenerationResult | null>(null);
  const [history, setHistory] = useState<GenerationResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sidecarOnline, setSidecarOnline] = useState<boolean | null>(null);
  const [libraryAssets, setLibraryAssets] = useState<LibraryAsset[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [previewAsset, setPreviewAsset] = useState<{ url: string; kind: string } | null>(null);

  // Health check real contra el Rust Media Sidecar a través del backend Express
  useEffect(() => {
    let cancelled = false;
    fetch('/api/v1/media/cache-status', {
      signal: AbortSignal.timeout(6000),
    })
      .then((r) => {
        if (!cancelled) setSidecarOnline(r.ok);
      })
      .catch(() => {
        if (!cancelled) setSidecarOnline(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleGenerate = async () => {
    setIsGenerating(true);
    setError(null);
    const endpoint =
      activeTab === 'image' ? '/api/v1/media/generate-image' : '/api/v1/media/generate-video';

    try {
      const payload =
        activeTab === 'image'
          ? { prompt, provider: 'sovereign', size, style }
          : { prompt, duration_seconds: 3, fps: 15, resolution: '720p', frames_per_second: 15 };

      // authenticatedFetch: los endpoints POST de /media ahora exigen JWT.
      const res = await authenticatedFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error(`Error en generación: HTTP ${res.status}`);
      }

      const data: GenerationResult = await res.json();
      setCurrentResult(data);
      setHistory((prev) => [data, ...prev]);
      void saveToLibrary(data, activeTab === 'image' ? 'image' : 'video');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error desconocido de generación');
    } finally {
      setIsGenerating(false);
    }
  };

  /**
   * Persiste la generación en la biblioteca (media_assets + Storage).
   * Fire-and-forget: si falla (sin sesión, sidecar caído) no rompe el render.
   */
  const saveToLibrary = async (result: GenerationResult, kind: 'image' | 'video') => {
    const payload = kind === 'image' ? result.image_base64 : result.video_base64;
    if (!payload) return;
    const match = /^data:([^;]+);base64,(.+)$/.exec(payload);
    const mimeType = match?.[1] || (kind === 'image' ? 'image/png' : 'video/mp4');
    const base64 = match?.[2] || payload;
    try {
      await authenticatedFetch('/api/v1/media/library/assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind,
          prompt: result.prompt,
          provider: 'sovereign',
          mime_type: mimeType,
          data_base64: base64,
          prompt_params: { style, size },
          generation_meta: { execution_time_ms: result.execution_time_ms, source: 'neural_studio' },
        }),
      });
    } catch {
      /* biblioteca es best-effort */
    }
  };

  const loadLibrary = useCallback(async () => {
    setLibraryLoading(true);
    try {
      const res = await authenticatedFetch('/api/v1/media/library/assets?limit=100');
      if (res.ok) {
        const json = await res.json();
        setLibraryAssets(json.assets || []);
      }
    } catch {
      /* sin sesión o backend caído */
    } finally {
      setLibraryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'library') void loadLibrary();
  }, [activeTab, loadLibrary]);

  const openAssetPreview = async (asset: LibraryAsset) => {
    try {
      const res = await authenticatedFetch(`/api/v1/media/library/assets/${asset.id}/url`);
      if (!res.ok) return;
      const json = await res.json();
      if (json.url) setPreviewAsset({ url: json.url, kind: asset.mime_type });
    } catch {
      /* ignore */
    }
  };

  const handleAdaptiveGenerate = async () => {
    setIsGenerating(true);
    setError(null);
    setAdaptiveJob(null);

    try {
      const response = await authenticatedFetch('/api/v1/media/adaptive/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, confidence_score: confidenceScore, duration_seconds: 3 }),
      });

      if (!response.ok) {
        throw new Error(`Error en render adaptativo: HTTP ${response.status}`);
      }

      const result: AdaptiveVideoJob = await response.json();
      if (!result.video_base64 || result.status !== 'completed') {
        throw new Error('El render adaptativo no devolvió un video completado.');
      }

      setAdaptiveJob(result);
      const generationResult: GenerationResult = {
        id: result.job_id,
        prompt: result.prompt,
        status: result.status,
        video_base64: result.video_base64,
        execution_time_ms: result.execution_time_ms,
      };
      setCurrentResult(generationResult);
      setHistory((previous) => [generationResult, ...previous]);
      void saveToLibrary(generationResult, 'video');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error desconocido de render adaptativo');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownload = async () => {
    const data = currentResult?.image_base64 || currentResult?.video_base64;
    if (!data || !currentResult) return;
    const isImage = activeTab === 'image';
    const ext = isImage ? 'png' : 'mp4';
    const filename = `byebut_sovereign_${currentResult.id}.${ext}`;
    try {
      const blob = await (await fetch(data)).blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      const a = document.createElement('a');
      a.href = data;
      a.download = filename;
      a.click();
    }
  };

  return (
    <div className="space-y-8 pb-16">
      {/* ── Header ────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-extrabold tracking-tight text-white">
              Neural Media Studio Soberano
            </h1>
            <span className="text-[10px] uppercase font-mono px-2.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/30">
              BSRE v1.0 • Rust Local
            </span>
          </div>
          <p className="text-sm text-slate-400 mt-1">
            Motor soberano determinístico: 0 APIs externas, 0 costo, latencia ultra-baja.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800">
            <button
              onClick={() => setActiveTab('image')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'image'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Palette className="w-4 h-4" />
              Imagen PNG
            </button>
            <button
              onClick={() => setActiveTab('video')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'video'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Film className="w-4 h-4" />
              Video MP4
            </button>
            <button
              onClick={() => setActiveTab('timeline')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'timeline'
                  ? 'bg-violet-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Clapperboard className="w-4 h-4" />
              Timeline
            </button>
            <button
              onClick={() => setActiveTab('adaptive')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'adaptive'
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              Adaptive
            </button>
            <button
              onClick={() => setActiveTab('library')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'library'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Layers className="w-4 h-4" />
              Biblioteca
            </button>
          </div>
        </div>
      </div>

      {/* ── Status Metrics ────────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <MetricCard
          title="Última latencia"
          value={currentResult ? `${currentResult.execution_time_ms} ms` : '—'}
          icon={Clock}
          status={currentResult ? 'healthy' : 'neutral'}
          subtitle="Procesamiento nativo Rust"
        />
        <MetricCard
          title="Costo por Render"
          value="$0.00"
          icon={Sparkles}
          status="healthy"
          subtitle="Infraestructura Soberana"
        />
        <MetricCard
          title="Técnicas Sintéticas"
          value="10 capas"
          icon={Layers}
          status="healthy"
          subtitle="Voronoi + FBM + SDF + HSL"
        />
        <MetricCard
          title="Estado Sidecar"
          value={sidecarOnline === null ? 'Verificando…' : sidecarOnline ? 'Online' : 'Offline'}
          icon={CheckCircle2}
          status={sidecarOnline === null ? 'neutral' : sidecarOnline ? 'healthy' : 'critical'}
          subtitle={sidecarOnline === false ? 'Sin respuesta del motor Rust' : 'Rust Media Sidecar'}
        />
      </div>

      {/* ── Studio Canvas & Controls ──────────────────────────── */}
      {activeTab === 'adaptive' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div
            className={`p-6 rounded-3xl ${DASHBOARD_TOKENS.surfaces.card} space-y-5 border border-amber-500/30`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                Perfil de render adaptativo
              </span>
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">
                Confidence: {(confidenceScore * 100).toFixed(0)}%
              </span>
            </div>

            <div>
              <label
                className="text-xs font-medium text-slate-300 block mb-2"
                htmlFor="fld-prompt-adaptativo"
              >
                Prompt Adaptativo
              </label>
              <textarea
                id="fld-prompt-adaptativo"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={3}
                className="w-full p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800 text-white text-xs outline-none resize-none"
              />
            </div>

            <div>
              <label
                className="text-xs font-medium text-slate-300 block mb-2"
                htmlFor="fld-puntaje-de-confianza-entrada-m"
              >
                Puntaje de confianza (entrada manual)
              </label>
              <input
                id="fld-puntaje-de-confianza-entrada-m"
                type="range"
                min="0.4"
                max="1.0"
                step="0.05"
                value={confidenceScore}
                onChange={(e) => setConfidenceScore(parseFloat(e.target.value))}
                className="w-full accent-amber-500"
              />
              <div className="flex justify-between text-[10px] text-slate-500 mt-1">
                <span>0.4 (480p Eco)</span>
                <span>0.6 (720p Equilibrado)</span>
                <span>0.8+ (1080p Cine)</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-2">
                El puntaje lo proporciona esta interfaz; todavía no está conectado al Prediction
                Engine.
              </p>
            </div>

            <button
              onClick={handleAdaptiveGenerate}
              disabled={isGenerating}
              className="w-full py-3 bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-amber-600/20 transition disabled:opacity-50"
            >
              {isGenerating ? 'Renderizando MP4 en Rust...' : 'Generar video adaptativo'}
            </button>
            {error && (
              <p role="alert" className="text-xs text-rose-400">
                {error}
              </p>
            )}
          </div>

          <div
            className={`p-6 rounded-3xl ${DASHBOARD_TOKENS.surfaces.card} space-y-4 border border-slate-800`}
          >
            <span className="text-sm font-bold text-white block">Pipeline y Estado de Render</span>
            {adaptiveJob ? (
              <div className="space-y-3 font-mono text-xs">
                <div className="p-3 bg-slate-900 rounded-xl">
                  <span className="text-slate-500 block mb-1">JOB ID:</span>
                  <span className="text-cyan-400">{adaptiveJob.job_id}</span>
                </div>
                <div className="p-3 bg-slate-900 rounded-xl">
                  <span className="text-slate-500 block mb-1">RESOLUCIÓN ADAPTADA:</span>
                  <span className="text-emerald-400 font-bold">
                    {adaptiveJob.adapted_config.resolution}
                  </span>
                </div>
                <div className="p-3 bg-slate-900 rounded-xl">
                  <span className="text-slate-500 block mb-1">CALIDAD / FPS:</span>
                  <span className="text-amber-400 font-bold">
                    {adaptiveJob.adapted_config.quality} / {adaptiveJob.adapted_config.fps} fps
                  </span>
                </div>
                <div className="p-3 bg-slate-900 rounded-xl">
                  <span className="text-slate-500 block mb-1">DURACIÓN / TIEMPO DE RENDER:</span>
                  <span className="text-amber-400 font-bold">
                    {adaptiveJob.duration_seconds}s / {adaptiveJob.execution_time_ms}ms
                  </span>
                </div>
                <div className="p-3 bg-emerald-950/40 border border-emerald-800/40 rounded-xl text-emerald-300">
                  {adaptiveJob.adaptation_reason}
                </div>
                <p className="text-slate-500">
                  Fuente de adaptación: {adaptiveJob.adaptation_source}
                </p>
                <video
                  src={adaptiveJob.video_base64}
                  controls
                  className="w-full rounded-xl bg-black"
                />
              </div>
            ) : (
              <div className="h-64 flex flex-col items-center justify-center text-slate-500 border border-dashed border-slate-800 rounded-2xl">
                <Sparkles className="w-10 h-10 opacity-30 mb-2" />
                <p className="text-xs">El MP4 generado se mostrará aquí.</p>
              </div>
            )}
          </div>
        </div>
      ) : activeTab === 'timeline' ? (
        /* Fase 2: Timeline Multi-Track + Motion Brush */
        <div
          className={`rounded-3xl overflow-hidden ${DASHBOARD_TOKENS.surfaces.card}`}
          style={{ height: 560 }}
        >
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center text-slate-400 text-sm">
                <RefreshCw className="w-5 h-5 animate-spin mr-2" /> Cargando Timeline…
              </div>
            }
          >
            <TimelineTab />
          </Suspense>
        </div>
      ) : activeTab === 'library' ? (
        /* Biblioteca persistente: assets guardados en media_assets + Storage */
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-white">
              Biblioteca de assets ({libraryAssets.length})
            </span>
            <button
              onClick={() => void loadLibrary()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${libraryLoading ? 'animate-spin' : ''}`} />
              Recargar
            </button>
          </div>

          {libraryAssets.length === 0 ? (
            <div className="p-10 rounded-3xl border border-dashed border-slate-800 text-center text-slate-500">
              <Layers className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p className="text-xs">
                Todavía no hay assets guardados. Cada render de imagen o video se persiste
                automáticamente acá.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {libraryAssets.map((asset) => (
                <button
                  key={asset.id}
                  onClick={() => void openAssetPreview(asset)}
                  className="group relative aspect-square rounded-2xl bg-slate-950/80 border border-slate-800 overflow-hidden hover:border-cyan-500/50 transition-colors text-left"
                >
                  <AssetThumb asset={asset} />
                  <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/80 to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                    <p className="text-[10px] text-white truncate">{asset.prompt || '—'}</p>
                    <p className="text-[9px] text-slate-400 font-mono">
                      {asset.kind} · {new Date(asset.created_at).toLocaleDateString()}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {previewAsset && (
            <div
              className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-6"
              onClick={() => setPreviewAsset(null)}
            >
              <div
                className="max-w-4xl w-full bg-slate-900 rounded-2xl border border-slate-700 p-4"
                onClick={(e) => e.stopPropagation()}
              >
                {previewAsset.kind.startsWith('video') ? (
                  <video src={previewAsset.url} controls autoPlay className="w-full rounded-xl" />
                ) : previewAsset.kind.startsWith('audio') ? (
                  <audio src={previewAsset.url} controls autoPlay className="w-full" />
                ) : (
                  <img
                    src={previewAsset.url}
                    alt="asset preview"
                    className="w-full max-h-[70vh] object-contain rounded-xl"
                  />
                )}
                <div className="flex justify-end mt-3">
                  <button
                    onClick={() => setPreviewAsset(null)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Panel de Controles */}
          <div className={`p-6 rounded-3xl ${DASHBOARD_TOKENS.surfaces.card} space-y-5`}>
            <div className="flex items-center gap-2 text-white font-bold text-sm">
              <Sliders className="w-4 h-4 text-cyan-400" />
              Parámetros del Director
            </div>

            <div>
              <label
                className="text-xs font-medium text-slate-300 block mb-2"
                htmlFor="fld-prompt-de-escena"
              >
                Prompt de Escena
              </label>
              <textarea
                id="fld-prompt-de-escena"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={3}
                className="w-full p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800 text-white text-xs focus:ring-2 focus:ring-cyan-500 outline-none resize-none"
                placeholder="Describe el concepto visual..."
              />
            </div>

            <div>
              <label
                className="text-xs font-medium text-slate-300 block mb-2"
                htmlFor="fld-estilo-determinado"
              >
                Estilo Determinado
              </label>
              <select
                id="fld-estilo-determinado"
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="w-full p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-white text-xs focus:ring-2 focus:ring-cyan-500 outline-none"
              >
                <option value="cyberpunk">Cyberpunk (Neón / Dark Violet)</option>
                <option value="cinematic">Cinematic (Blue Hour / Amber)</option>
                <option value="cosmic">Cosmic (Nebulosa / Partículas)</option>
                <option value="nature">Nature (Verde Bosque / ESG)</option>
                <option value="minimal">Minimal (Monocromo / Geometría SDF)</option>
              </select>
            </div>

            {activeTab === 'image' && (
              <div>
                <label
                  className="text-xs font-medium text-slate-300 block mb-2"
                  htmlFor="fld-resolucion"
                >
                  Resolución
                </label>
                <select
                  id="fld-resolucion"
                  value={size}
                  onChange={(e) => setSize(e.target.value)}
                  className="w-full p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-white text-xs focus:ring-2 focus:ring-cyan-500 outline-none"
                >
                  <option value="256x256">256x256 (Ultra Rápido - 12ms)</option>
                  <option value="512x512">512x512 (Estándar - 35ms)</option>
                  <option value="1024x1024">1024x1024 (HD - 120ms)</option>
                </select>
              </div>
            )}

            <button
              onClick={handleGenerate}
              disabled={isGenerating}
              className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-cyan-900/30 transition-all disabled:opacity-50"
            >
              {isGenerating ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Sintetizando en Rust...
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" />
                  Renderizar Soberano
                </>
              )}
            </button>

            {error && (
              <div className="p-3 rounded-xl bg-rose-950/30 border border-rose-900/50 text-rose-400 text-xs">
                {error}
              </div>
            )}
          </div>

          {/* Viewport Principal */}
          <div
            className={`lg:col-span-2 p-6 rounded-3xl ${DASHBOARD_TOKENS.surfaces.card} flex flex-col justify-between`}
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs font-semibold text-slate-300">
                  Viewport de Renderizado
                </span>
                {currentResult && (
                  <span className="text-[11px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                    {currentResult.execution_time_ms} ms
                  </span>
                )}
              </div>

              <div className="w-full aspect-square max-h-[460px] bg-slate-950/80 rounded-2xl border border-slate-800/80 flex items-center justify-center overflow-hidden relative">
                {currentResult?.image_base64 ? (
                  <img
                    src={currentResult.image_base64}
                    alt={currentResult.prompt}
                    className="w-full h-full object-contain"
                  />
                ) : currentResult?.video_base64 ? (
                  <video
                    src={currentResult.video_base64}
                    controls
                    autoPlay
                    loop
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="text-center p-8 text-slate-500">
                    <Play className="w-12 h-12 mx-auto mb-3 opacity-30" />
                    <p className="text-xs">
                      El renderizado nativo aparecerá aquí instantáneamente al presionar Renderizar.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {currentResult && (
              <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-800/60">
                <div className="text-xs text-slate-400 truncate max-w-md font-mono">
                  ID: {currentResult.id}
                </div>
                <button
                  onClick={handleDownload}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Descargar
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Timeline Multi-Track & Motion Brush (Fase 2 Soberana) ── */}
      <SovereignTimelineAndMotionBrush />
    </div>
  );
}

/**
 * Thumbnail lazy de un asset de la biblioteca: baja el binario por el proxy
 * autenticado (/assets/:id/file) y crea un object URL. Las imágenes se
 * muestran directo; los videos muestran el primer frame (preload metadata).
 */
function AssetThumb({ asset }: { asset: LibraryAsset }) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    let revoked = false;
    let url: string | null = null;
    authenticatedFetch(`/api/v1/media/library/assets/${asset.id}/file`)
      .then(async (res) => {
        if (!res.ok) return;
        const blob = await res.blob();
        url = URL.createObjectURL(blob);
        if (!revoked) setObjectUrl(url);
      })
      .catch(() => {});
    return () => {
      revoked = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [asset.id]);

  if (!objectUrl) {
    return (
      <div className="w-full h-full flex items-center justify-center text-slate-600">
        {asset.kind === 'video' ? (
          <Film className="w-6 h-6" />
        ) : asset.kind === 'audio' ? (
          <Clock className="w-6 h-6" />
        ) : (
          <Palette className="w-6 h-6" />
        )}
      </div>
    );
  }

  if (asset.mime_type.startsWith('video/')) {
    return (
      <video src={objectUrl} muted preload="metadata" className="w-full h-full object-cover" />
    );
  }
  if (asset.mime_type.startsWith('audio/')) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-slate-900">
        <Play className="w-8 h-8 text-cyan-500/60" />
      </div>
    );
  }
  return (
    <img src={objectUrl} alt={asset.prompt || 'asset'} className="w-full h-full object-cover" />
  );
}
