'use client';

import Link from 'next/link';
import { XCircle, RefreshCw } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

function FailureContent() {
  const searchParams = useSearchParams();
  const errorMessage = searchParams.get('error') || 'Hubo un problema al procesar tu pago';
  const paymentId = searchParams.get('payment_id');
  const preferenceId = searchParams.get('preference_id');

  return (
    <div className="min-h-screen bg-[#F6F3EC] flex items-center justify-center py-12 px-4">
      <div className="max-w-2xl mx-auto text-center">
        <div className="bg-[#FAF8F4] rounded-2xl shadow-lg p-8">
          <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <XCircle className="w-10 h-10 text-red-600" />
          </div>

          <h1 className="text-3xl font-bold text-[#141210] mb-4">Pago Fallido</h1>

          <p className="text-xl text-[#5C564D] mb-8">{errorMessage}</p>

          {paymentId && (
            <div className="bg-red-50 rounded-lg p-4 mb-8">
              <p className="text-sm text-red-700">
                <strong>ID de pago:</strong> {paymentId}
              </p>
            </div>
          )}

          <div className="bg-[#F6F3EC] rounded-lg p-6 mb-8">
            <h2 className="text-lg font-semibold text-[#141210] mb-4">¿Qué puedes hacer?</h2>
            <ul className="text-left space-y-3 text-[#2B2723]">
              <li className="flex items-start">
                <span className="text-red-600 mr-2">•</span>
                <span>Verifica que los datos de tu tarjeta sean correctos</span>
              </li>
              <li className="flex items-start">
                <span className="text-red-600 mr-2">•</span>
                <span>Intenta con otro método de pago</span>
              </li>
              <li className="flex items-start">
                <span className="text-red-600 mr-2">•</span>
                <span>Verifica que tengas fondos suficientes</span>
              </li>
              <li className="flex items-start">
                <span className="text-red-600 mr-2">•</span>
                <span>Si el problema persiste, contacta a tu banco</span>
              </li>
            </ul>
          </div>

          <div className="flex flex-col sm:flex-row gap-4">
            <Link
              href="/checkout"
              className="flex-1 bg-[#E8451E] text-[#FAF8F4] py-3 rounded-lg font-semibold hover:bg-[#CF3A17] focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#E8451E] transition-colors text-center flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-5 h-5" />
              Intentar Nuevamente
            </Link>
            <Link
              href="/dashboard"
              className="flex-1 bg-gray-200 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-300 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-gray-500 transition-colors text-center"
            >
              Ir al Dashboard
            </Link>
          </div>

          <div className="mt-8 pt-8 border-t border-[#DDD6C8]">
            <p className="text-sm text-[#5C564D]">
              ¿Necesitas ayuda? Contacta a soporte en{' '}
              <a href="mailto:soporte@byebut.com" className="text-[#E8451E] hover:underline">
                soporte@byebut.com
              </a>
            </p>
            {preferenceId && (
              <p className="text-xs text-[#5C564D] mt-2">ID de preferencia: {preferenceId}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function FailurePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F6F3EC] flex items-center justify-center">
          Cargando...
        </div>
      }
    >
      <FailureContent />
    </Suspense>
  );
}
