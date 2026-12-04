import Link from 'next/link';

export default function FailurePage() {
  return (
    <div className="min-h-screen bg-red-50 flex items-center justify-center py-12 px-4">
      <div className="max-w-2xl mx-auto text-center">
        <div className="bg-zinc-900 rounded-2xl shadow-lg p-8">
          <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <svg
              className="w-10 h-10 text-red-600"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </div>

          <h1 className="text-3xl font-bold text-zinc-100 mb-4">Pago Fallido</h1>

          <p className="text-xl text-zinc-400 mb-8">
            Hubo un error al procesar tu pago. Por favor intenta nuevamente o contacta a soporte.
          </p>

          <div className="bg-red-50 rounded-lg p-6 mb-8">
            <h2 className="text-lg font-semibold text-red-900 mb-4">Posibles Causas</h2>
            <ul className="text-left space-y-3 text-gray-700">
              <li className="flex items-start">
                <span className="text-red-600 mr-2">•</span>
                <span>Tarjeta rechazada por el banco</span>
              </li>
              <li className="flex items-start">
                <span className="text-red-600 mr-2">•</span>
                <span>Fondos insuficientes en la tarjeta</span>
              </li>
              <li className="flex items-start">
                <span className="text-red-600 mr-2">•</span>
                <span>Error de conexión con Mercado Pago</span>
              </li>
              <li className="flex items-start">
                <span className="text-red-600 mr-2">•</span>
                <span>Datos de tarjeta incorrectos</span>
              </li>
            </ul>
          </div>

          <div className="flex flex-col sm:flex-row gap-4">
            <Link
              href="/checkout"
              className="flex-1 bg-red-600 text-white py-3 rounded-lg font-semibold hover:bg-red-700 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-red-500 transition-colors text-center"
            >
              Intentar de Nuevo
            </Link>
            <Link
              href="/"
              className="flex-1 bg-gray-200 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-300 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-gray-500 transition-colors text-center"
            >
              Volver al Inicio
            </Link>
          </div>

          <div className="mt-8 pt-8 border-t border-zinc-800">
            <p className="text-sm text-zinc-400">
              ¿Necesitas ayuda? Contacta a soporte en{' '}
              <a href="mailto:soporte@byebut.com" className="text-indigo-600 hover:underline">
                soporte@byebut.com
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
