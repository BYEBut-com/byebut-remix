import Link from 'next/link';
import { HeaderSegmentedTheme } from '@/components/sections/HeaderSegmentedTheme';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { TrustBuilders } from '@/components/sections/TrustBuilders';
import { SocialProofReal } from '@/components/sections/SocialProofReal';
import { GRADIENTS, SPACING } from '@/lib/design-constants';

export const dynamic = 'force-static';

export default function GovernmentPage() {
  return (
    <main>
      <HeaderSegmentedTheme segment="government" />
      
      {/* Hero Section */}
      <section className={`bg-gradient-to-br ${GRADIENTS.enterprise.hero} text-white ${SPACING.hero}`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center">
            <h1 className="text-5xl font-bold mb-6">
              Bienestar Digital Gobierno
            </h1>
            <p className="text-xl text-blue-100 max-w-3xl mx-auto mb-8">
              Complimiento digital y bienestar público para gobiernos modernos.
              Plataforma flexible: gestión desde la nube o instalación en servidores gubernamentales según necesidades de seguridad.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/contact?type=government&plan=government-custom"
                className="bg-white text-slate-900 px-8 py-4 rounded-lg font-semibold hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
              >
                Solicitar Demo Gobierno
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
              El Desafío Digital Gubernamental
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Los gobiernos enfrentan crecientes desafíos de bienestar digital, compliance y seguridad
              en un mundo cada vez más conectado.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">
                Soberanía de Datos
              </h3>
              <p className="text-gray-700">
                Los gobiernos requieren que los datos ciudadanos permanezcan en territorio nacional.
                Las soluciones cloud tradicionales no cumplen estos requisitos.
              </p>
            </div>

            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">
                Compliance Normativo
              </h3>
              <p className="text-gray-700">
                Regulaciones estrictas requieren trazabilidad completa de operaciones
                y garantías de seguridad verificables.
              </p>
            </div>

            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">
                Bienestar Público
              </h3>
              <p className="text-gray-700">
                Sin monitoreo de bienestar digital, los gobiernos no pueden medir
                ni mejorar la salud digital de sus funcionarios y ciudadanos.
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
              ByeBut: Bienestar Digital para Gobierno
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Arquitectura on-prem con garantías de soberanía de datos y compliance normativo.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">🏛️</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                On-Prem Native
              </h3>
              <p className="text-gray-600 text-sm">
                Instalación en infraestructura gubernamental propia
              </p>
            </div>

            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">🔒</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Soberanía de Datos
              </h3>
              <p className="text-gray-600 text-sm">
                Zero egress. Datos nunca salen de territorio nacional
              </p>
            </div>

            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">📋</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Audit Trail
              </h3>
              <p className="text-gray-600 text-sm">
                Registro inmutable de todas las operaciones para compliance
              </p>
            </div>

            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">⚡</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Criptografía Rust
              </h3>
              <p className="text-gray-600 text-sm">
                Ed25519 + SHA-256. Validación matemática de integridad
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Trust Section - Beneficios reales para gobierno */}
      <section className={`${SPACING.section} bg-white`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              Por Qué Gobiernos Eligen ByeBut
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Soluciones de nivel gubernamental con garantías reales
            </p>
          </div>

          <div className={`bg-gradient-to-br ${GRADIENTS.enterprise.hero} rounded-2xl p-8 text-white`}>
            <div className="grid md:grid-cols-4 gap-6 text-center">
              <div>
                <div className="text-4xl font-bold mb-2">Datos</div>
                <div className="text-blue-100">En Tu País</div>
              </div>
              <div>
                <div className="text-4xl font-bold mb-2">Tus</div>
                <div className="text-blue-100">Servidores, Tu Control</div>
              </div>
              <div>
                <div className="text-4xl font-bold mb-2">Traz</div>
                <div className="text-blue-100">abilidad Completa</div>
              </div>
              <div>
                <div className="text-4xl font-bold mb-2">Comp</div>
                <div className="text-blue-100">liance Garantizado</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <TrustBuilders segment="government" />
      <SocialProofReal segment="government" />
      <FooterPremium segment="government" />
    </main>
  );
}