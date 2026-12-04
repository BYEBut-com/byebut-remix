import Link from 'next/link';
import type { Metadata } from 'next';
import { HeaderSegmentedTheme } from '@/components/sections/HeaderSegmentedTheme';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { TrustBuilders } from '@/components/sections/TrustBuilders';
import { SocialProofReal } from '@/components/sections/SocialProofReal';
import { VerticalPricingSection } from '@/components/sections/VerticalPricingSection';
import { GRADIENTS, SPACING } from '@/lib/design-constants';

export const metadata: Metadata = {
  title: 'ByeBut Escuelas | Control de Dispositivos + Bienestar Estudiantil + ESG',
  description:
    'Gestiona dispositivos de aulas, reduce consumo energético y mide bienestar estudiantil. Soluciones educativas con impacto ESG certificado.',
  keywords: [
    'escuelas',
    'control de dispositivos',
    'bienestar estudiantil',
    'ahorro energético',
    'ESG educativo',
  ],
  openGraph: {
    title: 'ByeBut Escuelas | Control de Dispositivos + Bienestar Estudiantil',
    description:
      'Gestiona dispositivos de aulas con impacto ESG certificado para instituciones educativas.',
    url: 'https://byebut.com/schools',
    type: 'website',
    images: [
      {
        url: 'https://byebut.com/og-schools.jpg',
        width: 1200,
        height: 630,
        alt: 'ByeBut Escuelas',
      },
    ],
  },
};

export const dynamic = 'force-dynamic';

