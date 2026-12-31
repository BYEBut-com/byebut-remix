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
import { getConfiguredSocialChannels } from '@/lib/socialChannels';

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
    <footer className="bg-transparent text-zinc-100 relative overflow-hidden border-t border-zinc-800/60">
      <div className="absolute top-0 inset-x-0 h-px bg-zinc-800" />

      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 md:px-8 lg:px-12 py-20 sm:py-24 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-7 gap-12 mb-16">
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
            <p className="text-sm text-zinc-400 font-light leading-relaxed max-w-sm">
              Herramientas web, agente de dispositivo y CLI para explorar y operar funciones de
              ByeBut.
            </p>
            <div className="pt-2 text-xs font-mono text-emerald-400">
              CLOUD · AGENT · CLI // ALCANCE SEGÚN CADA MÓDULO
            </div>
            {/* Newsletter Signup */}
            <div className="pt-4">
              <label
                htmlFor="newsletter-email"
                className="block text-xs text-zinc-300 mb-2 font-semibold"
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
                  className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-emerald-500/50"
                />
                <button
                  type="submit"
                  disabled={newsletterStatus === 'loading' || newsletterStatus === 'success'}
                  className="bg-emerald-500/20 text-emerald-400 px-4 py-2 rounded-lg text-sm font-medium transition-colors hover:bg-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-60"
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

          {/* Caminos — los 3 del narrative central, no verticales */}
          <div className="space-y-4">
            <h4 className="font-display text-xs font-medium tracking-wide text-zinc-200">
              Elegí tu camino
            </h4>
            <ul className="space-y-2.5 text-sm text-zinc-400">
              <li>
                <Link href="/signup" className="hover:text-emerald-400 transition-colors">
                  Mi día a día
                </Link>
              </li>
              <li>
                <Link href="/enterprise" className="hover:text-emerald-400 transition-colors">
                  Mi equipo
                </Link>
              </li>
              <li>
                <Link href="/developers" className="hover:text-emerald-400 transition-colors">
                  Para construir
                </Link>
              </li>
            </ul>
          </div>

          {/* Plataforma */}
          <div className="space-y-4">
            <h4 className="font-display text-xs font-medium tracking-wide text-zinc-200">
              Plataforma
            </h4>
            <ul className="space-y-2.5 text-sm text-zinc-400">
              <li>
                <Link href="/dashboard" className="hover:text-emerald-400 transition-colors">
                  Panel
                </Link>
              </li>
              <li>
                <Link href="/signup" className="hover:text-emerald-400 transition-colors">
                  Crear cuenta gratis
                </Link>
              </li>
              <li>
                <Link href="/demo" className="hover:text-emerald-400 transition-colors">
                  Demos en vivo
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
            <h4 className="font-display text-xs font-medium tracking-wide text-zinc-200">
              Recursos
            </h4>
            <ul className="space-y-2.5 text-sm text-zinc-400">
              <li>
                <Link href="/resources" className="hover:text-emerald-400 transition-colors">
                  Documentación
                </Link>
              </li>
              <li>
                <Link href="/developers" className="hover:text-emerald-400 transition-colors">
                  API Reference
                </Link>
              </li>
              <li>
                <Link href="/developers" className="hover:text-emerald-400 transition-colors">
                  Carbon API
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

          {/* Uso de Datos */}
          <div className="space-y-4">
            <h4 className="font-display text-xs font-medium tracking-wide text-zinc-200">
              Uso de Datos
            </h4>
            <ul className="space-y-2.5 text-sm text-zinc-400">
              <li>
                <Link href="/privacy" className="hover:text-emerald-400 transition-colors">
                  Política de Privacidad
                </Link>
              </li>
              <li>
                <Link href="/legal/dpa" className="hover:text-emerald-400 transition-colors">
                  Procesamiento de Datos (DPA)
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal */}
          <div className="space-y-4">
            <h4 className="font-display text-xs font-medium tracking-wide text-zinc-200">Legal</h4>
            <ul className="space-y-2.5 text-sm text-zinc-400">
              <li>
                <Link
                  href="/legal/terms-of-service"
                  className="hover:text-emerald-400 transition-colors"
                >
                  Términos de Servicio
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
                <Link
                  href="/legal/risk-disclosure"
                  className="hover:text-emerald-400 transition-colors"
                >
                  Descargo de Riesgo
                </Link>
              </li>
              <li>
                <Link
                  href="/legal/crypto-risk-disclosure"
                  className="hover:text-emerald-400 transition-colors"
                >
                  Riesgos $BYE (experimental)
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
              <li>
                <Link href="/legal/ip-policy" className="hover:text-emerald-400 transition-colors">
                  Propiedad Intelectual
                </Link>
              </li>
              <li>
                <Link href="/report-ip" className="hover:text-emerald-400 transition-colors">
                  Reportar infracción de PI
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Sub-bar */}
        <div className="border-t border-zinc-800/60 pt-8">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-400 font-mono mb-6">
            <p>© {new Date().getFullYear()} ByeBut. Todos los derechos reservados.</p>
            <div className="flex items-center gap-6">
              <span>DISEÑADO CON EXCELENCIA</span>
              <span>•</span>
              <span>SOFTWARE WEB · AGENT · CLI</span>
              {process.env.NODE_ENV !== 'production' && (
                <>
                  <span>•</span>
                  <Link href="/dev-routes" className="text-[#b8f53c] hover:underline">
                    /dev-routes
                  </Link>
                  <Link href="/dev-audit" className="text-[#e8451e] hover:underline">
                    /dev-audit
                  </Link>
                </>
              )}
            </div>
          </div>
          {/* Social Media Links — render dinámico desde src/lib/socialChannels.ts.
              Solo se muestran canales con URL real configurada en NEXT_PUBLIC_SOCIAL_*. */}
          <div className="flex flex-wrap items-center justify-center gap-6 text-sm text-zinc-400">
            {getConfiguredSocialChannels(['primary']).map((channel) => (
              <a
                key={channel.id}
                href={channel.url!}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-emerald-400 transition-colors"
              >
                {channel.label}
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
