'use client';

/**
 * UnfoldingHeader - Header de la landing con mega menús accesibles
 *
 * - Dropdowns abren con CLIC y teclado (no solo hover): funciona en móvil,
 *   trackpad y lector de pantalla. Escape cierra, click afuera cierra.
 * - "Iniciar Sesión" / CTAs de auth abren AuthModal en la misma página
 *   (evento global `byebut:open-auth`) — no navega fuera de la landing.
 * - Paleta propia: obsidiana + esmeralda, coherente con el hero.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import AuthModal from '@/components/auth/auth-modal';

interface MenuItem {
  id: string;
  label: string;
  submenu: SubMenuItem[];
}

interface SubMenuItem {
  label: string;
  description?: string;
  href: string;
  tag?: string;
}

const menuItems: MenuItem[] = [
  {
    id: 'productos',
    label: 'Productos',
    submenu: [
      { label: 'Familias', description: 'Bienestar digital en el hogar', href: '/families' },
      { label: 'Empresas', description: 'Productividad y bienestar laboral', href: '/enterprise' },
      { label: 'Escuelas', description: 'Aulas conectadas y foco', href: '/school' },
      { label: 'Gobierno', description: 'Despliegue institucional', href: '/government' },
      { label: 'Healthcare', description: 'Compliance sanitario', href: '/healthcare' },
      { label: 'Retail', description: 'Experiencia en punto de venta', href: '/retail' },
    ],
  },
  {
    id: 'soluciones',
    label: 'Soluciones',
    submenu: [
      {
        label: 'FactCheck API',
        description: 'Verificación factual soberana, lista para B2B',
        href: '/factcheck',
        tag: 'API',
      },
      {
        label: 'ROI Calculator',
        description: 'Medí el ahorro en energía y huella de carbono',
        href: '/roi-calculator',
        tag: 'Calculá',
      },
      {
        label: 'Energy Discovery',
        description: 'Descubrimiento y gestión energética',
        href: '/energy-discovery',
      },
      {
        label: 'Video Studio',
        description: 'Generación de video con agentes',
        href: '/video-studio',
      },
      {
        label: 'Precios',
        description: 'Planes para cada contexto',
        href: '/pricing',
      },
    ],
  },
  {
    id: 'blog',
    label: 'Blog',
    submenu: [
      { label: 'Artículos', description: 'Últimas publicaciones', href: '/blog' },
      { label: 'Prensa', description: 'Notas y menciones', href: '/press' },
      { label: 'Roadmap', description: 'Hacia dónde vamos', href: '/roadmap' },
    ],
  },
  {
    id: 'recursos',
    label: 'Recursos',
    submenu: [
      { label: 'Guías', description: 'Recursos y tutoriales', href: '/resources' },
      { label: 'FAQ', description: 'Preguntas frecuentes', href: '/faq' },
      { label: 'Comunidad', description: 'Foro y discusiones', href: '/community' },
      { label: 'Partners', description: 'Alianzas y colaboración', href: '/partners' },
      { label: 'Contacto', description: 'Hablemos', href: '/contact' },
    ],
  },
];

function MegaMenu({ items }: { items: SubMenuItem[] }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
      {items.map((item) => (
        <Link
          key={item.href + item.label}
          href={item.href}
          className="flex items-start justify-between gap-3 p-3 rounded-xl hover:bg-white/[0.06] transition-colors group"
        >
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-100 group-hover:text-emerald-300 transition-colors flex items-center gap-2">
              {item.label}
              {item.tag && (
                <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-400/25">
                  {item.tag}
                </span>
              )}
            </div>
            {item.description && (
              <div className="text-xs text-slate-400 mt-0.5 leading-snug">{item.description}</div>
            )}
          </div>
          <span
            aria-hidden="true"
            className="text-slate-600 group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all text-sm mt-0.5"
          >
            →
          </span>
        </Link>
      ))}
    </div>
  );
}

export function UnfoldingHeader() {
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const navRef = useRef<HTMLDivElement>(null);

  const openAuth = useCallback((mode: 'login' | 'register' = 'login') => {
    setAuthMode(mode);
    setAuthOpen(true);
  }, []);

  // Cualquier CTA de la landing puede pedir abrir el auth modal
  // (ej. hero "Acceder") sin navegar.
  useEffect(() => {
    const handler = (e: Event) => {
      const mode = (e as CustomEvent<{ mode?: string }>).detail?.mode;
      openAuth(mode === 'register' ? 'register' : 'login');
    };
    window.addEventListener('byebut:open-auth', handler);
    return () => window.removeEventListener('byebut:open-auth', handler);
  }, [openAuth]);

  // Cerrar al click afuera o con Escape
  useEffect(() => {
    if (!activeMenu) return;
    const onDown = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setActiveMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveMenu(null);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [activeMenu]);

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-50 bg-[#070A12]/85 backdrop-blur-xl border-b border-white/5">
        <nav ref={navRef} className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5">
          <div className="flex items-center justify-between gap-4">
            {/* Logo */}
            <Link href="/" className="shrink-0 inline-block" aria-label="ByeBut — inicio">
              <Image
                src="/images/brand/byebut-sovereign-icon.jpg"
                alt="ByeBut Logo - Hand & Atom"
                width={32}
                height={32}
                className="rounded-xl"
                priority
              />
            </Link>

            {/* Navigation: click/teclado, no solo hover */}
            <div className="hidden md:flex items-center gap-1">
              {menuItems.map((item) => {
                const isOpen = activeMenu === item.id;
                return (
                  <div key={item.id} className="relative">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-haspopup="true"
                      onClick={() => setActiveMenu(isOpen ? null : item.id)}
                      className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                        isOpen
                          ? 'text-emerald-300 bg-white/[0.06]'
                          : 'text-slate-300 hover:text-white hover:bg-white/[0.04]'
                      }`}
                    >
                      {item.label}
                      <span
                        aria-hidden="true"
                        className={`inline-block ml-1 text-[10px] transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                      >
                        ▾
                      </span>
                    </button>

                    {isOpen && (
                      <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 w-[420px] bg-[#0C1220]/95 backdrop-blur-xl rounded-2xl shadow-[0_24px_60px_rgba(0,0,0,0.6)] border border-white/10 p-3 animate-in fade-in slide-in-from-top-1 duration-200">
                        <MegaMenu items={item.submenu} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Auth CTAs */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openAuth('login')}
                className="hidden sm:inline-flex px-4 py-2 text-sm font-medium text-slate-300 hover:text-white rounded-lg transition-colors"
              >
                Iniciar Sesión
              </button>
              <button
                type="button"
                onClick={() => openAuth('register')}
                className="px-4 sm:px-5 py-2 text-sm font-semibold text-white rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 transition-all shadow-[0_0_24px_rgba(16,185,129,0.25)]"
              >
                Crear Cuenta
              </button>
            </div>
          </div>
        </nav>
      </header>

      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        defaultMode={authMode}
      />
    </>
  );
}
