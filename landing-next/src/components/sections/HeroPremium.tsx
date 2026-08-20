import Link from 'next/link';
import { GRADIENTS, SPACING, TRANSITIONS, A11Y } from '@/lib/design-constants';

// Copy real que habla directo al dolor emocional de cada segmento
const segmentCopy = {
  families: {
    title: "¿Cansado de pelear por las pantallas?",
    subtitle: "Deja de perder tu energía en discusiones diarias. Empieza a disfrutar de tu familia de verdad.",
    ctaText: "Ver Soluciones para Familias",
    subText: "✓ Sin tarjeta los primeros 30 días | ✓ Acceso completo | ✓ Cancela cuando quieras"
  },
  schools: {
    title: "¿Tu aula merece más que distracciones?",
    subtitle: "Los profesores merecen enseñar. Los estudiantes merecen aprender. Tu escuela merece resultados.",
    ctaText: "Ver Soluciones para Escuelas",
    subText: "✓ Piloto gratis 30 días | ✓ Hasta 100 estudiantes | ✓ Sin compromiso"
  },
  enterprise: {
    title: "¿Tu equipo pierde 2-3 horas por día?",
    subtitle: "Cada hora de distracción es dinero que se va. Tu productividad merece más.",
    ctaText: "Ver Soluciones para Empresas",
    subText: "✓ ROI en 30 días | ✓ O no pagas | ✓ Garantía de satisfacción"
  }
};

export function HeroPremium({ segment = 'families' }: { segment?: keyof typeof segmentCopy }) {
  const copy = segmentCopy[segment];
  
  return (
    <section className={`bg-gradient-to-br ${getGradient(segment)} py-20 sm:py-28`}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold text-white mb-6 leading-tight">
            {copy.title}
          </h1>
          <p className="text-xl sm:text-2xl text-white/90 max-w-3xl mx-auto mb-10 leading-relaxed">
            {copy.subtitle}
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center mb-8">
            <Link
              href={`/${segment}`}
              className="bg-white text-slate-900 px-8 py-4 rounded-xl font-semibold hover:bg-blue-50 hover:scale-105 transition-all duration-200 shadow-2xl"
            >
              {copy.ctaText}
            </Link>
            <Link
              href="/contact"
              className="bg-white/10 backdrop-blur-sm text-white border border-white/20 px-8 py-4 rounded-xl font-semibold hover:bg-white/20 hover:scale-105 transition-all duration-200"
            >
              Preguntar primero
            </Link>
          </div>
          <p className="text-white/70 text-sm font-medium">
            {copy.subText}
          </p>
        </div>
      </div>
    </section>
  );
}

// Gradients segmentados (emocionalmente apropiados)
function getGradient(segment: keyof typeof segmentCopy) {
  switch(segment) {
    case 'families':
      return GRADIENTS.families.hero;
    case 'schools':
      return GRADIENTS.schools.hero;
    case 'enterprise':
      return GRADIENTS.enterprise.hero;
  }
}
