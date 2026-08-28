import Link from 'next/link';
import Logo from '@/components/brand/brand/Logo';

type Segment = 'families' | 'schools' | 'enterprise';

interface FooterPremiumProps {
  segment?: Segment;
}

const SEGMENT_SECTIONS = {
  families: {
    label: 'Familias',
    resources: [
      { label: 'Guía de Padres', href: '/resources/parenting-guide' },
      { label: 'Reportes de Progreso', href: '/resources/reports' },
      { label: 'Comunidad de Padres', href: '/community' },
      { label: 'FAQ Familias', href: '/faq/families' },
    ],
  },
  schools: {
    label: 'Escuelas',
    resources: [
      { label: 'Guía Docente', href: '/resources/teacher-guide' },
      { label: 'Reportes Institucionales', href: '/resources/institutional-reports' },
      { label: 'Integración LMS', href: '/integrations/lms' },
      { label: 'FAQ Escuelas', href: '/faq/schools' },
    ],
  },
  enterprise: {
    label: 'Empresas',
    resources: [
      { label: 'Guía de Administradores', href: '/resources/admin-guide' },
      { label: 'Reportes ESG', href: '/resources/esg-reports' },
      { label: 'Integraciones', href: '/integrations' },
      { label: 'FAQ Empresas', href: '/faq/enterprise' },
    ],
  },
};

