import { SPACING } from '@/lib/design-constants';

type SocialProofSegment =
  | 'families'
  | 'enterprise'
  | 'schools'
  | 'government'
  | 'healthcare'
  | 'casino'
  | 'retail'
  | 'office'
  | 'video-studio'
  | 'tech-startups'
  | 'web3'
  | 'esg'
  | null;

const FAMILY_DEMO_ITEMS = [
  {
    label: 'Reglas propuestas',
    description: 'El panel no configura ni ejecuta reglas en dispositivos.',
  },
  {
    label: 'Dispositivos',
    description: 'No hay dispositivos conectados a los datos que presenta esta demo.',
  },
  {
    label: 'Métricas reales',
    description: 'No hay mediciones de uso, energía o bienestar disponibles aquí.',
  },
];

const GENERAL_ITEMS = [
  {
    label: 'Funciones',
    description: 'La disponibilidad depende del módulo y de su estado vigente.',
  },
  {
    label: 'Datos',
    description: 'El tratamiento depende del servicio y de la configuración elegida.',
  },
  {
    label: 'Evidencia',
    description: 'No se muestran aquí métricas de resultados ni certificaciones.',
  },
];

export function SocialProofReal({ segment = 'families' }: { segment?: SocialProofSegment }) {
  const isFamilyDemo = segment === 'families';
  const items = isFamilyDemo ? FAMILY_DEMO_ITEMS : GENERAL_ITEMS;

  return (
    <section
      className={`${SPACING.section} bg-transparent text-zinc-100 border-t border-zinc-800/60`}
    >
      <div className={SPACING.container}>
        <div className="text-center mb-12">
          <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold text-zinc-50 tracking-tight mb-4">
            {isFamilyDemo ? 'Vista preliminar familiar [DEMO]' : 'Información por módulo'}
          </h2>
          <p className="text-base sm:text-lg text-zinc-400 max-w-2xl mx-auto leading-relaxed">
            {isFamilyDemo
              ? 'Esta sección no refleja actividad real ni dispositivos conectados.'
              : 'La disponibilidad, el tratamiento de datos y los resultados dependen del módulo y de su configuración.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          {items.map((item) => (
            <div
              key={item.label}
              className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-6 text-center transition-colors hover:border-zinc-700"
            >
              <h3 className="font-display text-lg font-bold text-zinc-100 mb-1">{item.label}</h3>
              <p className="text-sm text-zinc-400 leading-relaxed">{item.description}</p>
            </div>
          ))}
        </div>

        <p className="text-center text-sm text-zinc-500 mt-8">
          Las métricas públicas se mostrarán solo cuando su fuente y metodología estén verificadas.
        </p>
      </div>
    </section>
  );
}
