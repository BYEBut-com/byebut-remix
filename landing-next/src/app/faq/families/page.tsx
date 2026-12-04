import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import Link from 'next/link';

export const metadata = {
  title: 'FAQ Familias | ByeBut',
  description:
    'Preguntas frecuentes sobre control parental, bienestar digital y uso de ByeBut para familias',
};

export default function FAQFamiliesPage() {
  return (
    <main className="min-h-screen bg-[#F7F8F7]">
      <Header />

      <div className="max-w-4xl mx-auto px-5 py-20">
        <div className="mb-8">
          <Link href="/" className="text-[#1A5F1A] hover:underline text-sm">
            ← Volver al inicio
          </Link>
        </div>

        <h1 className="text-4xl font-bold text-[#09090b] mb-6">FAQ Familias</h1>

        <p className="text-xl text-[#4B5563] mb-8">
          Preguntas frecuentes sobre ByeBut para familias
        </p>

        <div className="bg-zinc-900 rounded-2xl p-8 border border-[#E2E8F0]">
          <div className="space-y-6">
            <div className="border-b border-[#E2E8F0] pb-6">
              <h3 className="text-lg font-semibold text-[#09090b] mb-2">
                ¿Cómo instalo ByeBut en los dispositivos de mis hijos?
              </h3>
              <p className="text-[#6B7280] text-sm">
                1. Creá tu cuenta en ByeBut
                <br />
                2. Descargá el agente para cada dispositivo
                <br />
                3. Seguí las instrucciones de instalación
                <br />
                4. Vinculá los dispositivos desde tu dashboard
              </p>
            </div>

            <div className="border-b border-[#E2E8F0] pb-6">
              <h3 className="text-lg font-semibold text-[#09090b] mb-2">
                ¿ByeBut funciona sin conexión a internet?
              </h3>
              <p className="text-[#6B7280] text-sm">
                Sí, con el modo Local-First. Las reglas básicas funcionan offline, aunque algunos
                features avanzados requieren conexión.
              </p>
            </div>

            <div className="border-b border-[#E2E8F0] pb-6">
              <h3 className="text-lg font-semibold text-[#09090b] mb-2">
                ¿Puedo ver el contenido de los mensajes de mis hijos?
              </h3>
              <p className="text-[#6B7280] text-sm">
                No. ByeBut no accede al contenido de mensajes, llamadas o chats. Solo gestiona el
                tiempo de uso y establece límites.
              </p>
            </div>

            <div className="pb-6">
              <h3 className="text-lg font-semibold text-[#09090b] mb-2">
                ¿Qué pasa si uno de mis hijos intenta desactivar ByeBut?
              </h3>
              <p className="text-[#6B7280] text-sm">
                ByeBut tiene protecciones contra desactivación no autorizada. Como padre, recibís
                alertas si alguien intenta modificar la configuración.
              </p>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-[#E2E8F0]">
            <p className="text-sm text-[#6B7280] mb-4">¿Tenés otra pregunta?</p>
            <Link
              href="/contact"
              className="inline-block bg-[#1A5F1A] hover:bg-[#238636] text-white px-6 py-3 rounded-lg font-medium transition-colors"
            >
              Contactar Soporte
            </Link>
          </div>
        </div>
      </div>

      <FooterPremium segment="families" />
    </main>
  );
}
