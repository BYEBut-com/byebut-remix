'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

const segments = [
  {
    name: 'Familias',
    description: 'Control parental sofisticado para crear hábitos digitales saludables en el hogar',
    href: '/families',

    gradient: 'from-[#1A5F1A]/10 to-[#238636]/10',
    borderColor: 'border-[#1A5F1A]/20',
    textColor: 'text-[#1A5F1A]',
    hoverBg: 'hover:bg-[#1A5F1A]/5',
    stats: '7 días gratis',
    cta: 'Prueba de 7 días',
  },
  {
    name: 'Escuelas',
    description: 'Entornos de aprendizaje digitales premium con cumplimiento de normativas',
    href: '/schools',

    gradient: 'from-[#C9A227]/10 to-[#A78B55]/10',
    borderColor: 'border-[#C9A227]/20',
    textColor: 'text-[#C9A227]',
    hoverBg: 'hover:bg-[#C9A227]/5',
    stats: 'Piloto 60 días gratis',
    cta: 'Solicitar piloto',
  },
  {
    name: 'Empresas',
    description: 'Productividad digital empresarial de alto nivel con métricas de impacto',
    href: '/enterprise',

    gradient: 'from-[#238636]/10 to-[#10B981]/10',
    borderColor: 'border-[#238636]/20',
    textColor: 'text-[#238636]',
    hoverBg: 'hover:bg-[#238636]/5',
    stats: 'ROI en 30 días',
    cta: 'Solicitar demo',
  },
  {
    name: 'Gobierno',
    description: 'Instituciones públicas con cumplimiento de normativas y seguridad digital',
    href: '/government',

    gradient: 'from-[#1E3A8A]/10 to-[#1e40af]/10',
    borderColor: 'border-[#1E3A8A]/20',
    textColor: 'text-[#1E3A8A]',
    hoverBg: 'hover:bg-[#1E3A8A]/5',
    stats: 'Compliance garantizado',
    cta: 'Contactar ventas',
  },
  {
    name: 'Salud',
    description: 'Monitoreo remoto y bienestar digital con privacidad garantizada',
    href: '/healthcare',

    gradient: 'from-[#0D9488]/10 to-[#0f766e]/10',
    borderColor: 'border-[#0D9488]/20',
    textColor: 'text-[#0D9488]',
    hoverBg: 'hover:bg-[#0D9488]/5',
    stats: 'HIPAA compliant',
    cta: 'Solicitar demo',
  },
  {
    name: 'Casino',
    description: 'Juego responsable con eco-dimming y gestión de espacios',
    href: '/casino',

    gradient: 'from-[#EA580C]/10 to-[#c2410c]/10',
    borderColor: 'border-[#EA580C]/20',
    textColor: 'text-[#EA580C]',
    hoverBg: 'hover:bg-[#EA580C]/5',
    stats: 'Gaming responsable',
    cta: 'Ver demo',
  },
  {
    name: 'Retail',
    description: 'Gestión de tiendas y optimización de espacios comerciales',
    href: '/retail',

    gradient: 'from-[#DC2626]/10 to-[#b91c1c]/10',
    borderColor: 'border-[#DC2626]/20',
    textColor: 'text-[#DC2626]',
    hoverBg: 'hover:bg-[#DC2626]/5',
    stats: 'Conversión +20%',
    cta: 'Probar gratis',
  },
  {
    name: 'Oficina',
    description: 'Productividad de oficina y gestión de espacios de trabajo',
    href: '/office',

    gradient: 'from-[#334155]/10 to-[#1e293b]/10',
    borderColor: 'border-[#334155]/20',
    textColor: 'text-[#334155]',
    hoverBg: 'hover:bg-[#334155]/5',
    stats: 'Eficiencia +30%',
    cta: 'Solicitar demo',
  },
  {
    name: 'Video Studio',
    description: 'Generación de contenido multimedia con IA local',
    href: '/video-studio',

    gradient: 'from-[#7C3AED]/10 to-[#6D28D9]/10',
    borderColor: 'border-[#7C3AED]/20',
    textColor: 'text-[#7C3AED]',
    hoverBg: 'hover:bg-[#7C3AED]/5',
    stats: 'Rendering local',
    cta: 'Empezar gratis',
  },
  {
    name: 'Tech Startups',
    description: 'Startups tecnológicas con crecimiento acelerado',
    href: '/tech-startups',

    gradient: 'from-[#059669]/10 to-[#047857]/10',
    borderColor: 'border-[#059669]/20',
    textColor: 'text-[#059669]',
    hoverBg: 'hover:bg-[#059669]/5',
    stats: 'Scalability garantizada',
    cta: 'Apply now',
  },
  {
    name: 'Web3',
    description: 'Economía de tokens y blockchain con seguridad post-cuántica',
    href: '/web3',

    gradient: 'from-[#F59E0B]/10 to-[#D97706]/10',
    borderColor: 'border-[#F59E0B]/20',
    textColor: 'text-[#F59E0B]',
    hoverBg: 'hover:bg-[#F59E0B]/5',
    stats: 'Post-quantum security',
    cta: 'Conectar wallet',
  },
  {
    name: 'ESG',
    description: 'Impacto ambiental y certificación con métricas verificables',
    href: '/esg',

    gradient: 'from-[#10B981]/10 to-[#059669]/10',
    borderColor: 'border-[#10B981]/20',
    textColor: 'text-[#10B981]',
    hoverBg: 'hover:bg-[#10B981]/5',
    stats: 'Carbon tracking',
    cta: 'Mide tu impacto',
  },
];

