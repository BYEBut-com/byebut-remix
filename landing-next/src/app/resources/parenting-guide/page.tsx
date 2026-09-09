import { Header } from "@/components/sections/Header";
import { FooterPremium } from "@/components/sections/FooterPremium";
import Link from "next/link";

export const metadata = {
  title: "Guía de Padres | ByeBut",
  description: "Guía completa de crianza digital y control parental para familias que usan ByeBut",
};

export default function ParentingGuidePage() {
  return (
    <main className="min-h-screen bg-[#F7F8F7]">
      <Header />
      
      <div className="max-w-4xl mx-auto px-5 py-20">
        <div className="mb-8">
          <Link href="/" className="text-[#1A5F1A] hover:underline text-sm">
            ← Volver al inicio
          </Link>
        </div>
        
        <h1 className="text-4xl font-bold text-[#0D1117] mb-6">
          Guía de Padres
        </h1>
        
        <p className="text-xl text-[#4B5563] mb-8">
          Cómo establecer acuerdos digitales saludables con tus hijos usando ByeBut
        </p>

        <div className="bg-white rounded-2xl p-8 border border-[#E2E8F0] mb-8">
          <h2 className="text-2xl font-bold text-[#0D1117] mb-4">
            🚧 Próximamente
          </h2>
          <p className="text-[#6B7280] mb-4">
            Estamos desarrollando esta guía completa con consejos prácticos, ejemplos de configuraciones y estrategias de comunicación para familias.
          </p>
          <div className="bg-[#F3F4F6] rounded-lg p-4">
            <p className="text-sm text-[#4B5563]">
              <strong>Mientras tanto</strong>, puedes explorar nuestro{' '}
              <Link href="/blog" className="text-[#1A5F1A] hover:underline">
                blog de crianza digital
              </Link>{' '}
              donde ya publicamos artículos sobre:
            </p>
            <ul className="list-disc list-inside mt-2 text-sm text-[#4B5563] space-y-1">
              <li>Conversaciones saludables sobre pantallas</li>
              <li>Impacto del tiempo de pantalla en el desarrollo infantil</li>
              <li>Privacidad y seguridad digital familiar</li>
            </ul>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl p-6 border border-[#E2E8F0]">
            <h3 className="text-lg font-semibold text-[#0D1117] mb-3">
              📱 Configuración Básica
            </h3>
            <p className="text-[#6B7280] text-sm">
              Guía paso a paso para configurar tu primer dispositivo
            </p>
          </div>
          
          <div className="bg-white rounded-xl p-6 border border-[#E2E8F0]">
            <h3 className="text-lg font-semibold text-[#0D1117] mb-3">
              🤝 Acuerdos Familiares
            </h3>
            <p className="text-[#6B7280] text-sm">
              Cómo crear el contrato digital con tus hijos
            </p>
          </div>
          
          <div className="bg-white rounded-xl p-6 border border-[#E2E8F0]">
            <h3 className="text-lg font-semibold text-[#0D1117] mb-3">
              🎯 Zonas Libres de Pantallas
            </h3>
            <p className="text-[#6B7280] text-sm">
              Espacios y momentos sin dispositivos para toda la familia
            </p>
          </div>
          
          <div className="bg-white rounded-xl p-6 border border-[#E2E8F0]">
            <h3 className="text-lg font-semibold text-[#0D1117] mb-3">
              🌟 Sistema de Brotes
            </h3>
            <p className="text-[#6B7280] text-sm">
              Cómo funcionan las recompensas para los menores
            </p>
          </div>
        </div>
      </div>
      
      <FooterPremium segment="families" />
    </main>
  );
}