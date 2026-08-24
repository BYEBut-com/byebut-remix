import Link from 'next/link';
import { ArrowRight, Sparkles, Home, GraduationCap, Building2, Check } from 'lucide-react';

export function HeroPremium() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-[#0D1117] via-[#161B22] to-[#1A5F1A] py-20 sm:py-28">
      {/* Animated background elements */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-[#238636]/20 rounded-full blur-3xl animate-pulse" />
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-[#C9A227]/10 rounded-full blur-3xl animate-pulse delay-1000" />
      </div>
      
      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          {/* Badge */}
          <div className="inline-flex items-center gap-2 bg-white/5 backdrop-blur-sm border border-white/10 rounded-full px-4 py-2 mb-8">
            <Sparkles className="w-4 h-4 text-[#C9A227]" />
            <span className="text-white/90 text-sm font-medium">
              Soluciones digitales premium
            </span>
          </div>
          
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold text-white mb-6 leading-tight tracking-tight antialiased">
            Bienestar Digital Que Transforma Vidas
          </h1>
          <p className="text-xl text-white/80 max-w-3xl mx-auto mb-8 leading-relaxed">
            Familias dejan de pelear por pantallas. Escuelas recuperan su foco. Empresas multiplican su productividad.
          </p>

          {/* Trust indicators */}
          <div className="mb-10 max-w-4xl mx-auto">
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 text-sm text-white/70">
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-[#10B981] rounded-full" />
                Certificado COPPA/GDPR
              </span>
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-[#10B981] rounded-full" />
                Encriptación bancaria
              </span>
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-[#10B981] rounded-full" />
                Soporte 24/7
              </span>
            </div>
          </div>

          {/* Interactive Demo Placeholder */}
          <div className="mb-10 max-w-4xl mx-auto">
            <div className="relative bg-[#0D1117] rounded-2xl p-8 border border-[#1A5F1A]/30 shadow-2xl">
              <div className="absolute inset-0 bg-gradient-to-br from-[#1A5F1A]/10 to-[#238636]/10 rounded-2xl" />
              
              <div className="relative">
                <div className="flex items-center gap-2 mb-4">
                  <div className="w-3 h-3 bg-red-500 rounded-full" />
                  <div className="w-3 h-3 bg-yellow-500 rounded-full" />
                  <div className="w-3 h-3 bg-green-500 rounded-full" />
                  <div className="flex-1 bg-[#161B22] rounded-full h-8 ml-4 flex items-center px-4">
                    <span className="text-xs text-[#6B7280]">byebut.com/dashboard</span>
                  </div>
                </div>
                
                <div className="bg-[#161B22] rounded-xl p-6 min-h-[200px] flex items-center justify-center">
                  <div className="text-center">
                    <div className="inline-flex items-center gap-2 bg-[#1A5F1A]/20 text-[#10B981] px-4 py-2 rounded-full mb-4">
                      <Sparkles className="w-4 h-4" />
                      <span className="text-sm font-semibold">Demo Interactiva</span>
                    </div>
                    <p className="text-white/60 text-sm mb-4">
                      Haz clic para explorar el dashboard en tiempo real
                    </p>
                    <button className="bg-[#1A5F1A] text-white px-6 py-3 rounded-xl font-semibold hover:bg-[#238636] transition-colors">
                      Probar Demo
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
          
          {/* Segment highlights */}
          <div className="grid md:grid-cols-3 gap-6 mb-10 max-w-4xl mx-auto">
            <div className="bg-white/5 backdrop-blur-sm border border-white/10 rounded-xl p-6">
              <Home className="w-8 h-8 text-[#238636] mx-auto mb-3" />
              <h3 className="text-white font-semibold mb-2">Para Familias</h3>
              <p className="text-white/60 text-sm">Control parental de alto nivel</p>
            </div>
            <div className="bg-white/5 backdrop-blur-sm border border-white/10 rounded-xl p-6">
              <GraduationCap className="w-8 h-8 text-[#C9A227] mx-auto mb-3" />
              <h3 className="text-white font-semibold mb-2">Para Escuelas</h3>
              <p className="text-white/60 text-sm">Entornos de aprendizaje premium</p>
            </div>
            <div className="bg-white/5 backdrop-blur-sm border border-white/10 rounded-xl p-6">
              <Building2 className="w-8 h-8 text-[#10B981] mx-auto mb-3" />
              <h3 className="text-white font-semibold mb-2">Para Empresas</h3>
              <p className="text-white/60 text-sm">Productividad empresarial garantizada</p>
            </div>
          </div>
          
          <div className="flex flex-col sm:flex-row gap-4 justify-center mb-8">
            <Link
              href="/families"
              className="group bg-[#1A5F1A] text-white px-8 py-4 rounded-xl font-semibold hover:bg-[#238636] transition-all duration-150 ease-out hover:-translate-y-0.5 active:translate-y-0 shadow-2xl flex items-center justify-center gap-2"
            >
              Para Familias
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform duration-150 ease-out" />
            </Link>
            <Link
              href="/schools"
              className="bg-white/10 backdrop-blur-sm text-white border border-white/20 px-8 py-4 rounded-xl font-semibold hover:bg-white/20 transition-all duration-150 ease-out hover:-translate-y-0.5 active:translate-y-0"
            >
              Para Escuelas
            </Link>
            <Link
              href="/enterprise"
              className="bg-white/10 backdrop-blur-sm text-white border border-white/20 px-8 py-4 rounded-xl font-semibold hover:bg-white/20 transition-all duration-150 ease-out hover:-translate-y-0.5 active:translate-y-0"
            >
              Para Empresas
            </Link>
          </div>
          
          <div className="flex flex-wrap justify-center gap-4 text-sm text-white/70">
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-[#10B981] rounded-full" />
              30 días gratis
            </span>
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-[#10B981] rounded-full" />
              Sin tarjeta
            </span>
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-[#10B981] rounded-full" />
              Cancela cuando quieras
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
