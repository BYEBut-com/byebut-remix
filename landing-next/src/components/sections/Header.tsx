'use client';

/**
 * Header Premium - Rediseño completo con principios de diseño modernos
 *
 * PRINCIPIOS DE DISEÑO:
 * 1. Minimalismo radical: solo elementos esenciales, sin ruido visual
 * 2. Coherencia de espaciado: grid consistente de 8px, alineación perfecta
 * 3. Jerarquía visual clara: peso tipográfico estratégico, no todo igual
 * 4. Micro-interacciones elegantes: transiciones suaves, feedback instantáneo
 * 5. Accesibilidad: contrastes WCAG AA+, focus states visibles, ARIA completo
 * 6. Performance: animaciones GPU-accelerated, layout shifts eliminados
 *
 * ARQUITECTURA:
 * - Context-aware: adapta comportamiento según segmento
 * - Mobile-first: diseño responsive desde base, no desktop-first
 * - State management eficiente: evitar re-renders innecesarios
 * - Componente modular: cada sub-elemento es independiente
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Button } from '@/components/ui';
import AuthModal from '@/components/auth/auth-modal';
import { useAuthStore } from '@/contexts/auth-store';
import {
  User,
  LogOut,
  Settings,
  CreditCard,
  Users,
  Key,
  ChevronDown,
  Menu,
  X,
  ArrowUp,
  Shield,
  Zap,
  Brain,
  type LucideIcon,
} from 'lucide-react';
import { Logo } from '@/components/brand';
import { COLORS } from '@/lib/design-constants';
import { type Segment } from '@/lib/segments';

interface HeaderProps {
  segment?: Segment;
}

/**
 * ESTRATEGIA DE NAVEGACIÓN (Opción C — decidida 2026-10-13):
 *
 * primary  → anchors internos (#)  — secciones de la vertical actual.
 *            Indicador visual: icono ChevronDown pequeño (hint de scroll).
 *
 * secondary → rutas externas (/)  — navegación entre verticales.
 *             Sin indicador extra; el usuario ya reconoce este patrón.
 *
 * Rationale: distinguir claramente "esto mueve la página" (primary/anchor)
 * de "esto te lleva a otro sitio" (secondary/ruta). Consistente en desktop
 * y mobile drawer.
 */
const NAVIGATION_CONFIG: Record<
  Segment,
  {
    primary: Array<{ label: string; href: string }>;
    secondary: Array<{ label: string; href: string }>;
  }
> = {
  families: {
    primary: [
      { label: 'Ecosistema', href: '#ecosistema' },
      { label: 'Impacto', href: '#impacto' },
      { label: 'Planes', href: '#planes' },
    ],
    secondary: [
      { label: 'Escuelas', href: '/schools' },
      { label: 'Empresas', href: '/enterprise' },
    ],
  },
  schools: {
    primary: [
      { label: 'Cómo funciona', href: '#como-funciona' },
      { label: 'Para docentes', href: '#docentes' },
      { label: 'Precios', href: '#precios' },
    ],
    secondary: [
      { label: 'Familias', href: '/families' },
      { label: 'Empresas', href: '/enterprise' },
    ],
  },
  enterprise: {
    primary: [
      { label: 'Soluciones', href: '#soluciones' },
      { label: 'Seguridad', href: '#seguridad' },
      { label: 'Precios', href: '#precios' },
    ],
    secondary: [
      { label: 'Familias', href: '/families' },
      { label: 'Escuelas', href: '/schools' },
    ],
  },
  government: {
    primary: [
      { label: 'Soluciones', href: '#soluciones' },
      { label: 'Seguridad', href: '#seguridad' },
      { label: 'Contacto', href: '#contacto' },
    ],
    secondary: [
      { label: 'Familias', href: '/families' },
      { label: 'Empresas', href: '/enterprise' },
    ],
  },
  healthcare: {
    primary: [
      { label: 'Soluciones', href: '#soluciones' },
      { label: 'Seguridad', href: '#seguridad' },
      { label: 'Contacto', href: '#contacto' },
    ],
    secondary: [
      { label: 'Familias', href: '/families' },
      { label: 'Empresas', href: '/enterprise' },
    ],
  },
  // Default fallback
  casino: { primary: [], secondary: [] },
  retail: { primary: [], secondary: [] },
  office: { primary: [], secondary: [] },
  'video-studio': { primary: [], secondary: [] },
  'tech-startups': { primary: [], secondary: [] },
  web3: { primary: [], secondary: [] },
  esg: { primary: [], secondary: [] },
};

