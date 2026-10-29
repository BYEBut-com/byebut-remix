'use client';

import { VideoGeneratorProps } from './types';
import { VoiceRecorder } from '../../shared/VoiceRecorder';

export function VideoGenerator({ state, onChange, onGenerate }: VideoGeneratorProps) {
  const models = ['gemini-2.0-flash-exp', 'stable-video-diffusion', 'local-video-gen'] as const;

  return (
    <div className="space-y-6">
      {/* Prompt */}
      <div>
        <label className="block text-sm font-medium text-slate-300">Prompt</label>
        <div className="mt-1 flex gap-2">
          <textarea
            className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            rows={4}
            placeholder="Describe la escena video que quieres generar..."
            value={state.prompt}
            onChange={(e) => onChange({ prompt: e.target.value })}
          />
          <VoiceRecorder
            onTranscribe={(text) =>
              onChange({ prompt: state.prompt + (state.prompt ? ' ' : '') + text })
            }
            disabled={state.isLoading}
            language="es"
            maxDuration={30}
          />
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Describe acciones y transiciones. Ej: "Una ciudad se despierta con el sol saliendo entre
          rascacielos"
        </p>
      </div>

      {/* Settings */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Duration */}
        <div>
          <label className="block text-sm font-medium text-slate-300">Duración (segundos)</label>
          <input
            type="range"
            min="2"
            max="10"
            step="1"
            className="mt-3 w-full accent-blue-500"
            value={state.duration_seconds}
            onChange={(e) => onChange({ duration_seconds: parseInt(e.target.value) })}
          />
          <p className="mt-1 text-center text-sm text-blue-400">{state.duration_seconds}s</p>
        </div>

        {/* FPS */}
        <div>
          <label className="block text-sm font-medium text-slate-300">FPS</label>
          <select
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            value={state.fps}
            onChange={(e) => onChange({ fps: parseInt(e.target.value) })}
          >
            <option value={24}>24 (Cine)</option>
            <option value={30}>30 (Estándar)</option>
            <option value={60}>60 (Alto)</option>
          </select>
        </div>

        {/* Dimensions */}
        <div>
          <label className="block text-sm font-medium text-slate-300">Ancho (px)</label>
          <input
            type="number"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            value={state.width}
            onChange={(e) => onChange({ width: parseInt(e.target.value) || 1024 })}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-300">Alto (px)</label>
          <input
            type="number"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            value={state.height}
            onChange={(e) => onChange({ height: parseInt(e.target.value) || 576 })}
          />
        </div>

        {/* Model */}
        <div>
          <label className="block text-sm font-medium text-slate-300">Modelo</label>
          <select
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            value={state.model}
            onChange={(e) => onChange({ model: e.target.value as (typeof models)[number] })}
          >
            {models.map((model) => (
              <option key={model} value={model}>
                {model === 'gemini-2.0-flash-exp'
                  ? 'Gemini 2.0 Flash'
                  : model === 'stable-video-diffusion'
                    ? 'SVD'
                    : 'Local Video Gen'}
              </option>
            ))}
          </select>
        </div>

        {/* Cache */}
        <div className="flex items-center pt-6">
          <label className="flex items-center space-x-2">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-blue-500 focus:ring-blue-500"
              checked={state.use_cache}
              onChange={(e) => onChange({ use_cache: e.target.checked })}
            />
            <span className="text-sm text-slate-300">Usar caché</span>
          </label>
        </div>
      </div>

      {/* Generate Button */}
      <div className="flex items-center space-x-4">
        <button
          onClick={onGenerate}
          disabled={state.isLoading || !state.prompt}
          className={`
            flex-1 rounded-lg px-6 py-3 font-medium text-white transition-colors
            ${
              state.isLoading || !state.prompt
                ? 'cursor-not-allowed bg-slate-700'
                : 'bg-blue-600 hover:bg-blue-700 active:bg-blue-800'
            }
          `}
        >
          {state.isLoading ? (
            <span className="flex items-center justify-center space-x-2">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent"></div>
              <span>Generando Video...</span>
            </span>
          ) : (
            'Generar Video'
          )}
        </button>

        {state.result && (
          <div className="rounded-lg bg-green-900/20 px-4 py-2 text-sm text-green-400">
            {state.result.duration_seconds}s en {state.result.duration_ms}ms
          </div>
        )}
      </div>

      {/* Error */}
      {state.error && (
        <div className="rounded-lg bg-red-900/20 px-4 py-3 text-sm text-red-400">
          Error: {state.error}
        </div>
      )}

      {/* Result */}
      {state.result?.video_url && (
        <div className="space-y-4">
          <div className="aspect-video w-full overflow-hidden rounded-lg border border-slate-700 bg-black">
            <video
              src={state.result.video_url}
              controls
              className="h-full w-full object-contain"
              poster={state.result.video_base64 ? undefined : undefined}
            >
              {state.result.video_base64 && <track kind="captions" srcLang="es" label="Video" />}
            </video>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-lg bg-slate-900 p-4">
              <p className="text-xs font-medium text-slate-500">FPS</p>
              <p className="text-sm text-slate-300">{state.result.fps}</p>
            </div>
            <div className="rounded-lg bg-slate-900 p-4">
              <p className="text-xs font-medium text-slate-500">Caché</p>
              <p className="text-sm text-slate-300">{state.result.cache_hit ? 'Hit' : 'Miss'}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default VideoGenerator;
