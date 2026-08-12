"use client";

import Link from "next/link";

const productLinks = [
  { label: "Funcionalidades", href: "#features" },
  { label: "Precios", href: "#pricing" },
  { label: "Seguridad E2E", href: "/security" },
  { label: "Roadmap Q4", href: "/roadmap" },
];

const companyLinks = [
  { label: "Sobre Nosotros", href: "/about" },
  { label: "Prensa", href: "/press" },
  { label: "Blog", href: "/blog" },
  { label: "Contacto", href: "/contact" },
];

const legalLinks = [
  { label: "Privacidad Local-First", href: "/privacy" },
  { label: "Términos de Servicio", href: "/terms" },
  { label: "Cookies y Rastreo", href: "/cookies" },
  { label: "Comunicaciones", href: "/communications" },
  { label: "Política de Reembolso", href: "/refund-policy" },
  { label: "GDPR/CCPA", href: "/gdpr" },
  { label: "Protección Infantil (COPPA)", href: "/coppa" },
];

export function Footer() {
  return (
    <footer className="bg-slate-950 text-white pt-20 pb-10 overflow-hidden relative">
      {/* Background ambient light */}
      <div className="absolute bottom-0 right-0 w-[300px] h-[300px] bg-blue-500/5 rounded-full blur-[80px]" />
      
      <div className="max-w-6xl mx-auto px-5 relative z-10">
        
        {/* Footer Top Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-12 pb-16">
          
          {/* Brand Info Column */}
          <div className="lg:col-span-4">
            <Link
              href="/"
              className="flex items-center gap-2.5 text-2xl font-black tracking-tight text-white no-underline mb-6 group inline-block"
              aria-label="ByeBut - Inicio"
            >
              <div className="relative flex items-center justify-center w-8 h-8 rounded-lg bg-gradient-to-tr from-blue-600 to-violet-600 shadow-md group-hover:scale-105 transition-transform duration-300">
                <svg
                  viewBox="0 0 100 100"
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-4.5 h-4.5 text-white stroke-white"
                  aria-hidden="true"
                >
                  <circle cx="50" cy="50" r="42" fill="none" strokeWidth="8" />
                  <path d="M35 50 L45 60 L68 37" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <span className="bg-gradient-to-r from-white to-slate-300 bg-clip-text text-transparent">
                ByeBut
              </span>
            </Link>
            
            <p className="text-slate-400 text-sm leading-relaxed mb-6">
              La plataforma de bienestar digital diseñada bajo arquitectura Local-First. Todo el control, cero datos en la nube.
            </p>
            
            {/* Social Media Links */}
            <div className="flex gap-4">
              <a href="https://x.com/byebut" className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 flex items-center justify-center text-slate-450 hover:text-white transition-colors" aria-label="Síguenos en X / Twitter">
                <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
              </a>
              <a href="https://github.com/byebut" className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 flex items-center justify-center text-slate-450 hover:text-white transition-colors" aria-label="Repositorio de GitHub">
                <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>
              </a>
            </div>
          </div>

          {/* Navigation Links Columns */}
          <div className="lg:col-span-2 md:col-span-1">
            <h4 className="text-sm font-extrabold text-white tracking-wider uppercase mb-5">Producto</h4>
            <ul className="space-y-3 p-0 list-none m-0">
              {productLinks.map(({ label, href }) => (
                <li key={label}>
                  <Link href={href} className="text-slate-400 text-sm no-underline hover:text-white transition-colors">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-2 md:col-span-1">
            <h4 className="text-sm font-extrabold text-white tracking-wider uppercase mb-5">Compañía</h4>
            <ul className="space-y-3 p-0 list-none m-0">
              {companyLinks.map(({ label, href }) => (
                <li key={label}>
                  <Link href={href} className="text-slate-400 text-sm no-underline hover:text-white transition-colors">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-2 md:col-span-1">
            <h4 className="text-sm font-extrabold text-white tracking-wider uppercase mb-5">Legales</h4>
            <ul className="space-y-3 p-0 list-none m-0">
              {legalLinks.map(({ label, href }) => (
                <li key={label}>
                  <Link href={href} className="text-slate-400 text-sm no-underline hover:text-white transition-colors">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Newsletter Column */}
          <div className="lg:col-span-2 md:col-span-1">
            <h4 className="text-sm font-extrabold text-white tracking-wider uppercase mb-5">Novedades</h4>
            <p className="text-xs text-slate-450 leading-relaxed mb-4">
              Suscribite para enterarte de actualizaciones y del lanzamiento en iOS.
            </p>
            <form className="flex flex-col gap-2" onSubmit={(e) => e.preventDefault()}>
              <input
                type="email"
                id="newsletter-email"
                name="email"
                placeholder="tu@email.com"
                required
                autoComplete="email"
                className="px-3.5 py-2.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-350 text-xs focus:outline-none focus:border-slate-700 placeholder-slate-600 transition-colors w-full"
              />
              <button
                type="submit"
                className="px-3.5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs cursor-pointer border-none transition-colors w-full text-center"
              >
                Suscribirme
              </button>
            </form>
          </div>

        </div>

        {/* Bottom copyright section */}
        <div className="border-t border-slate-900 pt-8 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs text-slate-500">
          <p>&copy; {new Date().getFullYear()} ByeBut Remix. Todos los derechos reservados.</p>
          <div className="flex items-center gap-1.5 text-slate-600">
            <span>Hecho con</span>
            <span className="text-red-500">❤️</span>
            <span>para el futuro familiar.</span>
          </div>
        </div>

      </div>
    </footer>
  );
}
