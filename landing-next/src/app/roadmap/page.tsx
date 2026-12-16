import { UnfoldingHeader } from '@/components/interactive/UnfoldingHeader';
import { FooterPremium } from '@/components/sections/FooterPremium';

export const dynamic = 'force-static';

/**
 * /roadmap — versión pública mínima.
 *
 * Criterio (decidido 2026-12-04): el roadmap público solo muestra lo que ya
 * está verificado en producción o a días de lanzarse. Nada de "planificado"
 * ni "investigación" — eso le regala el mapa a la competencia.
 */

const AVAILABLE = [
  {
    title: 'Panel web y acuerdos familiares',
    body: 'Gestión de tiempo de pantalla, acuerdos digitales y reportes desde el navegador. Funciona hoy en modo cloud-first.',
  },
  {
    title: 'Agente de escritorio para Windows',
    body: 'Agente local que aplica los acuerdos en el dispositivo. Descargable desde la sección de preguntas frecuentes.',
  },
  {
    title: 'Identidad propia — "tus datos, tus reglas"',
    body: 'Capa de identidad digital propia: credenciales verificables, comprobaciones privadas y llaves de repuesto. Disponible en el panel y verificable en /verify.',
  },
];

const COMING_SOON = [
  {
    title: 'Funcionamiento sin conexión',
    body: 'Reglas y datos sensibles procesados en el dispositivo, con sincronización posterior. En desarrollo activo — te avisamos cuando esté listo.',
  },
];

export default function RoadmapPage() {
  return (
    <main className="public-page min-h-screen bg-[#09090b] text-zinc-100">
      <UnfoldingHeader />
      <div className="max-w-3xl mx-auto px-5 pt-32 pb-20">
        <p className="text-xs font-medium text-emerald-400 tracking-wide mb-3">Roadmap</p>
        <h1 className="font-display text-4xl sm:text-5xl font-bold text-zinc-50 tracking-tight mb-4">
          Solo mostramos lo que ya funciona.
        </h1>
        <p className="text-zinc-400 leading-relaxed mb-12 max-w-2xl">
          Preferimos lanzar features terminadas antes que publicar promesas. Esto es lo que podés
          usar hoy y lo único que está a días de llegar.
        </p>

        <div className="space-y-10">
          <section>
            <h2 className="text-xs font-semibold uppercase tracking-widest text-zinc-500 mb-4">
              Disponible ahora
            </h2>
            <div className="space-y-4">
              {AVAILABLE.map((item) => (
                <div
                  key={item.title}
                  className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5"
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    <h3 className="font-display text-base font-semibold text-zinc-100">
                      {item.title}
                    </h3>
                  </div>
                  <p className="text-sm text-zinc-400 leading-relaxed pl-3.5">{item.body}</p>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h2 className="text-xs font-semibold uppercase tracking-widest text-zinc-500 mb-4">
              Próximamente
            </h2>
            <div className="space-y-4">
              {COMING_SOON.map((item) => (
                <div
                  key={item.title}
                  className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-5"
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-zinc-500" />
                    <h3 className="font-display text-base font-semibold text-zinc-200">
                      {item.title}
                    </h3>
                  </div>
                  <p className="text-sm text-zinc-500 leading-relaxed pl-3.5">{item.body}</p>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="mt-14 rounded-xl border border-zinc-800 bg-zinc-900/40 p-6">
          <h3 className="font-display text-base font-semibold text-zinc-100 mb-1">
            ¿Tienes una idea?
          </h3>
          <p className="text-sm text-zinc-400 mb-3">
            Leemos todo lo que llega. Si tu sugerencia se vuelve real, te avisamos.
          </p>
          <a
            href="mailto:hello@byebut.com"
            className="text-sm font-medium text-emerald-400 hover:text-emerald-300 transition-colors"
          >
            Enviar sugerencia →
          </a>
        </div>
      </div>
      <FooterPremium />
    </main>
  );
}
