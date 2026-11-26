'use client';

import { useState } from 'react';
import { Code2, Zap, Shield, Download, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';

// Sin fallback de dominio: ruta relativa → rewrite /api/v1/* → backend
// (así funciona igual en dev y prod sin CORS ni envs extra).
const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? '';

const FEATURES = [
  'Hasta 10 variaciones optimizadas por archivo',
  'Rust, TypeScript y Python',
  'Optimización basic / aggressive / experimental',
  'Variantes: performance, memoria, legibilidad, error handling, async',
  'Licencia lifetime — pago único de $49 USD',
  'Validación online de licencia (30 días offline)',
];

export default function CodeCloneArmyPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handlePurchase(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/code-clone-army/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'No se pudo crear el checkout');
      }
      window.location.href = data.initPoint;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido');
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white">
      <div className="max-w-4xl mx-auto px-6 py-20">
        <div className="text-center mb-14">
          <div className="inline-flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/30 rounded-full px-4 py-1.5 text-emerald-300 text-sm mb-6">
            <Code2 className="w-4 h-4" /> CLI Tool · Lifetime License
          </div>
          <h1 className="text-5xl font-bold mb-4">
            Code Clone <span className="text-emerald-400">Army</span>
          </h1>
          <p className="text-xl text-slate-300 max-w-2xl mx-auto">
            Generá hasta 10 variaciones optimizadas de tu código fuente en un solo comando. Tu CLI
            de escritorio para Rust, TypeScript y Python.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-8 items-start">
          <div className="bg-white/5 border border-white/10 rounded-2xl p-8">
            <h2 className="text-2xl font-semibold mb-6 flex items-center gap-2">
              <Zap className="w-6 h-6 text-emerald-400" /> ¿Qué incluye?
            </h2>
            <ul className="space-y-3">
              {FEATURES.map((f) => (
                <li key={f} className="flex items-start gap-3 text-slate-200">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 mt-0.5 shrink-0" />
                  {f}
                </li>
              ))}
            </ul>

            <div className="mt-8 pt-6 border-t border-white/10">
              <div className="flex items-end gap-2">
                <span className="text-5xl font-bold text-emerald-400">$49</span>
                <span className="text-slate-400 mb-2">USD · pago único</span>
              </div>
              <p className="text-sm text-slate-400 mt-2">Sin suscripción. Licencia de por vida.</p>
            </div>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-2xl p-8">
            <h2 className="text-2xl font-semibold mb-2 flex items-center gap-2">
              <Download className="w-6 h-6 text-emerald-400" /> Comprar licencia
            </h2>
            <p className="text-sm text-slate-400 mb-6">
              Ingresá tu email — te enviamos la license key apenas se aprueba el pago.
            </p>

            <form onSubmit={handlePurchase} className="space-y-4">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@email.com"
                className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-white/10 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
              {error && (
                <div className="flex items-center gap-2 text-red-400 text-sm bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
                  <AlertCircle className="w-4 h-4 shrink-0" /> {error}
                </div>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 font-semibold text-slate-950 transition-colors flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" /> Creando checkout…
                  </>
                ) : (
                  'Pagar con Mercado Pago'
                )}
              </button>
            </form>

            <div className="mt-6 flex items-center gap-2 text-xs text-slate-400">
              <Shield className="w-4 h-4" />
              Pago procesado por Mercado Pago. Tu key se entrega por email.
            </div>
          </div>
        </div>

        <div className="mt-14 bg-white/5 border border-white/10 rounded-2xl p-8">
          <h2 className="text-xl font-semibold mb-4">Quick start</h2>
          <pre className="text-sm text-emerald-300 bg-slate-950 rounded-xl p-4 overflow-x-auto">
            {`cca purchase --email tu@email.com   # checkout Mercado Pago
cca license --key TU_KEY             # activar licencia
cca generate -i src/main.rs -c 10    # generar variaciones
cca list -o ./variations              # listar resultados`}
          </pre>
        </div>
      </div>
    </main>
  );
}
