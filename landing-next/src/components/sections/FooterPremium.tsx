'use client';

/**
 * FooterPremium - Footer Cinematográfico de Alta Gama
 *
 * Enfoque: Minimalismo obsidian black, tipografía nítida blanca,
 * jerarquía limpia, cero clutter ni advertencias regulatorias fuera de lugar.
 */

import Link from 'next/link';
import { Logo } from '@/components/brand';
import { type Segment } from '@/lib/segments';

interface FooterPremiumProps {
  segment?: Segment;
}

export function FooterPremium({ segment = 'families' }: FooterPremiumProps) {
  return (
    <footer className="bg-[#03060C] text-white relative overflow-hidden border-t border-white/5">
      {/* Subtle top ambient glow line */}
      <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-emerald-500/40 to-transparent" />

      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 md:px-8 lg:px-12 py-20 sm:py-24 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-12 mb-16">
          {/* Brand Col */}
          <div className="md:col-span-2 space-y-4">
            <Link href="/" className="inline-block" aria-label="ByeBut">
              <Logo variant="full" size={40} theme="white" />
            </Link>
            <p className="text-sm text-slate-400 font-light leading-relaxed max-w-sm">
              La plataforma de bienestar y equilibrio consciente que devuelve horas reales a tu vida
              diaria y familiar.
            </p>
            <div className="pt-2 text-xs font-mono text-emerald-400">
              ESTÁNDAR SOBERANO // PRIVACIDAD 100%
            </div>
          </div>

          {/* Experiencias */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-widest text-slate-200">
              Experiencias
            </h4>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li>
                <Link href="/dashboard/family" className="hover:text-emerald-400 transition-colors">
                  Familias
                </Link>
              </li>
              <li>
                <Link
                  href="/dashboard/enterprise"
                  className="hover:text-emerald-400 transition-colors"
                >
                  Empresas
                </Link>
              </li>
              <li>
                <Link href="/dashboard/school" className="hover:text-emerald-400 transition-colors">
                  Instituciones
                </Link>
              </li>
            </ul>
          </div>

          {/* Plataforma */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-widest text-slate-200">
              Plataforma
            </h4>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li>
                <Link href="/dashboard" className="hover:text-emerald-400 transition-colors">
                  Acceso Dashboard
                </Link>
              </li>
              <li>
                <Link href="/signup" className="hover:text-emerald-400 transition-colors">
                  Comenzar Prueba
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-emerald-400 transition-colors">
                  Contacto & Soporte
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal & Seguridad */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-widest text-slate-200">
              Seguridad
            </h4>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li>
                <Link href="/privacy" className="hover:text-emerald-400 transition-colors">
                  Privacidad Inviolable
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-emerald-400 transition-colors">
                  Términos de Servicio
                </Link>
              </li>
              <li>
                <Link href="/security" className="hover:text-emerald-400 transition-colors">
                  Estándares de Protección
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Sub-bar */}
        <div className="border-t border-white/5 pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400 font-mono">
          <p>© 2026 ByeBut. Todos los derechos reservados.</p>
          <div className="flex items-center gap-6">
            <span>DISEÑADO CON EXCELENCIA</span>
            <span>•</span>
            <span>ALTA RETENCIÓN & BIENESTAR</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
