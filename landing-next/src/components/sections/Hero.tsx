"use client";

// import { Button } from "@/components/ui/Button"; // TODO: Button component missing
import { DashboardMockup } from "@/components/ui/DashboardMockup";
import { FloatingParticles } from "@/components/ui/FloatingParticles";
import { ScrollReveal } from "@/components/ui/ScrollReveal";

export function Hero() {
  const handleAuthRedirect = () => {
    const appUrl = typeof window !== 'undefined' && window.location.hostname === 'localhost'
      ? 'http://localhost:3001/auth'
      : 'http://localhost:3001/auth';
    window.location.href = appUrl;
  };

  return (
    <section className="relative bg-slate-950 text-white py-24 md:py-32 overflow-hidden noise-overlay">
      {/* 🌊 Fluid and Soft Background Shapes (Blobs) */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-blue-600/15 rounded-full blur-[100px] animate-blob-1" />
      <div className="absolute bottom-[-15%] right-[-10%] w-[60%] h-[60%] bg-violet-600/15 rounded-full blur-[120px] animate-blob-2" />
      <div className="absolute top-[30%] right-[10%] w-[35%] h-[35%] bg-emerald-600/10 rounded-full blur-[90px] animate-blob-1" />

      {/* Ambient Animated Particles */}
      <FloatingParticles count={15} />

      <div className="max-w-6xl mx-auto px-5 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
          
          {/* Left Text Column */}
          <div className="lg:col-span-6 text-center lg:text-left">
            <ScrollReveal direction="up" delay={0}>
              {/* Trust Badge */}
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold mb-6">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                Transformación de hábitos + sustentabilidad digital
              </div>
            </ScrollReveal>

            <ScrollReveal direction="up" delay={100}>
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black leading-tight tracking-tight mb-6">
                Transforma tus hábitos
                <br />
                <span className="text-gradient bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400">
                  digitales,
                </span>
                <br />
                reduce tu impacto.
              </h1>
            </ScrollReveal>

            <ScrollReveal direction="up" delay={200}>
              <h2 className="text-xl sm:text-2xl font-semibold mb-6 text-slate-300">
                Para familias, escuelas y empresas que buscan bienestar digital real.
              </h2>
            </ScrollReveal>

            <ScrollReveal direction="up" delay={300}>
              <p className="text-base sm:text-lg mb-10 text-slate-400 leading-relaxed max-w-xl mx-auto lg:mx-0">
                La primera plataforma que combina{" "}
                <strong className="text-emerald-400 font-semibold">gamificación + enforcement técnico</strong>{" "}
                para transformar hábitos digitales y medir tu impacto ambiental en tiempo real.
              </p>
            </ScrollReveal>

            <ScrollReveal direction="up" delay={400}>
              <div className="flex gap-4 justify-center lg:justify-start flex-wrap mb-12">
                <button 
                  onClick={handleAuthRedirect}
                  className="px-8 py-4 bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-bold rounded-lg hover:from-emerald-600 hover:to-teal-600 transition-all shadow-lg hover:shadow-xl"
                >
                  Empezar gratis
                </button>
                <button className="px-8 py-4 bg-slate-800 text-white font-bold rounded-lg hover:bg-slate-700 transition-all border border-slate-600">
                  Ver demo (90s)
                </button>
              </div>
            </ScrollReveal>

            {/* Stat Badges / Counters */}
            <ScrollReveal direction="up" delay={500}>
              <div className="grid grid-cols-3 gap-4 border-t border-slate-800/80 pt-8 max-w-md mx-auto lg:mx-0 text-left">
                <div>
                  <div className="text-2xl sm:text-3xl font-black text-white">100%</div>
                  <div className="text-xs text-slate-500 uppercase font-semibold tracking-wider mt-1">Privado</div>
                </div>
                <div>
                  <div className="text-2xl sm:text-3xl font-black text-blue-400">E2E</div>
                  <div className="text-xs text-slate-500 uppercase font-semibold tracking-wider mt-1">Cifrado</div>
                </div>
                <div>
                  <div className="text-2xl sm:text-3xl font-black text-emerald-400">🌱 Eco</div>
                  <div className="text-xs text-slate-500 uppercase font-semibold tracking-wider mt-1">Sostenible</div>
                </div>
              </div>
            </ScrollReveal>
          </div>

          {/* Right Visual Column — Monitor + Dashboard + Happy Family Circle Overlay */}
          <div className="lg:col-span-6 flex justify-center items-center relative">
            <ScrollReveal direction="scale" delay={200} className="w-full max-w-lg relative">
              
              {/* Monitor Visual (DashboardMockup) */}
              <div className="relative z-10 drop-shadow-[0_20px_50px_rgba(59,130,246,0.15)] animate-float-slow">
                <DashboardMockup glow={true} variant="main" className="w-full" />
              </div>

              {/* 👨‍👩‍👧‍👦 Círculo superpuesto: Ilustración de familia feliz con teléfono */}
              <div className="absolute bottom-[-10px] right-[-10px] sm:right-[-20px] z-20 w-32 h-32 sm:w-40 sm:h-40 rounded-full glass-light p-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.25)] border-2 border-white/80 animate-float">
                <div className="w-full h-full rounded-full overflow-hidden bg-gradient-to-tr from-sky-100 to-indigo-100 flex items-center justify-center">
                  <svg
                    viewBox="0 0 100 100"
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-full h-full"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="familyGrad" x1="0%" y1="100%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#4F46E5" />
                        <stop offset="100%" stopColor="#06B6D4" />
                      </linearGradient>
                    </defs>
                    
                    {/* Sky/Sun Background */}
                    <circle cx="50" cy="50" r="50" fill="#E0F2FE" />
                    <circle cx="20" cy="25" r="12" fill="#FEF08A" opacity="0.6" />
                    <circle cx="80" cy="30" r="8" fill="#BAE6FD" opacity="0.5" />

                    {/* Happy Father (Left) */}
                    <g transform="translate(18, 25)">
                      {/* Body */}
                      <path d="M5 45 C5 35 15 30 25 30 C35 30 45 35 45 45 Z" fill="#0EA5E9" />
                      {/* Head */}
                      <circle cx="25" cy="20" r="10" fill="#FDBA74" />
                      {/* Hair */}
                      <path d="M13 18 C13 12 18 10 25 10 C32 10 37 12 37 18 C37 14 32 12 25 12 C18 12 13 14 13 18 Z" fill="#1E293B" />
                      {/* Smile & Eyes */}
                      <circle cx="22" cy="20" r="1.2" fill="#1E293B" />
                      <circle cx="28" cy="20" r="1.2" fill="#1E293B" />
                      <path d="M22 24 Q25 27 28 24" stroke="#1E293B" strokeWidth="1" fill="none" strokeLinecap="round" />
                    </g>

                    {/* Happy Mother (Right) */}
                    <g transform="translate(42, 22)">
                      {/* Body */}
                      <path d="M5 48 C5 36 15 32 25 32 C35 32 45 36 45 48 Z" fill="#EC4899" />
                      {/* Head */}
                      <circle cx="25" cy="20" r="10" fill="#FED7AA" />
                      {/* Hair (flowing) */}
                      <path d="M12 22 C12 10 18 8 25 8 C32 8 38 10 38 22 C39 24 39 28 37 28 C37 20 34 10 25 10 C16 10 13 20 13 28 Z" fill="#D97706" />
                      {/* Smile & Eyes */}
                      <circle cx="21" cy="20" r="1.2" fill="#1E293B" />
                      <circle cx="27" cy="20" r="1.2" fill="#1E293B" />
                      <path d="M21 24 Q24 27 27 24" stroke="#1E293B" strokeWidth="1" fill="none" strokeLinecap="round" />
                    </g>

                    {/* Happy Kid in Front Center */}
                    <g transform="translate(30, 42)">
                      {/* Body */}
                      <path d="M8 38 C8 30 15 28 20 28 C25 28 32 30 32 38 Z" fill="#10B981" />
                      {/* Head */}
                      <circle cx="20" cy="18" r="8" fill="#FDBA74" />
                      {/* Hair */}
                      <path d="M12 16 C12 11 16 9 20 9 C24 9 28 11 28 16 C28 12 24 10 20 10 C16 10 12 12 12 16 Z" fill="#78350F" />
                      {/* Smile & Eyes */}
                      <circle cx="18" cy="18" r="1" fill="#1E293B" />
                      <circle cx="22" cy="18" r="1" fill="#1E293B" />
                      <path d="M17 21 Q20 23 23 21" stroke="#1E293B" strokeWidth="0.8" fill="none" strokeLinecap="round" />
                    </g>

                    {/* The shared phone glowing */}
                    <g transform="translate(43, 62)">
                      {/* Hand holding it */}
                      <path d="M2 13 C2 11 5 10 7 12 L11 15" stroke="#FDBA74" strokeWidth="3" strokeLinecap="round" />
                      {/* Phone body */}
                      <rect x="5" y="0" width="9" height="15" rx="1.5" fill="#334155" transform="rotate(-15)" />
                      {/* Glowing screen */}
                      <rect x="6" y="1" width="7" height="13" rx="1" fill="#22D3EE" transform="rotate(-15)" opacity="0.9" />
                      {/* Ray lines of screen glow */}
                      <line x1="3" y1="2" x2="0" y2="0" stroke="#22D3EE" strokeWidth="1" strokeLinecap="round" />
                      <line x1="13" y1="-1" x2="16" y2="-4" stroke="#22D3EE" strokeWidth="1" strokeLinecap="round" />
                      <line x1="8" y1="-2" x2="8" y2="-6" stroke="#22D3EE" strokeWidth="1" strokeLinecap="round" />
                    </g>
                  </svg>
                </div>
              </div>

              {/* Decorative radial gradient glow behind monitor */}
              <div className="absolute inset-0 bg-blue-500/10 rounded-full filter blur-[60px] z-0 animate-pulse-glow" />
            </ScrollReveal>
          </div>

        </div>
      </div>
      
      {/* Wave bottom decoration */}
      <div className="absolute bottom-0 left-0 w-full overflow-hidden leading-none z-10 rotate-180">
        <svg viewBox="0 0 1200 120" preserveAspectRatio="none" className="relative block w-full h-12 text-slate-50 fill-current">
          <path d="M0,0 C150,90 350,120 600,90 C850,60 1050,90 1200,0 L1200,120 L0,120 Z" />
        </svg>
      </div>
    </section>
  );
}
