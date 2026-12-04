'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

function EnrollContent() {
  const searchParams = useSearchParams();
  const code = searchParams.get('code') || '';
  const digits = code.replace(/\D/g, '').slice(0, 6);

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Vinculá tu dispositivo</h1>
          <p className="text-zinc-400 mt-2 text-sm">Este es tu código de vinculación de ByeBut</p>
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
          <li>Descargá e instalá el agente ByeBut en la computadora</li>
          <li>Cuando se abra la ventana de vinculación, ingresá el código de arriba</li>
          <li>Listo: el control parental queda activo</li>
        </ol>

        <a
          href="/api/download/agent/windows"
          className="inline-block w-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold rounded-xl py-3 transition-colors"
        >
          Descargar agente para Windows
        </a>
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
