import Link from 'next/link';
import { HeaderSegmentedTheme } from '@/components/sections/HeaderSegmentedTheme';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { TrustBuilders } from '@/components/sections/TrustBuilders';
import { SocialProofReal } from '@/components/sections/SocialProofReal';
import { GRADIENTS, SPACING } from '@/lib/design-constants';

export const dynamic = 'force-static';

export default function RetailPage() {
  return (
    <main>
      <HeaderSegmentedTheme segment="retail" />
      
      {/* Hero Section */}
      <section className={`bg-gradient-to-br from-green-900 via-emerald-900 to-slate-900 text-white ${SPACING.hero}`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center">
            <h1 className="text-5xl font-bold mb-6">
              Bienestar Digital Retail
            </h1>
            <p className="text-xl text-green-100 max-w-3xl mx-auto mb-8">
              Eficiencia operativa y bienestar comercial para el retail moderno.
              Reducción de turnover y optimización de productividad con bienestar digital.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/contact?type=retail&plan=retail-custom"
                className="bg-white text-slate-900 px-8 py-4 rounded-lg font-semibold hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
              >
                Solicitar Demo Retail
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
              El Desafío de Productividad en Retail
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              El retail enfrenta altos índices de turnover y fatiga digital.
              Bienestar digital mejora retención y productividad del equipo.
            </p>
          </div>
        </div>
      </section>

      <TrustBuilders />
      <SocialProofReal />
      <FooterPremium segment="retail" />
    </main>
  );
}