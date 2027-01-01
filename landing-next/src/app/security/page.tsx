import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { buildPageMetadata } from '@/lib/metadata';

export const dynamic = 'force-static';
export const metadata = buildPageMetadata({
  title: 'Seguridad y tratamiento de datos',
  description:
    'Revisá los flujos de datos, controles y límites documentados para los módulos de ByeBut.',
  path: '/security',
});

export default function SecurityPage() {
  return (
    <main>
      <Header />
      <div className="public-page min-h-screen bg-zinc-900 py-20">
        <div className="max-w-4xl mx-auto px-5">
          <h1 className="text-4xl font-bold text-zinc-100 mb-6">Seguridad y Privacidad</h1>
          <p className="text-zinc-600 leading-relaxed mb-8">
            La seguridad y el tratamiento de datos dependen del servicio, el módulo y su
            configuración. Esta página no promete un nivel de cifrado, certificación o modalidad de
            despliegue universal para todos los productos.
          </p>

          <div className="prose prose-slate max-w-none">
            <h2 className="text-2xl font-bold text-zinc-100 mt-8 mb-4">
              Datos enviados desde la home
            </h2>
            <p className="text-zinc-600 leading-relaxed mb-4">
              La home solicita contenido publicado a una API y envía eventos de navegación con un
              identificador de sesión seudónimo, acciones, ruta y metadatos de interacción. El
              cliente no adjunta un userId en esos eventos. La solicitud de contenido puede incluir
              cookies de sesión del navegador, aunque no las requiere para servir contenido público.
              El detalle verificable está en la Política de Privacidad.
            </p>

            <h2 className="text-2xl font-bold text-zinc-100 mt-8 mb-4">
              Servicios y configuración
            </h2>
            <div className="bg-zinc-950 p-6 rounded-lg mb-6">
              <ul className="space-y-3">
                <li className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5">
                    1
                  </div>
                  <div>
                    <p className="font-medium text-zinc-100">Funciones web</p>
                    <p className="text-zinc-600 text-sm">
                      La página puede leer contenido publicado y enviar telemetría de navegación al
                      backend.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5">
                    2
                  </div>
                  <div>
                    <p className="font-medium text-zinc-100">Cuenta y almacenamiento</p>
                    <p className="text-zinc-600 text-sm">
                      Las funciones autenticadas pueden sincronizar datos con servicios remotos. El
                      modo y el alcance dependen del producto y la configuración.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5">
                    3
                  </div>
                  <div>
                    <p className="font-medium text-zinc-100">Agente de dispositivo</p>
                    <p className="text-zinc-600 text-sm">
                      El comportamiento depende del sistema operativo y de las funciones
                      habilitadas; no asumimos que todas funcionen sin conexión.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5">
                    4
                  </div>
                  <div>
                    <p className="font-medium text-zinc-100">Servicios externos</p>
                    <p className="text-zinc-600 text-sm">
                      Algunas funciones pueden comunicarse con proveedores remotos. No asumas que
                      todos los datos permanecen en el dispositivo.
                    </p>
                  </div>
                </li>
              </ul>
            </div>

            <h2 className="text-2xl font-bold text-zinc-100 mt-8 mb-4">
              Límites de las afirmaciones
            </h2>
            <div className="grid md:grid-cols-2 gap-4 mb-8">
              <div className="bg-zinc-900 from-zinc-50 to-zinc-100 p-5 rounded-lg">
                <h3 className="font-bold text-zinc-100 mb-2">Controles por módulo</h3>
                <p className="text-zinc-600 text-sm">
                  La autenticación y autorización se aplican por ruta y función. No describimos una
                  garantía única para todo el ecosistema.
                </p>
              </div>
              <div className="bg-zinc-900 from-zinc-50 to-zinc-100 p-5 rounded-lg">
                <h3 className="font-bold text-zinc-100 mb-2">Cifrado</h3>
                <p className="text-zinc-600 text-sm">
                  Los algoritmos y el alcance de cifrado deben confirmarse para el servicio y el
                  entorno concreto.
                </p>
              </div>
              <div className="bg-zinc-900 from-zinc-50 to-zinc-100 p-5 rounded-lg">
                <h3 className="font-bold text-zinc-100 mb-2">Despliegue</h3>
                <p className="text-zinc-600 text-sm">
                  No afirmamos que todas las funciones estén disponibles on-premises, local-first o
                  sin egreso de datos.
                </p>
              </div>
              <div className="bg-zinc-900 from-zinc-50 to-zinc-100 p-5 rounded-lg">
                <h3 className="font-bold text-zinc-100 mb-2">Certificaciones y auditorías</h3>
                <p className="text-zinc-600 text-sm">
                  Esta página no declara certificaciones ni auditorías externas.
                </p>
              </div>
            </div>

            <h2 className="text-2xl font-bold text-zinc-100 mt-8 mb-4">Transparencia</h2>
            <p className="text-zinc-600 leading-relaxed mb-4">
              No presentamos como hechos capacidades que no estén verificadas:
            </p>
            <ul className="list-disc pl-6 text-zinc-600 space-y-2 mb-6">
              <li>Las capacidades y el tratamiento dependen del módulo y su configuración.</li>
              <li>Las métricas requieren datos de entrada y metodología identificables.</li>
              <li>Las certificaciones y auditorías deben tener evidencia independiente.</li>
            </ul>

            <h2 className="text-2xl font-bold text-zinc-100 mt-8 mb-4">
              Reporte de Vulnerabilidades
            </h2>
            <p className="text-zinc-600 leading-relaxed mb-4">
              ¿Encontraste una vulnerabilidad de seguridad? Por favor repórtala de manera
              responsable.
            </p>
            <a href="mailto:security@byebut.com" className="text-zinc-700 hover:underline">
              security@byebut.com
            </a>

            <h2 className="text-2xl font-bold text-zinc-100 mt-8 mb-4">Preguntas Frecuentes</h2>
            <div className="space-y-4">
              <div className="bg-zinc-950 p-4 rounded-lg">
                <h3 className="font-bold text-zinc-100 mb-2">
                  ¿Pueden ver mis datos si pierdo mi dispositivo?
                </h3>
                <p className="text-zinc-600 text-sm">
                  Depende del servicio y de la configuración. Consultá la información del módulo
                  antes de registrar datos.
                </p>
              </div>
              <div className="bg-zinc-950 p-4 rounded-lg">
                <h3 className="font-bold text-zinc-100 mb-2">¿Qué pasa si olvido mi contraseña?</h3>
                <p className="text-zinc-600 text-sm">
                  Usá el flujo de recuperación de cuenta disponible. El almacenamiento y la
                  sincronización dependen de la función utilizada.
                </p>
              </div>
              <div className="bg-zinc-950 p-4 rounded-lg">
                <h3 className="font-bold text-zinc-100 mb-2">
                  ¿Es necesario internet para que funcione?
                </h3>
                <p className="text-zinc-600 text-sm">
                  No todas las funciones operan sin conexión. La disponibilidad offline depende del
                  producto, dispositivo y configuración.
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
