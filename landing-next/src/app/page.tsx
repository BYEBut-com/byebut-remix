/**
 * Landing principal ByeBut
 *
 * Flujo de secciones — cada una responde una pregunta del visitante:
 *
 * 1. Header          → navegación y login
 * 2. HeroPremium     → "¿Qué es ByeBut?" — hook inmediato, CTA único
 * 3. ImpactCounter   → "¿Funciona?" — números reales en tiempo real (prueba social rápida)
 * 4. BenefitsPremium → "¿Por qué ByeBut y no otra cosa?" — diferencial real por segmento
 * 5. SocialProofReal → "¿Otros ya lo usan?" — testimonios del dolor resuelto
 * 6. Sustainability  → "¿Cómo genera dinero / Brotes?" — calculadora interactiva $BYE + Brotes
 * 7. PricingReal     → "¿Cuánto cuesta?" — planes con miners incluidos
 * 8. FAQ             → "¿Tengo dudas antes de empezar?" — resuelve objeciones
 * 9. CTAPremium      → "Estoy listo" — cierre con fricción mínima
 * 10. FooterPremium  → enlaces y legal
 *
 * Principios de diseño del flujo:
 * - Cada sección empuja a la siguiente sin necesidad de CTA intermedios agresivos
 * - El visitante que llega al FAQ ya está convencido; el CTA final lo confirma
 * - No hay secciones decorativas: cada bloque tiene un trabajo que hacer
 */

import { Header } from "@/components/sections/Header";
import { HeroPremium } from "@/components/sections/HeroPremium";
import { ImpactCounter } from "@/components/sections/ImpactCounter";
import { GamificationPreview } from "@/components/sections/GamificationPreview";
import { BenefitsPremium } from "@/components/sections/BenefitsPremium";
import { SocialProofReal } from "@/components/sections/SocialProofReal";
import { Sustainability } from "@/components/sections/Sustainability";
import { PricingReal } from "@/components/sections/PricingReal";
import { FAQ } from "@/components/sections/FAQ";
import { CTAPremium } from "@/components/sections/CTAPremium";
import { FooterPremium } from "@/components/sections/FooterPremium";

// Forzar rendering dinámico para que los contadores de impacto
// puedan usar datos frescos en cada request
export const dynamic = 'force-dynamic';

export default function LandingPage() {
  return (
    <main className="antialiased">
      <Header />
      <HeroPremium />
      <ImpactCounter />
      <GamificationPreview />
      <BenefitsPremium />
      <SocialProofReal />
      <Sustainability />
      <PricingReal />
      <FAQ />
      <CTAPremium />
      <FooterPremium />
    </main>
  );
}
