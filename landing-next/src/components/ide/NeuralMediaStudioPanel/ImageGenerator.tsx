'use client';

import { ImageGeneratorProps } from './types';
import { VoiceRecorder } from '../../shared/VoiceRecorder';

export function ImageGenerator({ state, onChange, onGenerate }: ImageGeneratorProps) {
  const models = ['dall-e-3', 'stable-diffusion-xl', 'local-flux', 'local-aura-view'] as const;
  const qualities = ['standard', 'hd'] as const;
  const styles = ['vivid', 'natural'] as const;

  return (
    <div className="space-y-6">
      {/* Prompt */}
      <div>
        <label className="block text-sm font-medium text-slate-300">Prompt</label>
        <div className="mt-1 flex gap-2">
          <textarea
            className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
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
          Usa descripciones detalladas para mejores resultados. Ej: "Un paisaje futurista con ríos
          de luz y cielo estrellado"
        </p>
      </div>

      {/* Settings */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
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
                {model === 'dall-e-3'
                  ? 'DALL·E 3'
                  : model === 'stable-diffusion-xl'
                    ? 'Stable Diffusion XL'
                    : model}
              </option>
            ))}
          </select>
        </div>

        {/* Quality */}
        <div>
          <label className="block text-sm font-medium text-slate-300">Calidad</label>
          <select
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            value={state.quality}
            onChange={(e) => onChange({ quality: e.target.value as (typeof qualities)[number] })}
          >
            {qualities.map((quality) => (
              <option key={quality} value={quality}>
                {quality === 'standard' ? 'Estándar' : 'HD'}
              </option>
            ))}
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
            onChange={(e) => onChange({ height: parseInt(e.target.value) || 1024 })}
          />
        </div>

        {/* Style */}
        <div>
          <label className="block text-sm font-medium text-slate-300">Estilo</label>
          <select
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            value={state.style}
            onChange={(e) => onChange({ style: e.target.value as (typeof styles)[number] })}
          >
            {styles.map((style) => (
              <option key={style} value={style}>
                {style === 'vivid' ? 'Vívido' : 'Natural'}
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
              <span>Generando...</span>
            </span>
          ) : (
            'Generar Imagen'
          )}
        </button>

        {/* Results Summary */}
        {state.result && (
          <div className="rounded-lg bg-green-900/20 px-4 py-2 text-sm text-green-400">
            Generado en {state.result.duration_ms}ms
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
      {state.result?.image_url && (
        <div className="space-y-4">
          <div className="aspect-video w-full overflow-hidden rounded-lg border border-slate-700 bg-slate-900">
            <img
              src={state.result.image_url}
              alt="Generated image"
              className="h-full w-full object-contain"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-lg bg-slate-900 p-4">
              <p className="text-xs font-medium text-slate-500">Modelo</p>
              <p className="text-sm text-slate-300">{state.result.model}</p>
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

export default ImageGenerator;
