import Link from 'next/link';
import type { Metadata } from 'next';
import { HeaderSegmentedTheme } from '@/components/sections/HeaderSegmentedTheme';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { TrustBuilders } from '@/components/sections/TrustBuilders';
import { SocialProofReal } from '@/components/sections/SocialProofReal';
import { FamilySchemeSection } from '@/components/sections/FamilySchemeSection';
import { GRADIENTS, SPACING } from '@/lib/design-constants';

export const metadata: Metadata = {
  title: 'ByeBut Familias | Control Parental + Bienestar Digital + ESG',
  description:
    'Control de dispositivos automático, monitoreo de bienestar digital familiar y medición de huella de carbono del hogar. Protege a tus hijos y el planeta.',
  keywords: [
    'control parental',
    'bienestar digital',
    'salud mental',
    'tiempo de pantalla',
    'ESG familiar',
  ],
  openGraph: {
    title: 'ByeBut Familias | Control Parental + Bienestar Digital',
    description:
      'Cuida el bienestar digital de tu familia con control automático y impacto ambiental medible.',
    url: 'https://byebut.com/families',
    type: 'website',
    images: [
      {
        url: 'https://byebut.com/og-families.jpg',
        width: 1200,
        height: 630,
        alt: 'ByeBut Familias',
      },
    ],
  },
};

export const dynamic = 'force-dynamic';

export default function FamiliesPage() {
  // Tenant context will be available via middleware headers
  // For now, use defaults until middleware integration is fully tested
  const productType = 'family_digital';
  const tenantId = 'family_default';
  const organizationId = 'org_family_default';
  const brandColor = '#10B981';
  return (
    <main>
      <HeaderSegmentedTheme segment="families" />

      {/* Hero Section */}
      <section
        className={`bg-gradient-to-br ${GRADIENTS.families.hero} text-white ${SPACING.hero}`}
      >
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center">
            <h1 className="text-5xl font-bold mb-6">
              Control de Dispositivos + Bienestar Familiar + Ahorro Energético
            </h1>
            <p className="text-xl text-green-100 max-w-3xl mx-auto mb-8">
              ByeBut controla las pantallas de tu hogar, reduce el consumo energético y mide el
              bienestar digital de tu familia. Impacto medible en salud mental y armonía familiar.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/signup?plan=trial-7"
                className="bg-white text-slate-900 px-8 py-4 rounded-lg font-semibold hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
              >
                Calcular Ahorro Energético
              </Link>
              <Link
                href="/blog"
                className="border-2 border-white text-white px-8 py-4 rounded-lg font-semibold hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
              >
                Leer Historias de Familias
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Problem Section */}
      <section className={`${SPACING.section} bg-white`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              Las Pantallas de Tu Hogar Consumen Energía Innecesaria y Afectan la Salud
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Televisores, tablets y computadoras permanecen encendidas 24/7 consumiendo energía. Tu
              familia pierde dinero en electricidad y no mide el impacto en salud mental.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">Pantallas Activas 24/7</h3>
              <p className="text-gray-700">
                Smart TVs, tablets y laptops de niños permanecen encendidos cuando no se usan,
                desperdiciando energía continua y afectando el sueño por luz azul.
              </p>
            </div>

            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">
                Costos Energéticos del Hogar
              </h3>
              <p className="text-gray-700">
                Cada smart TV consume 80-150W por hora. 4 dispositivos = $100-150/mes
                desperdiciados. ByeBut reduce el consumo energético en 30-40% con control
                inteligente.
              </p>
            </div>

            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">Salud Mental No Medida</h3>
              <p className="text-gray-700">
                Sin análisis de patrones de comportamiento, no puedes detectar fatiga digital
                temprana ni su impacto en salud mental de los niños y adolescentes.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Family Scheme Section with Feathered Radial Borders */}
      <FamilySchemeSection />

      {/* Solution Section */}
      <section id="ecosistema" className={`${SPACING.section} bg-gray-50`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              ByeBut: Control de Dispositivos + Bienestar Familiar + Sostenibilidad
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Controlamos las pantallas de cada dispositivo, medimos el bienestar digital de la
              familia y certificamos la huella de carbono del hogar con datos precisos.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">�️</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Control de Pantallas por Dispositivo
              </h3>
              <p className="text-gray-600 text-sm">
                Apagado automático de TVs, tablets y laptops por horario y actividad
              </p>
            </div>

            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">⚡</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Ahorro Energético 30-40%</h3>
              <p className="text-gray-600 text-sm">
                Reducción de consumo eléctrico del hogar medible y certificada
              </p>
            </div>

            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">🌱</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Huella de Carbono del Hogar
              </h3>
              <p className="text-gray-600 text-sm">
                Medición de CO₂ por dispositivo en tiempo real con certificación
              </p>
            </div>

            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">�</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Detección de Fatiga Digital
              </h3>
              <p className="text-gray-600 text-sm">
                Análisis de patrones de comportamiento para prevenir salud mental
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Trust Section - Beneficios reales para familias */}
      <section id="impacto" className={`${SPACING.section} bg-white`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              Por Qué Familias Eligen ByeBut
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Soluciones que funcionan en el mundo real para tu hogar
            </p>
          </div>

          <div
            className={`bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 rounded-2xl p-8 text-white`}
          >
            <div className="grid md:grid-cols-4 gap-6 text-center">
              <div>
                <div className="text-4xl font-bold mb-2">100%</div>
                <div className="text-green-100">Privado</div>
              </div>
              <div>
                <div className="text-4xl font-bold mb-2">Fácil</div>
                <div className="text-green-100">De Usar</div>
              </div>
              <div>
                <div className="text-4xl font-bold mb-2">Tus</div>
                <div className="text-green-100">Datos, Tu Hogar</div>
              </div>
              <div>
                <div className="text-4xl font-bold mb-2">CO₂</div>
                <div className="text-green-100">Medición Real</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Trust + Social Proof Section */}
      <TrustBuilders segment="families" />
      <SocialProofReal segment="families" />

      {/* CTA Section */}
      <section
        id="planes"
        className={`${SPACING.section} bg-gradient-to-r ${GRADIENTS.families.hero} text-white`}
      >
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl font-bold mb-4">¿Listo para Crear Armonía Familiar?</h2>
          <p className="text-xl text-white/90 mb-8">
            Inicia tu trial Premium de 7 días y descubre la diferencia que ByeBut puede hacer en los
            hábitos digitales y el ambiente familiar de tu hogar
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/signup?plan=trial-7"
              className="bg-white text-slate-900 px-8 py-4 rounded-lg font-semibold hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
            >
              Probar Premium 7 Días
            </Link>
            <Link
              href="/contact?plan=families-premium&type=families"
              className="border-2 border-white text-white px-8 py-4 rounded-lg font-semibold hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
            >
              Hablar con ventas
            </Link>
          </div>
        </div>
      </section>

      <FooterPremium segment="families" />
    </main>
  );
}
