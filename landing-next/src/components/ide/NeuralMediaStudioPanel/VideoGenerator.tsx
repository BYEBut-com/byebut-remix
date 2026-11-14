'use client';

import { VideoGeneratorProps, VideoResolution } from './types';
import { VoiceRecorder } from '../../shared/VoiceRecorder';

const RESOLUTIONS: Array<{ value: VideoResolution; label: string; hint: string }> = [
  { value: 'draft', label: 'Draft', hint: 'Borrador rápido, baja calidad' },
  { value: '720p', label: '720p', hint: 'HD estándar' },
  { value: '1080p', label: '1080p', hint: 'Full HD' },
  { value: '4k', label: '4K', hint: 'Ultra HD (más lento)' },
];

export function VideoGenerator({ state, onChange, onGenerate }: VideoGeneratorProps) {
  return (
    <div className="space-y-6">
      {/* Prompt */}
      <div>
        <label className="block text-sm font-medium text-slate-300">Prompt</label>
        <div className="mt-1 flex gap-2">
          <textarea
            className="flex-1 rounded-lg border border-white/[0.08] bg-[#151B2E] px-4 py-3 text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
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
          Describe acciones y transiciones. Ej: &quot;Una ciudad se despierta con el sol saliendo
          entre rascacielos&quot;
        </p>
      </div>

      {/* Settings */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Duration */}
        <div>
          <label className="block text-sm font-medium text-slate-300">Duración (segundos)</label>
          <input
            type="range"
            min="1"
            max="15"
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
            className="mt-1 w-full rounded-lg border border-white/[0.08] bg-[#151B2E] px-4 py-2 text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            value={state.fps}
            onChange={(e) => onChange({ fps: parseInt(e.target.value) })}
          >
            <option value={15} className="bg-[#151B2E]">
              15 (Rápido)
            </option>
            <option value={24} className="bg-[#151B2E]">
              24 (Cine)
            </option>
            <option value={30} className="bg-[#151B2E]">
              30 (Estándar)
            </option>
            <option value={60} className="bg-[#151B2E]">
              60 (Alto)
            </option>
          </select>
        </div>

        {/* Resolution */}
        <div>
          <label className="block text-sm font-medium text-slate-300">Resolución</label>
          <select
            className="mt-1 w-full rounded-lg border border-white/[0.08] bg-[#151B2E] px-4 py-2 text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            value={state.resolution}
            onChange={(e) => onChange({ resolution: e.target.value as VideoResolution })}
          >
            {RESOLUTIONS.map((r) => (
              <option key={r.value} value={r.value} className="bg-[#151B2E]">
                {r.label}
              </option>
            ))}
          </select>
          <p className="mt-1 text-[11px] text-slate-500">
            {RESOLUTIONS.find((r) => r.value === state.resolution)?.hint}
          </p>
        </div>

        {/* Creative mode */}
        <div className="flex items-center pt-6">
          <label className="flex items-center space-x-2">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-white/[0.08] bg-[#151B2E] text-blue-500 focus:ring-blue-500"
              checked={state.creative_mode}
              onChange={(e) => onChange({ creative_mode: e.target.checked })}
            />
            <span className="text-sm text-slate-300">Modo creativo</span>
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
          <div className="rounded-lg bg-emerald-900/20 px-4 py-2 text-sm text-emerald-400">
            {state.result.status} · {state.result.execution_time_ms}ms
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
      {state.result && (state.result.video_url || state.result.video_base64) && (
        <div className="space-y-4">
          <div className="aspect-video w-full overflow-hidden rounded-lg border border-white/[0.08] bg-black">
            <video
              src={state.result.video_url || state.result.video_base64 || ''}
              controls
              className="h-full w-full object-contain"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-lg bg-[#151B2E] p-4">
              <p className="text-xs font-medium text-slate-500">Estado</p>
              <p className="text-sm text-slate-300">{state.result.status}</p>
            </div>
            <div className="rounded-lg bg-[#151B2E] p-4">
              <p className="text-xs font-medium text-slate-500">Tiempo</p>
              <p className="text-sm text-slate-300">{state.result.execution_time_ms}ms</p>
            </div>
          </div>
          {(state.result.video_url || state.result.video_base64) && (
            <a
              href={state.result.video_url || state.result.video_base64 || '#'}
              download={`byebut-video-${state.result.id || 'generated'}.mp4`}
              className="inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#151B2E] px-4 py-2 text-sm text-slate-300 transition-colors hover:border-blue-500/50 hover:text-blue-400"
            >
              Descargar video
            </a>
          )}
        </div>
      )}

      {/* Honest empty result */}
      {state.result && !state.result.video_url && !state.result.video_base64 && (
        <div className="rounded-lg border border-amber-700/50 bg-amber-900/10 px-4 py-3 text-sm text-amber-300">
          La generación finalizó ({state.result.status}) pero el proveedor no devolvió video.
        </div>
      )}
    </div>
  );
}

export default VideoGenerator;
