"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import AuthModal from "@/components/auth/auth-modal";
import { useAuthStore } from "@/contexts/auth-store";
import { User, LogOut, Settings, CreditCard, Users, Key, ChevronDown } from "lucide-react";
import Logo from "@/components/brand/brand/Logo";
import { COLORS } from "@/lib/design-constants";

type Segment = 'families' | 'schools' | 'enterprise';

interface HeaderProps {
  segment?: Segment;
}

export function Header({ segment = 'families' }: HeaderProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('register');
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  
  const { isAuthenticated, user, logout } = useAuthStore();
  const colors = COLORS[segment];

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
    };

    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const navLinks = [
    { label: "Familias", href: "/families" },
    { label: "Escuelas", href: "/schools" },
    { label: "Empresas", href: "/enterprise" },
    { label: "Smart TV", href: "/tv" },
    { label: "Blog", href: "/blog" },
  ];

  return (
    <header className="bg-white/85 backdrop-blur-xl sticky top-0 z-50 border-b border-[#F3F4F6]/80 transition-all duration-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex justify-between items-center">
        {/* Logo */}
        <Link
          href="/"
          className="no-underline flex-shrink-0 transition-transform duration-300 hover:scale-105"
          aria-label="ByeBut - Inicio"
        >
          <Logo variant="full" size={36} theme="default" />
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex gap-6 items-center flex-1 ml-12" aria-label="Navegación principal">
          {navLinks.map(({ label, href }) => (
            <Link
              key={href}
              href={href}
              style={{
                '--hover-color': colors.text,
              } as React.CSSProperties}
              className="text-[#4B5563] font-medium no-underline text-sm transition-all duration-200 ease-out hover:-translate-y-0.5 active:translate-y-0 focus-visible:ring-2 focus-visible:ring-offset-2 rounded px-1"
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLElement).style.color = colors.text;
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLElement).style.color = '#4B5563';
              }}
            >
              {label}
            </Link>
          ))}
          
          {isAuthenticated ? (
            <div className="relative">
              <button
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                style={{
                  '--ring-color': colors.primary,
                } as React.CSSProperties}
                className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[#F3F4F6] transition-colors border-none bg-transparent cursor-pointer"
              >
                <div 
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white font-semibold text-sm"
                  style={{ backgroundColor: colors.primary }}
                >
                  {user?.user_metadata?.displayName?.charAt(0).toUpperCase() || user?.email?.charAt(0).toUpperCase() || 'U'}
                </div>
                <span className="text-sm font-medium text-[#0D1117]">
                  {user?.user_metadata?.displayName || user?.email?.split('@')[0] || 'Usuario'}
                </span>
                <ChevronDown className={`w-4 h-4 text-[#4B5563] transition-transform duration-300 ease-out ${userMenuOpen ? 'rotate-180' : ''}`} />
              </button>
              
              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-lg border border-[#F3F4F6] py-2 z-50 animate-fade-in">
                  <div className="px-4 py-3 border-b border-[#F3F4F6]">
                    <p className="text-sm font-semibold text-[#0D1117]">{user?.user_metadata?.displayName || 'Usuario'}</p>
                    <p className="text-xs text-[#4B5563]">{user?.email}</p>
                  </div>
                  
                  <Link
                    href="/dashboard"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-2 text-sm text-[#4B5563] hover:bg-[#F3F4F6] no-underline"
                  >
                    <User className="w-4 h-4" />
                    Dashboard
                  </Link>
                  
                  <Link
                    href="/dashboard/settings"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-2 text-sm text-[#4B5563] hover:bg-[#F3F4F6] no-underline"
                  >
                    <Settings className="w-4 h-4" />
                    Ajustes
                  </Link>
                  
                  <Link
                    href="/dashboard/billing"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-2 text-sm text-[#4B5563] hover:bg-[#F3F4F6] no-underline"
                  >
                    <CreditCard className="w-4 h-4" />
                    Suscripción
                  </Link>
                  
                  <Link
                    href="/dashboard/referrals"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-2 text-sm text-[#4B5563] hover:bg-[#F3F4F6] no-underline"
                  >
                    <Users className="w-4 h-4" />
                    Referidos
                  </Link>
                  
                  <Link
                    href="/dashboard/api"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-2 text-sm text-[#4B5563] hover:bg-[#F3F4F6] no-underline"
                  >
                    <Key className="w-4 h-4" />
                    API
                  </Link>
                  
                  <div className="border-t border-[#F3F4F6] mt-2 pt-2">
                    <Link
                      href="/dashboard/nft"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-3 px-4 py-2 text-sm text-[#4B5563] hover:bg-[#F3F4F6] no-underline"
                    >
                      <span className="w-4 h-4 flex items-center justify-center">💎</span>
                      Carbon NFT
                    </Link>
                    
                    <Link
                      href="/tv"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-3 px-4 py-2 text-sm text-[#4B5563] hover:bg-[#F3F4F6] no-underline"
                    >
                      <span className="w-4 h-4 flex items-center justify-center">📺</span>
                      Smart TV
                    </Link>
                  </div>
                  
                  <div className="border-t border-[#F3F4F6] mt-2 pt-2">
                    <button
                      onClick={handleLogout}
                      className="flex items-center gap-3 px-4 py-2 text-sm text-red-600 hover:bg-red-50 w-full text-left border-none bg-transparent cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      Cerrar sesión
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <Button 
              size="sm" 
              variant="glow" 
              style={{ backgroundColor: colors.button }}
              className="text-white hover:opacity-90 transition-opacity"
              onClick={() => handleAuthClick('register')}
            >
              Probar Premium 30 Días
            </Button>
          )}
        </nav>

        {/* Mobile menu button */}
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="lg:hidden flex flex-col justify-center items-center w-8 h-8 rounded-lg hover:bg-[#F3F4F6] transition-colors border-none bg-transparent cursor-pointer"
          aria-label="Abrir menú"
          aria-expanded={isOpen}
        >
          <span className={`block w-5 h-0.5 bg-[#0D1117] transition-transform duration-300 ${isOpen ? "rotate-45 translate-y-1" : "-translate-y-1"}`} />
          <span className={`block w-5 h-0.5 bg-[#0D1117] transition-opacity duration-300 ${isOpen ? "opacity-0" : "opacity-100"}`} />
          <span className={`block w-5 h-0.5 bg-[#0D1117] transition-transform duration-300 ${isOpen ? "-rotate-45 -translate-y-1" : "translate-y-1"}`} />
        </button>
      </div>

      {/* Mobile Nav Drawer */}
      {isOpen && (
        <nav className="lg:hidden absolute top-full left-0 w-full bg-white/95 backdrop-blur-xl border-b border-[#F3F4F6] py-6 px-4 sm:px-6 flex flex-col gap-4 shadow-lg animate-fade-in" aria-label="Navegación móvil">
          {navLinks.map(({ label, href }) => (
            <a
              key={href}
              href={href}
              onClick={() => setIsOpen(false)}
              className="text-[#0D1117] font-semibold no-underline text-base py-3 px-2 border-b border-[#F3F4F6] hover:text-[#1A5F1A] focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1A5F1A] rounded transition-colors"
            >
              {label}
            </a>
          ))}
          <Button 
            size="default" 
            variant="glow" 
            className="w-full mt-2 text-white hover:opacity-90 transition-opacity"
            style={{ backgroundColor: colors.button }}
            onClick={() => handleAuthClick('register')}
          >
            Probar Premium 30 Días
          </Button>
        </nav>
      )}

      {/* Back to Top Button */}
      {showBackToTop && (
        <button
          onClick={handleScrollToTop}
          className="fixed bottom-6 right-6 w-12 h-12 bg-[#1A5F1A]/50 hover:bg-[#1A5F1A]/70 text-white/70 hover:text-white rounded-full shadow-lg flex items-center justify-center transition-all duration-300 z-50 border-none cursor-pointer backdrop-blur-sm focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white"
          aria-label="Volver arriba"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-6 h-6">
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 10l7-7m0 0l7 7m-7-7v18" />
          </svg>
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
