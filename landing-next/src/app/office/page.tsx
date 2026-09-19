import Link from 'next/link';
import { HeaderSegmentedTheme } from '@/components/sections/HeaderSegmentedTheme';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { TrustBuilders } from '@/components/sections/TrustBuilders';
import { SocialProofReal } from '@/components/sections/SocialProofReal';
import { GRADIENTS, SPACING } from '@/lib/design-constants';

export const dynamic = 'force-static';

export default function OfficePage() {
  return (
    <main>
      <HeaderSegmentedTheme segment="office" />
      
      {/* Hero Section */}
      <section className={`bg-gradient-to-br from-indigo-900 via-blue-900 to-slate-900 text-white ${SPACING.hero}`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center">
            <h1 className="text-5xl font-bold mb-6">
              Productividad Office
            </h1>
            <p className="text-xl text-indigo-100 max-w-3xl mx-auto mb-8">
              Prevención de burnout y productividad para equipos office.
              Detección de sobrecarga digital y recomendaciones de bienestar proactivas.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/contact?type=office&plan=office-custom"
                className="bg-white text-slate-900 px-8 py-4 rounded-lg font-semibold hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
              >
                Solicitar Demo Office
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
              El Desafío de Productividad Office
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Los equipos office enfrentan sobrecarga digital constante.
              Prevención de burnout mejora productividad y retención del talento.
            </p>
          </div>
        </div>
      </section>

      <TrustBuilders />
      <SocialProofReal />
      <FooterPremium segment="office" />
    </main>
  );
}