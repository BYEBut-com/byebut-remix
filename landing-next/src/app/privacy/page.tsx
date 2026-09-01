import { Header } from "@/components/sections/Header";
import { FooterPremium } from "@/components/sections/FooterPremium";

export const dynamic = 'force-static';

export default function PrivacyPage() {
  return (
    <main>
      <Header />
      <div className="min-h-screen bg-white py-20">
        <div className="max-w-4xl mx-auto px-5">
          <h1 className="text-4xl font-black text-slate-900 mb-6">Política de Privacidad</h1>
          <p className="text-slate-600 leading-relaxed mb-8">
            En ByeBut, tu privacidad es nuestra prioridad absoluta. Ofrecemos un modelo híbrido flexible: cloud-first para familias y pymes, y modo on-prem/local-first para instituciones cuando la normativa lo exige.
          </p>

          <div className="prose prose-slate max-w-none">
            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Modelo de Arquitectura</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              ByeBut opera según dos modos, según el tipo de cliente y las regulaciones aplicables:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li><strong>Cloud-First (Familias y PYMEs):</strong> Datos alojados en nuestra infraestructura en la nube con estándares de seguridad industriales. El control en el dispositivo se complementa con gestión web.</li>
              <li><strong>On-Prem/Local-First (Instituciones):</strong> Para escuelas públicas, ministerios y organismos con restricciones de soberanía de datos, desplegamos el sistema en la infraestructura del cliente. Los datos no salen de su red o jurisdicción.</li>
            </ul>
            <p className="text-slate-600 leading-relaxed mb-4">
              En ambos casos, el agente en el dispositivo (Windows, Mac, Linux) aplica reglas localmente para garantizar el control sin dependencia total de conectividad.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Datos que Recopilamos</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Según el modo de operación:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li><strong>Cloud-First:</strong> Configuraciones de cuenta, datos de dispositivos, reportes de uso (almacenados en nuestra nube con encriptación)</li>
              <li><strong>On-Prem:</strong> Todos los datos residen en la infraestructura del cliente; ByeBut no tiene acceso directo</li>
              <li><strong>En el dispositivo:</strong> El agente local aplica reglas y mantiene estado mínimo para operar offline</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Datos que NO Recopilamos</h2>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Ubicación GPS</li>
              <li>Historial de navegación web</li>
              <li>Información de contactos</li>
              <li>Contenido de mensajes o comunicaciones</li>
              <li>Biometría facial o de huellas dactilares</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Seguridad</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Implementamos cifrado en tránsito (TLS) y en reposo (AES-256) para proteger tus datos. La aplicación utiliza las capacidades de seguridad nativas de tu dispositivo móvil y políticas de Row-Level Security en la base de datos.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Tus Derechos</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              En ambos modos de operación, garantizamos:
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
              <li><a href="/cookies" className="text-blue-600 hover:underline">Política de Cookies y Rastreo</a> - Uso de cookies y herramientas de análisis</li>
              <li><a href="/communications" className="text-blue-600 hover:underline">Política de Comunicaciones</a> - Emails, SMS y notificaciones</li>
              <li><a href="/gdpr" className="text-blue-600 hover:underline">Cumplimiento GDPR/CCPA</a> - Tus derechos de privacidad en UE y California</li>
              <li><a href="/coppa" className="text-blue-600 hover:underline">Protección Infantil (COPPA)</a> - Privacidad de menores y control parental</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Contacto</h2>
            <p className="text-slate-600 leading-relaxed">
              Para preguntas sobre privacidad, contáctanos en <a href="mailto:privacy@byebut.com" className="text-blue-600 hover:underline">privacy@byebut.com</a>
            </p>
          </div>
        </div>
      </div>
      <FooterPremium />
    </main>
  );
}