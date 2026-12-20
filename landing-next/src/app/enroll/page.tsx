'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';

function EnrollContent() {
  const searchParams = useSearchParams();
  const code = searchParams.get('code') || '';
  const digits = code.replace(/\D/g, '').slice(0, 6);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [releaseMessage, setReleaseMessage] = useState(
    'Consultando si hay una descarga publicada…'
  );

  useEffect(() => {
    let active = true;

    const loadRelease = async () => {
      try {
        const response = await fetch('/api/v1/device-agent/version', {
          signal: AbortSignal.timeout(6000),
        });
        const body: unknown = await response.json();
        if (!response.ok) {
          const payload =
            typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
          const message =
            typeof payload.message === 'string'
              ? payload.message
              : typeof payload.error === 'string'
                ? payload.error
                : `Error ${response.status}`;
          throw new Error(message);
        }
        if (typeof body !== 'object' || body === null) {
          throw new Error('El manifiesto de descarga no tiene un formato válido.');
        }
        const data = body as Record<string, unknown>;

        if (typeof data.download_url === 'string' && data.download_url.trim()) {
          const parsedUrl = new URL(data.download_url);
          if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
            throw new Error('El manifiesto devolvió una URL de descarga no válida.');
          }
          if (active) {
            setDownloadUrl(parsedUrl.toString());
            setReleaseMessage(
              typeof data.version === 'string'
                ? `Agente Windows v${data.version}`
                : 'Agente para Windows'
            );
          }
        } else if (active) {
          setReleaseMessage('El instalador todavía no está publicado.');
        }
      } catch (error) {
        if (active) {
          setReleaseMessage(
            error instanceof Error
              ? `No se pudo consultar la descarga: ${error.message}`
              : 'No se pudo consultar la descarga del agente.'
          );
        }
      }
    };

    void loadRelease();
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Vinculá tu dispositivo</h1>
          <p className="text-zinc-400 mt-2 text-sm">
            Este código fue generado desde el panel familiar
          </p>
        </div>

        {digits ? (
          <div className="bg-zinc-800 rounded-xl py-6">
            <p className="text-5xl font-mono font-bold tracking-[0.4em] text-emerald-400">
              {digits}
            </p>
          </div>
        ) : (
          <p className="text-emerald-400 text-sm">
            No encontramos un código en este enlace. Pedile al adulto que genere el código desde su
            panel de dispositivos.
          </p>
        )}

        <ol className="text-left text-sm text-zinc-300 space-y-3 list-decimal list-inside">
          <li>Instalá el agente en la computadora si hay una descarga publicada</li>
          <li>En esa computadora, abrí http://127.0.0.1:8083 e ingresá el código de arriba</li>
          <li>El panel familiar confirmará la vinculación cuando el agente se conecte</li>
        </ol>

        {downloadUrl ? (
          <a
            href={downloadUrl}
            className="inline-block w-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold rounded-xl py-3 transition-colors"
          >
            Descargar {releaseMessage}
          </a>
        ) : (
          <p role="status" aria-live="polite" className="text-amber-300 text-sm">
            {releaseMessage}
          </p>
        )}
      </div>
    </main>
  );
}

export default function EnrollPage() {
  return (
    <Suspense fallback={null}>
      <EnrollContent />
    </Suspense>
  );
}
