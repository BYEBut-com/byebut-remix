import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';

export const dynamic = 'force-static';

export default function COPPAPage() {
  return (
    <main>
      <Header />
      <div className="public-page min-h-screen bg-white py-20">
        <div className="max-w-4xl mx-auto px-5">
          <h1 className="text-4xl font-black text-slate-900 mb-6">
            Política de Consentimiento Parental (COPPA)
          </h1>
          <p className="text-slate-600 leading-relaxed mb-8">Última actualización: Agosto 2026</p>

          <div className="prose prose-slate max-w-none">
            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Compromiso con la Seguridad Infantil
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              ByeBut cumple con la Children's Online Privacy Protection Act (COPPA) y leyes
              similares de protección de datos de menores en todo el mundo. Nuestra arquitectura
              híbrida permite adaptarse a diferentes regulaciones: cloud-first con cumplimiento
              COPPA para familias, y on-prem/local-first para instituciones que requieren soberanía
              de datos de menores.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Servicio para Control Parental
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              ByeBut es una aplicación de control parental diseñada para ser utilizada por
              padres/tutores legales para administrar el tiempo de pantalla de sus hijos menores de
              edad. El servicio:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Es controlado exclusivamente por padres/tutores legales</li>
              <li>No recopila información personal de niños directamente</li>
              <li>Almacena datos principalmente en el dispositivo del hogar</li>
              <li>No presenta publicidad dirigida a menores</li>
              <li>No permite que menores creen cuentas independientes</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Información que No Recopilamos de Menores
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              ByeBut NO recopila intencionalmente información personal de menores de 13 años,
              incluyendo:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Nombres completos de menores</li>
              <li>Direcciones de menores</li>
              <li>Información de contacto de menores</li>
              <li>Fotos o videos de menores</li>
              <li>Información de ubicación GPS de menores</li>
              <li>Información escolar de menores</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Información que Recopilamos (Solo de Padres/Tutores)
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Solo recopilamos información de adultos (padres/tutores) que crean y administran las
              cuentas:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Correo electrónico del padre/tutor (para cuenta de administrador)</li>
              <li>Información de pago del padre/tutor (para suscripciones)</li>
              <li>Configuraciones de control parental establecidas por el padre/tutor</li>
              <li>Uso agregado y anonimizado para mejorar el servicio</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Consentimiento Parental</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Al crear una cuenta en ByeBut, el padre/tutor confirma que:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>
                Tiene autoridad legal para administrar el tiempo de pantalla de los menores
                asociados
              </li>
              <li>
                Ha obtenido el consentimiento apropiado del otro padre/tutor cuando sea aplicable
              </li>
              <li>Entiende que es responsable del uso de la aplicación</li>
              <li>Acepta estos términos y la política de privacidad</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Control Parental Responsable
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Recomendamos a los padres/tutores:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Comunicar las reglas de tiempo de pantalla a sus hijos de manera apropiada</li>
              <li>Revisar y ajustar las configuraciones según la edad y madurez del niño</li>
              <li>Utilizar la aplicación como herramienta de diálogo familiar</li>
              <li>Respetar la privacidad apropiada según la edad del menor</li>
              <li>No utilizar la aplicación para fines de espionaje o control abusivo</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Acceso y Eliminación de Datos
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">Los padres/tutores pueden:</p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Acceder a todos los datos de control parental en cualquier momento</li>
              <li>Exportar datos de configuración para uso personal</li>
              <li>Eliminar todos los datos de la aplicación con un clic</li>
              <li>Eliminar dispositivos individuales del control parental</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Seguridad y Encriptación
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Todos los datos de control parental están protegidos con cifrado en tránsito (TLS) y
              en reposo (AES-256). En modo cloud-first, los datos se protegen con estándares
              industriales y políticas de Row-Level Security. En modo on-prem (disponible bajo
              contrato para instituciones), la información reside exclusivamente en la
              infraestructura del cliente, garantizando que no salga de su jurisdicción.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Modificaciones del Servicio
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Si realizamos cambios que afectan significativamente cómo manejamos la información de
              menores, notificaremos a los padres/tutores con anticipación.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Cumplimiento Legal</h2>
            <p className="text-slate-600 leading-relaxed mb-4">ByeBut cumple con:</p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>COPPA (Children's Online Privacy Protection Act - EE.UU.)</li>
              <li>GDPR-K (Reglamento GDPR específico para menores - UE)</li>
              <li>Leyes de protección de datos de menores en Latinoamérica</li>
              <li>Otras leyes aplicables de protección infantil</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Contacto para Padres/Tutores
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Para preguntas sobre privacidad infantil o para ejercer derechos COPPA:
            </p>
            <p className="text-slate-600 leading-relaxed">
              Email:{' '}
              <a href="mailto:privacy@byebut.com" className="text-blue-600 hover:underline">
                privacy@byebut.com
              </a>
              <br />
              Especifica "COPPA" en el asunto para una respuesta prioritaria.
            </p>
          </div>
        </div>
      </div>
      <FooterPremium />
    </main>
  );
}
