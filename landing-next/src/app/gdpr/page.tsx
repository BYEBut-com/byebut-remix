import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';

export const dynamic = 'force-static';

export default function GDPRPage() {
  return (
    <main>
      <Header />
      <div className="min-h-screen bg-white py-20">
        <div className="max-w-4xl mx-auto px-5">
          <h1 className="text-4xl font-black text-slate-900 mb-6">Cumplimiento GDPR y CCPA</h1>
          <p className="text-slate-600 leading-relaxed mb-8">Última actualización: Agosto 2026</p>

          <div className="prose prose-slate max-w-none">
            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Compromiso con la Privacidad
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              ByeBut cumple con el Reglamento General de Protección de Datos (GDPR) de la UE y la
              Ley de Privacidad del Consumidor de California (CCPA). Nuestra arquitectura híbrida
              permite adaptarse a diferentes regulaciones: cloud-first con estándares de seguridad
              industriales para familias, y on-prem/local-first para instituciones que requieren
              soberanía de datos.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Datos Personales que Recopilamos
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Según el modo de operación, recopilamos datos mínimos necesarios:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>
                <strong>Correo electrónico:</strong> Solo si te registras para servicios en la nube
                opcionales
              </li>
              <li>
                <strong>Información de pago:</strong> Procesada de forma segura por terceros
                (Mercado Pago, Stripe)
              </li>
              <li>
                <strong>Uso anonimizado:</strong> Datos de uso anonimizados para mejorar el producto
              </li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Base Legal para el Procesamiento
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Procesamos tus datos basándonos en:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>
                <strong>Consentimiento:</strong> Tu consentimiento explícito para servicios
                específicos
              </li>
              <li>
                <strong>Interés Legítimo:</strong> Para mejorar y mantener la seguridad del servicio
              </li>
              <li>
                <strong>Cumplimiento Legal:</strong> Para cumplir con obligaciones legales
              </li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Tus Derechos GDPR</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Bajo el GDPR, tienes los siguientes derechos:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>
                <strong>Derecho de Acceso:</strong> Solicitar una copia de tus datos personales
              </li>
              <li>
                <strong>Derecho de Rectificación:</strong> Corregir datos inexactos
              </li>
              <li>
                <strong>Derecho de Supresión:</strong> Solicitar la eliminación de tus datos
              </li>
              <li>
                <strong>Derecho de Portabilidad:</strong> Recibir tus datos en un formato
                estructurado
              </li>
              <li>
                <strong>Derecho de Oposición:</strong> Oponerte al procesamiento de tus datos
              </li>
              <li>
                <strong>Derecho de Restricción:</strong> Limitar el procesamiento de tus datos
              </li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Tus Derechos CCPA</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Bajo la CCPA, tienes los siguientes derechos:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>
                <strong>Derecho a Saber:</strong> Información sobre qué datos recopilamos y cómo se
                usan
              </li>
              <li>
                <strong>Derecho a Eliminar:</strong> Solicitar la eliminación de tus datos
                personales
              </li>
              <li>
                <strong>Derecho a No Discriminar:</strong> No ser discriminado por ejercer tus
                derechos de privacidad
              </li>
              <li>
                <strong>Derecho a Opt-Out:</strong> Optar por la venta de datos (no vendemos datos)
              </li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Cómo Ejercer tus Derechos
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Para ejercer tus derechos GDPR o CCPA:
            </p>
            <ol className="list-decimal pl-6 text-slate-600 space-y-2 mb-6">
              <li>
                Envía un correo electrónico a{' '}
                <a href="mailto:privacy@byebut.com" className="text-blue-600 hover:underline">
                  privacy@byebut.com
                </a>
              </li>
              <li>Especifica qué derecho deseas ejercer</li>
              <li>Proporciona información para verificar tu identidad</li>
              <li>Responderemos dentro de 30 días (GDPR) o 45 días (CCPA)</li>
            </ol>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Transferencias Internacionales de Datos
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              En modo cloud-first, los datos se alojan en regiones que cumplen con estándares GDPR.
              Para transferencias internacionales (como procesamiento de pagos), utilizamos
              mecanismos adecuados según el GDPR. En modo on-prem, los datos no salen de la
              infraestructura del cliente, eliminando transferencias internacionales desde ByeBut.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Retención de Datos</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Retenemos tus datos personales solo el tiempo necesario para los fines para los que
              fueron recopilados, o según lo requiera la ley. Los datos locales en tu dispositivo se
              conservan hasta que decidas eliminarlos.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Seguridad de Datos</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Implementamos medidas de seguridad técnicas y organizativas para proteger tus datos
              personales, incluyendo encriptación, autenticación segura y monitoreo continuo.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Autoridad de Protección de Datos
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Si consideras que hemos violado tus derechos de privacidad, tienes derecho a presentar
              una queja ante la autoridad de proteccióncción de datos competente en tu jurisdicción.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Actualizaciones</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Esta política se actualiza periódicamente para reflejar cambios en la legislación y
              nuestras prácticas. Notificaremos a los usuarios sobre cambios importantes.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Contacto</h2>
            <p className="text-slate-600 leading-relaxed">
              Para asuntos de GDPR/CCPA, contáctanos en{' '}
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
