"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui";

export function Header() {
  const [isOpen, setIsOpen] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const handleAuthRedirect = () => {
    window.location.href = '/auth';
  };

  const handleScrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleScroll = () => {
      setShowBackToTop(window.scrollY > 300);
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const navLinks = [
    { label: "Funcionalidades", href: "#features" },
    { label: "Sustentabilidad", href: "#sustainability" },
    { label: "Precios", href: "#pricing" },
    { label: "Descargar", href: "#downloads" },
    { label: "FAQ", href: "#faq" },
  ];

  return (
    <header className="bg-white/85 backdrop-blur-xl sticky top-0 z-50 border-b border-gray-100/80 transition-all duration-300">
      <div className="max-w-6xl mx-auto px-5 py-4 flex justify-between items-center">
        {/* Logo */}
        <Link
          href="/"
          className="flex items-center gap-2.5 text-2xl font-black tracking-tight text-slate-900 no-underline group"
          aria-label="ByeBut - Inicio"
        >
          <div className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-violet-600 shadow-md group-hover:scale-105 transition-transform duration-300">
            <svg
              viewBox="0 0 100 100"
              xmlns="http://www.w3.org/2000/svg"
              className="w-5.5 h-5.5 text-white stroke-white"
              aria-hidden="true"
            >
              <circle
                cx="50"
                cy="50"
                r="42"
                fill="none"
                strokeWidth="8"
              />
              <path
                d="M35 50 L45 60 L68 37"
                strokeWidth="8"
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <span className="bg-gradient-to-r from-slate-900 to-slate-700 bg-clip-text text-transparent">
            ByeBut
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex gap-8 items-center" aria-label="Navegación principal">
          {navLinks.map(({ label, href }) => (
            <a
              key={href}
              href={href}
              className="text-slate-600 font-medium no-underline text-sm hover:text-blue-600 transition-colors"
            >
              {label}
            </a>
          ))}
          <Button size="sm" variant="glow" onClick={handleAuthRedirect}>
            Empezar gratis
          </Button>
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
              className="text-slate-700 font-semibold no-underline text-base py-2 border-b border-slate-50 hover:text-blue-600 transition-colors"
            >
              {label}
            </a>
          ))}
          <Button size="md" variant="glow" className="w-full mt-2" onClick={handleAuthRedirect}>
            Empezar gratis
          </Button>
        </nav>
      )}

      {/* Back to Top Button */}
      {showBackToTop && (
        <button
          onClick={handleScrollToTop}
          className="fixed bottom-8 right-8 w-12 h-12 bg-blue-600/30 hover:bg-blue-600 text-white/70 hover:text-white rounded-full shadow-lg flex items-center justify-center transition-all duration-300 z-50 border-none cursor-pointer backdrop-blur-sm"
          aria-label="Volver arriba"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-6 h-6">
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 10l7-7m0 0l7 7m-7-7v18" />
          </svg>
        </button>
      )}
    </header>
  );
}
