import Link from 'next/link';

export default function PendingPage() {
  return (
    <div className="min-h-screen bg-yellow-50 flex items-center justify-center py-12 px-4">
      <div className="max-w-2xl mx-auto text-center">
        <div className="bg-zinc-900 rounded-2xl shadow-lg p-8">
          <div className="w-20 h-20 bg-yellow-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <svg className="w-10 h-10 text-yellow-600 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              ></circle>
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-0V4a8 8 0 01-8 0v4a8 8 0 0116 0a8 8 0 01-8 0v-4a8 8 0 0116 0z"
              ></path>
            </svg>
          </div>

          <h1 className="text-3xl font-bold text-zinc-100 mb-4">Pago Pendiente</h1>

          <p className="text-xl text-zinc-400 mb-8">
            Tu pago está siendo procesado por Mercado Pago. Esto puede tomar unos minutos. Por favor
            espera la redirección automática o verifica tu email.
          </p>

          <div className="bg-yellow-50 rounded-lg p-6 mb-8">
            <h2 className="text-lg font-semibold text-yellow-900 mb-4">¿Qué pasa ahora?</h2>
            <ul className="text-left space-y-3 text-gray-700">
              <li className="flex items-start">
                <span className="text-yellow-600 mr-2">•</span>
                <span>Mercado Pago está procesando tu pago</span>
              </li>
              <li className="flex items-start">
                <span className="text-yellow-600 mr-2">•</span>
                <span>Serás redirigido automáticamente a la página de éxito</span>
              </li>
              <li className="flex items-start">
                <span className="text-yellow-600 mr-2">•</span>
                <span>Recibirás un email de confirmación</span>
              </li>
              <li className="flex items-start">
                <span className="text-yellow-600 mr-2">•</span>
                <span>Si no eres redirigido en 5 minutos, verifica el estado de tu pago</span>
              </li>
            </ul>
          </div>

          <div className="flex flex-col sm:flex-row gap-4">
            <Link
              href="/dashboard"
              className="flex-1 bg-yellow-600 text-white py-3 rounded-lg font-semibold hover:bg-yellow-700 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-yellow-500 transition-colors text-center"
            >
              Ir al Dashboard
            </Link>
            <Link
              href="/checkout"
              className="flex-1 bg-gray-200 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-300 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-gray-500 transition-colors text-center"
            >
              Volver al Checkout
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
