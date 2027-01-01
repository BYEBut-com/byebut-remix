'use client';

import { useState } from 'react';
import {
  Sparkles,
  Loader2,
  Download,
  AlertTriangle,
  Image as ImageIcon,
  Clapperboard,
} from 'lucide-react';
import { authenticatedFetch, buildApiUrl } from '@/lib/api';
import { cn } from '@/lib/utils';

type Kind = 'image' | 'video';

const inputCls =
  'w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400/60 focus:outline-none focus:ring-2 focus:ring-sky-500/20 transition';

const selectCls =
  'rounded-xl border border-white/10 bg-[#0B0F19] px-3 py-2.5 text-sm text-slate-200 focus:border-sky-400/60 focus:outline-none transition';

function resolveAssetUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^https?:\/\//.test(url) || url.startsWith('data:') || url.startsWith('blob:')) return url;
  return buildApiUrl(url);
}

export function MediaFlow({ kind }: { kind: Kind }) {
  const isImage = kind === 'image';
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    url: string | null;
    provider?: string;
    meta?: string;
  } | null>(null);

  // Opciones por modalidad
  const [imageFormat, setImageFormat] = useState<'square' | 'portrait' | 'landscape' | 'story'>(
    'square'
  );
  const [imageQuality, setImageQuality] = useState<'standard' | 'hd'>('standard');
  const [imageStyle, setImageStyle] = useState<
    'natural' | 'vivid' | 'dramatic' | 'cinematic' | 'marketing'
  >('marketing');

  const [videoStyle, setVideoStyle] = useState<'cinematic' | 'animated' | 'documentary' | 'social'>(
    'cinematic'
  );
  const [videoDuration, setVideoDuration] = useState<'5s' | '10s' | '15s' | '30s'>('10s');

  const handleGenerate = async () => {
    if (!prompt.trim()) {
      setError('Escribí un prompt primero.');
      return;
    }
    setIsGenerating(true);
    setError(null);
    setResult(null);
    try {
      // En desarrollo, usa fetch directo sin auth (backend acepta usuario sintético)
      const isDev = process.env.NODE_ENV === 'development';
      const fetchFn = isDev ? fetch : authenticatedFetch;
      const fetchOptions = {
        method: 'POST' as const,
        headers: isDev ? { 'Content-Type': 'application/json' } : undefined,
        body: JSON.stringify(
          isImage
            ? {
                prompt: prompt.trim(),
                format: imageFormat,
                quality: imageQuality,
                style_preset: imageStyle,
                provider: 'auto',
              }
            : {
                prompt: prompt.trim(),
                style: videoStyle,
                duration: videoDuration,
              }
        ),
      };

      const endpoint = isImage ? '/api/v1/video/image/generate' : '/api/v1/video/generate';
      const res = await fetchFn(endpoint, fetchOptions);
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || data.message || `Error ${res.status}`);
      }

      const url = resolveAssetUrl(isImage ? data.storage_url : data.video_url || data.storage_url);
      setResult({
        url,
        provider: isImage ? data.provider : data.codec || data.storage_kind,
        meta: isImage
          ? data.metadata
            ? [
                data.metadata.width && data.metadata.height
                  ? `${data.metadata.width}×${data.metadata.height}`
                  : null,
                data.metadata.generation_time_ms
                  ? `${(data.metadata.generation_time_ms / 1000).toFixed(1)}s`
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')
            : undefined
          : [
              data.duration_seconds ? `${data.duration_seconds}s` : null,
              data.file_size_bytes ? `${(data.file_size_bytes / 1024 / 1024).toFixed(1)} MB` : null,
              data.generation_time_ms
                ? `${(data.generation_time_ms / 1000).toFixed(1)}s gen`
                : null,
            ]
              .filter(Boolean)
              .join(' · '),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al generar');
    } finally {
      setIsGenerating(false);
    }
  };

  const Icon = isImage ? ImageIcon : Clapperboard;
  const accentText = isImage ? 'text-sky-300' : 'text-emerald-300';
  const accentBtn = isImage
    ? 'from-sky-600 to-cyan-600 hover:from-sky-500 hover:to-cyan-500'
    : 'from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500';

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur">
        <div className="mb-4 flex items-center gap-2">
          <Icon className={cn('h-4 w-4', accentText)} />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
            {isImage ? 'Generar imagen' : 'Generar video'}
          </h2>
          {isImage && (
            <span className="ml-auto rounded-full bg-sky-500/10 px-2.5 py-0.5 text-[10px] font-medium text-sky-300">
              Motor soberano · sin APIs externas
            </span>
          )}
          {!isImage && (
            <span className="ml-auto rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-medium text-emerald-300">
              rust-sidecar · ffmpeg
            </span>
          )}
        </div>

        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={
            isImage
              ? 'Ej: "producto de café uruguayo sobre fondo rústico, estilo fotográfico comercial"'
              : 'Ej: "timelapse de la rambla de Montevideo al atardecer, estilo cinematográfico"'
          }
          className={cn(inputCls, 'h-28 resize-none')}
        />

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {isImage ? (
            <>
              <select
                value={imageFormat}
                onChange={(e) => setImageFormat(e.target.value as typeof imageFormat)}
                className={selectCls}
              >
                <option value="square">Cuadrada</option>
                <option value="portrait">Vertical</option>
                <option value="landscape">Horizontal</option>
                <option value="story">Story</option>
              </select>
              <select
                value={imageQuality}
                onChange={(e) => setImageQuality(e.target.value as typeof imageQuality)}
                className={selectCls}
              >
                <option value="standard">Calidad estándar</option>
                <option value="hd">HD</option>
              </select>
              <select
                value={imageStyle}
                onChange={(e) => setImageStyle(e.target.value as typeof imageStyle)}
                className={selectCls}
              >
                <option value="marketing">Marketing</option>
                <option value="natural">Natural</option>
                <option value="vivid">Vivo</option>
                <option value="dramatic">Dramático</option>
                <option value="cinematic">Cinemático</option>
              </select>
            </>
          ) : (
            <>
              <select
                value={videoStyle}
                onChange={(e) => setVideoStyle(e.target.value as typeof videoStyle)}
                className={selectCls}
              >
                <option value="cinematic">Cinemático</option>
                <option value="animated">Animado</option>
                <option value="documentary">Documental</option>
                <option value="social">Social media</option>
              </select>
              <select
                value={videoDuration}
                onChange={(e) => setVideoDuration(e.target.value as typeof videoDuration)}
                className={selectCls}
              >
                <option value="5s">5 segundos</option>
                <option value="10s">10 segundos</option>
                <option value="15s">15 segundos</option>
                <option value="30s">30 segundos</option>
              </select>
              <div className="flex items-center rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-xs text-slate-500">
                Requiere ffmpeg en el sidecar
              </div>
            </>
          )}
        </div>

        <button
          onClick={handleGenerate}
          disabled={isGenerating || !prompt.trim()}
          className={cn(
            'mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r px-6 py-3.5 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto',
            accentBtn
          )}
        >
          {isGenerating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Generando…
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" /> {isImage ? 'Generar imagen' : 'Generar video'}
            </>
          )}
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <p className="text-sm text-rose-300">{error}</p>
        </div>
      )}

      {result && (
        <div
          className={cn(
            'rounded-2xl border p-6',
            isImage
              ? 'border-sky-500/30 bg-sky-500/[0.07]'
              : 'border-emerald-500/30 bg-emerald-500/[0.07]'
          )}
        >
          {isImage ? (
            result.url ? (
              <img
                src={result.url}
                alt={prompt}
                className="max-h-[480px] w-auto rounded-xl border border-white/10 object-contain"
              />
            ) : (
              <p className="text-sm text-amber-300">
                La generación respondió pero sin URL de imagen — revisá el sidecar.
              </p>
            )
          ) : result.url ? (
            <video
              src={result.url}
              controls
              preload="metadata"
              className="max-h-[480px] w-full rounded-xl border border-white/10 bg-black"
            />
          ) : (
            <p className="text-sm text-amber-300">
              El video se generó pero no devolvió URL reproducible.
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-4">
            {result.meta && <p className="text-xs text-slate-400">{result.meta}</p>}
            {result.provider && (
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-medium text-slate-300">
                {result.provider}
              </span>
            )}
            {result.url && (
              <a
                href={result.url}
                download
                target="_blank"
                rel="noopener noreferrer"
                className="ml-auto inline-flex items-center gap-1.5 text-sm font-semibold text-slate-200 transition hover:text-white"
              >
                <Download className="h-4 w-4" /> Descargar
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
