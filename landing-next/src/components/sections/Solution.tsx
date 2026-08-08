import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { DashboardMockup } from "@/components/ui/DashboardMockup";

const steps = [
  {
    num: "01",
    title: "Almacenamiento Local-First",
    desc: "Cada dispositivo guarda su propia actividad. Nadie más, ni siquiera nosotros, puede acceder a ella por defecto.",
  },
  {
    num: "02",
    title: "Sincronización E2E Cifrada",
    desc: "Si decidís enlazar dispositivos, los datos viajan encriptados de punta a punta con claves criptográficas privadas.",
  },
  {
    num: "03",
    title: "Relay de Conexión Ciego",
    desc: "Nuestra red actúa como un puente de comunicación ciego. Solo conecta los extremos, pero es incapaz de leer el contenido.",
  },
];

export function Solution() {
  return (
    <section id="solucion" className="py-24 bg-white relative overflow-hidden">
      {/* Background soft glows */}
      <div className="absolute top-[20%] right-[-10%] w-[400px] h-[400px] bg-blue-500/5 rounded-full blur-[100px]" />
      <div className="absolute bottom-[10%] left-[-10%] w-[350px] h-[350px] bg-emerald-500/5 rounded-full blur-[90px]" />

      <div className="max-w-6xl mx-auto px-5 relative z-10">
        
        {/* Title Header */}
        <div className="text-center max-w-2xl mx-auto mb-20">
          <ScrollReveal direction="up">
            <span className="text-blue-600 font-extrabold uppercase tracking-wider text-xs bg-blue-50 px-3 py-1.5 rounded-md">
              Arquitectura Revolucionaria
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-4 mb-4 leading-tight">
              ByeBut invierte la ecuación
            </h2>
            <p className="text-lg text-slate-500">
              No centralizamos tus datos. El bienestar digital de tus hijos no pertenece a la nube, pertenece a tu familia.
            </p>
          </ScrollReveal>
        </div>

        {/* Layout Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-16 items-center">
          
          {/* Left Column: Two glowing monitors overlapping */}
          <div className="lg:col-span-6 order-2 lg:order-1 flex justify-center items-center relative py-10">
            <ScrollReveal direction="scale" className="w-full relative max-w-md sm:max-w-lg">
              
              {/* Back Monitor (Alt View with line chart - Glowing) */}
              <div className="w-[85%] absolute top-[-30px] left-0 z-0 opacity-60 hover:opacity-90 hover:z-20 transition-all duration-500 drop-shadow-[0_15px_40px_rgba(59,130,246,0.1)] hover:drop-shadow-[0_20px_50px_rgba(59,130,246,0.25)]">
                <DashboardMockup glow={true} variant="alt" className="w-full" />
              </div>

              {/* Front Monitor (Main Stats View - Glowing) */}
              <div className="w-[85%] ml-auto relative z-10 drop-shadow-[0_20px_50px_rgba(16,185,129,0.18)] hover:scale-102 transition-transform duration-300">
                {/* Visual glow indicator */}
                <div className="absolute inset-0 bg-emerald-500/5 rounded-2xl filter blur-xl z-0 animate-pulse-glow-emerald" />
                <DashboardMockup glow={true} variant="main" className="w-full relative z-10" />
              </div>

              {/* Small caption */}
              <div className="absolute bottom-[-40px] left-1/2 -translate-x-1/2 text-center text-xs font-semibold text-slate-400">
                ✨ Pantallas con brillo inteligente del dashboard real
              </div>

            </ScrollReveal>
          </div>

          {/* Right Column: Key Value Steps */}
          <div className="lg:col-span-6 order-1 lg:order-2">
            <div className="space-y-8">
              {steps.map(({ num, title, desc }, i) => (
                <ScrollReveal key={title} direction="right" delay={i * 150}>
                  <div className="flex gap-5 group">
                    {/* Number box with gradients */}
                    <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500/10 to-violet-500/10 border border-blue-500/20 group-hover:border-blue-500/40 text-blue-600 font-black text-lg flex items-center justify-center transition-all duration-300 group-hover:scale-105">
                      {num}
                    </div>
                    {/* Content */}
                    <div className="flex-grow pt-1">
                      <h3 className="font-bold text-slate-800 text-lg mb-2 group-hover:text-blue-600 transition-colors">
                        {title}
                      </h3>
                      <p className="text-slate-500 text-sm sm:text-base leading-relaxed">
                        {desc}
                      </p>
                    </div>
                  </div>
                </ScrollReveal>
              ))}
            </div>

            <ScrollReveal direction="up" delay={500} className="mt-12">
              <div className="p-6 rounded-2xl bg-slate-55 bg-gradient-to-r from-blue-500/5 to-transparent border border-blue-500/10 flex items-center gap-4">
                <span className="text-2xl" aria-hidden="true">💡</span>
                <p className="text-sm text-slate-600 italic leading-relaxed">
                  <strong>Es simple:</strong> Funciona con la misma filosofía de privacidad que WhatsApp o Signal, pero dedicada exclusivamente al bienestar y control de pantallas.
                </p>
              </div>
            </ScrollReveal>
          </div>

        </div>

      </div>
    </section>
  );
}
