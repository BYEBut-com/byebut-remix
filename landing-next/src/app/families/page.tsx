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
    <main className="public-page bg-[#09090b]">
      <HeaderSegmentedTheme segment="families" />

      {/* Hero Section */}
      <section
        className={`bg-zinc-900 ${GRADIENTS.families.hero} text-white ${SPACING.hero}`}
      >
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center">
            <span
              role="status"
              className="inline-block mb-4 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-xs font-semibold text-amber-100"
            >
              [DEMO] Vista ilustrativa en desarrollo
            </span>
            <h1 className="text-5xl font-bold mb-6">Bienestar digital familiar</h1>
            <p className="text-xl text-green-100 max-w-2xl mx-auto mb-8">
              Herramientas para acompañar los hábitos digitales del hogar, sin vigilancia invasiva.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/contact?plan=family-beta&type=families"
                className="bg-emerald-500 text-zinc-950 px-8 py-4 rounded-lg font-semibold hover:bg-emerald-400 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-300 transition-colors"
              >
                Consultar acceso beta
              </Link>
              <Link
                href="#ecosistema"
                className="border-2 border-white text-white px-8 py-4 rounded-lg font-semibold hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
              >
                Configurar reglas familiares la propuesta
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Problem Section */}
      <section className={`${SPACING.section} bg-zinc-900`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-zinc-100 mb-3">
              Tres pilares para el equilibrio en casa
            </h2>
            <p className="text-lg text-zinc-400 max-w-2xl mx-auto">
              Cada hogar define sus propias reglas de uso, descanso y consumo.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6 text-center">
              <div className="w-10 h-10 mx-auto mb-3 rounded-lg bg-emerald-600 text-white font-bold flex items-center justify-center">
                1
              </div>
              <h3 className="text-lg font-semibold text-zinc-100 mb-1.5">Uso de dispositivos</h3>
              <p className="text-sm text-zinc-400">
                Horarios y pausas acordadas según la rutina de cada familia.
              </p>
            </div>

            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6 text-center">
              <div className="w-10 h-10 mx-auto mb-3 rounded-lg bg-emerald-600 text-white font-bold flex items-center justify-center">
                2
              </div>
              <h3 className="text-lg font-semibold text-zinc-100 mb-1.5">Consumo energético</h3>
              <p className="text-sm text-zinc-400">
                Visibilidad del impacto de las pantallas encendidas en el hogar.
              </p>
            </div>

            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6 text-center">
              <div className="w-10 h-10 mx-auto mb-3 rounded-lg bg-emerald-600 text-white font-bold flex items-center justify-center">
                3
              </div>
              <h3 className="text-lg font-semibold text-zinc-100 mb-1.5">Bienestar digital</h3>
              <p className="text-sm text-zinc-400">
                Acompaña conversaciones sobre hábitos saludables en casa.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Family Scheme Section with Feathered Radial Borders */}
      <FamilySchemeSection />

      {/* Solution Section */}
      <section id="ecosistema" className={`${SPACING.section} bg-zinc-950`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-zinc-100 mb-4">
              Una propuesta de herramientas para el hogar
            </h2>
            <p className="text-xl text-zinc-400 max-w-3xl mx-auto">
              Las siguientes tarjetas describen conceptos en desarrollo. No representan controles
              activos, datos reales ni certificaciones.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-zinc-900 rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">💻</div>
              <h3 className="text-lg font-semibold text-zinc-100 mb-2">Reglas por dispositivo</h3>
              <p className="text-zinc-400 text-sm">
                Escenario ilustrativo; esta página no ejecuta reglas ni apagados.
              </p>
            </div>

            <div className="bg-zinc-900 rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">⚡</div>
              <h3 className="text-lg font-semibold text-zinc-100 mb-2">Seguimiento energético</h3>
              <p className="text-zinc-400 text-sm">
                No hay mediciones ni ahorros reales disponibles en esta demostración.
              </p>
            </div>

            <div className="bg-zinc-900 rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">🌱</div>
              <h3 className="text-lg font-semibold text-zinc-100 mb-2">Estimación de CO₂</h3>
              <p className="text-zinc-400 text-sm">
                No hay registros reales ni certificados activos en esta página.
              </p>
            </div>

            <div className="bg-zinc-900 rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">🧭</div>
              <h3 className="text-lg font-semibold text-zinc-100 mb-2">Hábitos de pantalla</h3>
              <p className="text-zinc-400 text-sm">
                No realiza diagnósticos ni análisis de salud mental.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Estado transparente del producto */}
      <section id="impacto" className={`${SPACING.section} bg-zinc-900`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-zinc-100 mb-4">Estado actual de la propuesta</h2>
            <p className="text-xl text-zinc-400 max-w-3xl mx-auto">
              Límites visibles de esta demostración familiar.
            </p>
          </div>

          <div
            role="status"
            className="bg-zinc-900 from-emerald-900 via-teal-900 to-zinc-900 rounded-2xl p-8 text-white"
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
        className={`${SPACING.section} bg-zinc-900 ${GRADIENTS.families.hero} text-white`}
      >
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl font-bold mb-4">¿Querés conocer el piloto familiar?</h2>
          <p className="text-xl text-white/90 mb-8">
            Podés consultar los planes familiares disponibles en{' '}
            <Link href="/pricing" className="underline font-semibold hover:text-white">
              Precios
            </Link>{' '}
            o solicitar acceso anticipado para tu hogar.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/contact?plan=family-beta&type=families"
              className="bg-emerald-500 text-zinc-950 px-8 py-4 rounded-lg font-semibold hover:bg-emerald-400 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-300 transition-colors"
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
