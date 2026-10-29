'use client';

import { useState } from 'react';
import { ScrollReveal } from '@/components/ui/ScrollReveal';

type FAQItem = { q: string; a: React.ReactNode };

const faqs: FAQItem[] = [
  {
    q: '¿Cómo se implementa en empresas? ¿Monitorea los celulares personales de mis empleados?',
    a: (
      <>
        <strong>No.</strong> ByeBut se instala exclusivamente como agente en las computadoras de
        escritorio y laptops propiedad de la empresa (Windows, macOS, Linux). Respetamos la
        privacidad del empleado: no intervenimos en sus teléfonos celulares personales ni
        recopilamos datos de navegación privados. Es una herramienta de productividad y bienestar
        para el hardware de la organización.
      </>
    ),
  },
  {
    q: '¿ByeBut sirve para mi organización aunque no seamos una empresa de tecnología?',
    a: (
      <>
        Sí. ByeBut no requiere conocimientos técnicos previos para usarse o administrarse. La
        configuración inicial de los perfiles se realiza en pocos minutos desde un panel web simple,
        y el agente de escritorio se instala con un instalador estándar. Si tu equipo puede usar
        herramientas básicas como el correo electrónico, puede adoptar ByeBut.
      </>
    ),
  },
  {
    q: '¿Es una herramienta de vigilancia? ¿El personal o los alumnos se sentirán espiados?',
    a: (
      <>
        <p>
          No. ByeBut{' '}
          <strong>
            no graba pantallas, no registra teclas presionadas ni lee correos o mensajes privados
          </strong>
          . Su función es regular el acceso a aplicaciones y sitios web específicos durante horarios
          definidos.
        </p>
        <p className="mt-2">
          El panel de control muestra métricas agregadas por grupo o categoría de software para
          entender la distribución del tiempo de trabajo, fomentando el bienestar digital y no el
          control invasivo.
        </p>
      </>
    ),
  },
  {
    q: '¿En qué dispositivos se puede instalar?',
    a: (
      <>
        <p>
          La consola de administración es accesible desde cualquier navegador web. Los agentes de
          regulación de pantalla están disponibles para:
        </p>
        <ul className="list-disc ml-5 mt-2 space-y-1.5 text-xs text-slate-500">
          <li>
            <strong>Windows y macOS</strong> — Agente nativo para laptops y PCs de escritorio
            corporativas.
          </li>
          <li>
            <strong>Linux</strong> — Soporte para terminales de trabajo.
          </li>
          <li>
            <strong>Android y Chromebooks</strong> — Para flotas de tablets o dispositivos móviles
            provistos por la organización o escuela.
          </li>
        </ul>
      </>
    ),
  },
  {
    q: '¿Qué pasa si un usuario intenta desinstalar o desactivar el agente?',
    a: (
      <>
        En dispositivos corporativos o educativos configurados por el administrador, el agente
        requiere privilegios de sistema para ser modificado o desinstalado. Si un usuario intenta
        forzar la desactivación, el panel web genera una alerta inmediata para el administrador de
        IT.
      </>
    ),
  },
  {
    q: '¿Podemos probar ByeBut antes de implementarlo en toda la organización?',
    a: (
      <>
        Sí. Ofrecemos una <strong>prueba gratuita de 30 días</strong> sin necesidad de ingresar
        tarjetas de crédito ni firmar contratos. Podés instalar el agente en un grupo de prueba (por
        ejemplo, un departamento o una sola aula) para validar la experiencia y el impacto en el
        enfoque del equipo antes de expandirlo.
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
      <div className="absolute bottom-[20%] left-[-10%] w-[300px] h-[300px] bg-emerald-500/5 rounded-full blur-[90px]" />

      <div className="max-w-4xl mx-auto px-5 relative z-10">
        {/* Header */}
        <div className="text-center max-w-2xl mx-auto mb-16">
          <ScrollReveal direction="up">
            <span className="text-blue-600 font-extrabold uppercase tracking-wider text-xs bg-blue-50 px-3 py-1.5 rounded-md">
              Preguntas frecuentes
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-4 mb-4">
              Preguntas frecuentes para organizaciones
            </h2>
            <p className="text-lg text-slate-500">
              Claridad y transparencia para directivos, administradores de sistemas y equipos de
              trabajo.
            </p>
          </ScrollReveal>
        </div>

        {/* FAQ Accordion List */}
        <div className="space-y-4">
          {faqs.map(({ q, a }, i) => {
            const isOpen = openIndex === i;
            return (
              <ScrollReveal key={q} direction="up" delay={i * 80}>
                <div
                  className={`border rounded-2xl transition-all duration-300 ${isOpen ? 'border-blue-500/35 bg-blue-50/15 shadow-md shadow-blue-500/5' : 'border-slate-100 bg-white hover:border-slate-200'}`}
                >
                  <button
                    onClick={() => toggle(i)}
                    aria-expanded={isOpen}
                    className="w-full flex justify-between items-center p-6 text-left border-none bg-transparent cursor-pointer font-bold text-slate-800 text-base sm:text-lg focus:outline-none select-none"
                  >
                    <span>{q}</span>
                    <span
                      className={`ml-4 w-7 h-7 rounded-full bg-slate-50 flex items-center justify-center text-xs text-slate-500 border border-slate-100 transition-all duration-300 flex-shrink-0 ${isOpen ? 'rotate-180 bg-blue-600 text-white border-blue-600' : ''}`}
                      aria-hidden="true"
                    >
                      ▼
                    </span>
                  </button>

                  <div
                    className={`transition-all duration-300 overflow-hidden ${isOpen ? 'max-h-[500px] border-t border-slate-100' : 'max-h-0'}`}
                  >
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
