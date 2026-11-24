'use client';

import { useState } from 'react';
import { authenticatedFetch } from '@/lib/api';

interface GenerationCompleteProps {
  appId: string;
  onNewApp: () => void;
}

export function GenerationComplete({ appId, onNewApp }: GenerationCompleteProps) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDownload = async () => {
    setDownloading(true);
    setError(null);

    try {
      const response = await authenticatedFetch(
        `/api/v1/generator/apps/${encodeURIComponent(appId)}/download`
      );

      if (!response.ok) throw new Error('Error al descargar');

      // Get filename from Content-Disposition header
      const contentDisposition = response.headers.get('content-disposition');
      let filename = 'app.zip';
      if (contentDisposition) {
        const match = contentDisposition.match(/filename="([^"]+)"/);
        if (match) filename = match[1];
      }

      // Create blob and download
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al descargar');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto bg-white rounded-lg shadow-lg p-8 text-center">
      <div className="text-6xl text-green-500 mb-6">🎉</div>

      <h2 className="text-3xl font-bold mb-2">¡Listo!</h2>
      <p className="text-gray-600 mb-8">Tu app fue generada y está lista para descargar.</p>

      {error && (
        <div className="mb-4 p-4 bg-red-100 border border-red-400 text-red-700 rounded text-sm">
          {error}
        </div>
      )}

      <div className="space-y-3">
        <button
          onClick={handleDownload}
          disabled={downloading}
          className="w-full bg-green-600 text-white py-3 rounded-lg font-semibold hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition"
        >
          {downloading ? 'Descargando…' : '⬇️ Descargar ZIP'}
        </button>

        <button
          onClick={onNewApp}
          className="w-full border border-gray-300 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-50 transition"
        >
          Crear otra app
        </button>
      </div>

      <div className="mt-8 p-4 bg-blue-50 border border-blue-200 rounded-lg text-sm text-gray-700">
        <p className="font-semibold mb-2">📦 Qué incluye:</p>
        <ul className="text-left space-y-1 text-xs">
          <li>✓ Frontend Next.js (App Router)</li>
          <li>✓ Backend Express (TypeScript)</li>
          <li>✓ Estilos con Tailwind CSS</li>
          <li>✓ Configuración type-safe</li>
          <li>✓ Stubs en Rust (para features avanzadas)</li>
          <li>✓ Lista para deploy (Vercel + Railway)</li>
        </ul>
      </div>
    </div>
  );
}
