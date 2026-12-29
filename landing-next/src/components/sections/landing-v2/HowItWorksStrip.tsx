'use client';

/**
 * HowItWorksStrip — 3 pasos horizontales con tipografía editorial gigante
 * (Fraunces italic bermellón). Reemplaza los SVGs wireframe oscuros.
 */

const STEPS = [
  {
    number: '01',
    title: 'Elegí tu espacio',
    description:
      'Entrás por hogar, equipo o desarrollo. Una sola cuenta sirve para empezar y sumar módulos cuando lo necesitás.',
  },
  {
    number: '02',
    title: 'Conectá lo esencial',
    description:
      'Usá las herramientas web al instante o instalá el agente liviano para Windows o la CLI en pocos minutos.',
  },
  {
    number: '03',
    title: 'Acordá y medí',
    description:
      'Reglas visibles, sin vigilancia oculta. Seguís hábitos, consumo y resultados según los datos que ingresa cada módulo.',
  },
];

export function HowItWorksStrip() {
  return (
    <section
      id="como-funciona"
      className="le-band-paper le-paper-grain relative py-20 sm:py-28 border-b border-[#DDD6C8]"
    >
      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-16">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#E8451E] mb-3">
            Cómo funciona
          </p>
          <h2 className="font-editorial text-4xl sm:text-5xl font-medium tracking-[-0.03em] leading-[1.04] text-[#141210]">
            Tres pasos. <em className="italic font-normal text-[#5C564D]">Cero fricción.</em>
          </h2>
        </div>

        <div className="relative grid grid-cols-1 md:grid-cols-3 gap-10 md:gap-8">
          {/* Línea conectora editorial solo desktop */}
          <div
            aria-hidden="true"
            className="hidden md:block absolute left-10 right-10 top-12 h-px bg-[#C8BFB0]"
          />

          {STEPS.map((step) => (
            <div key={step.number} className="relative flex flex-col items-start">
              <div className="relative z-10 mb-6 inline-flex h-24 w-24 items-center justify-center rounded-full border border-[#C8BFB0] bg-[#FAF8F4]">
                <span className="font-editorial italic text-4xl text-[#E8451E] leading-none">
                  {step.number}
                </span>
              </div>
              <h3 className="font-editorial text-2xl sm:text-[1.75rem] font-medium tracking-tight text-[#141210] mb-2.5">
                {step.title}
              </h3>
              <p className="text-sm sm:text-[15px] leading-relaxed text-[#5C564D] max-w-sm">
                {step.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
