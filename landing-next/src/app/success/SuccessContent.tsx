'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle, Loader2, Clock } from 'lucide-react';
import Link from 'next/link';

type Status = 'loading' | 'success' | 'pending' | 'error';

export default function SuccessContent() {
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<Status>('loading');

  useEffect(() => {
    // Mercado Pago redirige acá con collection_status / status / payment_id
    const collectionStatus = (
      searchParams.get('collection_status') ||
      searchParams.get('status') ||
      ''
    ).toLowerCase();

    if (collectionStatus === 'approved' || collectionStatus === 'accredited') {
      setStatus('success');
    } else if (
      collectionStatus === 'pending' ||
      collectionStatus === 'in_process' ||
      collectionStatus === 'in_mediation'
    ) {
      setStatus('pending');
    } else if (
      collectionStatus === 'rejected' ||
      collectionStatus === 'cancelled' ||
      collectionStatus === 'failure'
    ) {
      setStatus('error');
    } else {
      // Sin parámetros de MP (ej. navegación directa): no afirmar pago confirmado
      setStatus('pending');
    }
  }, [searchParams]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-emerald-50 to-orange-50">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-2xl p-8 text-center">
        {status === 'loading' && (
          <>
            <Loader2 className="w-16 h-16 animate-spin text-orange-500 mx-auto mb-4" />
            <h1 className="text-2xl font-bold text-gray-800 mb-2">Verificando pago...</h1>
          </>
        )}

        {status === 'success' && (
          <>
            <CheckCircle className="w-16 h-16 text-emerald-500 mx-auto mb-4" />
            <h1 className="text-3xl font-bold text-gray-800 mb-4">¡Pago confirmado!</h1>
            <p className="text-gray-600 mb-6">
              Tu suscripción está activa. Recibirás un email de confirmación en breve.
            </p>
            <Link
              href="/dashboard"
              className="inline-block px-8 py-4 bg-orange-500 text-white rounded-xl font-semibold hover:bg-orange-600 transition"
            >
              Ir al Dashboard
            </Link>
          </>
        )}

        {status === 'pending' && (
          <>
            <Clock className="w-16 h-16 text-amber-500 mx-auto mb-4" />
            <h1 className="text-2xl font-bold text-gray-800 mb-4">Pago en proceso</h1>
            <p className="text-gray-600 mb-6">
              Estamos confirmando tu pago con Mercado Pago. Puede tardar unos minutos. Tu plan se
              activa automáticamente cuando se acredita.
            </p>
            <Link
              href="/dashboard"
              className="inline-block px-8 py-4 bg-orange-500 text-white rounded-xl font-semibold hover:bg-orange-600 transition"
            >
              Ir al Dashboard
            </Link>
          </>
        )}

        {status === 'error' && (
          <>
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="text-red-600 text-3xl">✕</span>
            </div>
            <h1 className="text-2xl font-bold text-gray-800 mb-4">Pago no completado</h1>
            <p className="text-gray-600 mb-6">
              El pago fue rechazado o cancelado. Si creés que es un error, contacta a soporte.
            </p>
            <Link
              href="/contact"
              className="inline-block px-8 py-4 bg-orange-500 text-white rounded-xl font-semibold hover:bg-orange-600 transition"
            >
              Contactar Soporte
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
