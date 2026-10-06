import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';

export const dynamic = 'force-static';

export default function CookiesPage() {
  return (
    <main>
      <Header />
      <div className="min-h-screen bg-white py-20">
        <div className="max-w-4xl mx-auto px-5">
          <h1 className="text-4xl font-black text-slate-900 mb-6">Política de Cookies y Rastreo</h1>
          <p className="text-slate-600 leading-relaxed mb-8">Última actualización: Agosto 2026</p>

          <div className="prose prose-slate max-w-none">
            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Enfoque de Privacidad</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              ByeBut minimiza el uso de cookies y rastreo. En modo cloud-first, utilizamos cookies
              esenciales para la autenticación y funcionalidad del dashboard web. En modo on-prem,
              el uso de cookies se gestiona según la configuración de la infraestructura del
              cliente. El agente en el dispositivo opera localmente sin dependencia de cookies web.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Cookies que Utilizamos</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Utilizamos cookies limitadas y esenciales:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>
                <strong>Cookies de Autenticación:</strong> Para mantener tu sesión activa de forma
                segura
              </li>
              <li>
                <strong>Cookies de Preferencias:</strong> Para recordar tu configuración de idioma y
                tema
              </li>
              <li>
                <strong>Cookies de Seguridad:</strong> Para prevenir ataques CSRF y proteger tu
                cuenta
              </li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Herramientas de Análisis
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Utilizamos las siguientes herramientas de análisis limitadas:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>
                <strong>PostHog:</strong> Para análisis de uso anonimizado y mejoras de producto
              </li>
              <li>
                <strong>Sentry:</strong> Para monitoreo de errores y estabilidad de la aplicación
              </li>
            </ul>
            <p className="text-slate-600 leading-relaxed mb-4">
              Estas herramientas se configuran para minimizar la recopilación de datos personales.
              Puedes desactivar el análisis en cualquier momento desde tu configuración de cuenta.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Cookies de Terceros</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              No utilizamos cookies de terceros para publicidad o marketing. No vendemos tu
              información a terceros.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Gestión de Cookies</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Puedes gestionar las cookies desde:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>La configuración de tu navegador (para bloquear todas las cookies)</li>
              <li>
                La configuración de tu cuenta en ByeBut (para desactivar análisis específicos)
              </li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Cookies Locales</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              La mayoría de los datos de ByeBut se almacenan localmente en tu dispositivo utilizando
              tecnologías como IndexedDB y localStorage. Estos no son cookies y no se transmiten a
              servidores externos.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Actualizaciones</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Esta política puede actualizarse periódicamente. Notificaremos a los usuarios sobre
              cambios importantes a través de la aplicación.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Contacto</h2>
            <p className="text-slate-600 leading-relaxed">
              Para preguntas sobre cookies y rastreo, contáctanos en{' '}
              <a href="mailto:privacy@byebut.com" className="text-blue-600 hover:underline">
                privacy@byebut.com
              </a>
            </p>
          </div>
        </div>
      </div>
      <FooterPremium />
    </main>
  );
}
