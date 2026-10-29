'use client';

import { BatchGeneratorProps } from './types';

export function BatchTab({ state, onChange, onGenerate }: BatchGeneratorProps) {
  const models = ['dall-e-3', 'stable-diffusion-xl', 'local-flux'] as const;
  const qualities = ['standard', 'hd'] as const;

  return (
    <div className="space-y-6">
      {/* Prompt */}
      <div>
        <label className="block text-sm font-medium text-slate-300">Prompt Base</label>
        <textarea
          className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          rows={3}
          placeholder="Prompt base que se usará para todas las imágenes (puedes usar placeholders like {number} o {color}..."
          value={state.prompt}
          onChange={(e) => onChange({ prompt: e.target.value })}
        />
        <p className="mt-2 text-xs text-slate-500">
          Usa &#123;variable&#125; para variaciones. Ej: &quot;Un retrato &#123;color&#125; en
          estilo &#123;artista&#125;&quot;
        </p>
      </div>

      {/* Settings */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Count */}
        <div>
          <label className="block text-sm font-medium text-slate-300">Cantidad</label>
          <input
            type="number"
            min="1"
            max="20"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            value={state.count}
            onChange={(e) => onChange({ count: parseInt(e.target.value) || 4 })}
          />
          <p className="mt-1 text-xs text-slate-500">Máximo 20 imágenes por lote</p>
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
                {model === 'dall-e-3'
                  ? 'DALL·E 3'
                  : model === 'stable-diffusion-xl'
                    ? 'Stable Diffusion XL'
                    : 'Local Flux'}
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
          <label className="block text-sm font-medium text-slate-300">Dimensiones</label>
          <div className="mt-1 flex space-x-2">
            <input
              type="number"
              className="w-1/2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              value={state.width}
              onChange={(e) => onChange({ width: parseInt(e.target.value) || 1024 })}
              placeholder="Ancho"
            />
            <input
              type="number"
              className="w-1/2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              value={state.height}
              onChange={(e) => onChange({ height: parseInt(e.target.value) || 1024 })}
              placeholder="Alto"
            />
          </div>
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
              <span>Generando Lote...</span>
            </span>
          ) : (
            `Generar ${state.count} Imágenes`
          )}
        </button>

        {state.result && (
          <div className="rounded-lg bg-green-900/20 px-4 py-2 text-sm text-green-400">
            {state.result.successful}/{state.result.total} exitosas
          </div>
        )}
      </div>

      {/* Error */}
      {state.error && (
        <div className="rounded-lg bg-red-900/20 px-4 py-3 text-sm text-red-400">
          Error: {state.error}
        </div>
      )}

      {/* Results */}
      {state.result && (
        <div className="space-y-4">
          <div className="grid grid-cols-4 gap-4">
            {state.result.results.map((result, idx) => (
              <div key={idx} className="rounded-lg bg-slate-900 p-2">
                {result.success && result.image_url ? (
                  <img
                    src={result.image_url}
                    alt={`Batch result ${idx}`}
                    className="aspect-square w-full rounded object-cover"
                  />
                ) : (
                  <div className="aspect-square w-full rounded bg-slate-800 flex items-center justify-center">
                    <span className="text-xs text-red-400">Error</span>
                  </div>
                )}
                <p className="mt-2 text-xs text-slate-400">#{idx + 1}</p>
              </div>
            ))}
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-4 rounded-lg bg-slate-900 p-4">
            <div>
              <p className="text-xs font-medium text-slate-500">Total</p>
              <p className="text-lg font-semibold text-slate-100">{state.result.total}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-green-500">Exitosas</p>
              <p className="text-lg font-semibold text-green-400">{state.result.successful}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-red-500">Fallidas</p>
              <p className="text-lg font-semibold text-red-400">{state.result.failed}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default BatchTab;
