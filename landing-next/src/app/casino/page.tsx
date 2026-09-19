import Link from 'next/link';
import { HeaderSegmentedTheme } from '@/components/sections/HeaderSegmentedTheme';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { TrustBuilders } from '@/components/sections/TrustBuilders';
import { SocialProofReal } from '@/components/sections/SocialProofReal';
import { GRADIENTS, SPACING } from '@/lib/design-constants';

export const dynamic = 'force-static';

export default function CasinoPage() {
  return (
    <main>
      <HeaderSegmentedTheme segment="casino" />
      
      {/* Hero Section */}
      <section className={`bg-gradient-to-br from-amber-900 via-yellow-900 to-slate-900 text-white ${SPACING.hero}`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center">
            <h1 className="text-5xl font-bold mb-6">
              Casino Eco-Dimming
            </h1>
            <p className="text-xl text-amber-100 max-w-3xl mx-auto mb-8">
              Gestión energética inteligente de displays 4K con ahorro sustancial.
              Reducción de huella de carbono sin comprometer la experiencia del cliente.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/contact?type=casino&plan=casino-custom"
                className="bg-white text-slate-900 px-8 py-4 rounded-lg font-semibold hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
              >
                Solicitar Demo Casino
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
              El Desafío Energético en Casinos
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Los displays 4K en casinos consumen enormes cantidades de energía.
              Eco-dimming inteligente reduce costos y huella de carbono sin afectar la experiencia.
            </p>
          </div>
        </div>
      </section>

      <TrustBuilders />
      <SocialProofReal />
      <FooterPremium segment="casino" />
    </main>
  );
}