export default function SchoolsPage() {
  // Tenant context will be available via middleware headers
  // For now, use defaults until middleware integration is fully tested
  const productType = 'school_education';
  const tenantId = 'school_default';
  const organizationId = 'org_school_default';
  const brandColor = '#3B82F6';
  return (
    <main className="public-page bg-[#09090b]">
      <HeaderSegmentedTheme segment="schools" />

      {/* Hero Section */}
      <section className={`bg-zinc-900 ${GRADIENTS.schools.hero} text-white ${SPACING.hero}`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center">
            <h1 className="text-5xl font-bold mb-6">
              Control de Dispositivos + Bienestar Estudiantil + Ahorro Energético
            </h1>
            <p className="text-xl text-purple-100 max-w-3xl mx-auto mb-8">
              ByeBut controla las pantallas de las aulas, reduce el consumo energético de la escuela
              y mide el bienestar estudiantil. Impacto medible en bienestar público y académico.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/contact?plan=schools-pilot&type=schools"
                className="bg-emerald-500 text-zinc-950 px-8 py-4 rounded-lg font-semibold hover:bg-emerald-400 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-300 transition-colors"
              >
                Calcular Ahorro Energético
              </Link>
              <Link
                href="/contact?plan=schools-pilot&type=schools"
                className="border-2 border-white text-white px-8 py-4 rounded-lg font-semibold hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
              >
                Ver planes para escuelas
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Problem Section */}
      <section className={`${SPACING.section} bg-zinc-900`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-zinc-100 mb-4">
              Las Escuelas Gastan Miles en Energía de Dispositivos Encendidos
            </h2>
            <p className="text-xl text-zinc-400 max-w-3xl mx-auto">
              Pantallas de aulas y laboratorios permanecen encendidas 24/7 consumiendo energía
              innecesaria. La escuela pierde dinero y no mide su impacto ambiental real.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">
                Pantallas de Aulas Activas 24/7
              </h3>
              <p className="text-gray-700">
                Monitores interactivos, laptops y tablets de laboratorios permanecen encendidos
                cuando no se usan. ByeBut controla automáticamente el apagado de pantallas por aula
                y horario.
              </p>
            </div>

            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">
                Costos Energéticos de Laboratorios
              </h3>
              <p className="text-gray-700">
                Cada laboratorio de 30 computadoras consume $300-500/mes en electricidad cuando se
                dejan encendidas. ByeBut busca reducir ese consumo con control inteligente por
                dispositivo (medición en desarrollo).
              </p>
            </div>

            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">
                Huella de Carbono No Medida
              </h3>
              <p className="text-gray-700">
                Sin medición de CO₂ por dispositivo, la escuela no puede reportar impacto ambiental
                ni cumplir ESG. Estamos desarrollando la medición certificada de huella de carbono
                digital (roadmap Q4 2026).
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Solution Section */}
      <section id="como-funciona" className={`${SPACING.section} bg-zinc-950`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-zinc-100 mb-4">
              ByeBut: Control de Dispositivos + Bienestar Estudiantil + Sostenibilidad
            </h2>
            <p className="text-xl text-zinc-400 max-w-3xl mx-auto">
              Controlamos las pantallas de cada aula, medimos el bienestar estudiantil y estamos
              desarrollando la certificación de huella de carbono de la institución educativa.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-zinc-900 rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">�️</div>
              <h3 className="text-lg font-semibold text-zinc-100 mb-2">
                Control de Pantallas por Aula
              </h3>
              <p className="text-zinc-400 text-sm">
                Apagado automático de monitores y dispositivos por horario de clase
              </p>
            </div>

            <div className="bg-zinc-900 rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">⚡</div>
              <h3 className="text-lg font-semibold text-zinc-100 mb-2">
                Ahorro Energético Medible
              </h3>
              <p className="text-zinc-400 text-sm">
                Reducción del consumo eléctrico de laboratorios y aulas (estimación en desarrollo)
              </p>
            </div>

            <div className="bg-zinc-900 rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">🌱</div>
              <h3 className="text-lg font-semibold text-zinc-100 mb-2">
                Huella de Carbono de la Escuela
              </h3>
              <p className="text-zinc-400 text-sm">
                Medición de CO₂ por dispositivo con certificación ESG (en desarrollo)
              </p>
            </div>

            <div className="bg-zinc-900 rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">📊</div>
              <h3 className="text-lg font-semibold text-zinc-100 mb-2">
                Bienestar Estudiantil Medible
              </h3>
              <p className="text-zinc-400 text-sm">
                Análisis de patrones de comportamiento e impacto en salud mental
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Trust Section - Beneficios reales para escuelas */}
      <section id="docentes" className={`${SPACING.section} bg-zinc-900`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-zinc-100 mb-4">
              Por Qué Escuelas Eligen ByeBut
            </h2>
            <p className="text-xl text-zinc-400 max-w-3xl mx-auto">
              Soluciones diseñadas específicamente para entornos educativos
            </p>
          </div>

          <div className={`bg-zinc-900 ${GRADIENTS.schools.hero} rounded-2xl p-8 text-white`}>
            <div className="grid md:grid-cols-4 gap-6 text-center">
              <div>
                <div className="text-4xl font-bold mb-2">Tus</div>
                <div className="text-purple-100">Datos, Tu Escuela</div>
              </div>
              <div>
                <div className="text-4xl font-bold mb-2">CO₂</div>
                <div className="text-purple-100">Medición en Desarrollo</div>
              </div>
              <div>
                <div className="text-4xl font-bold mb-2">Seguro</div>
                <div className="text-purple-100">Para Estudiantes</div>
              </div>
              <div>
                <div className="text-4xl font-bold mb-2">Trans</div>
                <div className="text-purple-100">parente y Auditable</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Planes Section (SSOT @byebut/pricing) */}
      <VerticalPricingSection segment="schools" />

      {/* Trust + Social Proof Section */}
      <TrustBuilders segment="schools" />
      <SocialProofReal segment="schools" />

      {/* CTA Section */}
      <section
        className={`${SPACING.section} bg-zinc-900 ${GRADIENTS.schools.hero} text-white`}
      >
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl font-bold mb-4">
            ¿Listo para Transformar el Entorno de Aprendizaje Digital de tu Escuela?
          </h2>
          <p className="text-xl text-white/90 mb-8">
            Inicia tu piloto escolar de 60 días y descubrí cómo ByeBut puede ayudar a los docentes a
            enfocarse en enseñar mientras asegura un aprendizaje digital productivo
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link href="/contact?plan=schools-pilot&type=schools">Iniciar Piloto Escolar</Link>
            <Link
              href="/contact?plan=schools-pilot&type=schools"
              className="border-2 border-white text-white px-8 py-4 rounded-lg font-semibold hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
            >
              Ver planes para escuelas
            </Link>
          </div>
        </div>
      </section>

      <FooterPremium segment="schools" />
    </main>
  );
}
