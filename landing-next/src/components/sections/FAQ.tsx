"use client";

import { useState } from "react";
import { ScrollReveal } from "@/components/ui/ScrollReveal";

type FAQItem = { q: string; a: React.ReactNode };

const faqs: FAQItem[] = [
  {
    q: '¿Qué significa exactamente "Local-First"?',
    a: (
      <>
        Significa que el procesamiento y almacenamiento de la actividad digital de tus hijos se ejecuta{" "}
        <strong>directamente en sus dispositivos</strong>. No creamos perfiles en la nube ni almacenamos datos en nuestros servidores. La sincronización se realiza mediante cifrado de extremo a extremo, actuando nosotros únicamente como intermediarios ciegos.
      </>
    ),
  },
  {
    q: "¿Cómo se diferencia de Qustodio o Google Family Link?",
    a: (
      <>
        La diferencia radica en la <strong>privacidad de la arquitectura</strong>. Las apps tradicionales recopilan toda la navegación, búsquedas y geolocalizaciones en servidores centrales corporativos. ByeBut almacena y procesa todo a nivel de dispositivo local, lo que previene filtraciones y garantiza que ninguna empresa comercialice con la vida de tus hijos.
      </>
    ),
  },
  {
    q: "¿ByeBut puede leer o interceptar mis chats privados?",
    a: (
      <>
        <p>
          <strong>No, en absoluto.</strong> Nuestra arquitectura está diseñada para bloquear la lectura centralizada:
        </p>
        <ul className="list-disc ml-5 mt-2 space-y-1.5 text-xs text-slate-500">
          <li>El tráfico viaja encriptado de dispositivo a dispositivo con claves que solo vos controlás.</li>
          <li>Nuestros servidores no guardan contraseñas ni claves de desencriptación.</li>
          <li>El código fuente del relay ciego será completamente auditable y de código abierto a partir de Q4 2026.</li>
        </ul>
      </>
    ),
  },
  {
    q: "¿Cuáles datos sí son enviados a ByeBut?",
    a: (
      <>
        Únicamente tu correo electrónico (para la gestión de la cuenta), metadatos básicos de autenticación/conexión y reportes de fallos técnicos anónimos a través de Sentry para mantener la estabilidad del sistema. Ningún dato de uso o actividad menor sale de los dispositivos.
      </>
    ),
  },
  {
    q: "¿Es compatible con todos los sistemas operativos?",
    a: (
      <>
        <p>
          Nuestro roadmap de despliegue se divide en fases:
        </p>
        <p className="mt-2 text-xs">
          <strong>• Fase 1 (MVP actual):</strong> Soporte completo para Android + Consola Web de control parental.
        </p>
        <p className="text-xs">
          <strong>• Fase 2 (Q1 2027):</strong> Soporte para iOS (con limitaciones por políticas de Apple).
        </p>
        <p className="text-xs">
          <strong>• Fase 3 (Q2 2027):</strong> Soporte para ordenadores de escritorio Windows y macOS.
        </p>
      </>
    ),
  },
  {
    q: "¿Por qué es de pago?",
    a: (
      <>
        <strong>Porque si no pagás por el producto, el producto sos vos.</strong> Cobramos una suscripción justa y transparente para mantener un modelo de negocio sostenible sin necesidad de monetizar, perfilar o vender la actividad e intimidad de los menores a terceros.
      </>
    ),
  },
];

export function FAQ() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const toggle = (i: number) => setOpenIndex(openIndex === i ? null : i);

  return (
    <section id="faq" className="py-24 bg-white relative overflow-hidden">
      {/* Background decoration */}
      <div className="absolute top-[20%] right-[-10%] w-[350px] h-[350px] bg-blue-500/5 rounded-full blur-[90px]" />
      
      <div className="max-w-4xl mx-auto px-5 relative z-10">
        
        {/* Header */}
        <div className="text-center max-w-2xl mx-auto mb-16">
          <ScrollReveal direction="up">
            <span className="text-blue-600 font-extrabold uppercase tracking-wider text-xs bg-blue-50 px-3 py-1.5 rounded-md">
              Centro de Respuestas
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-4 mb-4">
              Preguntas Frecuentes
            </h2>
            <p className="text-lg text-slate-500">
              Despejá tus dudas sobre el funcionamiento técnico, la seguridad y la filosofía de privacidad de ByeBut.
            </p>
          </ScrollReveal>
        </div>

        {/* FAQ Accordion List */}
        <div className="space-y-4">
          {faqs.map(({ q, a }, i) => {
            const isOpen = openIndex === i;
            return (
              <ScrollReveal
                key={q}
                direction="up"
                delay={i * 80}
              >
                <div className={`border rounded-2xl transition-all duration-300 ${isOpen ? "border-blue-500/35 bg-blue-50/15 shadow-md shadow-blue-500/5" : "border-slate-100 bg-white hover:border-slate-200"}`}>
                  <button
                    onClick={() => toggle(i)}
                    aria-expanded={isOpen}
                    className="w-full flex justify-between items-center p-6 text-left border-none bg-transparent cursor-pointer font-bold text-slate-800 text-base sm:text-lg focus:outline-none select-none"
                  >
                    <span>{q}</span>
                    <span
                      className={`ml-4 w-7 h-7 rounded-full bg-slate-50 flex items-center justify-center text-xs text-slate-500 border border-slate-100 transition-all duration-300 ${isOpen ? "rotate-180 bg-blue-600 text-white border-blue-600" : ""}`}
                      aria-hidden="true"
                    >
                      ▼
                    </span>
                  </button>

                  <div className={`transition-all duration-300 overflow-hidden ${isOpen ? "max-h-[500px] border-t border-slate-100" : "max-h-0"}`}>
                    <div className="p-6 text-slate-500 text-sm sm:text-base leading-relaxed bg-white/70">
                      {a}
                    </div>
                  </div>
                </div>
              </ScrollReveal>
            );
          })}
        </div>

      </div>
    </section>
  );
}
