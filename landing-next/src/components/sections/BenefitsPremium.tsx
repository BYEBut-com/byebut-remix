"use client";

import { Shield, Zap, BarChart3, Globe, ArrowRight, Smartphone, Clock, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const benefits = [
  {
    icon: Shield,
    title: '100% Seguro',
    description: 'Tus datos están protegidos con los más altos estándares de seguridad',
    color: 'forest',
    gradient: 'from-[#1A5F1A] to-[#238636]',
    bgLight: 'bg-[#1A5F1A]/5',
    iconBg: 'bg-[#0D1117]',
    iconColor: 'text-[#10B981]',
    size: 'col-span-2'
  },
  {
    icon: Zap,
    title: 'Listo en Minutos',
    description: 'Sin configuraciones complicadas. Instala y empieza a usar de inmediato',
    color: 'gold',
    gradient: 'from-[#C9A227] to-[#A78B55]',
    bgLight: 'bg-[#C9A227]/5',
    iconBg: 'bg-[#0D1117]',
    iconColor: 'text-[#C9A227]',
    size: 'col-span-1'
  },
  {
    icon: BarChart3,
    title: 'Resultados Reales',
    description: 'Reportes claros y métricas que te ayudan a tomar mejores decisiones',
    color: 'forest',
    gradient: 'from-[#238636] to-[#10B981]',
    bgLight: 'bg-[#238636]/5',
    iconBg: 'bg-[#0D1117]',
    iconColor: 'text-[#10B981]',
    size: 'col-span-1'
  },
  {
    icon: Globe,
    title: 'Funciona en Todo el Mundo',
    description: 'Adaptado a diferentes países y regulaciones, funciona donde estés',
    color: 'gold',
    gradient: 'from-[#A78B55] to-[#C9A227]',
    bgLight: 'bg-[#A78B55]/5',
    iconBg: 'bg-[#0D1117]',
    iconColor: 'text-[#C9A227]',
    size: 'col-span-1'
  },
  {
    icon: Smartphone,
    title: 'Multiplataforma',
    description: 'Funciona en Windows, Mac, iOS y Android. Un sistema para todos tus dispositivos.',
    color: 'forest',
    gradient: 'from-[#1A5F1A] to-[#238636]',
    bgLight: 'bg-[#1A5F1A]/5',
    iconBg: 'bg-[#0D1117]',
    iconColor: 'text-[#10B981]',
    size: 'col-span-1'
  },
  {
    icon: Clock,
    title: '24/7 Soporte',
    description: 'Equipo de soporte disponible cuando lo necesites, en cualquier momento.',
    color: 'gold',
    gradient: 'from-[#C9A227] to-[#A78B55]',
    bgLight: 'bg-[#C9A227]/5',
    iconBg: 'bg-[#0D1117]',
    iconColor: 'text-[#C9A227]',
    size: 'col-span-1'
  },
  {
    icon: Users,
    title: 'Comunidad Activa',
    description: 'Familias, escuelas y empresas construyen bienestar digital juntos.',
    color: 'forest',
    gradient: 'from-[#238636] to-[#10B981]',
    bgLight: 'bg-[#238636]/5',
    iconBg: 'bg-[#0D1117]',
    iconColor: 'text-[#10B981]',
    size: 'col-span-2'
  },
];

export function BenefitsPremium() {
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
    <section ref={sectionRef} className="py-20 bg-white">
      <div className="max-w-6xl mx-auto px-5">
        <div className="text-center mb-16">
          <h2 className="text-3xl md:text-4xl font-bold text-[#0D1117] mb-4">
            Por Qué Elegir ByeBut
          </h2>
          <p className="text-lg text-[#4B5563] max-w-2xl mx-auto">
            Soluciones sofisticadas que funcionan para cada tipo de cliente
          </p>
        </div>

        {/* Bento Grid Layout */}
        <div className={`grid grid-cols-1 md:grid-cols-3 gap-4 transition-all duration-700 ease-out ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
          {benefits.map((benefit, index) => {
            const Icon = benefit.icon;
            return (
              <div 
                key={index}
                className={`group relative bg-white rounded-2xl p-6 shadow-sm hover:shadow-xl transition-all duration-300 ease-out hover:-translate-y-2 active:translate-y-0 border border-[#F3F4F6] ${benefit.size} stagger-item`}
              >
                {/* Hover gradient background */}
                <div className={`absolute inset-0 bg-gradient-to-br ${benefit.gradient} opacity-0 group-hover:opacity-5 transition-opacity duration-300 rounded-2xl`} />
                
                <div className="relative">
                  <div className={`w-12 h-12 ${benefit.iconBg} rounded-xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform duration-300 ease-out`}>
                    <Icon className={`w-6 h-6 ${benefit.iconColor}`} />
                  </div>
                  
                  <h3 className="text-lg font-bold text-[#0D1117] mb-2 group-hover:text-[#1A5F1A] transition-colors duration-300">
                    {benefit.title}
                  </h3>
                  
                  <p className="text-[#4B5563] text-sm leading-relaxed">
                    {benefit.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}