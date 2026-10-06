import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';

export const dynamic = 'force-static';

export default function PrivacyPage() {
  return (
    <main>
      <Header />
      <div className="min-h-screen bg-white py-20">
        <div className="max-w-4xl mx-auto px-5">
          <h1 className="text-4xl font-black text-slate-900 mb-6">Política de Privacidad</h1>
          <p className="text-slate-600 leading-relaxed mb-8">
            Esta política explica qué datos procesa ByeBut, dónde se procesan y qué cambia según la
            modalidad elegida. La modalidad local está diseñada para entornos donde la telemetría
            detallada de menores no debe salir del dispositivo.
          </p>

          <div className="prose prose-slate max-w-none">
            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Modelo de Arquitectura</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              ByeBut opera con tres modalidades de almacenamiento. La modalidad efectiva depende de
              la configuración del usuario o de la organización y de los consentimientos aplicables:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>
                <strong>Local:</strong> La telemetría detallada de menores permanece en el
                dispositivo y no se transmite a la infraestructura de ByeBut. ByeBut conserva
                únicamente los metadatos mínimos necesarios para registrar, autenticar y administrar
                el dispositivo.
              </li>
              <li>
                <strong>Cloud:</strong> La telemetría configurada se transmite al backend y puede
                almacenarse en los proveedores remotos configurados. Esta modalidad requiere
                consentimiento explícito.
              </li>
              <li>
                <strong>Hybrid:</strong> Parte de la telemetría se conserva localmente y otra parte
                puede sincronizarse con infraestructura remota. Esta modalidad también requiere
                consentimiento explícito.
              </li>
            </ul>
            <p className="text-slate-600 leading-relaxed mb-4">
              En todas las modalidades, el agente aplica las reglas de control localmente. Eso no
              significa que las modalidades cloud o hybrid sean locales ni que la información remota
              sea inaccesible para el backend.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Telemetría de menores</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              En modo <strong>local</strong>, la telemetría detallada de menores no llega al backend
              de ByeBut. En modo <strong>cloud</strong> o <strong>hybrid</strong>, los datos
              seleccionados pueden salir del dispositivo y procesarse mediante los proveedores
              configurados. La aceptación de esta política no implica que los datos remotos
              permanezcan en Uruguay ni que ByeBut no pueda acceder técnicamente a la telemetría
              enviada al backend.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Datos que Recopilamos</h2>
            <p className="text-slate-600 leading-relaxed mb-4">Según el modo de operación:</p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>
                <strong>Local:</strong> Metadatos de cuenta, autenticación y administración del
                dispositivo; la telemetría detallada permanece localmente.
              </li>
              <li>
                <strong>Cloud:</strong> Los datos configurados para sincronización, además de los
                metadatos de cuenta y dispositivo necesarios para prestar el servicio.
              </li>
              <li>
                <strong>Hybrid:</strong> Los datos que la política de sincronización permita enviar,
                además de los metadatos necesarios para prestar el servicio.
              </li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Datos que NO Recopilamos
            </h2>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Ubicación GPS</li>
              <li>Historial de navegación web</li>
              <li>Información de contactos</li>
              <li>Contenido de mensajes o comunicaciones</li>
              <li>Biometría facial o de huellas dactilares</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Seguridad</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Implementamos controles de autenticación, cifrado en tránsito y políticas de Row-Level
              Security en la base de datos. La modalidad local reduce la exposición remota de la
              telemetría, pero no convierte automáticamente el almacenamiento local en
              zero-knowledge ni protege frente a un administrador con acceso al dispositivo. Las
              garantías concretas dependen de la modalidad y de la configuración desplegada.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Elección y revocación</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Cloud y hybrid requieren consentimiento activo para privacidad, términos,
              consentimiento parental y tratamiento o compartición de datos. Si no es posible
              verificar esos consentimientos, ByeBut mantiene o devuelve el dispositivo a modo local
              y no habilita una transferencia remota de telemetría. El consentimiento puede
              revocarse; las consecuencias técnicas de la revocación dependen de los datos que ya
              hayan sido procesados por terceros.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Tus Derechos</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Según la modalidad y la legislación aplicable, puedes solicitar:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Exportar todos tus datos en cualquier momento (GDPR/CCPA compliant)</li>
              <li>Eliminar cuenta y datos asociados según las políticas de retención aplicables</li>
              <li>Modificar configuraciones de control parental desde el dashboard</li>
              <li>Transparencia sobre qué datos se almacenan y dónde (cloud vs on-prem)</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Políticas Relacionadas</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Para información específica sobre ciertos aspectos de privacidad:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>
                <a href="/cookies" className="text-blue-600 hover:underline">
                  Política de Cookies y Rastreo
                </a>{' '}
                - Uso de cookies y herramientas de análisis
              </li>
              <li>
                <a href="/communications" className="text-blue-600 hover:underline">
                  Política de Comunicaciones
                </a>{' '}
                - Emails, SMS y notificaciones
              </li>
              <li>
                <a href="/gdpr" className="text-blue-600 hover:underline">
                  Cumplimiento GDPR/CCPA
                </a>{' '}
                - Tus derechos de privacidad en UE y California
              </li>
              <li>
                <a href="/coppa" className="text-blue-600 hover:underline">
                  Protección Infantil (COPPA)
                </a>{' '}
                - Privacidad de menores y control parental
              </li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Contacto</h2>
            <p className="text-slate-600 leading-relaxed">
              Para preguntas sobre privacidad, contáctanos en{' '}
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
