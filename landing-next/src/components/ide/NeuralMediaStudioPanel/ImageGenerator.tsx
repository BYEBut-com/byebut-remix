'use client';

import { ImageGeneratorProps, MediaProvider, MediaSize } from './types';
import { VoiceRecorder } from '../../shared/VoiceRecorder';

const PROVIDERS: Array<{ value: MediaProvider; label: string; hint: string }> = [
  { value: 'sovereign', label: 'Sovereign', hint: 'Motor propio, siempre disponible' },
  { value: 'local', label: 'Local', hint: 'Modelo local en el sidecar' },
  { value: 'stable-diffusion', label: 'Stable Diffusion', hint: 'Requiere backend SD' },
  { value: 'openai', label: 'OpenAI', hint: 'Requiere OPENAI_API_KEY' },
];

const SIZES: Array<{ value: MediaSize; label: string }> = [
  { value: '512x512', label: '512 × 512' },
  { value: '1024x1024', label: '1024 × 1024' },
  { value: '1792x1024', label: '1792 × 1024 (horizontal)' },
  { value: '1024x1792', label: '1024 × 1792 (vertical)' },
  { value: 'square', label: 'Square (auto)' },
  { value: 'hd', label: 'HD (auto)' },
];

const STYLES = [
  { value: 'natural', label: 'Natural' },
  { value: 'vivid', label: 'Vívido' },
  { value: 'cinematic', label: 'Cinematográfico' },
  { value: 'minimal', label: 'Minimalista' },
];

export function ImageGenerator({ state, onChange, onGenerate }: ImageGeneratorProps) {
  return (
    <div className="space-y-6">
      {/* Prompt */}
      <div>
        <label className="block text-sm font-medium text-slate-300">Prompt</label>
        <div className="mt-1 flex gap-2">
          <textarea
            className="flex-1 rounded-lg border border-white/[0.08] bg-[#151B2E] px-4 py-3 text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            rows={4}
            placeholder="Describe la imagen que quieres generar..."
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
          Usa descripciones detalladas para mejores resultados. Ej: &quot;Un paisaje futurista con
          ríos de luz y cielo estrellado&quot;
        </p>
      </div>

      {/* Settings */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Provider */}
        <div>
          <label className="block text-sm font-medium text-slate-300">Proveedor</label>
          <select
            className="mt-1 w-full rounded-lg border border-white/[0.08] bg-[#151B2E] px-4 py-2 text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            value={state.provider}
            onChange={(e) => onChange({ provider: e.target.value as MediaProvider })}
          >
            {PROVIDERS.map((p) => (
              <option key={p.value} value={p.value} className="bg-[#151B2E]">
                {p.label}
              </option>
            ))}
          </select>
          <p className="mt-1 text-[11px] text-slate-500">
            {PROVIDERS.find((p) => p.value === state.provider)?.hint}
          </p>
        </div>

        {/* Size */}
        <div>
          <label className="block text-sm font-medium text-slate-300">Tamaño</label>
          <select
            className="mt-1 w-full rounded-lg border border-white/[0.08] bg-[#151B2E] px-4 py-2 text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            value={state.size}
            onChange={(e) => onChange({ size: e.target.value as MediaSize })}
          >
            {SIZES.map((s) => (
              <option key={s.value} value={s.value} className="bg-[#151B2E]">
                {s.label}
              </option>
            ))}
          </select>
        </div>

        {/* Style */}
        <div>
          <label className="block text-sm font-medium text-slate-300">Estilo</label>
          <select
            className="mt-1 w-full rounded-lg border border-white/[0.08] bg-[#151B2E] px-4 py-2 text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            value={state.style}
            onChange={(e) => onChange({ style: e.target.value })}
          >
            {STYLES.map((s) => (
              <option key={s.value} value={s.value} className="bg-[#151B2E]">
                {s.label}
              </option>
            ))}
          </select>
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
              <span>Generando...</span>
            </span>
          ) : (
            'Generar Imagen'
          )}
        </button>

        {/* Results Summary */}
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
      {state.result && (state.result.image_url || state.result.image_base64) && (
        <div className="space-y-4">
          <div className="aspect-video w-full overflow-hidden rounded-lg border border-white/[0.08] bg-[#090D16]">
            <img
              src={state.result.image_url || state.result.image_base64 || ''}
              alt="Generated image"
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
          {(state.result.image_url || state.result.image_base64) && (
            <a
              href={state.result.image_url || state.result.image_base64 || '#'}
              download={`byebut-image-${state.result.id || 'generated'}.png`}
              className="inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#151B2E] px-4 py-2 text-sm text-slate-300 transition-colors hover:border-blue-500/50 hover:text-blue-400"
            >
              Descargar imagen
            </a>
          )}
        </div>
      )}

      {/* Honest empty result: generation finished but no media returned */}
      {state.result && !state.result.image_url && !state.result.image_base64 && (
        <div className="rounded-lg border border-amber-700/50 bg-amber-900/10 px-4 py-3 text-sm text-amber-300">
          La generación finalizó ({state.result.status}) pero el proveedor no devolvió imagen. Probá
          con el proveedor &quot;Sovereign&quot;.
        </div>
      )}
    </div>
  );
}

export default ImageGenerator;
