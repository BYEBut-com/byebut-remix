'use client';

import Link from 'next/link';
import { CheckCircle } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import PaymentStatusCard from '@/components/payment/PaymentStatusCard';

function SuccessContent() {
  const searchParams = useSearchParams();
  const paymentId = searchParams.get('payment_id');
  const preferenceId = searchParams.get('preference_id');

  return (
    <div className="min-h-screen bg-green-50 flex items-center justify-center py-12 px-4">
      <div className="max-w-2xl mx-auto text-center">
        <div className="bg-zinc-900 rounded-2xl shadow-lg p-8">
          <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle className="w-10 h-10 text-green-600" />
          </div>

          <h1 className="text-3xl font-bold text-zinc-100 mb-4">¡Pago Exitoso!</h1>

          <p className="text-xl text-zinc-400 mb-8">
            Tu suscripción ha sido activada correctamente. Ya puedes comenzar a usar ByeBut Premium.
          </p>

          <PaymentStatusCard paymentId={paymentId || undefined} />

          <div className="bg-green-50 rounded-lg p-6 mb-8">
            <h2 className="text-lg font-semibold text-green-900 mb-4">¿Qué sigue?</h2>
            <ul className="text-left space-y-3 text-gray-700">
              <li className="flex items-start">
                <span className="text-green-600 mr-2">✓</span>
                <span>Recibirás un email de confirmación con los detalles de tu suscripción</span>
              </li>
              <li className="flex items-start">
                <span className="text-green-600 mr-2">✓</span>
                <span>Puedes comenzar a configurar tus dispositivos inmediatamente</span>
              </li>
              <li className="flex items-start">
                <span className="text-green-600 mr-2">✓</span>
                <span>Accede a todas las funciones Premium sin restricciones</span>
              </li>
              <li className="flex items-start">
                <span className="text-green-600 mr-2">✓</span>
                <span>Tu pago se procesará automáticamente según el ciclo seleccionado</span>
              </li>
            </ul>
          </div>

          <div className="flex flex-col sm:flex-row gap-4">
            <Link
              href="/dashboard"
              className="flex-1 bg-green-600 text-white py-3 rounded-lg font-semibold hover:bg-green-700 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-green-500 transition-colors text-center"
            >
              Ir al Dashboard
            </Link>
            <Link
              href="/dashboard/billing"
              className="flex-1 bg-gray-200 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-300 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-gray-500 transition-colors text-center"
            >
              Ver Factura
            </Link>
          </div>

          <div className="mt-8 pt-8 border-t border-zinc-800">
            <p className="text-sm text-zinc-400">
              ¿Tienes preguntas? Contacta a soporte en{' '}
              <a href="mailto:soporte@byebut.com" className="text-indigo-600 hover:underline">
                soporte@byebut.com
              </a>
            </p>
            {preferenceId && (
              <p className="text-xs text-zinc-400 mt-2">ID de preferencia: {preferenceId}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-green-50 flex items-center justify-center">Cargando...</div>
      }
    >
      <SuccessContent />
    </Suspense>
  );
}
