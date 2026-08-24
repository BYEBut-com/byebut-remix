import Link from 'next/link';
import { ArrowRight, Sparkles, Shield, CheckCircle, Award } from 'lucide-react';

const ctaButtons = [
  {
    href: '/families',
    label: 'Para Familias',
    variant: 'primary',
    description: 'Control parental sofisticado',
    trust: ['COPPA Certified', 'GDPR Compliant', 'SOC 2 Type II']
  },
  {
    href: '/schools',
    label: 'Para Escuelas',
    variant: 'secondary',
    description: 'Aulas premium y cumplimiento',
    trust: ['FERPA Compliant', 'Ley de Protección de Datos', 'Certificación Educativa']
  },
  {
    href: '/enterprise',
    label: 'Para Empresas',
    variant: 'secondary',
    description: 'Productividad de alto nivel',
    trust: ['SOC 2 Type II', 'ISO 27001', 'SLA Garantizado']
  },
];

export function CTAPremium() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-[#0D1117] via-[#161B22] to-[#1A5F1A] py-20 sm:py-24">
      {/* Animated background elements */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute top-20 left-10 w-64 h-64 bg-[#238636]/10 rounded-full blur-3xl animate-pulse" />
        <div className="absolute bottom-20 right-10 w-64 h-64 bg-[#C9A227]/10 rounded-full blur-3xl animate-pulse delay-1000" />
      </div>
      
      <div className="relative max-w-4xl mx-auto px-5 text-center">
        {/* Badge */}
        <div className="inline-flex items-center gap-2 bg-white/5 backdrop-blur-sm border border-white/10 rounded-full px-4 py-2 mb-8">
          <Sparkles className="w-4 h-4 text-[#C9A227]" />
          <span className="text-white/90 text-sm font-medium">
            Empieza hoy mismo
          </span>
        </div>
        
        <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-6 leading-tight">
          Comienza Tu Experiencia Premium
        </h2>
        <p className="text-xl text-white/80 max-w-2xl mx-auto mb-12">
          Elige la solución que mejor se adapte a tus necesidades y empieza a ver resultados desde el primer día
        </p>
        
        <div className="grid sm:grid-cols-3 gap-4 max-w-3xl mx-auto">
          {ctaButtons.map((button) => (
            <Link
              key={button.href}
              href={button.href}
              className="group relative"
            >
              <div className={`h-full p-6 rounded-2xl transition-all duration-150 ease-out ${
                button.variant === 'primary'
                  ? 'bg-[#1A5F1A] text-white shadow-2xl hover:bg-[#238636] hover:scale-105 hover:shadow-3xl'
                  : 'bg-white/10 backdrop-blur-sm text-white border border-white/20 hover:bg-white/20 hover:scale-105'
              }`}>
                <h3 className="text-lg font-bold mb-2 group-hover:scale-105 transition-transform">
                  {button.label}
                </h3>
                <p className="text-sm opacity-80 mb-4">
                  {button.description}
                </p>
                
                {/* Trust signals específicos por segmento */}
                <div className="flex flex-wrap gap-2 mb-4 justify-center">
                  {button.trust.map((trust, idx) => (
                    <div key={idx} className="flex items-center gap-1 text-xs text-white/70 bg-white/5 px-2 py-1 rounded-full">
                      <Shield className="w-3 h-3" />
                      {trust}
                    </div>
                  ))}
                </div>
                
                <div className="flex items-center justify-center gap-2 font-semibold">
                  <span>Comenzar</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            </Link>
          ))}
        </div>
        
        {/* Trust indicators globales */}
        <div className="mt-12 mb-8">
          <div className="flex flex-wrap justify-center gap-6 text-white/70 text-sm mb-6">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 bg-[#10B981] rounded-full" />
              <span>30 días gratis</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 bg-[#10B981] rounded-full" />
              <span>Sin tarjeta</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 bg-[#10B981] rounded-full" />
              <span>Cancela cuando quieras</span>
            </div>
          </div>
          
          {/* Trust signals adicionales */}
          <div className="flex flex-wrap justify-center gap-4 text-xs text-white/60">
            <div className="flex items-center gap-1">
              <CheckCircle className="w-3 h-3 text-[#10B981]" />
              <span>Seguridad garantizada</span>
            </div>
            <div className="flex items-center gap-1">
              <Award className="w-3 h-3 text-[#C9A227]" />
              <span>Certificaciones internacionales</span>
            </div>
            <div className="flex items-center gap-1">
              <Shield className="w-3 h-3 text-[#10B981]" />
              <span>Soporte dedicado</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}