import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';

export const dynamic = 'force-static';

export default function TermsPage() {
  return (
    <main>
      <Header />
      <div className="min-h-screen bg-white py-20">
        <div className="max-w-4xl mx-auto px-5">
          <h1 className="text-4xl font-black text-slate-900 mb-6">Términos de Servicio</h1>
          <p className="text-slate-600 leading-relaxed mb-8">Última actualización: Agosto 2026</p>

          <div className="prose prose-slate max-w-none">
            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              1. Aceptación de Términos
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Al descargar y usar ByeBut, aceptas estos términos de servicio y nuestra política de
              privacidad. Si no estás de acuerdo con estos términos, por favor no uses la
              aplicación.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              2. Descripción del Servicio
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              ByeBut es una plataforma de bienestar digital con control local en el dispositivo y
              tres modalidades de almacenamiento: local, cloud e hybrid. La modalidad local mantiene
              la telemetría detallada de menores en el dispositivo y no la transmite al backend de
              ByeBut. Las modalidades cloud e hybrid pueden transmitir datos seleccionados a la
              infraestructura y a los proveedores configurados, y requieren consentimiento
              explícito.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              2.1 Modalidad de datos y consentimiento
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              El usuario u organización debe elegir la modalidad aplicable. Cloud e hybrid no se
              habilitan cuando faltan los consentimientos requeridos. La elección de una modalidad
              remota implica que determinados datos pueden salir del dispositivo y procesarse en
              proveedores externos; la aceptación de estos términos no garantiza una región
              geográfica concreta ni significa que ByeBut carezca de acceso técnico a los datos
              enviados al backend.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">3. Uso Permitido</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Te comprometes a usar ByeBut únicamente para fines legítimos de control parental
              dentro de tu familia. No está permitido:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Usar la aplicación para espiar o monitorear sin consentimiento apropiado</li>
              <li>Intentar eludir las restricciones técnicas de la aplicación</li>
              <li>Usar la aplicación para fines ilegales o no autorizados</li>
              <li>Compartir credenciales de acceso no autorizadas</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              4. Responsabilidades del Usuario
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Como usuario de ByeBut, eres responsable de:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Mantener la seguridad de tu dispositivo y contraseña</li>
              <li>Usar la aplicación de manera ética y responsable</li>
              <li>Comunicar las restricciones de pantalla a tus hijos de manera apropiada</li>
              <li>Respetar las leyes locales aplicables al control parental</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              5. Limitación de Responsabilidad
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              ByeBut se proporciona "tal cual" sin garantías de ningún tipo. No somos responsables
              de:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Daños directos o indirectos resultantes del uso de la aplicación</li>
              <li>Pérdida de datos debido a fallas del dispositivo</li>
              <li>Conflictos familiares derivados del uso del control parental</li>
              <li>Interrupciones del servicio por causas fuera de nuestro control</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              6. Propiedad Intelectual
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              ByeBut y todo su contenido, diseño y funcionalidad son propiedad exclusiva de ByeBut
              Remix. La aplicación está protegida por leyes de propiedad intelectual.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              7. Modificaciones del Servicio
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Nos reservamos el derecho de modificar, suspender o discontinuar el servicio en
              cualquier momento. Notificaremos a los usuarios sobre cambios importantes con
              anticipación.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">8. Terminación</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Nos reservamos el derecho de suspender o terminar el acceso a la aplicación si violas
              estos términos de servicio.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">9. Ley Aplicable</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Estos términos se rigen por las leyes de la República Argentina. Cualquier disputa se
              resolverá en los tribunales competentes de Buenos Aires.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              10. Políticas Relacionadas
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Estos términos de servicio se complementan con nuestras otras políticas:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>
                <a href="/privacy" className="text-blue-600 hover:underline">
                  Política de Privacidad
                </a>{' '}
                - Cómo manejamos tus datos
              </li>
              <li>
                <a href="/cookies" className="text-blue-600 hover:underline">
                  Política de Cookies
                </a>{' '}
                - Uso de cookies y rastreo
              </li>
              <li>
                <a href="/refund-policy" className="text-blue-600 hover:underline">
                  Política de Reembolso
                </a>{' '}
                - Términos de reembolso y cancelación
              </li>
              <li>
                <a href="/gdpr" className="text-blue-600 hover:underline">
                  Cumplimiento GDPR/CCPA
                </a>{' '}
                - Derechos de privacidad
              </li>
              <li>
                <a href="/coppa" className="text-blue-600 hover:underline">
                  Protección Infantil (COPPA)
                </a>{' '}
                - Privacidad de menores
              </li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">11. Contacto</h2>
            <p className="text-slate-600 leading-relaxed">
              Para preguntas sobre estos términos, contáctanos en{' '}
              <a href="mailto:legal@byebut.com" className="text-blue-600 hover:underline">
                legal@byebut.com
              </a>
            </p>
          </div>
        </div>
      </div>
      <FooterPremium />
    </main>
  );
}
