/**
 * Offline Fallback Page
 * Se muestra cuando el usuario navega sin conexión a internet
 * y la página no está disponible en el cache del Service Worker
 */

'use client';

import React from 'react';

export default function OfflinePage() {
  const handleRetry = () => {
    window.location.reload();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-slate-900 to-slate-800 p-4">
      <div className="text-center space-y-6 max-w-md">
        {/* Icon */}
        <div className="flex justify-center">
          <div className="w-20 h-20 rounded-full bg-red-500/20 flex items-center justify-center">
            <svg
              className="w-12 h-12 text-red-500"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M8.111 16.332a9 9 0 11-4.08-4.743m7.07-3.072a9.01 9.01 0 010 .464M9 16h6m-6-4h6m6-12H3a3 3 0 00-3 3v12a3 3 0 003 3h18a3 3 0 003-3V3a3 3 0 00-3-3z"
              />
            </svg>
          </div>
        </div>

        {/* Heading */}
        <h1 className="text-3xl md:text-4xl font-bold text-white">
          Sin conexión
        </h1>

        {/* Message */}
        <p className="text-lg text-slate-300">
          No hay conexión a internet. Por favor, verifica tu conexión y
          vuelve a intentar.
        </p>

        {/* Additional info */}
        <div className="bg-slate-800/50 rounded-lg p-4 text-sm text-slate-400">
          <p>
            Si tienes una conexión activa, intenta recargar la página. Si el
            problema persiste, contacta a soporte.
          </p>
        </div>

        {/* Retry Button */}
        <button
          onClick={handleRetry}
          className="inline-flex items-center justify-center px-6 py-3 rounded-lg font-semibold text-white bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 transition-all duration-200 shadow-lg hover:shadow-xl active:scale-95"
        >
          <svg
            className="w-5 h-5 mr-2"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>
          Reintentar
        </button>

        {/* Footer */}
        <div className="pt-6 border-t border-slate-700">
          <p className="text-xs text-slate-500">
            ByeBut © 2024 • Soporte: support@byebut.com
          </p>
        </div>
      </div>
    </div>
  );
}
