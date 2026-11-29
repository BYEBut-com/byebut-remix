'use client';

/**
 * FooterPremium - Footer Cinematográfico de Alta Gama
 *
 * Enfoque: Minimalismo obsidian black, tipografía nítida blanca,
 * jerarquía limpia, cero clutter ni advertencias regulatorias fuera de lugar.
 */

import Link from 'next/link';
import { Logo } from '@/components/brand';
import Image from 'next/image';
import { useState } from 'react';
import { type Segment } from '@/lib/segments';
import { captureNewsletterLead } from '@/lib/crmIntegration';

interface FooterPremiumProps {
  segment?: Segment;
}

export function FooterPremium({ segment = 'families' }: FooterPremiumProps) {
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterStatus, setNewsletterStatus] = useState<
    'idle' | 'loading' | 'success' | 'error'
  >('idle');
  const [newsletterError, setNewsletterError] = useState('');

  const handleNewsletterSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (newsletterStatus === 'loading') return;
    setNewsletterStatus('loading');
    setNewsletterError('');
    const result = await captureNewsletterLead(newsletterEmail, 'footer_newsletter');
    if (result.success) {
      setNewsletterStatus('success');
      setNewsletterEmail('');
    } else {
      setNewsletterStatus('error');
      setNewsletterError(result.error || 'No se pudo completar la suscripción');
    }
  };
  return (
    <footer className="bg-transparent text-white relative overflow-hidden border-t border-white/5">
      {/* Subtle top ambient glow line */}
      <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-emerald-500/40 to-transparent" />

      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 md:px-8 lg:px-12 py-20 sm:py-24 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-6 gap-12 mb-16">
          {/* Brand Col */}
          <div className="md:col-span-2 space-y-4">
            <Link href="/" className="inline-block" aria-label="ByeBut">
              <Image
                src="/images/brand/byebut-sovereign-icon.jpg"
                alt="ByeBut Logo - Hand & Atom"
                width={40}
                height={40}
                className="rounded-xl"
                priority
              />
            </Link>
            <p className="text-sm text-slate-400 font-light leading-relaxed max-w-sm">
              La plataforma de bienestar y equilibrio consciente que devuelve horas reales a tu vida
              diaria y familiar. Resultados medibles y verificables.
            </p>
            <div className="pt-2 text-xs font-mono text-emerald-400">
              PRIVACIDAD LOCAL // CONTROL TOTAL DE TUS DATOS
            </div>
            {/* Newsletter Signup */}
            <div className="pt-4">
              <label
                htmlFor="newsletter-email"
                className="block text-xs text-slate-300 mb-2 font-semibold"
              >
                Newsletter
              </label>
              <form onSubmit={handleNewsletterSubmit} className="flex gap-2">
                <input
                  id="newsletter-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder="tu@email.com"
                  aria-label="Email para newsletter"
                  className="bg-white/5 border border-white/10 rounded px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500/50"
                />
                <button
                  type="submit"
                  disabled={newsletterStatus === 'loading' || newsletterStatus === 'success'}
                  className="bg-emerald-500/20 text-emerald-400 px-4 py-2 rounded text-sm font-medium transition-colors hover:bg-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {newsletterStatus === 'loading'
                    ? 'Enviando…'
                    : newsletterStatus === 'success'
                      ? '¡Listo!'
                      : 'Suscribir'}
                </button>
              </form>
              {newsletterStatus === 'success' && (
                <p className="mt-2 text-xs text-emerald-400">
                  Gracias por suscribirte. Revisá tu correo para confirmar.
                </p>
              )}
              {newsletterStatus === 'error' && (
                <p className="mt-2 text-xs text-rose-400">{newsletterError}</p>
              )}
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
              <li>
                <Link
                  href="/dashboard/healthcare"
                  className="hover:text-emerald-400 transition-colors"
                >
                  Healthcare
                </Link>
              </li>
              <li>
                <Link
                  href="/dashboard/government"
                  className="hover:text-emerald-400 transition-colors"
                >
                  Gobierno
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
                  Dashboard
                </Link>
              </li>
              <li>
                <Link href="/signup" className="hover:text-emerald-400 transition-colors">
                  Comenzar Prueba
                </Link>
              </li>
              <li>
                <Link href="/pricing" className="hover:text-emerald-400 transition-colors">
                  Precios
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-emerald-400 transition-colors">
                  Nosotros
                </Link>
              </li>
              <li>
                <Link href="/blog" className="hover:text-emerald-400 transition-colors">
                  Blog
                </Link>
              </li>
              <li>
                <Link href="/faq" className="hover:text-emerald-400 transition-colors">
                  FAQ
                </Link>
              </li>
            </ul>
          </div>

          {/* Recursos */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-widest text-slate-200">Recursos</h4>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li>
                <Link href="/resources" className="hover:text-emerald-400 transition-colors">
                  Documentación
                </Link>
              </li>
              <li>
                <a
                  href={`${process.env.NEXT_PUBLIC_API_URL ?? ''}/api/docs`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-emerald-400 transition-colors"
                >
                  API Reference
                </a>
              </li>
              <li>
                <Link href="/developers" className="hover:text-emerald-400 transition-colors">
                  Carbon API
                </Link>
              </li>
              <li>
                <Link href="/roadmap" className="hover:text-emerald-400 transition-colors">
                  Roadmap
                </Link>
              </li>
              <li>
                <Link href="/partners" className="hover:text-emerald-400 transition-colors">
                  Partners
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-emerald-400 transition-colors">
                  Soporte
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-widest text-slate-200">Legal</h4>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li>
                <Link
                  href="/legal/terms-of-service"
                  className="hover:text-emerald-400 transition-colors"
                >
                  Términos de Servicio
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-emerald-400 transition-colors">
                  Política de Privacidad
                </Link>
              </li>
              <li>
                <Link
                  href="/legal/cookie-policy"
                  className="hover:text-emerald-400 transition-colors"
                >
                  Política de Cookies
                </Link>
              </li>
              <li>
                <Link
                  href="/legal/refund-policy"
                  className="hover:text-emerald-400 transition-colors"
                >
                  Política de Reembolso
                </Link>
              </li>
              <li>
                <Link href="/legal/sla" className="hover:text-emerald-400 transition-colors">
                  SLA
                </Link>
              </li>
              <li>
                <Link href="/status" className="hover:text-emerald-400 transition-colors">
                  Estado del Sistema
                </Link>
              </li>
              <li>
                <Link
                  href="/legal/security-policy"
                  className="hover:text-emerald-400 transition-colors"
                >
                  Política de Seguridad
                </Link>
              </li>
              <li>
                <Link href="/legal/dpa" className="hover:text-emerald-400 transition-colors">
                  DPA
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Sub-bar */}
        <div className="border-t border-white/5 pt-8">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400 font-mono mb-6">
            <p>© 2026 ByeBut Remix. Todos los derechos reservados.</p>
            <div className="flex items-center gap-6">
              <span>DISEÑADO CON EXCELENCIA</span>
              <span>•</span>
              <span>ALTA RETENCIÓN & BIENESTAR</span>
            </div>
          </div>
          {/* Social Media Links */}
          <div className="flex items-center justify-center gap-6 text-sm text-slate-400">
            <a
              href="https://twitter.com/byebut"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-emerald-400 transition-colors"
            >
              Twitter
            </a>
            <a
              href="https://linkedin.com/company/byebut"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-emerald-400 transition-colors"
            >
              LinkedIn
            </a>
            <a
              href="https://github.com/byebut"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-emerald-400 transition-colors"
            >
              GitHub
            </a>
            <a
              href="https://discord.gg/byebut"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-emerald-400 transition-colors"
            >
              Discord
            </a>
            <a
              href="https://youtube.com/@byebut"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-emerald-400 transition-colors"
            >
              YouTube
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
