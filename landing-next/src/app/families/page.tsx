import Link from 'next/link';
import type { Metadata } from 'next';
import { HeaderSegmentedTheme } from '@/components/sections/HeaderSegmentedTheme';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { TrustBuilders } from '@/components/sections/TrustBuilders';
import { SocialProofReal } from '@/components/sections/SocialProofReal';
import { FamilySchemeSection } from '@/components/sections/FamilySchemeSection';
import { GRADIENTS, SPACING } from '@/lib/design-constants';

export const metadata: Metadata = {
  title: 'ByeBut Familias | Vista de demostración',
  description:
    'Propuesta de bienestar digital familiar en desarrollo. Esta demostración no presenta mediciones reales ni resultados certificados.',
  keywords: ['bienestar digital familiar', 'gestión de dispositivos', 'demostración ByeBut'],
  openGraph: {
    title: 'ByeBut Familias | Vista de demostración',
    description:
      'Propuesta de bienestar digital familiar en desarrollo; sin métricas reales ni resultados certificados.',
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
    <main className="public-page">
      <HeaderSegmentedTheme segment="families" />

      {/* Hero Section */}
      <section
        className={`bg-gradient-to-br ${GRADIENTS.families.hero} text-white ${SPACING.hero}`}
      >
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center">
            <h1 className="text-5xl font-bold mb-6">Bienestar digital familiar, en desarrollo</h1>
            <p className="text-xl text-green-100 max-w-3xl mx-auto mb-8">
              ByeBut explora herramientas para acompañar los hábitos digitales del hogar. Esta
              página presenta una propuesta: no está conectada a dispositivos ni registra datos
              familiares reales.
            </p>
            <p role="status" className="mb-8 text-sm font-semibold text-amber-100">
              [DEMO] Interfaz ilustrativa; no ofrece mediciones, ahorro ni certificaciones reales.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/contact?plan=family-beta&type=families"
                className="bg-white text-slate-900 px-8 py-4 rounded-lg font-semibold hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
              >
                Consultar acceso beta
              </Link>
              <Link
                href="#ecosistema"
                className="border-2 border-white text-white px-8 py-4 rounded-lg font-semibold hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
              >
                Explorar la propuesta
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
              Hábitos de pantalla y consumo: cada hogar es diferente
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              El uso de dispositivos y el consumo dependen de cada hogar. Esta demostración no lee
              dispositivos, mide energía ni evalúa la salud de las personas.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">Uso de dispositivos</h3>
              <p className="text-gray-700">
                Cada hogar tiene rutinas distintas. Este prototipo no registra actividad ni confirma
                si un equipo está encendido.
              </p>
            </div>

            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">Consumo energético</h3>
              <p className="text-gray-700">
                El consumo y el costo dependen del equipo, del uso y de la tarifa local. Esta página
                no mide energía ni calcula ahorros reales.
              </p>
            </div>

            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">Bienestar digital</h3>
              <p className="text-gray-700">
                La propuesta busca acompañar conversaciones sobre hábitos; no detecta fatiga ni
                reemplaza una evaluación profesional.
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
              Una propuesta de herramientas para el hogar
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Las siguientes tarjetas describen conceptos en desarrollo. No representan controles
              activos, datos reales ni certificaciones.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">💻</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Reglas por dispositivo</h3>
              <p className="text-gray-600 text-sm">
                Escenario ilustrativo; esta página no ejecuta reglas ni apagados.
              </p>
            </div>

            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">⚡</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Seguimiento energético</h3>
              <p className="text-gray-600 text-sm">
                No hay mediciones ni ahorros reales disponibles en esta demostración.
              </p>
            </div>

            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">🌱</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Estimación de CO₂</h3>
              <p className="text-gray-600 text-sm">
                No hay registros reales ni certificados activos en esta página.
              </p>
            </div>

            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">🧭</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Hábitos de pantalla</h3>
              <p className="text-gray-600 text-sm">
                No realiza diagnósticos ni análisis de salud mental.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Estado transparente del producto */}
      <section id="impacto" className={`${SPACING.section} bg-white`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">Estado actual de la propuesta</h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Límites visibles de esta demostración familiar.
            </p>
          </div>

          <div
            role="status"
            className="bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 rounded-2xl p-8 text-white"
          >
            <div className="grid md:grid-cols-4 gap-6 text-center">
              <div>
                <div className="text-2xl font-bold mb-2">[DEMO]</div>
                <div className="text-green-100">Panel ilustrativo</div>
              </div>
              <div>
                <div className="text-2xl font-bold mb-2">Pendiente</div>
                <div className="text-green-100">Conexión a dispositivos</div>
              </div>
              <div>
                <div className="text-2xl font-bold mb-2">No disponible</div>
                <div className="text-green-100">Métricas verificadas</div>
              </div>
              <div>
                <div className="text-2xl font-bold mb-2">Pendiente</div>
                <div className="text-green-100">Precios y checkout en Uruguay</div>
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
          <h2 className="text-3xl font-bold mb-4">¿Quieres conocer el piloto familiar?</h2>
          <p className="text-xl text-white/90 mb-8">
            El acceso de prueba, los precios y la contratación local se comunicarán cuando el flujo
            para Uruguay esté validado.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/contact?plan=family-beta&type=families"
              className="bg-white text-slate-900 px-8 py-4 rounded-lg font-semibold hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
            >
              Consultar acceso beta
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
