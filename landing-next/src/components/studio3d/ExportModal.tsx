'use client';

import React, { useState, useMemo } from 'react';
import { Download, X } from 'lucide-react';

export interface ExportOptions {
  format: 'glb' | 'stl' | 'obj' | 'step' | 'dxf';
  resolution: 'low' | 'medium' | 'high';
  applyTransforms: boolean;
  includeMaterials: boolean;
  bakeAnimation: boolean;
  tolerance: number; // precisión lineal CAD/STL (mm)
  angleTolerances: number; // tolerancia angular CAD (grados)
  optimizeGeometry: boolean; // reducción de vértices
  embedTextures: boolean; // embeber texturas en el archivo
  fileName: string; // template de nombre, ej: "{name}_{date}"
}

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExport: (options: ExportOptions) => Promise<void>;
  isLoading?: boolean;
}

const FORMAT_INFO: Record<string, { label: string; desc: string; exts: string[] }> = {
  glb: {
    label: 'GLB (Web)',
    desc: 'Formato comprimido para web, con materiales',
    exts: ['glb'],
  },
  stl: {
    label: 'STL (Impresión 3D)',
    desc: 'Formato para impresoras 3D, geometría pura',
    exts: ['stl'],
  },
  obj: {
    label: 'OBJ (General)',
    desc: 'Formato estándar universal con materiales MTL',
    exts: ['obj', 'mtl'],
  },
  step: {
    label: 'STEP (CAD)',
    desc: 'Formato CAD profesional con precisión',
    exts: ['step'],
  },
  dxf: {
    label: 'DXF (Chapa)',
    desc: 'Formato para corte/mecanizado CNC',
    exts: ['dxf'],
  },
};

/** Resuelve el template de nombre de archivo ({name}, {date}, {format}) */
export function resolveExportFileName(
  template: string,
  name: string,
  format: string
): string {
  const date = new Date().toISOString().slice(0, 10);
  const safeName = name.replace(/[^\w.-]+/g, '_') || 'model';
  return template
    .replace(/\{name\}/g, safeName)
    .replace(/\{date\}/g, date)
    .replace(/\{format\}/g, format)
    .replace(/[^\w.-]+/g, '_');
}

