"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus, Minus } from "lucide-react";

type FAQItem = {
  q: string;
  a: string | string[];
  tag?: string;
};

const FAQS: FAQItem[] = [
  {
    tag: 'General',
    q: "¿Cómo instalo ByeBut?",
    a: [
      "1. Creá tu cuenta gratis en ByeBut",
      "2. Descargá el agente para tu dispositivo",
      "3. Instalá y empezá a acumular Brotes",
      "Es rápido y no requiere conocimientos técnicos. ",
    ],
  },
  {
    tag: 'General',
    q: "¿ByeBut vigila lo que hacen mis hijos en sus dispositivos?",
    a: "No. ByeBut no graba pantallas, no lee mensajes ni registra lo que escriben. Su función es gestionar el tiempo de uso y establecer acuerdos de uso saludable. Vos configurás los límites, la app los hace cumplir de forma automática y transparente.",
  },
  {
    tag: 'Brotes',
    q: "¿Qué son los Brotes y cómo los usan los chicos?",
    a: "Los Brotes son puntos que los menores ganan por cada hora desconectada. No tienen valor monetario — son el equivalente digital de los sellos del cuaderno escolar. Con la aprobación de un adulto, se canjean por descuentos en deporte, actividades y productos de bienestar de marcas partners.",
  },
  {
    tag: 'Mineros y $BYE',
    q: "¿Qué es un miner y qué genera?",
    a: "Un miner es el motor que convierte tu desconexión en valor. Cuando tu familia reduce el tiempo de pantalla, el miner cuantifica el CO₂ evitado y genera $BYE — unidades de valor respaldadas por ese impacto real. Solo los titulares adultos de la cuenta tienen acceso a $BYE.",
  },
  {
    tag: 'Planes',
    q: "¿El plan Free dura para siempre o tiene límite?",
    a: "El plan Free es permanente. Un dispositivo, funciones básicas de gestión de tiempo, sin fecha de vencimiento. No hace falta tarjeta de crédito para usarlo. Cuando quieras pasar a un plan pago, tenés 30 días de prueba gratuita en cualquier nivel.",
  },
  {
    tag: 'Planes',
    q: "¿Qué pasa con mi miner si cancelo el plan?",
    a: "El miner incluido en tu plan entra en modo inactivo — deja de generar, pero no perdés el saldo acumulado. Si compraste miners adicionales en la tienda, esos son tuyos y siguen funcionando independientemente de tu suscripción.",
  },
  {
    tag: 'Escuelas',
    q: "¿Cuánto tiempo lleva implementar ByeBut en una escuela?",
    a: "El piloto se activa en menos de 48 horas. No requiere instalación de servidores propios. Para instituciones que necesitan que los datos queden en su infraestructura propia — como escuelas públicas o ministerios — ofrecemos una versión que se instala en sus propios servidores.",
  },
  {
    tag: 'Empresas',
    q: "¿Cómo funciona el reporte ESG automático?",
    a: "ByeBut mide en tiempo real el CO₂ evitado por el equipo a través del uso reducido de dispositivos. Ese dato se convierte en un certificado de impacto exportable en PDF o CSV, listo para incluir en informes de sostenibilidad. No hace falta contratar una consultora para eso.",
  },
  {
    tag: 'Privacidad',
    q: "¿ByeBut cumple con las regulaciones de privacidad para menores?",
    a: "Sí. El diseño del producto cumple con COPPA (EE.UU.), GDPR Artículo 8 (Europa) y LGPD (Brasil). Los menores no crean cuentas propias — operan dentro de la cuenta familiar del adulto. Los Brotes no son un activo financiero, por lo que no aplican regulaciones de valores o criptomonedas.",
  },
];

export function FAQ() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const toggle = (i: number) => setOpenIndex(openIndex === i ? null : i);

  return (
    <section id="faq" className="py-20 sm:py-24 bg-[#F7F8F7]">
      <div className="max-w-3xl mx-auto px-5 sm:px-8">

        {/* Encabezado */}
        <div className="mb-12">
          <p className="text-xs font-semibold text-[#1A5F1A] uppercase tracking-widest mb-3">
            Preguntas frecuentes
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold text-[#0D1117] leading-tight">
            Todo lo que querés saber antes de empezar.
          </h2>
        </div>

        {/* Acordeón */}
        <div className="space-y-3">
          {FAQS.map(({ q, a, tag }, i) => {
            const isOpen = openIndex === i;
            const answer = Array.isArray(a) ? a.join(' ') : a;
            return (
              <div
                key={i}
                className={`rounded-xl border transition-all duration-200 ${
                  isOpen
                    ? 'border-[#1A5F1A]/30 bg-white shadow-sm'
                    : 'border-[#EAECEB] bg-white hover:border-[#1A5F1A]/20'
                }`}
              >
                <button
                  onClick={() => toggle(i)}
                  aria-expanded={isOpen}
                  className="w-full flex justify-between items-start gap-4 px-6 py-5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A5F1A] rounded-xl"
                >
                  <div className="flex-1 min-w-0">
                    {tag && (
                      <span className="text-xs font-semibold text-[#1A5F1A]/70 block mb-1">
                        {tag}
                      </span>
                    )}
                    <span className="font-semibold text-[#0D1117] text-base leading-snug">
                      {q}
                    </span>
                  </div>
                  <span className="flex-shrink-0 mt-0.5 text-[#4B5563]">
                    {isOpen ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  </span>
                </button>

                <div
                  className={`overflow-hidden transition-all duration-300 ${
                    isOpen ? 'max-h-96' : 'max-h-0'
                  }`}
                >
                  <div className="px-6 pb-6 text-[#4B5563] text-sm leading-relaxed border-t border-[#F0F1F0] pt-4">
                    {Array.isArray(a) ? (
                      <>
                        {a.map((line, idx) => (
                          <p key={idx} className="mb-2 last:mb-0">{line}</p>
                        ))}
                        {i === 0 && (
                          <Link
                            href="/onboarding?step=2"
                            className="inline-block mt-3 text-[#1A5F1A] font-medium hover:underline"
                          >
                            Descargar para Windows →
                          </Link>
                        )}
                      </>
                    ) : (
                      answer
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer del FAQ */}
        <div className="mt-10 text-center">
          <p className="text-sm text-[#6B7280]">
            ¿Tenés otra pregunta?{' '}
            <Link
              href="/contact"
              className="text-[#1A5F1A] font-medium hover:underline"
            >
              Escribinos
            </Link>
            {' '}y te respondemos en menos de 24 horas.
          </p>
        </div>

      </div>
    </section>
  );
}
