/**
 * Landing principal ByeBut - Ecosistema Multi-Producto
 *
 * Flujo simplificado de secciones:
 *
 * 1. Header          → navegación y login
 * 2. HeroPremium     → "¿Qué es ByeBut?" — hook inmediato, CTA único
 * 3. SmartQuiz       → "¿Cuál es tu mejor opción?" — cuestionario breve y personalizado
 * 4. EcosystemShowcase → "Nuestros 8 Productos" — ecosistema completo + Sostenibilidad
 * 5. ImpactCounter   → "¿Funciona?" — métricas reales de impacto
 * 6. BenefitsPremium → "¿Por qué ByeBut?" — beneficios claros para familias
 * 7. SocialProofReal → "¿Otros ya lo usan?" — comunidad en crecimiento
 * 8. PricingReal     → "¿Cuánto cuesta?" — planes simples
 * 9. CTAPremium      → "Estoy listo" — cierre con fricción mínima
 * 10. FooterPremium  → enlaces y legal
 *
 * Principios de diseño:
 * - Cuestionario breve (<60s) que orienta al usuario a su mejor opción
 * - Ecosistema multi-producto con énfasis en bienestar digital → Sostenibilidad → Impacto
 * - Métricas reales de impacto medible, no simulaciones
 * - Cada sección tiene un propósito claro para el usuario
 * - Navegación intuitiva a soluciones personalizadas
 */

import { HeaderSegmentedTheme } from "@/components/sections/HeaderSegmentedTheme";
import { HeroPremium } from "@/components/sections/HeroPremium";
import { SmartQuiz } from "@/components/sections/SmartQuiz";
import { EcosystemShowcase } from "@/components/sections/EcosystemShowcase";
import { ImpactCounter } from "@/components/sections/ImpactCounter";
import { BenefitsPremium } from "@/components/sections/BenefitsPremium";
import { SocialProofReal } from "@/components/sections/SocialProofReal";
import { PricingReal } from "@/components/sections/PricingReal";
import { CTAPremium } from "@/components/sections/CTAPremium";
import { FooterPremium } from "@/components/sections/FooterPremium";

// Forzar rendering dinámico para que los contadores de impacto
// puedan usar datos frescos en cada request
export const dynamic = 'force-dynamic';

export default function LandingPage() {
  return (
    <main className="public-page antialiased">
      <HeaderSegmentedTheme segment="families" />
      <HeroPremium />
      <SmartQuiz />
      <EcosystemShowcase />
      <ImpactCounter />
      <BenefitsPremium />
      <SocialProofReal />
      <PricingReal segment="families" />
      <CTAPremium />
      <FooterPremium segment="families" />
    </main>
  );
}
