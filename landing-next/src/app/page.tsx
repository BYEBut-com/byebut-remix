/**
 * Landing principal ByeBut - Ecosistema Multi-Producto
 *
 * Flujo simplificado de secciones:
 *
 * 1. Header          → navegación y login
 * 2. HeroPremium     → "¿Qué es ByeBut?" — hook inmediato, CTA único, neutral
 * 3. SegmentSelector → "¿Cuál es tu mejor opción?" — bifurcación: Familia | Empresa | Escuela
 * 4. BenefitsPremium → "¿Por qué ByeBut?" — beneficios contextualizados por segmento
 * 5. SmartQuiz       → "Cuestionario" — personalización breve
 * 6. ImpactCounter   → "¿Funciona?" — métricas reales de impacto
 * 7. EsgCalculatorSection (optional) → "Impacto Ambiental" — toggle para ver módulo opcional
 * 8. PricingReal     → "¿Cuánto cuesta?" — planes simples
 * 9. FooterPremium  → enlaces y legal
 *
 * Principios de diseño:
 * - Segment selector neutral al inicio (no hardcodeado a familias)
 * - Énfasis en bienestar digital como term umbrella
 * - ESG opcional y reposicionado (módulo add-on, no core)
 * - Métricas reales de impacto medible, no simulaciones
 * - Cada sección tiene un propósito claro para el usuario
 * - Navegación intuitiva a soluciones personalizadas
 */

"use client";

import { useState } from "react";
import { HeaderSegmentedTheme } from "@/components/sections/HeaderSegmentedTheme";
import { HeroPremium } from "@/components/sections/HeroPremium";
import { SmartQuiz } from "@/components/sections/SmartQuiz";
import { EsgCalculatorSection } from "@/components/sections/EsgCalculatorSection";
import { ImpactCounter } from "@/components/sections/ImpactCounter";
import { SocialProofReal } from "@/components/sections/SocialProofReal";
import { BenefitsPremium } from "@/components/sections/BenefitsPremium";
import { PricingReal } from "@/components/sections/PricingReal";
import { FooterPremium } from "@/components/sections/FooterPremium";

// Segment selector component
function SegmentSelector({ onSelect }: { onSelect: (segment: string | null) => void }) {
  const [selected, setSelected] = useState<string | null>(null);
  
  const segments = [
    { id: "families", label: "👨‍👩‍👧‍👦 Familia", description: "Para padres y el bienestar digital de hijos" },
    { id: "companies", label: "🏢 Empresa", description: "Para equipos y productividad digital" },
    { id: "schools", label: "🏫 Escuela", description: "Para docentes y seguridad digital estudiantil" },
  ];

  const handleSelect = (segmentId: string) => {
    setSelected(segmentId);
    onSelect(segmentId);
  };

  return (
    <section className="relative py-12 sm:py-16 bg-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 md:px-8">
        <div className="text-center mb-12">
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-3">¿Cuál es tu segmento?</h2>
          <p className="text-base sm:text-lg text-slate-600">Elige tu opción para ver funcionalidades específicas</p>
        </div>
        
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          {segments.map((segment) => (
            <button
              key={segment.id}
              onClick={() => handleSelect(segment.id)}
              className={`p-6 rounded-2xl border-2 transition-all duration-300 text-left ${
                selected === segment.id
                  ? "border-blue-600 bg-blue-50"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
              aria-pressed={selected === segment.id}
            >
              <div className="text-3xl mb-3">{segment.label.split(" ")[0]}</div>
              <h3 className="text-lg font-semibold text-slate-900 mb-2">{segment.label.split(" ").slice(1).join(" ")}</h3>
              <p className="text-sm text-slate-600">{segment.description}</p>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

// Forzar rendering dinámico para que los contadores de impacto
// puedan usar datos frescos en cada request
export const dynamic = 'force-dynamic';

export default function LandingPage() {
  const [selectedSegment, setSelectedSegment] = useState<string | undefined>(undefined);
  const [showEsgOptional, setShowEsgOptional] = useState(false);

  return (
    <main className="public-page antialiased">
      <HeaderSegmentedTheme segment={selectedSegment as any} />
      <HeroPremium />
      <SegmentSelector onSelect={(seg) => setSelectedSegment(seg || undefined)} />
      <SmartQuiz />
      <ImpactCounter />
      {selectedSegment && <SocialProofReal segment={selectedSegment as any} />}
      <BenefitsPremium />
      
      {/* ESG Optional Section */}
      <section className="relative py-12 sm:py-16 bg-slate-50">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 md:px-8">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">Opcional: Mide Impacto Ambiental</h2>
              <p className="text-slate-600 mt-2">Diferenciador empresarial o bonus familiar (Roadmap Q4 2026)</p>
            </div>
            <button
              onClick={() => setShowEsgOptional(!showEsgOptional)}
              className={`px-6 py-3 rounded-lg font-medium transition-all ${
                showEsgOptional
                  ? "bg-blue-600 text-white"
                  : "bg-slate-200 text-slate-700 hover:bg-slate-300"
              }`}
              aria-pressed={showEsgOptional}
            >
              {showEsgOptional ? "Ocultar" : "Ver módulo"}
            </button>
          </div>
          
          {showEsgOptional && <EsgCalculatorSection />}
        </div>
      </section>
      
      <PricingReal segment={selectedSegment as any} />
      <FooterPremium segment={selectedSegment as any} />
    </main>
  );
}
