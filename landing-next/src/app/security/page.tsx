import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';

export const dynamic = 'force-static';

export default function SecurityPage() {
  return (
    <main>
      <Header />
      <div className="public-page min-h-screen bg-white py-20">
        <div className="max-w-4xl mx-auto px-5">
          <h1 className="text-4xl font-black text-slate-900 mb-6">Seguridad y Privacidad</h1>
          <p className="text-slate-600 leading-relaxed mb-8">
            La seguridad de tus datos es nuestra prioridad absoluta. ByeBut utiliza cifrado en
            tránsito (TLS) y en reposo (AES-256) para proteger toda la información almacenada en tu
            dispositivo y en tránsito hacia nuestros servidores seguros.
          </p>

          <div className="prose prose-slate max-w-none">
            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              ¿Qué es Cifrado TLS + AES-256?
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              El cifrado en tránsito (TLS) protege tus datos mientras viajan por internet. El
              cifrado en reposo (AES-256) protege tus datos almacenados en nuestros servidores.
              Ambos son estándares de seguridad industrial utilizados por bancos y organizaciones
              gubernamentales.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Cómo Funciona en ByeBut</h2>
            <div className="bg-slate-50 p-6 rounded-lg mb-6">
              <ul className="space-y-3">
                <li className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-blue-500 text-white flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5">
                    1
                  </div>
                  <div>
                    <p className="font-medium text-slate-900">Cifrado en Tránsito (TLS)</p>
                    <p className="text-slate-600 text-sm">
                      Toda comunicación entre tu dispositivo y nuestros servidores usa TLS 1.3, el
                      mismo protocolo que usan los bancos.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-blue-500 text-white flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5">
                    2
                  </div>
                  <div>
                    <p className="font-medium text-slate-900">Cifrado en Reposo (AES-256)</p>
                    <p className="text-slate-600 text-sm">
                      Todos los datos almacenados en nuestros servidores están cifrados con AES-256,
                      estándar militar.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-blue-500 text-white flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5">
                    3
                  </div>
                  <div>
                    <p className="font-medium text-slate-900">Almacenamiento Seguro</p>
                    <p className="text-slate-600 text-sm">
                      Usamos Supabase Postgres con políticas RLS activas para aislamiento
                      multi-tenant.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-blue-500 text-white flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5">
                    4
                  </div>
                  <div>
                    <p className="font-medium text-slate-900">Acceso Controlado</p>
                    <p className="text-slate-600 text-sm">
                      Autenticación JWT + RLS garantiza que solo tú puedas acceder a tus datos
                      familiares.
                    </p>
                  </div>
                </li>
              </ul>
            </div>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Medidas de Seguridad Adicionales
            </h2>
            <div className="grid md:grid-cols-2 gap-4 mb-8">
              <div className="bg-gradient-to-br from-slate-50 to-slate-100 p-5 rounded-lg">
                <h3 className="font-bold text-slate-900 mb-2">Row-Level Security (RLS)</h3>
                <p className="text-slate-600 text-sm">
                  Políticas de base de datos garantizan que cada familia solo vea sus propios datos.
                </p>
              </div>
              <div className="bg-gradient-to-br from-slate-50 to-slate-100 p-5 rounded-lg">
                <h3 className="font-bold text-slate-900 mb-2">AES-256</h3>
                <p className="text-slate-600 text-sm">
                  Utilizamos el estándar de encriptación AES-256 para la máxima seguridad.
                </p>
              </div>
              <div className="bg-gradient-to-br from-slate-50 to-slate-100 p-5 rounded-lg">
                <h3 className="font-bold text-slate-900 mb-2">Arquitectura Híbrida</h3>
                <p className="text-slate-600 text-sm">
                  Cloud-first con seguridad industrial para familias, on-prem para instituciones que
                  requieren soberanía de datos.
                </p>
              </div>
              <div className="bg-gradient-to-br from-slate-50 to-slate-100 p-5 rounded-lg">
                <h3 className="font-bold text-slate-900 mb-2">Auditorías</h3>
                <p className="text-slate-600 text-sm">
                  Nuestro código es auditado regularmente por expertos en seguridad.
                </p>
              </div>
            </div>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Transparencia</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Creemos en la seguridad mediante transparencia. Por eso:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Publicamos informes de seguridad regularmente</li>
              <li>Fomentamos la investigación de seguridad responsable</li>
              <li>Respondemos rápidamente a reportes de vulnerabilidades</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Reporte de Vulnerabilidades
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              ¿Encontraste una vulnerabilidad de seguridad? Por favor repórtala de manera
              responsable.
            </p>
            <a href="mailto:security@byebut.com" className="text-slate-700 hover:underline">
              security@byebut.com
            </a>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Preguntas Frecuentes</h2>
            <div className="space-y-4">
              <div className="bg-slate-50 p-4 rounded-lg">
                <h3 className="font-bold text-slate-900 mb-2">
                  ¿Pueden ver mis datos si pierdo mi dispositivo?
                </h3>
                <p className="text-slate-600 text-sm">
                  Tus datos están protegidos por tu cuenta de usuario. Puedes revocar acceso desde
                  el panel web.
                </p>
              </div>
              <div className="bg-slate-50 p-4 rounded-lg">
                <h3 className="font-bold text-slate-900 mb-2">
                  ¿Qué pasa si olvido mi contraseña?
                </h3>
                <p className="text-slate-600 text-sm">
                  Puedes restablecerla vía email. Tus datos permanecen seguros en nuestros
                  servidores cifrados.
                </p>
              </div>
              <div className="bg-slate-50 p-4 rounded-lg">
                <h3 className="font-bold text-slate-900 mb-2">
                  ¿Es necesario internet para que funcione?
                </h3>
                <p className="text-slate-600 text-sm">
                  No. ByeBut funciona completamente offline. La seguridad no depende de conexión a
                  internet.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
      <FooterPremium />
    </main>
  );
}
