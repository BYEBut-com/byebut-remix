'use client';

import { useState } from 'react';
import { Button } from '@/components/ui';
import { FloatingParticles } from '@/components/ui';
import { ScrollReveal } from '@/components/ui';
import AuthModal from '@/components/auth/auth-modal';

export function CTAFinal() {
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const handleAuthClick = () => {
    setAuthModalOpen(true);
  };

  const perks = [
    'Configuración en menos de 10 minutos',
    '30 días de prueba gratis',
    'Cancelá cuando quieras',
  ];

  return (
    <section className="relative bg-gradient-to-br from-blue-700 via-indigo-800 to-slate-900 text-white text-center py-28 px-5 overflow-hidden noise-overlay">
      {/* Soft overlay blobs */}
      <div className="absolute top-[-10%] right-[-10%] w-[50%] h-[50%] bg-blue-500/25 rounded-full blur-[100px] animate-blob-1" />
      <div className="absolute bottom-[-10%] left-[-10%] w-[50%] h-[50%] bg-violet-600/20 rounded-full blur-[100px] animate-blob-2" />

      {/* Floating particles */}
      <FloatingParticles count={15} />

      <div className="max-w-3xl mx-auto relative z-10">
        <ScrollReveal direction="up">
          <span className="text-blue-300 font-extrabold uppercase tracking-wider text-xs bg-white/10 px-3 py-1.5 rounded-md backdrop-blur-sm mb-6 inline-block">
            Empieza hoy
          </span>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black mb-6 leading-tight tracking-tight">
            Mejores hábitos digitales.
            <br />
            Para cualquier entorno.
          </h2>

          <p className="text-base sm:text-lg mb-10 text-slate-300 leading-relaxed max-w-xl mx-auto">
            30 días gratis. Sin tarjeta de crédito. Sin contratos. Si en algún momento decías
            cancelar, te llevás tus datos sin cargos ocultos.
          </p>
        </ScrollReveal>

        <ScrollReveal direction="scale" delay={150}>
          <div className="mb-12">
            <Button
              variant="glow"
              size="lg"
              className="px-10 py-4 shadow-xl shadow-blue-500/30"
              onClick={handleAuthClick}
            >
              Comenzar con mi equipo
            </Button>
          </div>
        </ScrollReveal>

        {/* Perks list */}
        <ScrollReveal direction="up" delay={250}>
          <ul className="flex flex-col sm:flex-row justify-center items-center gap-6 sm:gap-10 text-sm text-blue-200">
            {perks.map((p) => (
              <li key={p} className="flex items-center gap-2">
                <span className="text-emerald-400 font-bold">✓</span>
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </ScrollReveal>
      </div>

      {/* Top wavy divider to blend with white content */}
      <div className="absolute top-0 left-0 w-full overflow-hidden leading-none z-10">
        <svg
          viewBox="0 0 1200 120"
          preserveAspectRatio="none"
          className="relative block w-full h-10 text-white fill-current"
        >
          <path d="M0,0 C150,90 350,120 600,90 C850,60 1050,90 1200,0 L1200,120 L0,120 Z" />
        </svg>
      </div>

      {/* Auth Modal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        defaultMode="register"
      />
    </section>
  );
}
