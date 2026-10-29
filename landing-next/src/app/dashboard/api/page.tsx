'use client';

import { AlertTriangle, Key } from 'lucide-react';
import Link from 'next/link';
import { useAuthStore } from '@/contexts/auth-store';

export default function APIPage() {
  const { isAuthenticated } = useAuthStore();

  if (!isAuthenticated) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">No autenticado</h1>
          <p className="text-slate-600 mb-4">Debes iniciar sesión para acceder a esta sección.</p>
          <Link href="/auth" className="text-slate-700 hover:underline">
            Ir a autenticación
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main aria-labelledby="api-heading" className="min-h-screen bg-slate-50 py-8">
      <div className="max-w-4xl mx-auto px-4">
        <header className="mb-8">
          <h1 id="api-heading" className="text-3xl font-bold text-slate-900 mb-2">
            API
          </h1>
          <p className="text-slate-600">Estado de las integraciones para suscriptores.</p>
          <span
            role="status"
            className="mt-3 inline-flex rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-900"
          >
            [DEMO] No disponible
          </span>
        </header>

        <section className="rounded-xl border border-amber-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-3">
            <Key aria-hidden="true" className="h-5 w-5 text-amber-700" />
            <h2 className="text-xl font-semibold text-slate-900">
              No se emiten claves API
            </h2>
          </div>

          <div className="flex items-start gap-3 rounded-lg bg-amber-50 p-4">
            <AlertTriangle
              aria-hidden="true"
              className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-700"
            />
            <div className="space-y-2 text-sm text-amber-950">
              <p>
                Esta pantalla es una demostración. La generación, copia y revocación de claves, los
                endpoints de integración y sus límites de uso todavía no están implementados ni
                verificados.
              </p>
              <p>
                El token de sesión de inicio de sesión no es una clave API. No lo copies, compartas
                ni uses para integrar otros servicios.
              </p>
            </div>
          </div>

          <Link
            href="/dashboard"
            className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            Volver al dashboard
          </Link>
        </section>
      </div>
    </main>
  );
}
