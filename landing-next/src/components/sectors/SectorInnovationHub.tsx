'use client';

import { GRADIENTS } from '@/lib/design-constants';
import { type Segment } from '@/lib/segments';

interface InnovationEngine {
  name: string;
  description: string;
  icon: string;
  relevantFor: Segment[];
}

// COHESIÓN: Usa tipos estándar de lib/segments.ts
const INNOVATION_ENGINES: InnovationEngine[] = [
  {
    name: 'DIANA',
    description: 'Análisis de deuda técnica y código legacy',
    icon: '🔍',
    relevantFor: ['enterprise', 'government', 'healthcare'],
  },
  {
    name: 'SPARK',
    description: 'Análisis de productividad y rendimiento',
    icon: '⚡',
    relevantFor: ['enterprise', 'schools', 'office', 'retail'],
  },
  {
    name: 'OMNI-TEST',
    description: 'Detección de tests flaky y calidad de código',
    icon: '🧪',
    relevantFor: ['enterprise', 'government', 'healthcare'],
  },
  {
    name: 'NEXUS',
    description: 'Route mesh y análisis de dependencias',
    icon: '🔗',
    relevantFor: ['enterprise', 'government', 'healthcare'],
  },
  {
    name: 'CHRONOS',
    description: 'Orquestación de workflows temporales',
    icon: '⏰',
    relevantFor: ['enterprise', 'schools', 'retail', 'casino'],
  },
  {
    name: 'GUARDIAN',
    description: 'Auditoría de seguridad y compliance',
    icon: '🛡️',
    relevantFor: ['government', 'healthcare', 'enterprise', 'casino'],
  },
  {
    name: 'BICC',
    description: 'ByeBut Intelligent Compression Cache',
    icon: '💾',
    relevantFor: ['enterprise', 'schools', 'healthcare', 'retail', 'casino'],
  },
  {
    name: 'ECOSYSTEM FUSION',
    description: 'Integración de ecosistemas y tokens $BYE',
    icon: '🌐',
    relevantFor: ['families', 'enterprise', 'retail', 'casino'],
  },
  {
    name: 'MEDIA STUDIO',
    description: 'Generación de contenido multimedia con IA',
    icon: '🎬',
    relevantFor: ['enterprise', 'retail', 'casino', 'office'],
  },
];

interface SectorInnovationHubProps {
  segment: Segment;
  title?: string;
}

export default function SectorInnovationHub({
  segment,
  title = 'Innovation Hub',
}: SectorInnovationHubProps) {
  const relevantEngines = INNOVATION_ENGINES.filter((engine) =>
    engine.relevantFor.includes(segment)
  );

  if (relevantEngines.length === 0) return null;

  const gradient = GRADIENTS[segment as keyof typeof GRADIENTS]?.hero || GRADIENTS.enterprise.hero;

  return (
    <section className="bg-white py-16">
      <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-gray-900 mb-4">{title}</h2>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto">
            Motores de innovación especializados para {segment}
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {relevantEngines.map((engine, index) => (
            <div
              key={index}
              className={`bg-gradient-to-br ${gradient} rounded-xl p-6 text-white shadow-lg hover:shadow-xl transition-shadow duration-300`}
            >
              <div className="text-4xl mb-4">{engine.icon}</div>
              <h3 className="text-xl font-bold mb-2">{engine.name}</h3>
              <p className="text-blue-100 text-sm">{engine.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
