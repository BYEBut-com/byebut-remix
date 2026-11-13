import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';

export const dynamic = 'force-static';

export default function RoadmapPage() {
  return (
    <main>
      <Header />
      <div className="public-page min-h-screen bg-white py-20">
        <div className="max-w-4xl mx-auto px-5">
          <h1 className="text-4xl font-black text-slate-900 mb-6">Roadmap Q4 2026</h1>
          <p className="text-slate-600 leading-relaxed mb-8">
            Conoce las próximas funcionalidades que estamos desarrollando para ByeBut.
          </p>

          <div className="space-y-8">
            <div className="border-l-4 border-green-500 pl-6">
              <div className="flex items-center gap-2 mb-2">
                <span className="bg-green-100 text-green-700 text-xs font-bold px-2 py-1 rounded">
                  COMPLETADO
                </span>
                <h3 className="text-xl font-bold text-slate-900">Lanzamiento MVP Android</h3>
              </div>
              <p className="text-slate-600 text-sm">
                Versión inicial con funcionalidades core de control parental y modo cloud-first.
              </p>
            </div>

            <div className="border-l-4 border-blue-500 pl-6">
              <div className="flex items-center gap-2 mb-2">
                <span className="bg-blue-100 text-blue-700 text-xs font-bold px-2 py-1 rounded">
                  EN DESARROLLO
                </span>
                <h3 className="text-xl font-bold text-slate-900">iOS App</h3>
              </div>
              <p className="text-slate-600 text-sm mb-2">
                Versión nativa para iPhone y iPad con las mismas funcionalidades híbridas.
              </p>
              <p className="text-slate-400 text-xs">Estimado: Octubre 2026</p>
            </div>

            <div className="border-l-4 border-violet-500 pl-6">
              <div className="flex items-center gap-2 mb-2">
                <span className="bg-violet-100 text-violet-700 text-xs font-bold px-2 py-1 rounded">
                  PRÓXIMO
                </span>
                <h3 className="text-xl font-bold text-slate-900">Sincronización Local Segura</h3>
              </div>
              <p className="text-slate-600 text-sm mb-2">
                Sincronización entre dispositivos padres mediante Wi-Fi local, sin servidores.
              </p>
              <p className="text-slate-400 text-xs">Estimado: Noviembre 2026</p>
            </div>

            <div className="border-l-4 border-slate-300 pl-6">
              <div className="flex items-center gap-2 mb-2">
                <span className="bg-slate-100 text-slate-700 text-xs font-bold px-2 py-1 rounded">
                  PLANIFICADO
                </span>
                <h3 className="text-xl font-bold text-slate-900">Dashboard Web Local</h3>
              </div>
              <p className="text-slate-600 text-sm mb-2">
                Interfaz web accesible desde navegador para monitoreo desde computadoras.
              </p>
              <p className="text-slate-400 text-xs">Estimado: Diciembre 2026</p>
            </div>

            <div className="border-l-4 border-slate-300 pl-6">
              <div className="flex items-center gap-2 mb-2">
                <span className="bg-slate-100 text-slate-700 text-xs font-bold px-2 py-1 rounded">
                  PLANIFICADO
                </span>
                <h3 className="text-xl font-bold text-slate-900">Modo Familia Extendida</h3>
              </div>
              <p className="text-slate-600 text-sm mb-2">
                Soporte para múltiples perfiles de padres y configuraciones por hogar.
              </p>
              <p className="text-slate-400 text-xs">Estimado: Q1 2027</p>
            </div>

            <div className="border-l-4 border-slate-300 pl-6">
              <div className="flex items-center gap-2 mb-2">
                <span className="bg-slate-100 text-slate-700 text-xs font-bold px-2 py-1 rounded">
                  PLANIFICADO
                </span>
                <h3 className="text-xl font-bold text-slate-900">Integración con Router</h3>
              </div>
              <p className="text-slate-600 text-sm mb-2">
                Control a nivel de red para gestionar dispositivos conectados al WiFi familiar.
              </p>
              <p className="text-slate-400 text-xs">Estimado: Q2 2027</p>
            </div>

            <div className="border-l-4 border-slate-300 pl-6">
              <div className="flex items-center gap-2 mb-2">
                <span className="bg-slate-100 text-slate-700 text-xs font-bold px-2 py-1 rounded">
                  INVESTIGACIÓN
                </span>
                <h3 className="text-xl font-bold text-slate-900">
                  IA Local para Detección de Patrones
                </h3>
              </div>
              <p className="text-slate-600 text-sm mb-2">
                Modelos de ML que corren localmente para sugerir configuraciones óptimas.
              </p>
              <p className="text-slate-400 text-xs">Estimado: Q3 2027</p>
            </div>
          </div>

          <div className="mt-12 bg-gradient-to-br from-slate-50 to-slate-100 p-6 rounded-lg">
            <h3 className="font-bold text-slate-900 mb-2">¿Tienes sugerencias?</h3>
            <p className="text-slate-600 text-sm mb-4">
              Nos encanta escuchar ideas de nuestra comunidad. ¡Comparte tu funcionalidad soñada!
            </p>
            <a href="mailto:hello@byebut.com" className="text-slate-700 hover:underline text-sm">
              Enviar sugerencia →
            </a>
          </div>
        </div>
      </div>
      <FooterPremium />
    </main>
  );
}
