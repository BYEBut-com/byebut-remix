import { XCircle } from 'lucide-react';
import Link from 'next/link';

export default function CcaFailurePage() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-red-950 text-white flex items-center justify-center px-6">
      <div className="max-w-md w-full bg-white/5 border border-white/10 rounded-2xl p-10 text-center">
        <XCircle className="w-16 h-16 text-red-400 mx-auto mb-4" />
        <h1 className="text-2xl font-bold mb-2">Pago no completado</h1>
        <p className="text-slate-300 mb-8">
          El pago fue rechazado o cancelado. No se generó ninguna licencia. Podés intentar
          nuevamente cuando quieras.
        </p>
        <Link
          href="/code-clone-army"
          className="inline-block px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold transition-colors"
        >
          Reintentar compra
        </Link>
      </div>
    </main>
  );
}