export function ExportModal({
  isOpen,
  onClose,
  onExport,
  isLoading = false,
}: ExportModalProps) {
  const [options, setOptions] = useState<ExportOptions>({
    format: 'glb',
    resolution: 'medium',
    applyTransforms: true,
    includeMaterials: true,
    bakeAnimation: false,
    tolerance: 0.01,
    angleTolerances: 0.5,
    optimizeGeometry: false,
    embedTextures: true,
    fileName: '{name}_{date}',
  });

  const estimatedSize = useMemo(() => {
    // Simulación simple: tamaño estimado basado en formato
    const baseSizes = {
      glb: 500,
      stl: 1200,
      obj: 800,
      step: 2000,
      dxf: 400,
    };
    const multipliers = {
      low: 0.5,
      medium: 1.0,
      high: 2.5,
    };
    return (baseSizes[options.format] * multipliers[options.resolution] / 1024).toFixed(1);
  }, [options.format, options.resolution]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800/40 sticky top-0 bg-slate-900">
          <h2 className="text-lg font-semibold text-white">Exportar modelo</h2>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="px-6 py-5 space-y-5">
          {/* Format selection */}
          <div>
            <label className="text-sm font-semibold text-slate-100 mb-3 block">
              Formato de archivo
            </label>
            <div className="space-y-2">
              {(Object.entries(FORMAT_INFO) as Array<[string, any]>).map(([fmt, info]) => (
                <button
                  key={fmt}
                  onClick={() => setOptions({ ...options, format: fmt as any })}
                  className={`w-full px-4 py-3 rounded-lg text-left transition border ${
                    options.format === fmt
                      ? 'bg-indigo-600/20 border-indigo-500/40 text-indigo-100'
                      : 'bg-slate-800/30 border-slate-700/40 text-slate-300 hover:border-slate-600/60'
                  }`}
                >
                  <div className="font-medium text-sm">{info.label}</div>
                  <div className="text-xs text-slate-400 mt-1">{info.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Resolution */}
          <div>
            <label className="text-sm font-semibold text-slate-100 mb-3 block">
              Resolución
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['low', 'medium', 'high'] as const).map((res) => (
                <button
                  key={res}
                  onClick={() => setOptions({ ...options, resolution: res })}
                  className={`py-2 rounded-lg text-xs font-medium transition ${
                    options.resolution === res
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-800/50 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {res === 'low' ? 'Baja' : res === 'medium' ? 'Media' : 'Alta'}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500 mt-2">
              Tamaño estimado: ~{estimatedSize} KB
            </p>
          </div>

          {/* Options */}
          <div>
            <label className="text-sm font-semibold text-slate-100 mb-3 block">
              Opciones
            </label>
            <div className="space-y-2">
              <label className="flex items-center gap-3 p-2 rounded-lg hover:bg-slate-800/30 cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={options.applyTransforms}
                  onChange={(e) =>
                    setOptions({ ...options, applyTransforms: e.target.checked })
                  }
                  className="w-4 h-4 rounded accent-indigo-500"
                />
                <span className="text-xs text-slate-300">Bake transforms a vértices</span>
              </label>

              {(options.format === 'glb' || options.format === 'obj') && (
                <label className="flex items-center gap-3 p-2 rounded-lg hover:bg-slate-800/30 cursor-pointer transition">
                  <input
                    type="checkbox"
                    checked={options.includeMaterials}
                    onChange={(e) =>
                      setOptions({ ...options, includeMaterials: e.target.checked })
                    }
                    className="w-4 h-4 rounded accent-indigo-500"
                  />
                  <span className="text-xs text-slate-300">Incluir materiales</span>
                </label>
              )}

              <label className="flex items-center gap-3 p-2 rounded-lg hover:bg-slate-800/30 cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={options.bakeAnimation}
                  onChange={(e) =>
                    setOptions({ ...options, bakeAnimation: e.target.checked })
                  }
                  className="w-4 h-4 rounded accent-indigo-500"
                />
                <span className="text-xs text-slate-300">Bake animación (si existe)</span>
              </label>

              <label className="flex items-center gap-3 p-2 rounded-lg hover:bg-slate-800/30 cursor-pointer transition">
                <input
                  type="checkbox"
                  checked={options.optimizeGeometry}
                  onChange={(e) =>
                    setOptions({ ...options, optimizeGeometry: e.target.checked })
                  }
                  className="w-4 h-4 rounded accent-indigo-500"
                />
                <span className="text-xs text-slate-300">
                  Optimizar geometría (reducir vértices)
                </span>
              </label>

              {(options.format === 'glb' || options.format === 'obj') && (
                <label className="flex items-center gap-3 p-2 rounded-lg hover:bg-slate-800/30 cursor-pointer transition">
                  <input
                    type="checkbox"
                    checked={options.embedTextures}
                    onChange={(e) =>
                      setOptions({ ...options, embedTextures: e.target.checked })
                    }
                    className="w-4 h-4 rounded accent-indigo-500"
                  />
                  <span className="text-xs text-slate-300">Embeber texturas</span>
                </label>
              )}
            </div>
          </div>

          {/* File naming */}
          <div>
            <label className="text-sm font-semibold text-slate-100 mb-2 block">
              Nombre de archivo
            </label>
            <input
              type="text"
              value={options.fileName}
              onChange={(e) => setOptions({ ...options, fileName: e.target.value })}
              placeholder="{name}_{date}"
              className="w-full px-3 py-2 rounded-lg border border-slate-700 bg-slate-900/60 text-xs text-white focus:outline-none focus:border-indigo-500 transition font-mono"
            />
            <p className="text-[10px] text-slate-500 mt-1">
              Variables: {'{name}'} (nombre del modelo), {'{date}'} (fecha), {'{format}'} (extensión)
            </p>
          </div>

          {/* Tolerances: CAD (step/dxf) y STL según spec */}
          {(options.format === 'step' ||
            options.format === 'dxf' ||
            options.format === 'stl') && (
            <div>
              <label className="text-sm font-semibold text-slate-100 mb-3 block">
                Tolerancias de exportación
              </label>
              <div className="space-y-3">
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">
                    Precisión lineal (mm): {options.tolerance.toFixed(3)}
                  </label>
                  <input
                    type="range"
                    min="0.001"
                    max="0.1"
                    step="0.001"
                    value={options.tolerance}
                    onChange={(e) =>
                      setOptions({
                        ...options,
                        tolerance: parseFloat(e.target.value),
                      })
                    }
                    className="w-full h-2 rounded-lg bg-slate-800 accent-indigo-500"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-400 mb-1 block">
                    Tolerancia angular (°): {options.angleTolerances.toFixed(1)}
                  </label>
                  <input
                    type="range"
                    min="0.1"
                    max="5"
                    step="0.1"
                    value={options.angleTolerances}
                    onChange={(e) =>
                      setOptions({
                        ...options,
                        angleTolerances: parseFloat(e.target.value),
                      })
                    }
                    className="w-full h-2 rounded-lg bg-slate-800 accent-indigo-500"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex gap-3 px-6 py-4 border-t border-slate-800/40 bg-slate-900/50">
          <button
            onClick={onClose}
            disabled={isLoading}
            className="flex-1 px-4 py-2.5 rounded-lg border border-slate-700 hover:border-slate-600 text-slate-300 hover:text-white transition text-sm font-medium disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            onClick={() => onExport(options)}
            disabled={isLoading}
            className="flex-1 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-600/50 text-white transition text-sm font-medium flex items-center justify-center gap-2"
          >
            <Download size={16} />
            {isLoading ? 'Exportando...' : 'Descargar'}
          </button>
        </div>
      </div>
    </div>
  );
}
