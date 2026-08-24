"use client";

import Link from 'next/link';
import { ArrowRight, Home, GraduationCap, Building2, Check } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const segments = [
  {
    name: 'Familias',
    description: 'Control parental sofisticado para crear hábitos digitales saludables en el hogar',
    href: '/families',
    icon: Home,
    gradient: 'from-[#1A5F1A]/10 to-[#238636]/10',
    borderColor: 'border-[#1A5F1A]/20',
    textColor: 'text-[#1A5F1A]',
    hoverBg: 'hover:bg-[#1A5F1A]/5',
    stats: '30 días gratis',
    cta: 'Trial 30 días gratis'
  },
  {
    name: 'Escuelas',
    description: 'Entornos de aprendizaje digitales premium con cumplimiento de normativas',
    href: '/schools',
    icon: GraduationCap,
    gradient: 'from-[#C9A227]/10 to-[#A78B55]/10',
    borderColor: 'border-[#C9A227]/20',
    textColor: 'text-[#C9A227]',
    hoverBg: 'hover:bg-[#C9A227]/5',
    stats: 'Piloto 60 días gratis',
    cta: 'Solicitar piloto'
  },
  {
    name: 'Empresas',
    description: 'Productividad digital empresarial de alto nivel con métricas de impacto',
    href: '/enterprise',
    icon: Building2,
    gradient: 'from-[#238636]/10 to-[#10B981]/10',
    borderColor: 'border-[#238636]/20',
    textColor: 'text-[#238636]',
    hoverBg: 'hover:bg-[#238636]/5',
    stats: 'ROI en 30 días',
    cta: 'Solicitar demo'
  },
];

export function SegmentSelectorPremium() {
  const [isVisible, setIsVisible] = useState(false);
  const sectionRef = useRef<HTMLDivElement>(null);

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

  return (
    <section ref={sectionRef} className="py-20 bg-[#F3F4F6]">
      <div className="max-w-6xl mx-auto px-5">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-[#0D1117] mb-4">
            Soluciones Premium Para Cada Necesidad
          </h2>
          <p className="text-lg text-[#4B5563] max-w-2xl mx-auto">
            Una plataforma sofisticada que se adapta a diferentes tipos de clientes
          </p>
        </div>

        <div className={`grid md:grid-cols-3 gap-8 transition-all duration-700 ease-out ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
          {segments.map((segment) => {
            const Icon = segment.icon;
            return (
              <Link 
                key={segment.name} 
                href={segment.href} 
                className="group no-underline"
              >
                <div className={`bg-gradient-to-br ${segment.gradient} rounded-2xl p-8 shadow-sm hover:shadow-xl transition-all duration-300 ease-out border ${segment.borderColor} ${segment.hoverBg} hover:-translate-y-2 active:translate-y-0 relative overflow-hidden stagger-item`}>
                  {/* Icon background */}
                  <div className="absolute top-0 right-0 w-32 h-32 bg-[#0D1117]/5 rounded-full -translate-y-1/2 translate-x-1/2 group-hover:scale-110 transition-transform duration-500" />
                  
                  <div className="relative">
                    <div className={`w-12 h-12 rounded-xl bg-[#0D1117] shadow-lg flex items-center justify-center mb-6 ${segment.textColor}`}>
                      <Icon className="w-6 h-6" />
                    </div>
                    
                    <h3 className="text-2xl font-bold text-[#0D1117] mb-3 group-hover:scale-105 transition-transform">
                      {segment.name}
                    </h3>
                    
                    <p className="text-[#4B5563] mb-4 leading-relaxed">
                      {segment.description}
                    </p>

                    {/* Quantified proof */}
                    <div className="flex items-center gap-2 mb-6">
                      <Check className="w-4 h-4 text-[#10B981]" />
                      <span className="text-sm font-semibold text-[#0D1117]">{segment.stats}</span>
                    </div>
                    
                    <div className={`${segment.textColor} font-semibold flex items-center gap-2 group-hover:gap-3 transition-all`}>
                      {segment.cta}
                      <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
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