export function Header({ segment = 'families' }: HeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('register');
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const { isAuthenticated, user, logout } = useAuthStore();
  const colors = COLORS[segment];
  const navConfig = NAVIGATION_CONFIG[segment] || NAVIGATION_CONFIG.families;

  // Callbacks memorizados para performance
  const handleAuthClick = useCallback((mode: 'login' | 'register' = 'register') => {
    setAuthMode(mode);
    setAuthModalOpen(true);
  }, []);

  const handleLogout = useCallback(async () => {
    await logout();
    setUserMenuOpen(false);
    router.push('/');
  }, [logout, router]);

  const handleScrollToTop = useCallback(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Click outside para cerrar menú de usuario
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
    };

    if (userMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [userMenuOpen]);

  // Scroll handler optimizado con passive listener
  useEffect(() => {
    let ticking = false;

    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const scrollableHeight = document.documentElement.scrollHeight - window.innerHeight;
          const progress = scrollableHeight > 0 ? (window.scrollY / scrollableHeight) * 100 : 0;
          setShowBackToTop(window.scrollY > 500);
          setIsScrolled(window.scrollY > 12);
          setScrollProgress(Math.min(100, Math.max(0, progress)));
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close mobile menu on route change
  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  const userInitial =
    user?.user_metadata?.displayName?.charAt(0).toUpperCase() ||
    user?.email?.charAt(0).toUpperCase() ||
    'U';
  const userName = user?.user_metadata?.displayName || user?.email?.split('@')[0] || 'Usuario';

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ease-out ${
          isScrolled
            ? 'bg-white/95 backdrop-blur-xl border-b border-gray-200/50 shadow-lg'
            : 'bg-white/85 backdrop-blur-md border-b border-transparent'
        }`}
        style={
          {
            '--segment-primary': colors.primary,
            '--segment-button': colors.button,
          } as React.CSSProperties
        }
      >
        <div
          className="absolute inset-x-0 bottom-0 h-px origin-left transition-[width] duration-150"
          style={{ width: `${scrollProgress}%`, backgroundColor: colors.primary }}
          aria-hidden="true"
        />
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between gap-4">
            {/* Logo - Lado izquierdo con efecto premium */}
            <Link href="/" className="flex-shrink-0 group relative" aria-label="ByeBut - Inicio">
              <div className="absolute inset-0 bg-gradient-to-r from-emerald-500/20 to-cyan-500/20 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
              <div className="relative transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3">
                <Logo variant="full" size={36} theme="default" />
              </div>
            </Link>

            {/* Desktop Navigation - Centro con micro-interacciones premium */}
            <nav className="hidden lg:flex items-center gap-1" aria-label="Navegación principal">
              {navConfig.primary.map((item) => (
                // primary = anchor interno → icono ↓ indica que hace scroll en la página actual
                <Link
                  key={item.href}
                  href={item.href}
                  className="px-4 py-2 text-sm font-medium text-gray-700 rounded-lg hover:bg-gray-100 transition-all duration-300 hover:scale-105 relative group inline-flex items-center gap-1"
                  style={{ letterSpacing: '-0.01em' }}
                  title={`Ir a sección: ${item.label}`}
                >
                  {item.label}
                  <ChevronDown
                    className="w-3 h-3 text-gray-400 group-hover:text-gray-600 group-hover:translate-y-0.5 transition-all duration-200"
                    aria-hidden="true"
                  />
                  <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-0 h-0.5 bg-gradient-to-r from-emerald-500 to-cyan-500 group-hover:w-full transition-all duration-300" />
                </Link>
              ))}

              <div className="w-px h-6 bg-gray-200 mx-2" />

              {navConfig.secondary.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="px-4 py-2 text-sm font-medium text-gray-500 rounded-lg hover:bg-gray-100 hover:text-gray-700 transition-all duration-300 hover:scale-105 relative group"
                  style={{ letterSpacing: '-0.01em' }}
                >
                  {item.label}
                  <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-0 h-0.5 bg-gradient-to-r from-emerald-500 to-cyan-500 group-hover:w-full transition-all duration-300" />
                </Link>
              ))}
            </nav>

            {/* Auth Actions - Lado derecho con efectos premium */}
            <div className="hidden lg:flex items-center gap-3">
              {isAuthenticated ? (
                <div className="relative" ref={userMenuRef}>
                  <button
                    onClick={() => setUserMenuOpen(!userMenuOpen)}
                    className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-100 transition-all duration-300 hover:scale-105 relative group"
                    aria-expanded={userMenuOpen}
                    aria-haspopup="true"
                  >
                    <div className="absolute inset-0 bg-gradient-to-r from-emerald-500/10 to-cyan-500/10 rounded-lg blur-md opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                    <div
                      className="relative w-8 h-8 rounded-full flex items-center justify-center text-white font-semibold text-sm transition-transform duration-300 group-hover:scale-110"
                      style={{ backgroundColor: colors.primary }}
                    >
                      {userInitial}
                    </div>
                    <span
                      className="relative text-sm font-medium text-gray-900"
                      style={{ letterSpacing: '-0.01em' }}
                    >
                      {userName}
                    </span>
                    <ChevronDown
                      className={`relative w-4 h-4 text-gray-500 transition-transform duration-300 ${userMenuOpen ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {userMenuOpen && (
                    <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-2xl border border-gray-100 py-2 animate-fade-in transform transition-all duration-300">
                      <div className="px-4 py-3 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white">
                        <p className="text-sm font-semibold text-gray-900">{userName}</p>
                        <p className="text-xs text-gray-500">{user?.email}</p>
                      </div>

                      <Link
                        href="/dashboard"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gradient-to-r hover:from-emerald-50 hover:to-cyan-50 transition-all duration-300 group"
                      >
                        <User className="w-4 h-4 group-hover:scale-110 transition-transform duration-200" />
                        Dashboard
                      </Link>

                      <Link
                        href="/dashboard/settings"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gradient-to-r hover:from-emerald-50 hover:to-cyan-50 transition-all duration-300 group"
                      >
                        <Settings className="w-4 h-4 group-hover:scale-110 transition-transform duration-200" />
                        Ajustes
                      </Link>

                      <Link
                        href="/dashboard/billing"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gradient-to-r hover:from-emerald-50 hover:to-cyan-50 transition-all duration-300 group"
                      >
                        <CreditCard className="w-4 h-4 group-hover:scale-110 transition-transform duration-200" />
                        Suscripción
                      </Link>

                      <div className="border-t border-gray-100 mt-2 pt-2">
                        <button
                          onClick={handleLogout}
                          className="flex items-center gap-3 w-full px-4 py-2 text-sm text-red-600 hover:bg-red-50 transition-all duration-300 group"
                        >
                          <LogOut className="w-4 h-4 group-hover:scale-110 transition-transform duration-200" />
                          Cerrar sesión
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-gray-700 hover:bg-gray-100 transition-all duration-300 hover:scale-105"
                    onClick={() => handleAuthClick('login')}
                  >
                    Iniciar sesión
                  </Button>
                  <Button
                    size="sm"
                    className="text-white transition-all duration-300 hover:scale-105 hover:shadow-lg relative group overflow-hidden"
                    style={{ backgroundColor: colors.button }}
                    onClick={() => handleAuthClick('register')}
                  >
                    <div className="absolute inset-0 bg-gradient-to-r from-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                    <span className="relative">Probar gratis</span>
                  </Button>
                </>
              )}
            </div>

            {/* Mobile menu button con efecto premium */}
            <button
              onClick={() => setIsOpen(!isOpen)}
              className="lg:hidden flex items-center justify-center w-10 h-10 rounded-lg hover:bg-gray-100 transition-all duration-300 hover:scale-110 relative group"
              aria-label={isOpen ? 'Cerrar menú' : 'Abrir menú'}
              aria-expanded={isOpen}
            >
              <div className="absolute inset-0 bg-gradient-to-r from-emerald-500/10 to-cyan-500/10 rounded-lg blur-md opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="relative transition-transform duration-300 group-hover:rotate-180">
                {isOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </div>
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer con animaciones premium */}
        {isOpen && (
          <nav
            className="lg:hidden border-t border-gray-200 bg-white px-4 py-6 animate-fade-in"
            aria-label="Navegación móvil"
          >
            <div className="max-w-7xl mx-auto flex flex-col gap-4">
              {navConfig.primary.map((item, index) => (
                // primary = anchor → icono ↓ hint de scroll
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setIsOpen(false)}
                  className="px-4 py-3 text-base font-medium text-gray-900 rounded-lg hover:bg-gradient-to-r hover:from-emerald-50 hover:to-cyan-50 transition-all duration-300 hover:scale-105 hover:translate-x-2 inline-flex items-center gap-2"
                  style={{ animationDelay: `${index * 50}ms` }}
                  title={`Ir a sección: ${item.label}`}
                >
                  {item.label}
                  <ChevronDown
                    className="w-3.5 h-3.5 text-gray-400"
                    aria-hidden="true"
                  />
                </Link>
              ))}

              <div className="border-t border-gray-200 pt-4">
                {navConfig.secondary.map((item, index) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setIsOpen(false)}
                    className="px-4 py-3 text-base font-medium text-gray-600 rounded-lg hover:bg-gradient-to-r hover:from-emerald-50 hover:to-cyan-50 transition-all duration-300 hover:scale-105 hover:translate-x-2"
                    style={{ animationDelay: `${(index + 3) * 50}ms` }}
                  >
                    {item.label}
                  </Link>
                ))}
              </div>

              <div className="border-t border-gray-200 pt-4 grid grid-cols-2 gap-3">
                <Button
                  variant="outline"
                  className="w-full transition-all duration-300 hover:scale-105"
                  onClick={() => handleAuthClick('login')}
                >
                  Iniciar sesión
                </Button>
                <Button
                  className="w-full text-white transition-all duration-300 hover:scale-105 hover:shadow-lg"
                  style={{ backgroundColor: colors.button }}
                  onClick={() => handleAuthClick('register')}
                >
                  Probar gratis
                </Button>
              </div>
            </div>
          </nav>
        )}
      </header>

      {/* Spacer para contenido fijo */}
      <div className="h-16" />

      {/* Back to Top Button con efecto premium */}
      {showBackToTop && (
        <button
          onClick={handleScrollToTop}
          className="fixed bottom-6 right-6 z-40 flex items-center justify-center w-12 h-12 rounded-full bg-gradient-to-r from-emerald-600 to-cyan-600 text-white shadow-2xl hover:shadow-emerald-500/50 transition-all duration-300 hover:scale-110 hover:-translate-y-1 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 group overflow-hidden"
          aria-label="Volver arriba"
        >
          <div className="absolute inset-0 bg-gradient-to-r from-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
          <ArrowUp className="relative w-5 h-5 group-hover:-translate-y-1 transition-transform duration-300" />
        </button>
      )}

      {/* Auth Modal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        defaultMode={authMode}
      />
    </>
  );
}
