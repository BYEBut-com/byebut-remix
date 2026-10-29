'use client';

import { TemplatesTabProps } from './types';

export function TemplatesTab({ state, onSelectTemplate, onRefresh }: TemplatesTabProps) {
  const categories = ['realistic', 'artistic', 'abstract', 'branding'] as const;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-slate-200">Templates de Marca</h3>
        <button
          onClick={onRefresh}
          disabled={state.isLoading}
          className="flex items-center space-x-2 rounded-lg bg-slate-800 px-4 py-2 text-sm text-slate-300 hover:bg-slate-700 disabled:opacity-50"
        >
          {state.isLoading ? (
            <>
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-slate-500 border-t-transparent"></div>
              <span>Cargando...</span>
            </>
          ) : (
            <>
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
              <span>Refrescar</span>
            </>
          )}
        </button>
      </div>

      {/* Categories Filter */}
      <div className="flex flex-wrap gap-2">
        {categories.map((category) => (
          <button
            key={category}
            className="rounded-full px-4 py-2 text-sm font-medium text-slate-300 border border-slate-700 hover:bg-slate-800 hover:border-slate-600"
          >
            {category === 'realistic'
              ? 'Realista'
              : category === 'artistic'
                ? 'Artístico'
                : category === 'abstract'
                  ? 'Abstracto'
                  : 'Branding'}
          </button>
        ))}
      </div>

      {state.templates.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-slate-800 bg-slate-900/50 py-12 text-center">
          <div className="mb-4 h-16 w-16 rounded-full bg-slate-800 flex items-center justify-center">
            <svg
              className="h-8 w-8 text-slate-500"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19.428 15.428a2 2 0 00-1.022-.547l-2.384-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414L5 7.536V11a2 2 0 01-2-2V5c0-1.103.896-2 2-2h12z"
              />
            </svg>
          </div>
          <p className="text-slate-400">No hay templates disponibles</p>
          <p className="mt-2 text-sm text-slate-500">
            Los templates se sincronizan con la base de datos
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {state.templates.map((template) => (
            <div
              key={template.id}
              onClick={() => onSelectTemplate(template)}
              className="group cursor-pointer rounded-lg border border-slate-700 bg-slate-900 p-4 hover:border-blue-500 hover:bg-slate-800 transition-all duration-200"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h4 className="text-lg font-semibold text-slate-200">{template.name}</h4>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {template.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-slate-800 px-2 py-1 text-xs text-slate-400"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
                <span className="rounded bg-blue-900/30 px-2 py-1 text-xs font-medium text-blue-400">
                  {template.category === 'realistic'
                    ? 'Realista'
                    : template.category === 'artistic'
                      ? 'Artístico'
                      : template.category === 'abstract'
                        ? 'Abstracto'
                        : 'Branding'}
                </span>
              </div>
              <div className="mt-3 rounded bg-slate-950 p-2">
                <p className="text-xs text-slate-400 line-clamp-3 font-mono">
                  {template.prompt_template}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Instructions */}
      <div className="rounded-lg bg-blue-900/10 border border-blue-900/30 p-4">
        <h4 className="text-sm font-semibold text-blue-400">Cómo usar templates</h4>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-blue-200">
          <li>Selecciona un template para copiar su prompt base</li>
          <li>Los templates se sincronizan automáticamente con la base de datos</li>
          <li>Puedes usar placeholders como {`{variable}`} para personalizar</li>
        </ul>
      </div>
    </div>
  );
}

export default TemplatesTab;
