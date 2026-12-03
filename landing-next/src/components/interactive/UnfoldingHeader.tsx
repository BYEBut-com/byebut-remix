'use client';

/**
 * UnfoldingHeader - Header de la landing con mega menús accesibles
 *
 * - Dropdowns abren con CLIC y teclado (no solo hover): funciona en móvil,
 *   trackpad y lector de pantalla. Escape cierra, click afuera cierra.
 * - "Iniciar Sesión" / CTAs de auth abren AuthModal en la misma página
 *   (evento global `byebut:open-auth`) — no navega fuera de la landing.
 * - Nav realmente centrado (grid 1fr/auto/1fr), menú hamburguesa en móvil.
 * - Barra de progreso de scroll sutil bajo el header.
 * - Paleta propia: obsidiana + esmeralda, coherente con el hero.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ChevronDown, User, Settings, CreditCard, LogOut, ArrowUp } from 'lucide-react';
import AuthModal from '@/components/auth/auth-modal';
import { useAuthStore } from '@/contexts/auth-store';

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

// IA del nav: Soluciones = verticales de negocio, Producto = herramientas,
// Recursos = contenido, Empresa = organización. Precios va como link directo
// (alto intent de conversión, no enterrado en un dropdown).
const menuItems: MenuItem[] = [
  {
    id: 'soluciones',
    label: 'Soluciones',
    submenu: [
      { label: 'Familias', description: 'Bienestar digital en el hogar', href: '/families' },
      { label: 'Escuelas', description: 'Aulas conectadas y foco', href: '/schools' },
      { label: 'Empresas', description: 'Productividad y bienestar laboral', href: '/enterprise' },
      { label: 'Salud', description: 'Compliance sanitario', href: '/healthcare' },
      { label: 'Retail', description: 'Experiencia en punto de venta', href: '/retail' },
      { label: 'Casino', description: 'Gaming responsable', href: '/casino' },
      { label: 'Gobierno', description: 'Despliegue institucional', href: '/government' },
    ],
  },
  {
    id: 'producto',
    label: 'Producto',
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
        href: '/roi',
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
    ],
  },
  {
    id: 'recursos',
    label: 'Recursos',
    submenu: [
      { label: 'Blog', description: 'Últimas publicaciones', href: '/blog' },
      { label: 'FAQ', description: 'Preguntas frecuentes', href: '/faq' },
      { label: 'Roadmap', description: 'Hacia dónde vamos', href: '/roadmap' },
      { label: 'Prensa', description: 'Notas y menciones', href: '/press' },
      { label: 'Comunidad', description: 'Foro y discusiones', href: '/community' },
    ],
  },
  {
    id: 'empresa',
    label: 'Empresa',
    submenu: [
      { label: 'Partners', description: 'Alianzas y colaboración', href: '/partners' },
      { label: 'Developers', description: 'APIs y documentación', href: '/developers' },
      { label: 'Nosotros', description: 'Quiénes somos', href: '/about' },
      { label: 'Contacto', description: 'Hablemos', href: '/contact' },
    ],
  },
];

function MegaMenu({
  items,
  onNavigate,
}: {
  items: SubMenuItem[];
  onNavigate: () => void;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
      {items.map((item) => (
        <Link
          key={item.href + item.label}
          href={item.href}
          onClick={onNavigate}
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
  const router = useRouter();
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const { isAuthenticated, user, logout } = useAuthStore();

  const openAuth = useCallback((mode: 'login' | 'register' = 'login') => {
    setAuthMode(mode);
    setAuthOpen(true);
  }, []);

  const handleLogout = useCallback(async () => {
    await logout();
    setUserMenuOpen(false);
    router.push('/');
  }, [logout, router]);

  const userInitial =
    user?.user_metadata?.displayName?.charAt(0).toUpperCase() ||
    user?.email?.charAt(0).toUpperCase() ||
    'U';
  const userName = user?.user_metadata?.displayName || user?.email?.split('@')[0] || 'Usuario';
  // Ajustes vive en /admin/internal — solo admins internos lo ven en el menú.
  const isInternalAdmin =
    (user?.app_metadata?.role as string | undefined) === 'admin' ||
    (user?.app_metadata?.role as string | undefined) === 'super_admin';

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

  // Progreso de scroll → barra fina esmeralda bajo el header (rAF-throttled)
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = document.documentElement;
      const max = el.scrollHeight - el.clientHeight;
      setScrollProgress(max > 0 ? Math.min(1, el.scrollTop / max) : 0);
      setShowBackToTop(el.scrollTop > 500);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // Click afuera del menú de usuario
  useEffect(() => {
    if (!userMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [userMenuOpen]);

  // Cerrar al click afuera o con Escape
  useEffect(() => {
    if (!activeMenu && !mobileOpen && !authOpen) return;
    const onDown = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setActiveMenu(null);
        setMobileOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveMenu(null);
        setMobileOpen(false);
        setAuthOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [activeMenu, mobileOpen, authOpen]);

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-50 bg-[#070A12]/80 backdrop-blur-xl border-b border-white/5">
        <nav ref={navRef} className="max-w-7xl mx-auto px-4 sm:px-6">
          {/* Grid 1fr/auto/1fr → el nav queda centrado de verdad,
              sin depender del ancho de logo y CTAs. */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 py-3.5">
            {/* Logo */}
            <div className="justify-self-start">
              <Link
                href="/"
                className="inline-flex items-center gap-2.5"
                aria-label="ByeBut — inicio"
              >
                <Image
                  src="/images/brand/byebut-sovereign-icon.jpg"
                  alt="ByeBut Logo - Hand & Atom"
                  width={34}
                  height={34}
                  className="rounded-xl"
                  priority
                />
                <span className="text-[15px] font-black tracking-tight text-white leading-none">
                  byebut<span className="text-emerald-400">.com</span>
                </span>
              </Link>
            </div>

            {/* Navigation desktop: click/teclado, no solo hover */}
            <div className="hidden md:flex items-center gap-1 justify-self-center">
              {menuItems.map((item, idx) => {
                const isOpen = activeMenu === item.id;
                // Dropdown alineado al borde en los extremos para no salirse
                // del viewport en pantallas medianas.
                const align =
                  idx === 0
                    ? 'left-0 translate-x-0'
                    : idx === menuItems.length - 1
                      ? 'right-0 translate-x-0'
                      : 'left-1/2 -translate-x-1/2';
                return (
                  <div key={item.id} className="relative">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-haspopup="true"
                      aria-controls={`nav-menu-${item.id}`}
                      onClick={() => setActiveMenu(isOpen ? null : item.id)}
                      className={`px-4 py-2 text-sm font-medium rounded-lg transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                        isOpen
                          ? 'text-emerald-300 bg-emerald-500/10 shadow-[0_0_20px_rgba(16,185,129,0.15)]'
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
                      <div
                        id={`nav-menu-${item.id}`}
                        role="region"
                        aria-label={`Menú ${item.label}`}
                        className={`absolute top-full z-[60] mt-2 w-[min(440px,calc(100vw-2rem))] bg-[#0C1220]/95 backdrop-blur-xl rounded-2xl shadow-[0_24px_60px_rgba(0,0,0,0.6)] border border-white/10 p-3 animate-in fade-in slide-in-from-top-1 duration-200 ${align}`}
                      >
                        <MegaMenu items={item.submenu} onNavigate={() => setActiveMenu(null)} />
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Precios: link directo, alto intent */}
              <Link
                href="/pricing"
                className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-emerald-300 rounded-lg transition-colors"
              >
                Precios
              </Link>
            </div>

            {/* Auth CTAs + menú usuario + hamburger móvil */}
            <div className="flex items-center gap-2 justify-self-end">
              {isAuthenticated ? (
                <div className="relative hidden sm:block" ref={userMenuRef}>
                  <button
                    type="button"
                    onClick={() => setUserMenuOpen((v) => !v)}
                    aria-expanded={userMenuOpen}
                    aria-haspopup="true"
                    aria-label={`Abrir menú de ${userName}`}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                  >
                    <span className="w-7 h-7 rounded-full bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-xs font-semibold text-emerald-300">
                      {userInitial}
                    </span>
                    <span className="hidden lg:inline text-sm font-medium text-slate-200 max-w-[120px] truncate">
                      {userName}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 transition-transform ${userMenuOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {userMenuOpen && (
                    <div className="absolute right-0 mt-2 w-56 rounded-xl border border-white/10 bg-[#0C1220]/95 backdrop-blur-xl py-2 shadow-2xl animate-in fade-in duration-200">
                      <div className="px-4 py-3 border-b border-white/10">
                        <p className="text-sm font-semibold text-slate-100 truncate">{userName}</p>
                        <p className="text-xs text-slate-400 truncate">{user?.email}</p>
                      </div>
                      <Link
                        href="/dashboard"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-3 px-4 py-2 text-sm text-slate-300 hover:bg-white/[0.06] hover:text-white transition-colors"
                      >
                        <User className="w-4 h-4" /> Dashboard
                      </Link>
                      {isInternalAdmin && (
                        <Link
                          href="/admin/internal/settings"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center gap-3 px-4 py-2 text-sm text-slate-300 hover:bg-white/[0.06] hover:text-white transition-colors"
                        >
                          <Settings className="w-4 h-4" /> Ajustes
                        </Link>
                      )}
                      <Link
                        href="/dashboard/billing"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-3 px-4 py-2 text-sm text-slate-300 hover:bg-white/[0.06] hover:text-white transition-colors"
                      >
                        <CreditCard className="w-4 h-4" /> Suscripción
                      </Link>
                      <div className="border-t border-white/10 mt-2 pt-2">
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="flex items-center gap-3 w-full px-4 py-2 text-sm text-red-400 hover:bg-red-500/10 hover:text-red-300 transition-colors"
                        >
                          <LogOut className="w-4 h-4" /> Cerrar sesión
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => openAuth('login')}
                    className="hidden sm:inline-flex px-4 py-2 text-sm font-medium text-slate-300 hover:text-white rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                  >
                    Iniciar Sesión
                  </button>
                  <button
                    type="button"
                    onClick={() => openAuth('register')}
                    className="hidden sm:inline-flex px-4 sm:px-5 py-2 text-sm font-semibold text-white rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 transition-all shadow-[0_0_24px_rgba(16,185,129,0.25)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
                  >
                    Crear Cuenta
                  </button>
                </>
              )}
              <button
                type="button"
                aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'}
                aria-expanded={mobileOpen}
                onClick={() => setMobileOpen((v) => !v)}
                className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-300 hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                >
                  {mobileOpen ? (
                    <path d="M5 5l10 10M15 5L5 15" />
                  ) : (
                    <path d="M3 6h14M3 10h14M3 14h14" />
                  )}
                </svg>
              </button>
            </div>
          </div>

          {/* Menú móvil — dentro de navRef para que el click-afuera no lo
              cierre en mousedown antes de que el link navegue. */}
          {mobileOpen && (
            <div className="md:hidden border-t border-white/5 mt-3 rounded-2xl bg-[#0C1220]/95 backdrop-blur-xl">
              <div className="max-h-[70vh] overflow-y-auto px-4 py-4 space-y-1">
                {menuItems.map((group) => (
                  <div key={group.id}>
                    <div className="px-3 pt-3 pb-1 text-[11px] font-bold uppercase tracking-widest text-emerald-400/80">
                      {group.label}
                    </div>
                    {group.submenu.map((item) => (
                      <Link
                        key={item.href + item.label}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center justify-between px-3 py-2.5 rounded-lg text-sm text-slate-300 hover:text-white hover:bg-white/[0.05] transition-colors"
                      >
                        <span>{item.label}</span>
                        <span className="text-slate-600 text-xs">→</span>
                      </Link>
                    ))}
                  </div>
                ))}
                <Link
                  href="/pricing"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-semibold text-emerald-300 hover:bg-white/[0.05] transition-colors"
                >
                  <span>Precios</span>
                  <span className="text-emerald-400/60 text-xs">→</span>
                </Link>
                <div className="border-t border-white/5 mt-2 pt-3 grid grid-cols-2 gap-2">
                  {isAuthenticated ? (
                    <>
                      <Link
                        href="/dashboard"
                        onClick={() => setMobileOpen(false)}
                        className="px-3 py-2.5 text-center text-sm font-medium text-slate-200 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] transition-colors"
                      >
                        Mi Dashboard
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileOpen(false);
                          handleLogout();
                        }}
                        className="px-3 py-2.5 text-center text-sm font-medium text-red-400 rounded-lg bg-red-500/10 hover:bg-red-500/15 transition-colors"
                      >
                        Cerrar sesión
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileOpen(false);
                          openAuth('login');
                        }}
                        className="px-3 py-2.5 text-center text-sm font-medium text-slate-200 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] transition-colors"
                      >
                        Iniciar Sesión
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileOpen(false);
                          openAuth('register');
                        }}
                        className="px-3 py-2.5 text-center text-sm font-semibold text-white rounded-lg bg-gradient-to-r from-emerald-500 to-teal-500 transition-colors"
                      >
                        Crear Cuenta
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </nav>

        {/* Barra de progreso de scroll — microinteracción distintiva sutil */}
        <div
          aria-hidden="true"
          className="absolute bottom-0 left-0 h-[2px] bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.55)] transition-[width] duration-150 ease-out"
          style={{ width: `${scrollProgress * 100}%` }}
        />
      </header>

      {/* Back to top — aparece tras 500px de scroll */}
      {showBackToTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Volver arriba"
          className="fixed bottom-6 right-6 z-40 flex items-center justify-center w-12 h-12 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-2xl hover:shadow-emerald-500/50 transition-all duration-300 hover:scale-110 hover:-translate-y-1 focus:outline-none focus:ring-2 focus:ring-emerald-500"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
      )}

      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} defaultMode={authMode} />
    </>
  );
}
