import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { Home, Building2, GraduationCap, Leaf } from 'lucide-react';

export const dynamic = 'force-static';

export default function AboutPage() {
  return (
    <main>
      <Header />
      <div className="public-page min-h-screen bg-[#09090b] py-20">
        <div className="max-w-4xl mx-auto px-5">
          <h1 className="text-4xl font-bold text-white mb-4">Sobre Nosotros</h1>
          <p className="text-lg text-zinc-400 leading-relaxed mb-10">
            ByeBut desarrolla herramientas web, un agente de dispositivo y una CLI. El alcance y la
            disponibilidad varían según el módulo y su configuración.
          </p>

          {/* Timeline Visual */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-12">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
              <div className="flex items-center justify-between mb-3">
                <Home className="w-5 h-5 text-emerald-400" />
                <span className="text-xs font-mono text-emerald-400">WEB</span>
              </div>
              <h2 className="font-bold text-zinc-100 mb-1">Cloud</h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Aplicación web con herramientas y dashboards disponibles por módulo.
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
              <div className="flex items-center justify-between mb-3">
                <Building2 className="w-5 h-5 text-emerald-400" />
                <span className="text-xs font-mono text-emerald-400">WINDOWS</span>
              </div>
              <h2 className="font-bold text-zinc-100 mb-1">Agent</h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Agente para dispositivos Windows; las capacidades dependen de la configuración.
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
              <div className="flex items-center justify-between mb-3">
                <GraduationCap className="w-5 h-5 text-emerald-400" />
                <span className="text-xs font-mono text-emerald-400">CLI</span>
              </div>
              <h2 className="font-bold text-zinc-100 mb-1">Developer tools</h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Interfaz de línea de comandos y documentación para herramientas disponibles.
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
              <div className="flex items-center justify-between mb-3">
                <Leaf className="w-5 h-5 text-emerald-400" />
                <span className="text-xs font-mono text-zinc-400">POR MÓDULO</span>
              </div>
              <h2 className="font-bold text-zinc-100 mb-1">Datos y funciones</h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                El tratamiento de datos depende de cada función y de su configuración.
              </p>
            </div>
          </div>

          {/* Misión y Visión */}
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-6 mb-10">
            <h2 className="text-lg font-bold text-emerald-300 mb-2">Misión y Visión</h2>
            <p className="text-sm text-zinc-300 leading-relaxed">
              Construimos software para explorar, integrar y operar herramientas digitales con
              alcances y flujos de datos descritos por módulo.
            </p>
          </div>

          <div className="prose prose-slate max-w-none">
            <h2 className="text-2xl font-bold text-zinc-100 mt-8 mb-4">Nuestros Valores</h2>
            <div className="grid md:grid-cols-2 gap-6 mb-8">
              <div className="bg-zinc-950 p-6 rounded-lg">
                <h3 className="font-bold text-zinc-100 mb-2">Tratamiento de datos</h3>
                <p className="text-zinc-600 text-sm">
                  El flujo de datos depende de la función utilizada y su configuración. No
                  prometemos que toda la información permanezca local.
                </p>
              </div>
              <div className="bg-zinc-950 p-6 rounded-lg">
                <h3 className="font-bold text-zinc-100 mb-2">Alcance verificable</h3>
                <p className="text-zinc-600 text-sm">
                  Describimos capacidades y disponibilidad por módulo; las garantías requieren
                  documentación y condiciones específicas.
                </p>
              </div>
              <div className="bg-zinc-950 p-6 rounded-lg">
                <h3 className="font-bold text-zinc-100 mb-2">Uso responsable</h3>
                <p className="text-zinc-600 text-sm">
                  Las funciones para dispositivos de otras personas requieren revisar su alcance y
                  obtener las autorizaciones que correspondan.
                </p>
              </div>
              <div className="bg-zinc-950 p-6 rounded-lg">
                <h3 className="font-bold text-zinc-100 mb-2">Disponibilidad</h3>
                <p className="text-zinc-600 text-sm">
                  Cada herramienta tiene requisitos y condiciones de disponibilidad propios.
                </p>
              </div>
              <div className="bg-zinc-950 p-6 rounded-lg">
                <h3 className="font-bold text-zinc-100 mb-2">Métricas</h3>
                <p className="text-zinc-600 text-sm">
                  Los resultados dependen de datos de entrada y metodología; no equivalen por sí
                  solos a una certificación independiente.
                </p>
              </div>
              <div className="bg-zinc-950 p-6 rounded-lg">
                <h3 className="font-bold text-zinc-100 mb-2">Servicios externos</h3>
                <p className="text-zinc-600 text-sm">
                  Algunas funciones pueden comunicarse con servicios remotos. No asumas un modo sin
                  conexión ni cero transferencia de datos.
                </p>
              </div>
            </div>

            <h2 className="text-2xl font-bold text-zinc-100 mt-8 mb-4">
              Productos y flujos de datos
            </h2>
            <p className="text-zinc-600 leading-relaxed mb-4">
              La web, el agente y la CLI son superficies distintas. Revisá la información del módulo
              antes de habilitar una función:
            </p>
            <ul className="list-disc pl-6 text-zinc-600 space-y-2 mb-6">
              <li>
                <strong>Web:</strong> carga contenido publicado desde servicios web y envía eventos
                de navegación desde la home.
              </li>
              <li>
                <strong>Cuenta y producto:</strong> las funciones pueden sincronizar datos con
                servicios remotos según el módulo y la configuración.
              </li>
              <li>
                <strong>Agente:</strong> la disponibilidad y el comportamiento dependen del sistema
                operativo y de las funciones habilitadas.
              </li>
              <li>
                <strong>Privacidad:</strong> no hay una garantía universal de almacenamiento local,
                funcionamiento offline o ausencia de proveedores remotos.
              </li>
            </ul>

            <h2 className="text-2xl font-bold text-zinc-100 mt-8 mb-4">Nuestro Compromiso</h2>
            <p className="text-zinc-600 leading-relaxed mb-6">
              Publicamos el alcance de las funciones según la evidencia disponible. Las métricas,
              certificaciones, niveles de servicio y modalidades de despliegue no se presentan como
              garantías si no están respaldados por documentación vigente.
            </p>

            <h2 className="text-2xl font-bold text-zinc-100 mt-8 mb-4">Contacto</h2>
            <p className="text-zinc-600 leading-relaxed">
              ¿Querés conocer el alcance de una función? Escribinos a{' '}
              <a href="mailto:hello@byebut.com" className="text-emerald-400 hover:underline">
                hello@byebut.com
              </a>
            </p>
          </div>
        </div>
      </div>
      <FooterPremium />
    </main>
  );
}
