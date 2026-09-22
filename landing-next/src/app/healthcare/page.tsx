import Link from 'next/link';
import { HeaderSegmentedTheme } from '@/components/sections/HeaderSegmentedTheme';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { TrustBuilders } from '@/components/sections/TrustBuilders';
import { SocialProofReal } from '@/components/sections/SocialProofReal';
import { GRADIENTS, SPACING } from '@/lib/design-constants';

export const dynamic = 'force-static';

export default function HealthcarePage() {
  return (
    <main>
      <HeaderSegmentedTheme segment="healthcare" />
      
      {/* Hero Section */}
      <section className={`bg-gradient-to-br from-pink-900 via-rose-900 to-slate-900 text-white ${SPACING.hero}`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center">
            <h1 className="text-5xl font-bold mb-6">
              Bienestar Digital Healthcare
            </h1>
            <p className="text-xl text-pink-100 max-w-3xl mx-auto mb-8">
              Burnout detection y bienestar médico para profesionales de salud.
              Prevención de fatiga digital con protección de datos HIPAA-compliant.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/contact?type=healthcare&plan=healthcare-custom"
                className="bg-white text-slate-900 px-8 py-4 rounded-lg font-semibold hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
              >
                Solicitar Demo Healthcare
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
              El Desafío de Bienestar en Healthcare
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Los profesionales de salud enfrentan niveles críticos de burnout digital,
              afectando tanto al personal como a la atención al paciente.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">
                Burnout Digital
              </h3>
              <p className="text-gray-700">
                Los profesionales de salud pasan 8-10 horas diarias frente a pantallas,
                generando fatiga digital que afecta la toma de decisiones clínicas.
              </p>
            </div>

            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">
                Datos Sensibles
              </h3>
              <p className="text-gray-700">
                Los sistemas de salud manejan datos de pacientes altamente sensibles.
                La seguridad de datos es crítica para cumplimiento HIPAA.
              </p>
            </div>

            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">
                Bienestar del Personal
              </h3>
              <p className="text-gray-700">
                Sin monitoreo de bienestar digital, las instituciones no pueden detectar
                ni prevenir el burnout en su personal médico.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Solution Section */}
      <section className={`${SPACING.section} bg-gray-50`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              ByeBut: Bienestar Digital para Healthcare
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Detección de burnout digital con protección HIPAA-ready y procesamiento local.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">🧠</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Detección de Burnout
              </h3>
              <p className="text-gray-600 text-sm">
                Análisis NLP sub-milisegundo para detectar fatiga digital temprana
              </p>
            </div>

            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">🔒</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                HIPAA-Ready
              </h3>
              <p className="text-gray-600 text-sm">
                Procesamiento local de datos sensibles. Zero egress a la nube
              </p>
            </div>

            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">⚡</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Motor &lt;1ms
              </h3>
              <p className="text-gray-600 text-sm">
                Clasificación determinística en tiempo real para alertas inmediatas
              </p>
            </div>

            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">📊</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Reportes de Bienestar
              </h3>
              <p className="text-gray-600 text-sm">
                Métricas de bienestar del personal para toma de decisiones
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Trust Section - Beneficios reales para healthcare */}
      <section className={`${SPACING.section} bg-white`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              Por Qué Healthcare Elige ByeBut
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Soluciones diseñadas específicamente para entornos de salud
            </p>
          </div>

          <div className={`bg-gradient-to-br from-pink-900 via-rose-900 to-slate-900 rounded-2xl p-8 text-white`}>
            <div className="grid md:grid-cols-4 gap-6 text-center">
              <div>
                <div className="text-4xl font-bold mb-2">Datos</div>
                <div className="text-pink-100">Seguros</div>
              </div>
              <div>
                <div className="text-4xl font-bold mb-2">Bienestar</div>
                <div className="text-pink-100">Del Personal</div>
              </div>
              <div>
                <div className="text-4xl font-bold mb-2">Tus</div>
                <div className="text-pink-100">Servidores, Tus Datos</div>
              </div>
              <div>
                <div className="text-4xl font-bold mb-2">Comp</div>
                <div className="text-pink-100">liance Ready</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <TrustBuilders segment="healthcare" />
      <SocialProofReal segment="healthcare" />
      <FooterPremium segment="healthcare" />
    </main>
  );
}