export function SegmentSelectorPremium() {
  const [isVisible, setIsVisible] = useState(false);
  const sectionRef = useRef<HTMLDivElement>(null);
  const segmentRefs = useRef<(HTMLAnchorElement | null)[]>([]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
        }
      },
      { threshold: 0.1 }
    );

    if (sectionRef.current) {
      observer.observe(sectionRef.current);
    }

    return () => observer.disconnect();
  }, []);

  // E1.2: Keyboard navigation handler for segment selector
  const handleKeyDown = (e: React.KeyboardEvent) => {
    const currentIndex = segmentRefs.current.findIndex((ref) => ref === document.activeElement);
    if (currentIndex === -1) return;

    if (['ArrowRight', 'ArrowDown'].includes(e.key)) {
      e.preventDefault();
      const nextIndex = (currentIndex + 1) % segments.length;
      segmentRefs.current[nextIndex]?.focus();
    } else if (['ArrowLeft', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      const prevIndex = (currentIndex - 1 + segments.length) % segments.length;
      segmentRefs.current[prevIndex]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      segmentRefs.current[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      segmentRefs.current[segments.length - 1]?.focus();
    }
  };

  return (
    <section
      ref={sectionRef}
      className="py-20 bg-[#F3F4F6]"
      aria-label="Selecciona tu segmento de solución"
    >
      <div className="max-w-6xl mx-auto px-5">
        <div className="text-center mb-12">
          <h2 id="segment-selector-heading" className="text-3xl font-bold text-[#0D1117] mb-4">
            Soluciones Premium Para Cada Necesidad
          </h2>
          <p className="text-lg text-[#4B5563] max-w-2xl mx-auto">
            Una plataforma sofisticada que se adapta a diferentes tipos de clientes
          </p>
        </div>

        <div
          className={`grid md:grid-cols-3 gap-8 transition-all duration-700 ease-out ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}
          role="group"
          aria-labelledby="segment-selector-heading"
          onKeyDown={handleKeyDown}
        >
          {segments.map((segment, idx) => {
            return (
              <Link
                key={segment.name}
                ref={(el) => {
                  segmentRefs.current[idx] = el;
                }}
                href={segment.href}
                className="group no-underline focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:outline-none rounded-2xl"
              >
                <div
                  className={`bg-gradient-to-br ${segment.gradient} rounded-2xl p-8 shadow-sm hover:shadow-xl transition-all duration-300 ease-out border ${segment.borderColor} ${segment.hoverBg} hover:-translate-y-2 active:translate-y-0 relative overflow-hidden stagger-item`}
                  role="option"
                  aria-selected={false}
                >
                  <div className="relative">
                    <h3 className="text-2xl font-bold text-[#0D1117] mb-3 group-hover:scale-105 transition-transform">
                      {segment.name}
                    </h3>

                    <p className="text-[#4B5563] mb-4 leading-relaxed">{segment.description}</p>

                    {/* Quantified proof */}
                    <div className="flex items-center gap-2 mb-6">
                      <span className="text-sm font-semibold text-[#0D1117]">{segment.stats}</span>
                    </div>

                    <div
                      className={`${segment.textColor} font-semibold flex items-center gap-2 group-hover:gap-3 transition-all`}
                      aria-hidden="true"
                    >
                      {segment.cta}
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
