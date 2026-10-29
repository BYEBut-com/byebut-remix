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
          <p className="text-slate-600 leading-relaxed mb-8">
            Última actualización: 26 de octubre de 2026
          </p>

          <div className="prose prose-slate max-w-none">
            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Enfoque de Privacidad</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              ByeBut no incorpora actualmente analítica de terceros ni rastreo publicitario en la
              aplicación. La autenticación web usa el proveedor de identidad configurado para la
              instalación; según esa configuración, los datos de sesión pueden guardarse en el
              almacenamiento del navegador o gestionarse mediante una cookie de sesión. El agente
              de dispositivo funciona localmente, pero la aplicación web puede comunicarse con el
              backend y la base de datos configurados para la cuenta.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Cookies que Utilizamos</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              La aplicación puede usar almacenamiento de sesión necesario para autenticar
              solicitudes. El backend reconoce la cookie de sesión `byebut_session`; el cliente de
              autenticación también puede persistir la sesión en el almacenamiento local del
              navegador. No afirmamos que todos los datos del producto permanezcan en el dispositivo.
            </p>
            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Analítica y telemetría
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              La aplicación no envía eventos de uso a PostHog, Sentry, Google Analytics ni Vercel
              Analytics. Los endpoints heredados de captura de eventos están deshabilitados. Las
              métricas de conversión disponibles son agregadas, requieren rol administrador y se
              consultan en la base de datos configurada para la instalación.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Cookies de Terceros</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              No usamos cookies de terceros para publicidad o marketing. Cuando una instalación
              configura servicios de identidad, base de datos o pagos externos, la comunicación
              necesaria con esos proveedores se rige también por sus condiciones y por la
              configuración de esa instalación.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Gestión de Cookies</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Puedes cerrar sesión desde la aplicación y borrar el almacenamiento de ByeBut desde
              la configuración del navegador. Bloquear todo el almacenamiento puede impedir el
              inicio de sesión.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Cookies Locales</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              IndexedDB y localStorage pueden guardar preferencias, caché o estado de sesión. Su uso
              no significa que los datos del producto permanezcan siempre locales: la autenticación,
              sincronización y otras funciones pueden transmitir datos al backend configurado.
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
