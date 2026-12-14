import { Database, GitBranch, Globe, Smartphone } from 'lucide-react';

const FEATURES = [
  {
    name: 'Herramientas web',
    description: 'Explorá las superficies disponibles y revisá el alcance de cada módulo.',
    icon: Globe,
  },
  {
    name: 'Agente de dispositivo',
    description: 'El agente se instala por separado; sus funciones dependen del módulo y entorno.',
    icon: Smartphone,
  },
  {
    name: 'CLI y APIs',
    description: 'Las interfaces y rutas disponibles se describen en la documentación técnica.',
    icon: GitBranch,
  },
  {
    name: 'Datos y configuración',
    description:
      'El almacenamiento y el tratamiento de datos dependen del servicio y de la configuración.',
    icon: Database,
  },
];

export function PlatformFeatures() {
  return (
    <section className="relative py-20 sm:py-28 bg-transparent border-t border-zinc-800/60">
      <div className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 mb-4">
            <Globe className="w-3 h-3 text-emerald-400" />
            <p className="text-xs font-medium text-emerald-400 tracking-wide uppercase">
              Plataforma
            </p>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-zinc-50 mb-4">
            Herramientas para distintos flujos de trabajo
          </h2>
          <p className="text-base sm:text-lg text-zinc-400 font-normal leading-relaxed">
            ByeBut reúne herramientas web, un agente de dispositivo, una CLI y APIs. La
            disponibilidad y el tratamiento de datos dependen de cada módulo.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <article
                key={feature.name}
                className="rounded-lg border border-zinc-800/50 bg-zinc-900/30 p-5"
              >
                <div className="w-10 h-10 rounded-lg bg-zinc-950/60 border border-zinc-800/80 flex items-center justify-center mb-3">
                  <Icon className="w-5 h-5 text-zinc-400" />
                </div>
                <h3 className="font-display text-sm font-bold text-zinc-50 mb-1.5">
                  {feature.name}
                </h3>
                <p className="text-xs text-zinc-500 leading-relaxed">{feature.description}</p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