export function FooterPremium({ segment = 'families' }: FooterPremiumProps) {
  const segmentConfig = SEGMENT_SECTIONS[segment];
  
  return (
    <footer className="bg-[#0D1117] text-white">
      {/* Main Footer Content */}
      <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12 py-12">
        <div className="grid md:grid-cols-2 lg:grid-cols-5 gap-8 mb-8">
          {/* Brand */}
          <div className="lg:col-span-2">
            <Link href="/" className="mb-6 inline-block no-underline">
              <Logo variant="full" size={32} theme="white" />
            </Link>
            <p className="text-[#4B5563] text-sm mb-6 max-w-xs">
              Bienestar digital para familias, escuelas y empresas.
              Soluciones sofisticadas que mejoran tu vida digital.
            </p>
            {/* Social Links */}
            <div className="flex gap-4">
              <a href="https://x.com/byebut" target="_blank" rel="noopener noreferrer" className="w-10 h-10 rounded-full bg-[#161B22] hover:bg-[#238636] flex items-center justify-center transition-all duration-300 ease-out hover:-translate-y-1 hover:scale-110 active:scale-100 active:translate-y-0" aria-label="Síguenos en X">
                <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
              </a>
              <a href="https://www.reddit.com/r/byebut" target="_blank" rel="noopener noreferrer" className="w-10 h-10 rounded-full bg-[#161B22] hover:bg-[#C9A227] flex items-center justify-center transition-all duration-300 ease-out hover:-translate-y-1 hover:scale-110 active:scale-100 active:translate-y-0" aria-label="Únete a Reddit">
                <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.553-.8 3.747c.56.166 1.067.476 1.497.906.588.59 1.31.906 2.056.906 2.244 0 3.265-1.34 3.265-3.485 0-2.364-1.31-3.433-3.519-3.433zM8.956 17.691c-1.87 0-3.433-1.56-3.433-3.485 0-1.773 1.365-3.24 3.192-3.409l2.668-.569-.755 3.555c-.502.111-.972.317-1.381.613-.634.477-1.077 1.16-1.077 1.983 0 1.81 1.466 3.277 3.276 3.277 1.709 0 3.176-1.467 3.277-3.277l2.686-.568c-.11.995-.972 1.925-2.146 2.284-1.32.416-2.686.568-4.052.568zM15.94 12.25c-.688 0-1.249.561-1.249 1.25 0 .688.561 1.249 1.249 1.249.688 0 1.249-.561 1.249-1.25 0-.688-.561-1.249-1.249-1.249zm-6.243 0c-.688 0-1.249.561-1.249 1.25 0 .688.561 1.249 1.249 1.249.688 0 1.249-.561 1.249-1.25 0-.688-.561-1.249-1.249-1.249zm6.88 3.485c0 1.81-1.467 3.277-3.277 3.277-1.811 0-3.277-1.467-3.277-3.277 0-1.81 1.466-3.277 3.277-3.277 1.81 0 3.277 1.467 3.277 3.277zm-7.53 0c0 1.81-1.467 3.277-3.276 3.277-1.811 0-3.277-1.467-3.277-3.277 0-1.81 1.466-3.277 3.277-3.277 1.81 0 3.276 1.467 3.276 3.277z" />
                </svg>
              </a>
              <a href="https://www.tiktok.com/@byebut" target="_blank" rel="noopener noreferrer" className="w-10 h-10 rounded-full bg-[#161B22] hover:bg-[#1A5F1A] flex items-center justify-center transition-all duration-300 ease-out hover:-translate-y-1 hover:scale-110 active:scale-100 active:translate-y-0" aria-label="Síguenos en TikTok">
                <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93v6.16c0 2.52-1.12 4.84-2.9 6.34-1.71 1.45-4.13 2.08-6.35 1.63-2.64-.54-4.78-2.57-5.96-5.11-1.16-2.5-1.16-5.36 0-7.86 1.18-2.54 3.32-4.57 5.96-5.11 1.4-.3 2.85-.43 4.28-.39l-.05-5.63zm3.97 9.09c-1.66 0-3.01 1.35-3.01 3.01 0 1.66 1.35 3.01 3.01 3.01 1.66 0 3.01-1.35 3.01-3.01 0-1.66-1.35-3.01-3.01-3.01z" />
                </svg>
              </a>
              <a href="https://discord.gg/byebut" target="_blank" rel="noopener noreferrer" className="w-10 h-10 rounded-full bg-[#161B22] hover:bg-[#238636] flex items-center justify-center transition-all duration-300 ease-out hover:-translate-y-1 hover:scale-110 active:scale-100 active:translate-y-0" aria-label="Únete a Discord">
                <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                </svg>
              </a>
            </div>
          </div>

          {/* Segmentos */}
          <div>
            <h3 className="text-lg font-semibold mb-4 text-white">Segmentos</h3>
            <ul className="space-y-2">
              <li>
                <Link href="/families" className="text-[#6B7280] hover:text-white transition-all duration-150 ease-out hover:-translate-y-0.5 active:translate-y-0 no-underline block">
                  Familias
                </Link>
              </li>
              <li>
                <Link href="/schools" className="text-[#4B5563] hover:text-white transition-colors no-underline block">
                  Escuelas
                </Link>
              </li>
              <li>
                <Link href="/enterprise" className="text-[#4B5563] hover:text-white transition-colors no-underline block">
                  Empresas
                </Link>
              </li>
            </ul>
          </div>

          {/* Sección Contextual por Segmento */}
          <div>
            <h3 className="text-lg font-semibold mb-4 text-white">{segmentConfig.label}</h3>
            <ul className="space-y-2">
              {segmentConfig.resources.map(({ label: resLabel, href: resHref }) => (
                <li key={resHref}>
                  <Link href={resHref} className="text-[#4B5563] hover:text-white transition-colors no-underline block">
                    {resLabel}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Legal */}
          <div>
            <h3 className="text-lg font-semibold mb-4 text-white">Legal</h3>
            <ul className="space-y-2">
              <li>
                <Link href="/privacy" className="text-[#4B5563] hover:text-white transition-colors no-underline block">
                  Privacidad
                </Link>
              </li>
              <li>
                <Link href="/terms" className="text-[#4B5563] hover:text-white transition-colors no-underline block">
                  Términos
                </Link>
              </li>
              <li>
                <Link href="/security" className="text-[#4B5563] hover:text-white transition-colors no-underline block">
                  Seguridad
                </Link>
              </li>
            </ul>
          </div>

          {/* Soporte */}
          <div>
            <h3 className="text-lg font-semibold mb-4 text-white">Soporte</h3>
            <ul className="space-y-2">
              <li>
                <Link href="/contact" className="text-[#4B5563] hover:text-white transition-colors no-underline block">
                  Ayuda
                </Link>
              </li>
              <li>
                <Link href="/dashboard" className="text-[#4B5563] hover:text-white transition-colors no-underline block">
                  Dashboard
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom */}
        <div className="border-t border-[#161B22] pt-8 text-center text-[#4B5563] text-sm">
          <p>© 2026 ByeBut. Todos los derechos reservados.</p>
        </div>
      </div>
    </footer>
  );
}
