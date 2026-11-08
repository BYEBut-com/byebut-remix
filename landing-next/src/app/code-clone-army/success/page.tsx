'use client';

import { Suspense, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, AlertCircle } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'https://byebut-backend-production.railway.app';

interface PurchaseStatus {
  status: string;
  email: string;
}

function StatusBadge({ status }: { status?: string }) {
  if (!status) return null;
  const styles: Record<string, string> = {
    approved: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    pending: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    rejected: 'bg-red-500/20 text-red-300 border-red-500/40',
    refunded: 'bg-red-500/20 text-red-300 border-red-500/40',
    cancelled: 'bg-slate-500/20 text-slate-300 border-slate-500/40',
  };
  return (
    <span
      className={`inline-block px-3 py-1 rounded-full text-xs font-medium border ${styles[status] ?? styles.pending}`}
    >
      {status.toUpperCase()}
    </span>
  );
}

function SuccessInner() {
  const params = useSearchParams();
  const externalReference = params.get('external_reference') || '';
  const paymentId = params.get('collection_id') || params.get('payment_id') || '';
  const [purchase, setPurchase] = useState<PurchaseStatus | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!externalReference) return;
    setLoading(true);
    fetch(`${API_BASE}/api/v1/code-clone-army/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ externalReference }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.success) setPurchase({ status: data.status, email: data.email });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [externalReference]);

  const approved = purchase?.status === 'approved';

  return (
    <div className="max-w-md w-full bg-white/5 border border-white/10 rounded-2xl p-10 text-center">
      {approved ? (
        <CheckCircle2 className="w-16 h-16 text-emerald-400 mx-auto mb-4" />
      ) : (
        <Loader2 className="w-16 h-16 text-amber-400 mx-auto mb-4 animate-spin" />
      )}
      <h1 className="text-2xl font-bold mb-2">{approved ? '¡Pago aprobado!' : 'Pago recibido'}</h1>

      {loading && (
        <p className="text-slate-400 text-sm mb-4 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Verificando estado…
        </p>
      )}

      {purchase && (
        <div className="mb-4">
          <StatusBadge status={purchase.status} />
          {purchase.email && (
            <p className="text-slate-400 text-sm mt-2">License key enviada a {purchase.email}</p>
          )}
        </div>
      )}

      <p className="text-slate-300 mb-6">
        {approved
          ? 'Tu licencia de Code Clone Army está lista. Revisá tu email — incluye tu license key y las instrucciones de activación.'
          : 'Estamos procesando tu pago. Apenas Mercado Pago lo apruebe, recibirás tu license key por email automáticamente.'}
      </p>

      <ol className="text-left text-sm text-slate-300 space-y-2 mb-8">
        <li>1. Revisá tu email (incluido spam)</li>
        <li>
          2. Activá con <code className="text-emerald-300">cca license --key TU_KEY</code>
        </li>
        <li>
          3. Generá variaciones:{' '}
          <code className="text-emerald-300">cca generate -i archivo.rs</code>
        </li>
      </ol>

      {paymentId && <p className="text-xs text-slate-500 mb-4">Payment ID: {paymentId}</p>}

      <Link
        href="/code-clone-army"
        className="inline-block px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold transition-colors"
      >
        Volver a Code Clone Army
      </Link>
    </div>
  );
}

export default function CcaSuccessPage() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white flex items-center justify-center px-6">
      <Suspense
        fallback={
          <div className="max-w-md w-full bg-white/5 border border-white/10 rounded-2xl p-10 text-center">
            <Loader2 className="w-16 h-16 text-emerald-400 mx-auto mb-4 animate-spin" />
          </div>
        }
      >
        <SuccessInner />
      </Suspense>
    </main>
  );
}
