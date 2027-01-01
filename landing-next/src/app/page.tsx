/**
 * Landing principal ByeBut - Ecosistema Multi-Producto
 *
 * Server component: solo exporta metadata SEO y delega el render a
 * `LandingPageClient` (client component). El flujo real de secciones
 * vive en `src/app/LandingPageClient.tsx`:
 *
 * 1. UnfoldingHeader (editorial) → navegación cálida alabastro + auth modal
 * 2. AnnouncementSlot            → avisos propios (solo si NEXT_PUBLIC_ANNOUNCEMENTS=on)
 * 3. HeroEditorialV2             → papel #F6F3EC + Fraunces + buscador real + marquee #0F0E0D
 * 4. VitrinaShowcase             → #0F0E0D estilo Envato (filtros + mosaico visual)
 * 5. ThreePathsEditorial         → #F6F3EC estilo Substack (hogar / equipos / builders)
 * 6. ProductSurfacesEditorial    → #EFEBE2 (Web, escritorio y CLI; alcance por módulo)
 * 7. HowItWorksStrip             → #F6F3EC (3 pasos)
 * 8. CapabilitiesLedger          → #0F0E0D (entradas, salidas y límites de cinco módulos)
 * 9. PricingEditorialV2          → #F6F3EC (SSOT @byebut/pricing)
 * 10. FaqEditorialV2             → #EFEBE2 (acordeón nativo)
 * 11. FinalCTAEditorial + FooterPremium → #0F0E0D (FooterPremium intacto)
 *
 * Structured data JSON-LD: Organization + WebSite los emite el layout raíz
 * (`src/components/seo/StructuredData.tsx`, único schema Organization del
 * sitio); la landing agrega Product/FAQ/Breadcrumb propios.
 *
 * NOTA: secciones viejas (HeroPremium, SmartQuiz, ImpactCounter,
 * EsgCalculatorSection) fueron eliminadas por código muerto — no volver
 * a referenciarlas en docs/comentarios.
 */

import type { Metadata } from 'next';
import LandingPageClient from './LandingPageClient';
import { buildPageMetadata } from '@/lib/metadata';

export const metadata: Metadata = buildPageMetadata({
  title: 'ByeBut | Tu tecnología. Tus reglas. Tus datos.',
  description:
    'Herramientas web, agente para Windows y CLI. La disponibilidad, el procesamiento y el almacenamiento dependen de cada módulo y configuración.',
});

// Server component wrapper
export default function LandingPage() {
  return <LandingPageClient />;
}
