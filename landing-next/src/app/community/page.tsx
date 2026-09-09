import { Header } from "@/components/sections/Header";
import { FooterPremium } from "@/components/sections/FooterPremium";
import Link from "next/link";

export const metadata = {
  title: "Comunidad de Padres | ByeBut",
  description: "Conectá con otras familias que usan ByeBut para mejorar el bienestar digital",
};

export default function CommunityPage() {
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
          Comunidad de Padres
        </h1>
        
        <p className="text-xl text-[#4B5563] mb-8">
          Compartí experiencias, aprendé de otros y encontrá apoyo en tu journey de bienestar digital
        </p>

        <div className="bg-white rounded-2xl p-8 border border-[#E2E8F0] mb-8">
          <h2 className="text-2xl font-bold text-[#0D1117] mb-4">
            🚧 Comunidad en Desarrollo
          </h2>
          <p className="text-[#6B7280] mb-6">
            Estamos construyendo una comunidad donde las familias puedan:
          </p>
          
          <ul className="space-y-3 text-[#4B5563] mb-6">
            <li className="flex items-start gap-3">
              <span className="text-[#10B981] mt-1">✓</span>
              <span>Compartir estrategias que funcionaron para reducir tiempo de pantalla</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="text-[#10B981] mt-1">✓</span>
              <span>Hacer preguntas y recibir consejos de otros padres</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="text-[#10B981] mt-1">✓</span>
              <span>Celebrar logros y motivarse mutuamente</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="text-[#10B981] mt-1">✓</span>
              <span>Acceder a contenido exclusivo y webinars con expertos</span>
            </li>
          </ul>

          <div className="bg-[#F3F4F6] rounded-lg p-6">
            <h3 className="text-lg font-semibold text-[#0D1117] mb-3">
              Mientras tanto
            </h3>
            <p className="text-[#6B7280] text-sm mb-4">
              Podés:
            </p>
            <div className="space-y-3">
              <Link 
                href="/blog"
                className="block text-[#1A5F1A] hover:underline text-sm"
              >
                → Leer artículos de nuestro blog de crianza digital
              </Link>
              <Link 
                href="/resources"
                className="block text-[#1A5F1A] hover:underline text-sm"
              >
                → Explorar nuestras guías y recursos
              </Link>
              <Link 
                href="/contact"
                className="block text-[#1A5F1A] hover:underline text-sm"
              >
                → Contactarnos con preguntas o sugerencias
              </Link>
            </div>
          </div>
        </div>

        <div className="bg-[#1A5F1A]/10 rounded-xl p-6 border border-[#1A5F1A]/20">
          <h3 className="text-lg font-semibold text-[#0D1117] mb-3">
            📧 Mantenete Informado
          </h3>
          <p className="text-[#4B5563] text-sm">
            Suscribite a nuestro newsletter para recibir actualizaciones sobre nuevas funcionalidades, consejos de expertos y historias de la comunidad.
          </p>
        </div>
      </div>
      
      <FooterPremium segment="families" />
    </main>
  );
}