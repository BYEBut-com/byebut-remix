import { SPACING } from '@/lib/design-constants';

interface TrustBuilderProps {
  segment?: string;
}

const FAMILY_DEMO_ITEMS = [
  {
    label: '[DEMO] Panel ilustrativo',
    description: 'Los datos mostrados no provienen de dispositivos conectados.',
  },
  {
    label: 'Integración pendiente',
    description: 'Esta vista todavía no conecta ni controla dispositivos.',
  },
  {
    label: 'Sin métricas verificadas',
    description: 'No se presentan aquí mediciones de uso, energía o bienestar.',
  },
  {
    label: 'Disponibilidad pendiente',
    description: 'Los planes y las condiciones para Uruguay se publicarán al estar validados.',
  },
];

const GENERAL_ITEMS = [
  {
    label: 'Funciones',
    description: 'La disponibilidad depende del módulo y de su estado vigente.',
  },
  {
    label: 'Datos y privacidad',
    description: 'El flujo de datos depende del módulo, el servicio y la configuración.',
  },
  {
    label: 'Resultados',
    description: 'No presentamos métricas de impacto ni certificaciones sin evidencia verificable.',
  },
  {
    label: 'Despliegue y soporte',
    description: 'Las modalidades y condiciones se confirman para cada solución.',
  },
];

export function TrustBuilders({ segment = 'families' }: TrustBuilderProps) {
  const isFamilyDemo = segment === 'families';
  const title = isFamilyDemo ? 'Transparencia del piloto familiar' : 'Alcance del producto';
  const subtitle = isFamilyDemo
    ? 'El panel familiar está en demostración y todavía no muestra datos de dispositivos.'
    : 'La disponibilidad, el tratamiento de datos y las condiciones varían según el módulo.';
  const items = isFamilyDemo ? FAMILY_DEMO_ITEMS : GENERAL_ITEMS;

  return (
    <section
      className={`${SPACING.section} bg-transparent text-zinc-100 border-t border-zinc-800/60`}
    >
      <div className={SPACING.container}>
        <div className="text-center mb-16">
          <h2 className="font-display text-3xl md:text-4xl font-bold text-zinc-50 tracking-tight mb-4">
            {title}
          </h2>
          <p className="text-base sm:text-lg text-zinc-400 max-w-2xl mx-auto leading-relaxed">
            {subtitle}
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5">
          {items.map((item) => (
            <div
              key={item.label}
              className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-6 transition-colors hover:border-zinc-700"
            >
              <h3 className="font-display font-semibold text-zinc-100 mb-2">{item.label}</h3>
              <p className="text-sm text-zinc-400 leading-relaxed">{item.description}</p>
            </div>
          ))}
        </div>

        <div className="mt-12 pt-8 border-t border-zinc-800/60 text-center">
          <p className="text-sm text-zinc-400">
            Consultá el alcance vigente de cada módulo antes de evaluar su uso o contratación.
          </p>
        </div>
      </div>
    </section>
  );
}

export default TrustBuilders;
