import { Header } from "@/components/sections/Header";
import { Footer } from "@/components/sections/Footer";

export const dynamic = 'force-static';

export default function PrivacyPage() {
  return (
    <main>
      <Header />
      <div className="min-h-screen bg-white py-20">
        <div className="max-w-4xl mx-auto px-5">
          <h1 className="text-4xl font-black text-slate-900 mb-6">Política de Privacidad Local-First</h1>
          <p className="text-slate-600 leading-relaxed mb-8">
            En ByeBut, tu privacidad es nuestra prioridad absoluta. Nuestra arquitectura Local-First garantiza que tus datos nunca salgan de tu dispositivo.
          </p>
          
          <div className="prose prose-slate max-w-none">
            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Arquitectura Local-First</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Todos tus datos se almacenan exclusivamente en tu dispositivo. No utilizamos servidores en la nube para procesar o almacenar información personal. Esto significa:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Tus datos de control parental nunca salen de tu dispositivo</li>
              <li>Sin perfiles de usuario en servidores externos</li>
              <li>Sin recopilación de datos de uso para publicidad</li>
              <li>Control total sobre tu información en todo momento</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Datos que Recopilamos</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Solo recopilamos los datos que tú decides almacenar localmente en tu dispositivo:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Configuraciones de control parental (100% local)</li>
              <li>Preferencias de la aplicación (100% local)</li>
              <li>Historial de uso dentro de la app (100% local)</li>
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
              Implementamos encriptación de extremo a extremo (E2E) para proteger tus datos locales. La aplicación utiliza las capacidades de seguridad nativas de tu dispositivo móvil.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Tus Derechos</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Al ser una arquitectura Local-First, tienes derechos completos sobre tus datos:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Exportar todos tus datos en cualquier momento</li>
              <li>Eliminar todos los datos de la aplicación con un clic</li>
              <li>Modificar cualquier configuración almacenada</li>
              <li>Acceso completo a todo lo que la app almacena</li>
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
      <Footer />
    </main>
  );
}