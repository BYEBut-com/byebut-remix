import { Header } from "@/components/sections/Header";
import { FooterPremium } from "@/components/sections/FooterPremium";
import Link from "next/link";

export const metadata = {
  title: "Reportes de Progreso | ByeBut",
  description: "Cómo interpretar y usar los reportes de bienestar digital de ByeBut para tu familia",
};

export default function ReportsPage() {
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
          Reportes de Progreso
        </h1>
        
        <p className="text-xl text-[#4B5563] mb-8">
          Entiende los datos que ByeBut genera sobre el bienestar digital de tu familia
        </p>

        <div className="bg-white rounded-2xl p-8 border border-[#E2E8F0] mb-8">
          <h2 className="text-2xl font-bold text-[#0D1117] mb-4">
            📊 Métricas Disponibles
          </h2>
          
          <div className="space-y-6">
            <div className="border-l-4 border-[#1A5F1A] pl-4">
              <h3 className="text-lg font-semibold text-[#0D1117] mb-2">
                Tiempo de Pantalla
              </h3>
              <p className="text-[#6B7280] text-sm">
                Horas diarias, semanales y mensuales por dispositivo y miembro de la familia
              </p>
            </div>
            
            <div className="border-l-4 border-[#10B981] pl-4">
              <h3 className="text-lg font-semibold text-[#0D1117] mb-2">
                Huella de Carbono
              </h3>
              <p className="text-[#6B7280] text-sm">
                CO₂ evitado por la reducción del uso de dispositivos, con equivalencias visuales
              </p>
            </div>
            
            <div className="border-l-4 border-[#C9A227] pl-4">
              <h3 className="text-lg font-semibold text-[#0D1117] mb-2">
                Brotes y Recompensas
              </h3>
              <p className="text-[#6B7280] text-sm">
                Progreso en el sistema de gamificación de los menores
              </p>
            </div>
            
            <div className="border-l-4 border-[#238636] pl-4">
              <h3 className="text-lg font-semibold text-[#0D1117] mb-2">
                Patrones de Uso
              </h3>
              <p className="text-[#6B7280] text-sm">
                Análisis de hábitos y tendencias para identificar oportunidades de mejora
              </p>
            </div>
          </div>
        </div>

        <div className="bg-[#1A5F1A]/10 rounded-xl p-6 border border-[#1A5F1A]/20 mb-8">
          <h3 className="text-lg font-semibold text-[#0D1117] mb-3">
            💡 Tip de Uso
          </h3>
          <p className="text-[#4B5563] text-sm">
            Revisa los reportes semanalmente con tu familia para celebrar los logros y ajustar los objetivos juntos.
          </p>
        </div>

        <div className="text-center">
          <Link
            href="/dashboard"
            className="inline-block bg-[#1A5F1A] hover:bg-[#238636] text-white px-6 py-3 rounded-lg font-medium transition-colors"
          >
            Ver mi Dashboard
          </Link>
        </div>
      </div>
      
      <FooterPremium segment="families" />
    </main>
  );
}