'use client';

import { BatchGeneratorProps, MediaProvider, MediaSize } from './types';

const PROVIDERS: Array<{ value: MediaProvider; label: string }> = [
  { value: 'sovereign', label: 'Sovereign' },
  { value: 'local', label: 'Local' },
  { value: 'stable-diffusion', label: 'Stable Diffusion' },
  { value: 'openai', label: 'OpenAI' },
];

const SIZES: Array<{ value: MediaSize; label: string }> = [
  { value: '256x256', label: '256 × 256' },
  { value: '512x512', label: '512 × 512' },
  { value: '1024x1024', label: '1024 × 1024' },
];

const STYLES = [
  { value: 'natural', label: 'Natural' },
  { value: 'vivid', label: 'Vívido' },
  { value: 'cinematic', label: 'Cinematográfico' },
];

export function BatchTab({ state, onChange, onGenerate }: BatchGeneratorProps) {
  return (
    <div className="space-y-6">
      {/* Prompt */}
      <div>
        <label className="block text-sm font-medium text-slate-300">Prompt Base</label>
        <textarea
          className="mt-1 w-full rounded-lg border border-white/[0.08] bg-[#151B2E] px-4 py-3 text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          rows={3}
          placeholder="Prompt base para todas las imágenes del lote..."
          value={state.prompt}
          onChange={(e) => onChange({ prompt: e.target.value })}
        />
        <p className="mt-2 text-xs text-slate-500">
          Se generarán <span className="text-slate-300">{state.count}</span> imágenes con el mismo
          prompt usando el proveedor y tamaño seleccionados.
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
            className="mt-1 w-full rounded-lg border border-white/[0.08] bg-[#151B2E] px-4 py-2 text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            value={state.count}
            onChange={(e) => onChange({ count: parseInt(e.target.value) || 4 })}
          />
          <p className="mt-1 text-xs text-slate-500">Máximo 20 imágenes por lote</p>
        </div>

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
              <span>Generando Lote...</span>
            </span>
          ) : (
            `Generar ${state.count} Imágenes`
          )}
        </button>

        {state.result && (
          <div className="rounded-lg bg-emerald-900/20 px-4 py-2 text-sm text-emerald-400">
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
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {state.result.results.map((result, idx) => {
              const src = result.image_url || result.image_base64;
              return (
                <div
                  key={result.id || idx}
                  className="rounded-lg border border-white/[0.08] bg-[#151B2E] p-2"
                >
                  {result.status === 'completed' && src ? (
                    <img
                      src={src}
                      alt={`Batch result ${idx + 1}`}
                      className="aspect-square w-full rounded object-cover"
                    />
                  ) : (
                    <div className="flex aspect-square w-full items-center justify-center rounded bg-[#090D16]">
                      <span className="text-xs text-red-400">
                        {result.status || 'Error'}
                      </span>
                    </div>
                  )}
                  <p className="mt-2 text-xs text-slate-400">
                    #{idx + 1} · {result.execution_time_ms}ms
                  </p>
                </div>
              );
            })}
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-4 rounded-lg bg-[#151B2E] p-4">
            <div>
              <p className="text-xs font-medium text-slate-500">Total</p>
              <p className="text-lg font-semibold text-slate-100">{state.result.total}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-emerald-500">Exitosas</p>
              <p className="text-lg font-semibold text-emerald-400">{state.result.successful}</p>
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
