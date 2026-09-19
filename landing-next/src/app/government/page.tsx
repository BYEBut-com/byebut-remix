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
        </div>
      </section>

      <TrustBuilders />
      <SocialProofReal />
      <FooterPremium segment="government" />
    </main>
  );
}