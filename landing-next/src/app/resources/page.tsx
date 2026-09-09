import { Header } from "@/components/sections/Header";
import { FooterPremium } from "@/components/sections/FooterPremium";
import Link from "next/link";

export const metadata = {
  title: "Recursos para Familias | ByeBut",
  description: "Guías, reportes y herramientas para maximizar el bienestar digital de tu familia con ByeBut",
};

export default function ResourcesPage() {
  return (
    <main className="min-h-screen bg-[#F7F8F7]">
      <Header />
      
      <div className="max-w-6xl mx-auto px-5 py-20">
        <div className="text-center mb-16">
          <h1 className="text-4xl md:text-5xl font-bold text-[#0D1117] mb-4">
            Recursos para Familias
          </h1>
          <p className="text-xl text-[#4B5563] max-w-2xl mx-auto">
            Guías prácticas, herramientas y conocimientos para mejorar el bienestar digital de tu familia
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
          <Link 
            href="/resources/parenting-guide"
            className="group bg-white rounded-2xl p-6 border border-[#E2E8F0] hover:border-[#1A5F1A]/30 hover:shadow-lg transition-all"
          >
            <div className="w-12 h-12 bg-[#1A5F1A]/10 rounded-full flex items-center justify-center mb-4 group-hover:bg-[#1A5F1A]/20 transition-colors">
              <span className="text-2xl">📱</span>
            </div>
            <h3 className="text-lg font-semibold text-[#0D1117] mb-2 group-hover:text-[#1A5F1A] transition-colors">
              Guía de Padres
            </h3>
            <p className="text-[#6B7280] text-sm">
              Estrategias probadas para establecer acuerdos digitales saludables
            </p>
          </Link>

          <Link 
            href="/resources/reports"
            className="group bg-white rounded-2xl p-6 border border-[#E2E8F0] hover:border-[#10B981]/30 hover:shadow-lg transition-all"
          >
            <div className="w-12 h-12 bg-[#10B981]/10 rounded-full flex items-center justify-center mb-4 group-hover:bg-[#10B981]/20 transition-colors">
              <span className="text-2xl">📊</span>
            </div>
            <h3 className="text-lg font-semibold text-[#0D1117] mb-2 group-hover:text-[#10B981] transition-colors">
              Reportes de Progreso
            </h3>
            <p className="text-[#6B7280] text-sm">
              Cómo interpretar y usar los datos de bienestar digital
            </p>
          </Link>

          <Link 
            href="/community"
            className="group bg-white rounded-2xl p-6 border border-[#E2E8F0] hover:border-[#C9A227]/30 hover:shadow-lg transition-all"
          >
            <div className="w-12 h-12 bg-[#C9A227]/10 rounded-full flex items-center justify-center mb-4 group-hover:bg-[#C9A227]/20 transition-colors">
              <span className="text-2xl">👨‍👩‍👧‍👦</span>
            </div>
            <h3 className="text-lg font-semibold text-[#0D1117] mb-2 group-hover:text-[#C9A227] transition-colors">
              Comunidad de Padres
            </h3>
            <p className="text-[#6B7280] text-sm">
              Conectá con otras familias que usan ByeBut
            </p>
          </Link>

          <Link 
            href="/faq/families"
            className="group bg-white rounded-2xl p-6 border border-[#E2E8F0] hover:border-[#238636]/30 hover:shadow-lg transition-all"
          >
            <div className="w-12 h-12 bg-[#238636]/10 rounded-full flex items-center justify-center mb-4 group-hover:bg-[#238636]/20 transition-colors">
              <span className="text-2xl">❓</span>
            </div>
            <h3 className="text-lg font-semibold text-[#0D1117] mb-2 group-hover:text-[#238636] transition-colors">
              FAQ Familias
            </h3>
            <p className="text-[#6B7280] text-sm">
              Preguntas frecuentes sobre control parental y bienestar digital
            </p>
          </Link>
        </div>

        <div className="bg-white rounded-2xl p-8 border border-[#E2E8F0]">
          <h2 className="text-2xl font-bold text-[#0D1117] mb-6">
            📚 Recursos Adicionales
          </h2>
          
          <div className="grid md:grid-cols-2 gap-6">
            <div>
              <h3 className="text-lg font-semibold text-[#0D1117] mb-3">
                Blog de Crianza Digital
              </h3>
              <p className="text-[#6B7280] text-sm mb-4">
                Artículos de expertos sobre bienestar digital infantil
              </p>
              <Link 
                href="/blog"
                className="text-[#1A5F1A] hover:underline text-sm font-medium"
              >
                Explorar artículos →
              </Link>
            </div>
            
            <div>
              <h3 className="text-lg font-semibold text-[#0D1117] mb-3">
                Seguridad y Privacidad
              </h3>
              <p className="text-[#6B7280] text-sm mb-4">
                Cómo protegemos los datos de tu familia
              </p>
              <Link 
                href="/security"
                className="text-[#1A5F1A] hover:underline text-sm font-medium"
              >
                Ver políticas →
              </Link>
            </div>
          </div>
        </div>
      </div>
      
      <FooterPremium segment="families" />
    </main>
  );
}