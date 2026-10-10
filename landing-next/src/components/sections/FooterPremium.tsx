// Performance optimization applied: Optimize maintainability in C:\Users\byebu\Desktop\ByeBut Remix\landing-next\src\components\sections\FooterPremium.tsx
// Applied by ByeBut Prediction Engine - 2026-09-22 05:51:23 UTC

import Link from 'next/link';
import { Logo } from '@/components/brand';
import { COLORS } from '@/lib/design-constants';
import { getGlowShadow, PREMIUM_SHADOWS } from '@/lib/design-system-v2';

// Type definitions
type Segment =
  | 'families'
  | 'schools'
  | 'enterprise'
  | 'government'
  | 'healthcare'
  | 'casino'
  | 'retail'
  | 'office';

// Constants
const DEFAULT_SEGMENT: Segment = 'families';
const TRIAL_SIGNUP_URL = '/signup?plan=trial-7';
const SOCIAL_X_URL = 'https://x.com/byebut';
const CTA_TEXT = 'Probá una noche con menos negociación';
const CTA_SUBTEXT = 'Siete días para observar qué cambia cuando el límite se vuelve un acuerdo.';

interface FooterPremiumProps {
  segment?: Segment;
}

export function FooterPremium({ segment = DEFAULT_SEGMENT }: FooterPremiumProps) {
  const colors = COLORS[segment];

  return (
    <footer className="bg-[#0D1117] text-white relative overflow-hidden">
      {/* Subtle grid pattern overlay */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.02]"
        style={{
          backgroundImage: `
            linear-gradient(rgba(255, 255, 255, 0.05) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255, 255, 255, 0.05) 1px, transparent 1px)
          `,
          backgroundSize: '40px 40px',
        }}
        aria-hidden="true"
      />

      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 md:px-8 lg:px-12 py-16 sm:py-20 md:py-24 relative z-10">
        <div className="mb-12 flex flex-col gap-5 rounded-3xl border backdrop-blur-xl p-6 sm:p-8 sm:flex-row sm:items-center sm:justify-between transition-all duration-300 hover:scale-[1.01]"
          style={{
            borderColor: `${colors.button}40`,
            backgroundColor: `${colors.button}08`,
            boxShadow: getGlowShadow(colors.button, 'subtle'),
          }}
        >
          <div>
            <p
              className="text-base sm:text-lg font-semibold text-white mb-2"
              style={{ letterSpacing: '-0.01em', fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif" }}
            >
              {CTA_TEXT}
            </p>
            <p className="text-sm sm:text-base text-[#9CA3AF]" style={{ lineHeight: '1.6', fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}>
              {CTA_SUBTEXT}
            </p>
          </div>
          <Link
            href={TRIAL_SIGNUP_URL}
            className="inline-flex items-center justify-center rounded-xl px-6 sm:px-8 py-3 sm:py-4 text-sm sm:text-base font-semibold text-white transition-all duration-300 ease-out hover:-translate-y-1 hover:scale-105 relative overflow-hidden"
            style={{
              backgroundColor: colors.button,
              boxShadow: getGlowShadow(colors.button, 'medium'),
            }}
          >
            <span className="relative z-10">Probar 7 días</span>
            {/* Shine effect */}
            <span
              className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full hover:translate-x-full transition-transform duration-600"
              style={{
                background: 'linear-gradient(45deg, transparent, rgba(255,255,255,0.1), transparent)',
              }}
            />
          </Link>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-5 gap-10 sm:gap-12 mb-12">
          <div className="lg:col-span-2">
            <Link href="/" className="mb-6 inline-block no-underline">
              <Logo variant="full" size={36} theme="white" />
            </Link>
            <p
              className="mb-6 max-w-sm text-sm sm:text-base leading-relaxed text-[#9CA3AF]"
              style={{ lineHeight: '1.6' }}
            >
              Bienestar para familias, escuelas y empresas. Menos conflicto, más tiempo para lo que
              importa.
            </p>
            <div className="flex gap-3">
              <a
                href={SOCIAL_X_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-[#161B22] hover:bg-[#10B981] flex items-center justify-center transition-all duration-300 ease-out hover:-translate-y-1 hover:scale-110 active:scale-100 active:translate-y-0 relative overflow-hidden group"
                style={{ boxShadow: PREMIUM_SHADOWS.base }}
                aria-label="Síguenos en X"
              >
                <svg className="w-5 h-5 text-white relative z-10" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
                {/* Glow effect on hover */}
                <span
                  className="absolute inset-0 bg-[#10B981]/20 rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                  style={{ boxShadow: getGlowShadow('#10B981', 'subtle') }}
                />
              </a>
              <a
                href="https://www.reddit.com/r/byebut"
                target="_blank"
                rel="noopener noreferrer"
                className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-[#161B22] hover:bg-[#C9A227] flex items-center justify-center transition-all duration-300 ease-out hover:-translate-y-1 hover:scale-110 active:scale-100 active:translate-y-0 relative overflow-hidden group"
                style={{ boxShadow: PREMIUM_SHADOWS.base }}
                aria-label="Únete a Reddit"
              >
                <svg className="w-5 h-5 text-white relative z-10" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.553-.8 3.747c.56.166 1.067.476 1.497.906.588.59 1.31.906 2.056.906 2.244 0 3.265-1.34 3.265-3.485 0-2.364-1.31-3.433-3.519-3.433zM8.956 17.691c-1.87 0-3.433-1.56-3.433-3.485 0-1.773 1.365-3.24 3.192-3.409l2.668-.569-.755 3.555c-.502.111-.972.317-1.381.613-.634.477-1.077 1.16-1.077 1.983 0 1.81 1.466 3.277 3.276 3.277 1.709 0 3.176-1.467 3.277-3.277l2.686-.568c-.11.995-.972 1.925-2.146 2.284-1.32.416-2.686.568-4.052.568zM15.94 12.25c-.688 0-1.249.561-1.249 1.25 0 .688.561 1.249 1.249 1.249.688 0 1.249-.561 1.249-1.25 0-.688-.561-1.249-1.249-1.249zm-6.243 0c-.688 0-1.249.561-1.249 1.25 0 .688.561 1.249 1.249 1.249.688 0 1.249-.561 1.249-1.25 0-.688-.561-1.249-1.249-1.249zm6.88 3.485c0 1.81-1.467 3.277-3.277 3.277-1.811 0-3.277-1.467-3.277-3.277 0-1.81 1.466-3.277 3.277-3.277 1.81 0 3.277 1.467 3.277 3.277zm-7.53 0c0 1.81-1.467 3.277-3.276 3.277-1.811 0-3.277-1.467-3.277-3.277 0-1.81 1.466-3.277 3.277-3.277 1.81 0 3.276 1.467 3.276 3.277z" />
                </svg>
                {/* Glow effect on hover */}
                <span
                  className="absolute inset-0 bg-[#C9A227]/20 rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                  style={{ boxShadow: getGlowShadow('#C9A227', 'subtle') }}
                />
              </a>
            </div>
          </div>

          {/* Producto - Typography-first */}
          <div>
            <h3
              className="mb-5 text-sm font-semibold uppercase tracking-wide text-[#D1D5DB]"
              style={{ letterSpacing: '0.05em', fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif" }}
            >
              Qué podés hacer
            </h3>
            <ul className="space-y-3">
              <li>
                <Link
                  href="/#impacto"
                  className="block text-[#9CA3AF] no-underline transition-all duration-300 ease-out hover:text-white relative after:content-[''] after:absolute after:bottom-[-2px] after:left-0 after:w-0 after:h-[2px] after:bg-white after:transition-all after:duration-300 hover:after:w-full"
                  style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
                >
                  Ver mi impacto
                </Link>
              </li>
              <li>
                <Link
                  href="/#ecosistema"
                  className="block text-[#9CA3AF] no-underline transition-all duration-300 ease-out hover:text-white relative after:content-[''] after:absolute after:bottom-[-2px] after:left-0 after:w-0 after:h-[2px] after:bg-white after:transition-all after:duration-300 hover:after:w-full"
                  style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
                >
                  Conocer los Brotes
                </Link>
              </li>
              <li>
                <Link
                  href="/#ecosistema"
                  className="block text-[#9CA3AF] no-underline transition-all duration-300 ease-out hover:text-white relative after:content-[''] after:absolute after:bottom-[-2px] after:left-0 after:w-0 after:h-[2px] after:bg-white after:transition-all after:duration-300 hover:after:w-full"
                  style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
                >
                  Explorar el ecosistema
                </Link>
              </li>
              <li>
                <Link
                  href="/#planes"
                  className="block text-[#9CA3AF] no-underline transition-all duration-300 ease-out hover:text-white relative after:content-[''] after:absolute after:bottom-[-2px] after:left-0 after:w-0 after:h-[2px] after:bg-white after:transition-all after:duration-300 hover:after:w-full"
                  style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
                >
                  Ver planes
                </Link>
              </li>
            </ul>
          </div>

          {/* Comunidad */}
          <div>
            <h3
              className="mb-5 text-sm font-semibold uppercase tracking-wide text-[#D1D5DB]"
              style={{ letterSpacing: '0.05em', fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif" }}
            >
              Comunidad
            </h3>
            <ul className="space-y-3">
              <li>
                <Link
                  href="/blog"
                  className="block text-[#9CA3AF] no-underline transition-all duration-300 ease-out hover:text-white relative after:content-[''] after:absolute after:bottom-[-2px] after:left-0 after:w-0 after:h-[2px] after:bg-white after:transition-all after:duration-300 hover:after:w-full"
                  style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
                >
                  Blog
                </Link>
              </li>
              <li>
                <Link
                  href="/contact"
                  className="block text-[#9CA3AF] no-underline transition-all duration-300 ease-out hover:text-white relative after:content-[''] after:absolute after:bottom-[-2px] after:left-0 after:w-0 after:h-[2px] after:bg-white after:transition-all after:duration-300 hover:after:w-full"
                  style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
                >
                  Hablar con el equipo
                </Link>
              </li>
              <li>
                <Link
                  href="/faq"
                  className="block text-[#9CA3AF] no-underline transition-all duration-300 ease-out hover:text-white relative after:content-[''] after:absolute after:bottom-[-2px] after:left-0 after:w-0 after:h-[2px] after:bg-white after:transition-all after:duration-300 hover:after:w-full"
                  style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
                >
                  Preguntas frecuentes
                </Link>
              </li>
              <li>
                <Link
                  href="/api/download/agent/windows"
                  prefetch={false}
                  className="block text-[#9CA3AF] no-underline transition-all duration-300 ease-out hover:text-white relative after:content-[''] after:absolute after:bottom-[-2px] after:left-0 after:w-0 after:h-[2px] after:bg-white after:transition-all after:duration-300 hover:after:w-full"
                  style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
                >
                  Descargar agente
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal */}
          <div>
            <h3
              className="mb-5 text-sm font-semibold uppercase tracking-wide text-[#D1D5DB]"
              style={{ letterSpacing: '0.05em', fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif" }}
            >
              Legal
            </h3>
            <ul className="space-y-3">
              <li>
                <Link
                  href="/privacy"
                  className="block text-[#9CA3AF] no-underline transition-all duration-300 ease-out hover:text-white relative after:content-[''] after:absolute after:bottom-[-2px] after:left-0 after:w-0 after:h-[2px] after:bg-white after:transition-all after:duration-300 hover:after:w-full"
                  style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
                >
                  Privacidad
                </Link>
              </li>
              <li>
                <Link
                  href="/terms"
                  className="block text-[#9CA3AF] no-underline transition-all duration-300 ease-out hover:text-white relative after:content-[''] after:absolute after:bottom-[-2px] after:left-0 after:w-0 after:h-[2px] after:bg-white after:transition-all after:duration-300 hover:after:w-full"
                  style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
                >
                  Términos
                </Link>
              </li>
              <li>
                <Link
                  href="/security"
                  className="block text-[#9CA3AF] no-underline transition-all duration-300 ease-out hover:text-white relative after:content-[''] after:absolute after:bottom-[-2px] after:left-0 after:w-0 after:h-[2px] after:bg-white after:transition-all after:duration-300 hover:after:w-full"
                  style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
                >
                  Seguridad
                </Link>
              </li>
            </ul>
          </div>

          {/* Soporte */}
          <div>
            <h3
              className="mb-5 text-sm font-semibold uppercase tracking-wide text-[#D1D5DB]"
              style={{ letterSpacing: '0.05em', fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif" }}
            >
              Soporte
            </h3>
            <ul className="space-y-3">
              <li>
                <Link
                  href="/contact"
                  className="block text-[#9CA3AF] no-underline transition-all duration-300 ease-out hover:text-white relative after:content-[''] after:absolute after:bottom-[-2px] after:left-0 after:w-0 after:h-[2px] after:bg-white after:transition-all after:duration-300 hover:after:w-full"
                  style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
                >
                  Ayuda
                </Link>
              </li>
              <li>
                <Link
                  href="/dashboard"
                  className="block text-[#9CA3AF] no-underline transition-all duration-300 ease-out hover:text-white relative after:content-[''] after:absolute after:bottom-[-2px] after:left-0 after:w-0 after:h-[2px] after:bg-white after:transition-all after:duration-300 hover:after:w-full"
                  style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
                >
                  Dashboard
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom - Minimal */}
        <div className="border-t border-[#26303B] pt-8 text-center text-sm text-[#9CA3AF]" style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}>
          <p>© 2026 ByeBut. Todos los derechos reservados.</p>
        </div>
      </div>
    </footer>
  );
}
