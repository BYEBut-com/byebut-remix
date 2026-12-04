import { Clock } from 'lucide-react';
import Link from 'next/link';

export default function CcaPendingPage() {
  return (
    <main className="min-h-screen bg-zinc-900 from-zinc-950 via-zinc-900 to-amber-950 text-white flex items-center justify-center px-6">
      <div className="max-w-md w-full bg-white/5 border border-white/10 rounded-2xl p-10 text-center">
        <Clock className="w-16 h-16 text-emerald-400 mx-auto mb-4" />
        <h1 className="text-2xl font-bold mb-2">Pago pendiente</h1>
        <p className="text-zinc-300 mb-8">
          Tu pago está siendo procesado (por ejemplo, efectivo o transferencia). Apenas Mercado Pago
          lo apruebe, recibirás tu license key por email automáticamente — no necesitás hacer nada
          más.
        </p>
        <Link
          href="/code-clone-army"
          className="inline-block px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold transition-colors"
        >
          Volver a Code Clone Army
        </Link>
      </div>
    </main>
  );
}
