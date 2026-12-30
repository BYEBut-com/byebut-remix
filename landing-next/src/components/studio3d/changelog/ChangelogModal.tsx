/**
 * Modal de changelog/novedades para Studio 3D
 *
 * Muestra novedades al iniciar si hay cambios nuevos
 * - Lista de cambios por versión
 * - Link a notas de release
 * - Don't show again checkbox
 */

'use client';

import React, { useState, useEffect } from 'react';

interface ChangelogEntry {
  version: string;
  date: string; // YYYY-MM-DD
  changes: string[];
}

interface ChangelogModalProps {
  currentVersion: string; // ej: '1.2'
}

const CHANGELOG: ChangelogEntry[] = [
  {
    version: '1.2',
    date: '2026-12-30',
    changes: [
      'Command palette (Ctrl+P)',
      'Export avanzado (STEP, STL, GLTF, 3MF)',
      'Telemetría anónima con opt-in',
      'Sistema de feedback in-app',
      'Onboarding guiado',
      'Tips contextuales',
    ],
  },
  {
    version: '1.1',
    date: '2026-12-27',
    changes: [
      'Finite Element Analysis (FEA) básico',
      'Sheet metal design',
      'Mejoras en viewport performance',
      'Inspector mejorado',
    ],
  },
  {
    version: '1.0',
    date: '2026-12-20',
    changes: [
      'Lanzamiento inicial de Studio 3D',
      'Generación de modelos con IA',
      'Viewport 3D interactivo',
      'Exportación a formatos comunes',
    ],
  },
];

const STORAGE_KEY = 'studio3d_changelog_shown';

export default function ChangelogModal({ currentVersion }: ChangelogModalProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [dontShowAgain, setDontShowAgain] = useState(false);

  useEffect(() => {
    // Verificar si ya mostramos el changelog para esta versión
    const lastShown = localStorage.getItem(STORAGE_KEY);
    if (lastShown === currentVersion) {
      return;
    }

    // Mostrar changelog si es versión nueva
    setIsOpen(true);
  }, [currentVersion]);

  const handleClose = () => {
    setIsOpen(false);
    if (dontShowAgain) {
      localStorage.setItem(STORAGE_KEY, currentVersion);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Overlay */}
      <div
        className="fixed inset-0 bg-black bg-opacity-50 z-40"
        onClick={handleClose}
        role="presentation"
      />

      {/* Modal */}
      <div className="fixed inset-0 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[80vh] overflow-y-auto">
          {/* Header */}
          <div className="sticky top-0 bg-gradient-to-r from-blue-50 to-indigo-50 p-6 border-b">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold text-gray-900">Novedades</h2>
                <p className="text-sm text-gray-600 mt-1">
                  Cambios en Studio 3D versión {currentVersion}
                </p>
              </div>
              <button
                onClick={handleClose}
                className="text-gray-500 hover:text-gray-700 text-2xl leading-none"
                aria-label="Close"
              >
                ×
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="p-6 space-y-6">
            {CHANGELOG.map((entry) => (
              <div key={entry.version}>
                <div className="flex items-center gap-3 mb-3">
                  <h3 className="text-lg font-semibold text-gray-900">
                    v{entry.version}
                  </h3>
                  <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">
                    {new Date(entry.date).toLocaleDateString('es-ES', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })}
                  </span>
                </div>

                <ul className="space-y-2">
                  {entry.changes.map((change, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-sm text-gray-700">
                      <span className="text-indigo-600 font-bold flex-shrink-0 mt-0.5">
                        +
                      </span>
                      <span>{change}</span>
                    </li>
                  ))}
                </ul>

                {entry.version !== CHANGELOG[CHANGELOG.length - 1].version && (
                  <div className="mt-4 border-t border-gray-200" />
                )}
              </div>
            ))}
          </div>

          {/* Footer */}
          <div className="sticky bottom-0 bg-gray-50 p-6 border-t flex items-center justify-between">
            <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
              <input
                type="checkbox"
                checked={dontShowAgain}
                onChange={(e) => setDontShowAgain(e.target.checked)}
                className="rounded"
              />
              No mostrar nuevamente
            </label>

            <div className="flex gap-2">
              <a
                href="/studio-3d/release-notes"
                className="px-4 py-2 text-sm font-medium text-blue-600 hover:text-blue-800"
              >
                Ver notas completas →
              </a>
              <button
                onClick={handleClose}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded hover:bg-blue-700 transition"
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
