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
        </div>
      </section>

      <TrustBuilders />
      <SocialProofReal />
      <FooterPremium segment="healthcare" />
    </main>
  );
}