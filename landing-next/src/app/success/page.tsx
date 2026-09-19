import Link from 'next/link';

export default function SuccessPage() {
  return (
    <div className="min-h-screen bg-green-50 flex items-center justify-center py-12 px-4">
      <div className="max-w-2xl mx-auto text-center">
        <div className="bg-white rounded-2xl shadow-lg p-8">
          <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <svg className="w-10 h-10 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          
          <h1 className="text-3xl font-bold text-gray-900 mb-4">
            ¡Pago Exitoso!
          </h1>
          
          <p className="text-xl text-gray-600 mb-8">
            Tu suscripción a ByeBut ha sido activada. Ya puedes comenzar a disfrutar de todos los beneficios.
          </p>
          
          <div className="bg-green-50 rounded-lg p-6 mb-8">
            <h2 className="text-lg font-semibold text-green-900 mb-4">Próximos Pasos</h2>
            <ul className="text-left space-y-3 text-gray-700">
              <li className="flex items-start">
                <span className="text-green-600 mr-2">✓</span>
                <span>Recibirás un email de confirmación con los detalles de tu suscripción</span>
              </li>
              <li className="flex items-start">
                <span className="text-green-600 mr-2">✓</span>
                <span>Completa el onboarding para configurar tus dispositivos</span>
              </li>
              <li className="flex items-start">
                <span className="text-green-600 mr-2">✓</span>
                <span>Accede al dashboard para ver tus métricas de wellbeing y carbono</span>
              </li>
            </ul>
          </div>
          
          <div className="flex flex-col sm:flex-row gap-4">
            <Link
              href="/onboarding/family"
              className="flex-1 bg-indigo-600 text-white py-3 rounded-lg font-semibold hover:bg-indigo-700 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-indigo-500 transition-colors text-center"
            >
              Completar Onboarding
            </Link>
            <Link
              href="/dashboard/family"
              className="flex-1 bg-green-600 text-white py-3 rounded-lg font-semibold hover:bg-green-700 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-green-500 transition-colors text-center"
            >
              Ir al Dashboard
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
