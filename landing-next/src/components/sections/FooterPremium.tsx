import Link from 'next/link';

export function FooterPremium() {
  return (
    <footer className="bg-slate-900 text-white py-12">
      <div className="max-w-6xl mx-auto px-5">
        <div className="grid md:grid-cols-4 gap-8 mb-8">
          <div>
            <h3 className="text-lg font-semibold mb-4">Segmentos</h3>
            <ul className="space-y-2">
              <li>
                <Link href="/families" className="text-slate-400 hover:text-white focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white rounded px-1 py-1 inline-block transition-colors no-underline">
                  Familias
                </Link>
              </li>
              <li>
                <Link href="/schools" className="text-slate-400 hover:text-white focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white rounded px-1 py-1 inline-block transition-colors no-underline">
                  Escuelas
                </Link>
              </li>
              <li>
                <Link href="/enterprise" className="text-slate-400 hover:text-white focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white rounded px-1 py-1 inline-block transition-colors no-underline">
                  Empresas
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-lg font-semibold mb-4">Recursos</h3>
            <ul className="space-y-2">
              <li>
                <Link href="/about" className="text-slate-400 hover:text-white focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white rounded px-1 py-1 inline-block transition-colors no-underline">
                  Sobre Nosotros
                </Link>
              </li>
              <li>
                <Link href="/contact" className="text-slate-400 hover:text-white focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white rounded px-1 py-1 inline-block transition-colors no-underline">
                  Contacto
                </Link>
              </li>
              <li>
                <Link href="/blog" className="text-slate-400 hover:text-white focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white rounded px-1 py-1 inline-block transition-colors no-underline">
                  Blog
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-lg font-semibold mb-4">Legal</h3>
            <ul className="space-y-2">
              <li>
                <Link href="/privacy" className="text-slate-400 hover:text-white focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white rounded px-1 py-1 inline-block transition-colors no-underline">
                  Privacidad
                </Link>
              </li>
              <li>
                <Link href="/terms" className="text-slate-400 hover:text-white focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white rounded px-1 py-1 inline-block transition-colors no-underline">
                  Términos
                </Link>
              </li>
              <li>
                <Link href="/security" className="text-slate-400 hover:text-white focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white rounded px-1 py-1 inline-block transition-colors no-underline">
                  Seguridad
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-lg font-semibold mb-4">Soporte</h3>
            <ul className="space-y-2">
              <li>
                <Link href="/contact" className="text-slate-400 hover:text-white focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white rounded px-1 py-1 inline-block transition-colors no-underline">
                  Ayuda
                </Link>
              </li>
              <li>
                <Link href="/dashboard" className="text-slate-400 hover:text-white focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white rounded px-1 py-1 inline-block transition-colors no-underline">
                  Dashboard
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-800 pt-8 text-center text-slate-400 text-sm">
          <p>© 2026 ByeBut. Todos los derechos reservados.</p>
        </div>
      </div>
    </footer>
  );
}