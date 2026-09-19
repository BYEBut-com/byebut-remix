"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import AuthModal from "@/components/auth/auth-modal";
import { useAuthStore } from "@/contexts/auth-store";
import { User, LogOut, Settings, CreditCard, Users, Key, ChevronDown, Menu, X, ArrowUp, BarChart3, Sprout, Coins, CircleHelp, type LucideIcon } from "lucide-react";
import Logo from "@/components/brand/brand/Logo";
import { COLORS } from "@/lib/design-constants";

type Segment = 'families' | 'schools' | 'enterprise' | 'government' | 'healthcare' | 'casino' | 'retail' | 'office';

interface HeaderProps {
  segment?: Segment;
}

export function Header({ segment = 'families' }: HeaderProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('register');
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  
  const { isAuthenticated, user, logout } = useAuthStore();
  const colors = COLORS[segment];
  const accentGradient = `linear-gradient(135deg, ${colors.primary}, ${colors.button})`;

  const handleAuthClick = (mode: 'login' | 'register' = 'register') => {
    setAuthMode(mode);
    setAuthModalOpen(true);
  };

  const handleLogout = async () => {
    await logout();
    setUserMenuOpen(false);
    router.push('/');
  };

  const handleScrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const handleScroll = () => {
      setShowBackToTop(window.scrollY > 500);
      setIsScrolled(window.scrollY > 12);
    };

    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const navGroups: Array<{ label: string; items: Array<{ label: string; href: string; description: string; icon?: LucideIcon }> }> = [
    {
      label: 'Cómo funciona',
      items: [
        { label: 'Impacto medible', href: '#impacto', icon: BarChart3, description: 'Mirá qué cambia cuando desconectarse cuenta.' },
        { label: 'Brotes y hábitos', href: '#brotes', icon: Sprout, description: 'El sistema de motivación para sostener el cambio.' },
        { label: 'Ecosistema $BYE', href: '#ecosistema', icon: Coins, description: 'Conocé la lógica de impacto y recompensas.' },
        { label: 'Planes', href: '#planes', icon: CircleHelp, description: 'Elegí una forma simple de empezar.' },
      ],
    },
    {
      label: 'Para quién',
      items: [
        { label: 'Para cualquier persona', href: '/families', description: 'Bienestar digital para tu día a día.' },
        { label: 'Escuelas', href: '/schools', description: 'Foco y acuerdos digitales en el aula.' },
        { label: 'Empresas', href: '/enterprise', description: 'Descanso, foco y métricas de bienestar.' },
        { label: 'Smart TV', href: '/tv', description: 'Una experiencia de desconexión en casa.' },
      ],
    },
  ];
  const [openNav, setOpenNav] = useState<string | null>(null);

  return (
    <header
      className={`sticky top-0 z-50 border-b transition-all duration-300 ease-out ${isScrolled ? 'border-[#D9E5DE] bg-white/95 shadow-[0_8px_30px_rgba(16,37,31,0.06)]' : 'border-[#E5E7EB]/80 bg-white/85'} backdrop-blur-xl`}
      style={{
        '--segment-primary': colors.primary,
        '--segment-button': colors.button,
      } as React.CSSProperties}
    >
      <div className="mx-auto flex h-[80px] max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Logo */}
        <Link
          href="/"
          className="no-underline flex-shrink-0 transition-transform duration-300 ease-out hover:scale-[1.02]"
          aria-label="ByeBut - Inicio"
        >
          <Logo variant="full" size={40} theme="default" />
        </Link>

        {/* Desktop Nav - Typography-first: mejor spacing */}
        <nav className="hidden flex-1 items-center justify-center gap-2 lg:flex" aria-label="Navegación principal">
          {navGroups.map((group) => (
            <div key={group.label} className="group relative">
              <button
                type="button"
                onClick={() => setOpenNav(openNav === group.label ? null : group.label)}
                onMouseEnter={() => setOpenNav(group.label)}
                aria-expanded={openNav === group.label}
                className="premium-control inline-flex items-center gap-2 rounded-lg border-0 bg-transparent px-4 py-2.5 text-sm font-medium transition-all duration-300 ease-out hover:bg-[#F3F4F6]"
                style={{ color: '#374151', letterSpacing: '-0.01em' }}
              >
                {group.label}
                <ChevronDown className={`h-4 w-4 transition-transform duration-300 ease-out ${openNav === group.label ? 'rotate-180' : ''}`} />
              </button>
              {openNav === group.label && (
                <div onMouseLeave={() => setOpenNav(null)} className="absolute left-1/2 top-full z-50 mt-3 w-[360px] -translate-x-1/2 rounded-2xl border border-[#E5E7EB] bg-white p-3 shadow-2xl">
                  {group.items.map(({ label, href, icon: Icon, description }) => (
                    <Link key={href} href={href} onClick={() => setOpenNav(null)} className="premium-link flex gap-3 rounded-xl p-3 no-underline transition-all duration-300 ease-out hover:bg-[#F3F4F6]">
                      {Icon && <Icon className="mt-0.5 h-5 w-5 shrink-0" style={{ color: colors.primary }} />}
                      <span><span className="block text-sm font-semibold text-[#0D1117]" style={{ letterSpacing: '-0.01em' }}>{label}</span><span className="mt-1 block text-xs leading-relaxed text-[#6B7280]" style={{ lineHeight: '1.5' }}>{description}</span></span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ))}
          <Link href="/blog" className="premium-link rounded-lg px-4 py-2.5 text-sm font-medium text-[#4B5563] no-underline transition-all duration-300 ease-out hover:bg-[#F3F4F6] hover:text-[#0D1117]" style={{ letterSpacing: '-0.01em' }}>Blog</Link>
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          {isAuthenticated ? (
            <div className="relative">
              <button
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                style={{
                  '--ring-color': colors.primary,
                } as React.CSSProperties}
                className="flex items-center gap-3 px-4 py-2.5 rounded-lg hover:bg-[#F3F4F6] transition-all duration-300 ease-out border-none bg-transparent cursor-pointer"
              >
                <div
                  className="w-9 h-9 rounded-full flex items-center justify-center text-white font-semibold text-sm"
                  style={{ backgroundColor: colors.primary }}
                >
                  {user?.user_metadata?.displayName?.charAt(0).toUpperCase() || user?.email?.charAt(0).toUpperCase() || 'U'}
                </div>
                <span className="text-sm font-medium text-[#0D1117]" style={{ letterSpacing: '-0.01em' }}>
                  {user?.user_metadata?.displayName || user?.email?.split('@')[0] || 'Usuario'}
                </span>
                <ChevronDown className={`w-4 h-4 text-[#4B5563] transition-transform duration-300 ease-out ${userMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-3 w-60 bg-white rounded-xl shadow-lg border border-[#F3F4F6] py-2 z-50 animate-fade-in">
                  <div className="px-4 py-3 border-b border-[#F3F4F6]">
                    <p className="text-sm font-semibold text-[#0D1117]">{user?.user_metadata?.displayName || 'Usuario'}</p>
                    <p className="text-xs text-[#4B5563]">{user?.email}</p>
                  </div>

                  <Link
                    href="/dashboard"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-2.5 text-sm text-[#4B5563] hover:bg-[#F3F4F6] no-underline transition-all duration-300 ease-out"
                  >
                    <User className="w-4 h-4" />
                    Dashboard
                  </Link>

                  <Link
                    href="/dashboard/settings"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-2.5 text-sm text-[#4B5563] hover:bg-[#F3F4F6] no-underline transition-all duration-300 ease-out"
                  >
                    <Settings className="w-4 h-4" />
                    Ajustes
                  </Link>

                  <Link
                    href="/dashboard/billing"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-2.5 text-sm text-[#4B5563] hover:bg-[#F3F4F6] no-underline transition-all duration-300 ease-out"
                  >
                    <CreditCard className="w-4 h-4" />
                    Suscripción
                  </Link>

                  <Link
                    href="/dashboard/referrals"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-2.5 text-sm text-[#4B5563] hover:bg-[#F3F4F6] no-underline transition-all duration-300 ease-out"
                  >
                    <Users className="w-4 h-4" />
                    Referidos
                  </Link>

                  <Link
                    href="/dashboard/api"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-2.5 text-sm text-[#4B5563] hover:bg-[#F3F4F6] no-underline transition-all duration-300 ease-out"
                  >
                    <Key className="w-4 h-4" />
                    API
                  </Link>

                  <div className="border-t border-[#F3F4F6] mt-2 pt-2">
                    <Link
                      href="/dashboard/nft"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-3 px-4 py-2.5 text-sm text-[#4B5563] hover:bg-[#F3F4F6] no-underline transition-all duration-300 ease-out"
                    >
                      <span className="w-4 h-4 flex items-center justify-center">💎</span>
                      Carbon NFT
                    </Link>

                    <Link
                      href="/tv"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-3 px-4 py-2.5 text-sm text-[#4B5563] hover:bg-[#F3F4F6] no-underline transition-all duration-300 ease-out"
                    >
                      <span className="w-4 h-4 flex items-center justify-center">📺</span>
                      Smart TV
                    </Link>
                  </div>

                  <div className="border-t border-[#F3F4F6] mt-2 pt-2">
                    <button
                      onClick={handleLogout}
                      className="flex items-center gap-3 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 w-full text-left border-none bg-transparent cursor-pointer transition-all duration-300 ease-out"
                    >
                      <LogOut className="w-4 h-4" />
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
                className="px-4 py-2.5 text-[#374151] hover:bg-[#F3F4F6]"
                onClick={() => handleAuthClick('login')}
                style={{ letterSpacing: '-0.01em' }}
              >
                Iniciar sesión
              </Button>
              <Button
                size="sm"
                variant="glow"
                style={{ backgroundColor: colors.button, boxShadow: '0 4px 14px rgba(16, 185, 129, 0.25)' }}
                className="premium-control text-white hover:opacity-90 px-6 py-2.5"
                onClick={() => handleAuthClick('register')}
              >
                Probar 7 días gratis
              </Button>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="flex h-11 w-11 items-center justify-center rounded-lg border-none bg-transparent text-[#0D1117] transition-all duration-300 ease-out hover:bg-[#F3F4F6] lg:hidden"
          aria-label={isOpen ? "Cerrar menú" : "Abrir menú"}
          aria-expanded={isOpen}
        >
          {isOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Nav Drawer */}
      {isOpen && (
        <nav className="absolute left-0 top-full w-full border-b border-[#E5E7EB] bg-white px-4 py-6 shadow-xl sm:px-6 lg:hidden" aria-label="Navegación móvil">
          <div className="mx-auto flex max-w-7xl flex-col gap-2">
          {navGroups.map((group) => (
            <div key={group.label} className="border-b border-[#E5E7EB] pb-3">
              <p className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-[#6B7280]">{group.label}</p>
              {group.items.map(({ label, href }) => (
                <Link key={href} href={href} onClick={() => setIsOpen(false)} className="block rounded-lg px-3 py-3 text-sm font-semibold text-[#0D1117] no-underline hover:bg-[#F3F4F6] transition-all duration-300 ease-out">{label}</Link>
              ))}
            </div>
          ))}
          <Link href="/blog" onClick={() => setIsOpen(false)} className="premium-link rounded-lg px-3 py-3 text-sm font-semibold text-[#0D1117] no-underline hover:bg-[#F3F4F6] transition-all duration-300 ease-out">Blog</Link>
          <div className="mt-6 grid gap-3 border-t border-[#E5E7EB] pt-4 sm:grid-cols-2">
            <Button size="default" variant="outline" className="w-full py-3" onClick={() => handleAuthClick('login')}>
              Iniciar sesión
            </Button>
            <Button size="default" variant="glow" className="w-full text-white py-3" style={{ backgroundColor: colors.button, boxShadow: '0 4px 14px rgba(16, 185, 129, 0.25)' }} onClick={() => handleAuthClick('register')}>
              Probar 7 días gratis
            </Button>
          </div>
          </div>
        </nav>
      )}

      {/* Back to Top Button - Premium shadow */}
      {showBackToTop && (
        <button
          onClick={handleScrollToTop}
          className="fixed bottom-6 right-6 z-40 flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-[#0D1117]/75 text-white/75 shadow-xl backdrop-blur-md transition-all duration-300 ease-out hover:bg-[#10B981] hover:text-white hover:scale-110 focus-visible:ring-2 focus-visible:ring-[#10B981] focus-visible:ring-offset-2 sm:bottom-8 sm:right-8"
          aria-label="Volver arriba"
        >
          <ArrowUp className="h-5 w-5" />
        </button>
      )}

      {/* Auth Modal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        defaultMode={authMode}
      />
    </header>
  );
}
