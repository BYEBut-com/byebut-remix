"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import AuthModal from "@/components/auth/auth-modal";
import { useAuthStore } from "@/contexts/auth-store";
import { User, LogOut, Settings, CreditCard, Users, Key, ChevronDown } from "lucide-react";
import Logo from "@/components/brand/brand/Logo";

export function Header() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('register');
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  
  const { isAuthenticated, user, logout } = useAuthStore();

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
  ];

  return (
    <header className="bg-white/85 backdrop-blur-xl sticky top-0 z-50 border-b border-gray-100/80 transition-all duration-300">
      <div className="max-w-6xl mx-auto px-5 py-4 flex justify-between items-center">
        {/* Logo */}
        <Link
          href="/"
          className="no-underline"
          aria-label="ByeBut - Inicio"
        >
          <Logo variant="full" size={36} theme="default" />
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex gap-8 items-center" aria-label="Navegación principal">
          {navLinks.map(({ label, href }) => (
            <a
              key={href}
              href={href}
              className="text-slate-600 font-medium no-underline text-sm hover:text-blue-600 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-blue-500 rounded px-1 transition-colors"
            >
              {label}
            </a>
          ))}
          
          {isAuthenticated ? (
            <div className="relative">
              <button
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-slate-100 transition-colors border-none bg-transparent cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-600 to-violet-600 flex items-center justify-center text-white font-semibold text-sm">
                  {user?.user_metadata?.displayName?.charAt(0).toUpperCase() || user?.email?.charAt(0).toUpperCase() || 'U'}
                </div>
                <span className="text-sm font-medium text-slate-700">
                  {user?.user_metadata?.displayName || user?.email?.split('@')[0] || 'Usuario'}
                </span>
                <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${userMenuOpen ? 'rotate-180' : ''}`} />
              </button>
              
              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-lg border border-slate-200 py-2 z-50 animate-fade-in">
                  <div className="px-4 py-3 border-b border-slate-100">
                    <p className="text-sm font-semibold text-slate-900">{user?.user_metadata?.displayName || 'Usuario'}</p>
                    <p className="text-xs text-slate-500">{user?.email}</p>
                  </div>
                  
                  <Link
                    href="/dashboard"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 no-underline"
                  >
                    <User className="w-4 h-4" />
                    Dashboard
                  </Link>
                  
                  <Link
                    href="/dashboard/settings"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 no-underline"
                  >
                    <Settings className="w-4 h-4" />
                    Ajustes
                  </Link>
                  
                  <Link
                    href="/dashboard/billing"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 no-underline"
                  >
                    <CreditCard className="w-4 h-4" />
                    Suscripción
                  </Link>
                  
                  <Link
                    href="/dashboard/referrals"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 no-underline"
                  >
                    <Users className="w-4 h-4" />
                    Referidos
                  </Link>
                  
                  <Link
                    href="/dashboard/api"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 no-underline"
                  >
                    <Key className="w-4 h-4" />
                    API
                  </Link>
                  
                  <div className="border-t border-slate-100 mt-2 pt-2">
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
            <Button size="sm" variant="glow" onClick={() => handleAuthClick('register')}>
              Probar Premium 30 Días
            </Button>
          )}
        </nav>

        {/* Mobile menu button */}
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="md:hidden flex flex-col justify-center items-center w-8 h-8 rounded-lg hover:bg-slate-100 transition-colors border-none bg-transparent cursor-pointer"
          aria-label="Abrir menú"
          aria-expanded={isOpen}
        >
          <span className={`block w-5 h-0.5 bg-slate-800 transition-transform duration-300 ${isOpen ? "rotate-45 translate-y-1" : "-translate-y-1"}`} />
          <span className={`block w-5 h-0.5 bg-slate-800 transition-opacity duration-300 ${isOpen ? "opacity-0" : "opacity-100"}`} />
          <span className={`block w-5 h-0.5 bg-slate-800 transition-transform duration-300 ${isOpen ? "-rotate-45 -translate-y-1" : "translate-y-1"}`} />
        </button>
      </div>

      {/* Mobile Nav Drawer */}
      {isOpen && (
        <nav className="md:hidden absolute top-full left-0 w-full bg-white/95 backdrop-blur-xl border-b border-gray-200 py-6 px-5 flex flex-col gap-4 shadow-lg animate-fade-in" aria-label="Navegación móvil">
          {navLinks.map(({ label, href }) => (
            <a
              key={href}
              href={href}
              onClick={() => setIsOpen(false)}
              className="text-slate-700 font-semibold no-underline text-base py-3 px-2 border-b border-slate-50 hover:text-blue-600 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-blue-500 rounded transition-colors"
            >
              {label}
            </a>
          ))}
          <Button size="md" variant="glow" className="w-full mt-2" onClick={() => handleAuthClick('register')}>
            Probar Premium 30 Días
          </Button>
        </nav>
      )}

      {/* Back to Top Button */}
      {showBackToTop && (
        <button
          onClick={handleScrollToTop}
          className="fixed bottom-6 right-6 w-12 h-12 bg-blue-600/50 hover:bg-blue-600/70 text-white/70 hover:text-white rounded-full shadow-lg flex items-center justify-center transition-all duration-300 z-50 border-none cursor-pointer backdrop-blur-sm focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white"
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
