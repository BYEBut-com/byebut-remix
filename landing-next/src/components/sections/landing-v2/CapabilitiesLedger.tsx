'use client';

/**
 * CapabilitiesLedger — capacidades descritas a partir de sus contratos de código.
 */

import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';

interface CapabilityRow {
  index: string;
  name: string;
  surface: string;
  summary: string;
  problem: string;
  technology: string;
  receives: string;
  produces: string;
  boundary: string;
  evidence: string;
  href: string;
}

const CAPABILITIES: CapabilityRow[] = [
  {
    index: '01',
    name: 'Clasificación de texto',
    surface: 'Reglas y léxicos',
    summary: 'Clasificación basada en léxicos y patrones dentro del motor de inteligencia.',
    problem: 'Identificar categorías de riesgo, sentimiento y patrones de texto.',
    technology: 'IntelligenceEngine de Rust con léxicos y reglas implementadas en el código.',
    receives: 'Texto; la evaluación de reglas también recibe un contexto estructurado.',
    produces: 'SafetyClassification, SentimentAnalysis y resultados de evaluación de reglas.',
    boundary:
      'La clasificación usa léxicos y patrones; no es una revisión humana ni una garantía de detección. La ubicación depende del despliegue.',
    evidence: 'Ver documentación para integradores',
    href: '/developers',
  },
  {
    index: '02',
    name: 'Motor de reglas',
    surface: 'Evaluación determinista',
    summary: 'Evalúa reglas declaradas contra un contexto y devuelve resultados tipados.',
    problem: 'Aplicar condiciones declaradas de forma repetible a un contexto.',
    technology: 'Motor de reglas del IntelligenceEngine.',
    receives: 'Reglas configuradas y RuleEvaluationContext.',
    produces: 'Una colección de RuleEvaluationResult.',
    boundary:
      'La evaluación produce resultados; por sí sola no prueba que una acción externa se ejecute.',
    evidence: 'Ver documentación para integradores',
    href: '/developers',
  },
  {
    index: '03',
    name: 'Medición energética y CO₂',
    surface: 'Cálculo estimado',
    summary: 'Calcula impacto estimado a partir de duración, tipo de dispositivo y factores.',
    problem: 'Estimar consumo energético e impacto de carbono según parámetros ingresados.',
    technology: 'Co2Tracker y parámetros de intensidad de carbono configurables.',
    receives: 'Tiempo de pantalla, tipo de dispositivo, eficiencia e intensidad de carbono.',
    produces: 'Ahorros e indicadores calculados; algunos flujos generan análisis o reportes.',
    boundary:
      'El resultado depende de los datos y factores usados; no es una medición independiente ni una certificación.',
    evidence: 'Ver herramientas de carbono',
    href: '/roi',
  },
  {
    index: '04',
    name: 'Seguridad integrada',
    surface: 'Control de acceso a rutas',
    summary: 'Bloquea rutas en lista de exclusión y registra intentos en el módulo.',
    problem: 'Rechazar rutas bloqueadas o intentos mientras está activo el kill switch.',
    technology: 'SecuritySentry con lista de rutas bloqueadas, kill switch y registro acotado.',
    receives: 'Una ruta de acceso.',
    produces: 'AccessStatus y una entrada de auditoría del intento.',
    boundary:
      'Es un control de rutas del módulo, no una auditoría integral ni una certificación de seguridad.',
    evidence: 'Ver controles y límites',
    href: '/security',
  },
  {
    index: '05',
    name: 'Envelope criptográfico',
    surface: 'Integridad y cifrado de payload',
    summary: 'Valida firmas, checksums y vigencia de envelopes; el key ring sella payloads.',
    problem: 'Validar envelopes y proteger payloads cuando se usan las claves correspondientes.',
    technology: 'BlindCryptoRelayEngine y KeyRing con firma/verificación y seal/open.',
    receives: 'Envelope, clave de verificación y claves gestionadas por el key ring.',
    produces: 'Estado de validación; open devuelve bytes si la clave necesaria está disponible.',
    boundary:
      'La verificación del envelope no demuestra cifrado E2E universal; el manejo y distribución de claves siguen siendo necesarios.',
    evidence: 'Ver el Centro de transparencia',
    href: '/privacy-center',
  },
];

export function CapabilitiesLedger() {
  const [activeIdx, setActiveIdx] = useState<number>(0);

  return (
    <section className="le-band-obsidian relative py-20 sm:py-28 border-b border-[#2A2622]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end mb-14">
          <div className="lg:col-span-7">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#B8F53C] mb-3">
              Lo que corre por debajo
            </p>
            <h2 className="font-editorial text-4xl sm:text-5xl font-medium tracking-[-0.03em] leading-[1.03] text-[#F6F3EC]">
              Motores técnicos con{' '}
              <em className="italic font-normal text-[#E8451E]">límites explícitos.</em>
            </h2>
          </div>
          <p className="lg:col-span-5 text-sm sm:text-base leading-relaxed text-[#B0A89C]">
            Describimos entradas, salidas y límites observables en los módulos. Esto no implica que
            todas las capacidades estén habilitadas en cada despliegue.
          </p>
        </div>

        <div className="border-t border-[#2A2622] divide-y divide-[#2A2622]">
          {CAPABILITIES.map((cap, idx) => {
            const isOpen = activeIdx === idx;
            return (
              <div
                key={cap.index}
                className={`transition-colors ${isOpen ? 'bg-[#171513]' : 'hover:bg-[#171513]/60'}`}
              >
                <button
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  aria-expanded={isOpen}
                  className="w-full text-left px-4 sm:px-6 py-6 sm:py-7 grid grid-cols-12 gap-4 items-center"
                >
                  <span
                    className={`col-span-2 sm:col-span-1 font-mono text-xs ${
                      isOpen ? 'text-[#B8F53C]' : 'text-[#8C8478]'
                    }`}
                  >
                    {cap.index}
                  </span>
                  <span className="col-span-10 sm:col-span-4 font-editorial text-2xl sm:text-[1.75rem] font-medium tracking-tight text-[#F6F3EC]">
                    {cap.name}
                  </span>
                  <span className="col-span-12 sm:col-span-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#B0A89C] sm:text-left">
                    {cap.surface}
                  </span>
                  <span className="col-span-12 sm:col-span-5 text-sm text-[#B0A89C] leading-relaxed">
                    {cap.summary}
                  </span>
                </button>

                {isOpen && (
                  <div className="px-4 sm:px-6 pb-7 grid grid-cols-12 gap-4">
                    <div className="hidden sm:block sm:col-span-1" aria-hidden="true" />
                    <div className="col-span-12 sm:col-span-8 grid gap-3 text-sm leading-relaxed text-[#E3DDD2] sm:grid-cols-2">
                      {[
                        ['Problema', cap.problem],
                        ['Tecnología', cap.technology],
                        ['Recibe', cap.receives],
                        ['Produce', cap.produces],
                        ['Límite', cap.boundary],
                      ].map(([label, value]) => (
                        <div key={label} className="rounded-lg border border-[#2A2622] p-3">
                          <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#B8F53C]">
                            {label}
                          </p>
                          <p>{value}</p>
                        </div>
                      ))}
                    </div>
                    <div className="col-span-12 sm:col-span-3 flex sm:justify-end items-end">
                      <Link
                        href={cap.href}
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#B8F53C] hover:text-[#F6F3EC] transition-colors"
                      >
                        <span>{cap.evidence}</span>
                        <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
