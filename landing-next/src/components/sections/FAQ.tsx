"use client";

import { useState } from "react";

type FAQItem = { q: string; a: React.ReactNode };

const faqs: FAQItem[] = [
  {
    q: '¿Qué significa "LocalFirst"?',
    a: (
      <>
        Los datos de actividad de tus hijos se guardan{" "}
        <strong>en los dispositivos de tu familia</strong>, no en servidores de
        ByeBut. Si querés sincronizar entre dispositivos, usamos cifrado
        end-to-end y un relay ciego (no podemos leer el contenido).
      </>
    ),
  },
  {
    q: "¿Cómo se compara con Qustodio o Google Family Link?",
    a: (
      <>
        La diferencia principal es <strong>arquitectura</strong>. Ellos procesan
        todo en la nube. Nosotros procesamos localmente. Consultá nuestra
        comparación técnica en la sección anterior.
      </>
    ),
  },
  {
    q: "¿Puedo confiar en que realmente no ven mis datos sensibles?",
    a: (
      <>
        <p>
          <strong>Datos que SÍ vemos:</strong> Email (autenticación), metadata
          de conexión (cuándo), diagnósticos técnicos vía Sentry.
        </p>
        <p className="mt-2">
          <strong>Datos que NO vemos:</strong> Actividad del menor, apps usadas,
          sitios visitados, ubicación, análisis de comportamiento.
        </p>
        <ul className="list-disc ml-5 mt-2 space-y-1 text-sm">
          <li>Nuestra arquitectura está documentada públicamente</li>
          <li>El relay ciego será auditable (open source Q4 2026)</li>
          <li>
            Si tenés conocimientos técnicos, podés analizar el tráfico con
            Wireshark
          </li>
        </ul>
      </>
    ),
  },
  {
    q: "¿Qué datos ve exactamente ByeBut?",
    a: (
      <>
        <p>
          <strong>ByeBut ve:</strong> Email (auth), metadata de conexión,
          diagnósticos técnicos vía Sentry.
        </p>
        <p className="mt-2">
          <strong>ByeBut NO ve:</strong> Apps, sitios, ubicación, mensajes,
          fotos, comportamiento.
        </p>
      </>
    ),
  },
  {
    q: "¿Qué pasa si dejo de usar ByeBut?",
    a: "Exportás tus datos en formato JSON o CSV y los llevás donde quieras. No hay lock-in. Tus datos siempre fueron tuyos.",
  },
  {
    q: "¿Es compatible con iPhone/Android/Windows/Mac?",
    a: (
      <>
        <p>
          <strong>Fase 1 (MVP):</strong> Android + Web
        </p>
        <p>
          <strong>Fase 2:</strong> iOS (Q1 2027, con limitaciones de Apple)
        </p>
        <p>
          <strong>Fase 3:</strong> Windows/Mac (Q2 2027, modo companion)
        </p>
      </>
    ),
  },
  {
    q: "¿Por qué no es gratis?",
    a: (
      <>
        <p>
          <strong>Porque si el producto es gratis, el producto sos vos.</strong>
        </p>
        <p className="mt-2">
          Cobramos un precio justo para no tener que monetizar tus datos. Así
          todos ganamos: vos tenés privacidad real, nosotros tenemos un negocio
          sostenible.
        </p>
      </>
    ),
  },
  {
    q: "¿Puedo usar ByeBut sin sincronización?",
    a: "Sí. Si solo querés usar límites y tracking local en un dispositivo, todo funciona offline. La sincronización es completamente opcional.",
  },
];

export function FAQ() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const toggle = (i: number) => setOpenIndex(openIndex === i ? null : i);

  return (
    <section id="faq" className="py-20 bg-white">
      <div className="max-w-6xl mx-auto px-5">
        <h2 className="text-4xl font-bold text-center mb-12">
          Preguntas frecuentes
        </h2>

        <div className="max-w-2xl mx-auto space-y-4">
          {faqs.map(({ q, a }, i) => (
            <div
              key={q}
              className="border border-gray-200 rounded-lg overflow-hidden"
            >
              <button
                onClick={() => toggle(i)}
                aria-expanded={openIndex === i}
                className="w-full flex justify-between items-center p-5 bg-gray-50 hover:bg-blue-50 transition-colors text-left font-semibold text-gray-900"
              >
                <span>{q}</span>
                <span
                  className={`text-lg transition-transform duration-300 ${
                    openIndex === i ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                >
                  ▼
                </span>
              </button>

              {openIndex === i && (
                <div className="p-5 bg-white text-gray-600 text-sm leading-relaxed">
                  {a}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
