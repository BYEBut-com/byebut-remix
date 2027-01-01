'use client';

/**
 * HeroEditorialV2 — Hero asimétrico "Editorial Viva + Vitrina Cinética"
 *
 * Reemplaza a HeroAgentOrchestrator (jerga interna + paleta oscura genérica
 * + search bar sin funcionalidad). Acá:
 * - Fondo Papel Alabastro (#F6F3EC) con tipografía Fraunces editorial + vermellón (#E8451E).
 * - Buscador REAL navegable que filtra herramientas/rutas verificadas en vivo.
 * - Fotografía protagonista 4:5 (hero-editorial-main.png) con parallax GPU suave.
 * - Marquee editorial continuo en tinta obsidiana (#0F0E0D) con acentos lima (#B8F53C).
 */

import { useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, ArrowUpRight, Command, Pause, Play, Search } from 'lucide-react';
import { openOmniCommand } from '@/lib/chronos-engine';

interface QuickDestination {
  id: string;
  label: string;
  category: string;
  description: string;
  href: string;
  keywords: string;
}

const DESTINATIONS: QuickDestination[] = [
  {
    id: 'factcheck',
    label: 'FactCheck',
    category: 'Verificación',
    description: 'Consultá verificaciones factuales y fuentes disponibles.',
    href: '/factcheck',
    keywords: 'factcheck verificar noticias fuentes verdad api',
  },
  {
    id: 'tasacion',
    label: 'Tasación',
    category: 'Análisis',
    description: 'Valuación interactiva paso a paso de activos y dominios.',
    href: '/tasacion',
    keywords: 'tasacion valuacion precio inmueble dominio calculadora',
  },
  {
    id: 'carbon',
    label: 'Huella Carbono',
    category: 'Sostenibilidad',
    description: 'Herramientas de consulta sobre huella digital y reportes.',
    href: '/carbon',
    keywords: 'carbon co2 esg huella sostenibilidad ambiente',
  },
  {
    id: 'roi',
    label: 'ROI Energético',
    category: 'Ahorro',
    description: 'Estimá el impacto de pantallas inactivas según tus supuestos.',
    href: '/roi',
    keywords: 'roi energia ahorro factura kwh pantallas tv',
  },
  {
    id: 'studio',
    label: 'Studio',
    category: 'Creación',
    description: 'Flujos para generar y explorar proyectos desde el navegador.',
    href: '/studio',
    keywords: 'studio apps crear generar proyectos',
  },
  {
    id: 'video-studio',
    label: 'Video Studio',
    category: 'Creación',
    description: 'Producción y edición audiovisual dentro del ecosistema.',
    href: '/video-studio',
    keywords: 'video studio media editar producir audiovisual',
  },
  {
    id: 'orbita',
    label: 'Órbita',
    category: 'Visualización',
    description: 'Capa global de datos climáticos en 3D.',
    href: '/orbita',
    keywords: 'orbita clima 3d mapa globo datos',
  },
  {
    id: 'energy',
    label: 'Energy BEDS',
    category: 'Ahorro',
    description: 'Metodología de eficiencia energética para dispositivos.',
    href: '/energy',
    keywords: 'energy beds eficiencia smart tv dispositivos',
  },
  {
    id: 'enterprise',
    label: 'Empresas',
    category: 'Equipos',
    description: 'Propuesta y alcance modular para organizaciones.',
    href: '/enterprise',
    keywords: 'empresa equipo organizacion b2b gobernanza',
  },
  {
    id: 'developers',
    label: 'Developers & CLI',
    category: 'Builders',
    description: 'APIs, documentación y operación desde la terminal.',
    href: '/developers',
    keywords: 'developers api cli codigo terminal sdk',
  },
];

const MARQUEE_ITEMS = [
  'FactCheck',
  'Tasación',
  'Carbon',
  'ROI Energético',
  'Órbita 3D',
  'Studio',
  'Video Studio',
  'Energy BEDS',
  'ByeBut Agent',
  'ByeBut CLI',
  'Seguridad',
  'Empresas',
];

const FEATURED_CHIPS = [
  'FactCheck',
  'Tasación',
  'ROI Energético',
  'Video Studio',
  'Developers & CLI',
];

export function HeroEditorialV2() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [marqueePaused, setMarqueePaused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DESTINATIONS.slice(0, 5);
    return DESTINATIONS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.keywords.includes(q)
    );
  }, [query]);

  const showResults = focused && (query.trim().length > 0 || matches.length > 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (matches.length > 0 && query.trim().length > 0) {
      router.push(matches[0].href);
    } else {
      openOmniCommand();
    }
  };

  return (
    <>
      <section className="le-band-paper le-paper-grain relative pt-28 pb-16 sm:pt-32 sm:pb-20 lg:pt-36 lg:pb-24">
        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
            {/* Columna editorial (izquierda 7/12) */}
            <div className="lg:col-span-7 space-y-7">
              <div className="le-rise inline-flex items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.18em] text-[#5C564D]">
                <span
                  className="inline-block h-2 w-2 rounded-full bg-[#E8451E]"
                  aria-hidden="true"
                />
                <span>ByeBut · Cloud · Agent · CLI</span>
              </div>

              <h1 className="le-rise le-delay-1 font-editorial text-[clamp(2.85rem,6.1vw,5.4rem)] font-medium leading-[0.98] tracking-[-0.03em] text-[#141210]">
                ByeBut —{' '}
                <em className="italic font-normal text-[#E8451E]">
                  Tu tecnología. Tus reglas. Tus datos.
                </em>
              </h1>

              <p className="le-rise le-delay-2 max-w-xl text-base sm:text-lg leading-relaxed text-[#5C564D]">
                Conectá aplicaciones, dispositivos y agentes en una plataforma flexible. El
                procesamiento, el almacenamiento y las automatizaciones disponibles dependen del
                módulo y su configuración.
              </p>

              {/* Buscador REAL navegable */}
              <div className="le-rise le-delay-2 relative z-30 max-w-xl">
                <form
                  onSubmit={handleSubmit}
                  role="search"
                  aria-label="Explorar herramientas ByeBut"
                >
                  <div className="flex items-center gap-2 rounded-full border border-[#C8BFB0] bg-[#FAF8F4] pl-5 pr-2 py-2 shadow-[0_8px_28px_-16px_rgba(20,18,16,0.22)] focus-within:border-[#141210] transition-colors">
                    <Search className="w-4 h-4 text-[#5C564D] shrink-0" aria-hidden="true" />
                    <input
                      ref={inputRef}
                      id="hero-tool-search"
                      name="q"
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      onFocus={() => setFocused(true)}
                      onBlur={() => setTimeout(() => setFocused(false), 160)}
                      placeholder="Buscá FactCheck, Tasación, CLI..."
                      aria-label="Buscar herramienta o solución"
                      aria-expanded={showResults}
                      aria-controls="hero-search-results"
                      autoComplete="off"
                      className="w-full bg-transparent text-sm sm:text-[15px] text-[#141210] placeholder:text-[#7A7266] focus:outline-none py-1.5"
                    />
                    <button
                      type="button"
                      onClick={() => openOmniCommand()}
                      className="hidden sm:inline-flex items-center gap-1 rounded-full border border-[#DDD6C8] bg-[#EFEBE2] px-2.5 py-1 text-[11px] font-mono text-[#5C564D] hover:text-[#141210] hover:border-[#141210] transition-colors shrink-0"
                      aria-label="Abrir buscador rápido global"
                    >
                      <Command className="w-3 h-3" aria-hidden="true" />
                      <span>K</span>
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center rounded-full bg-[#141210] px-4 py-2 text-xs font-semibold text-[#F6F3EC] hover:bg-[#E8451E] transition-colors shrink-0"
                    >
                      Ir
                    </button>
                  </div>
                </form>

                {/* Resultados en vivo */}
                {showResults && (
                  <div
                    id="hero-search-results"
                    role="listbox"
                    className="absolute left-0 right-0 top-[calc(100%+8px)] z-30 rounded-2xl border border-[#DDD6C8] bg-[#FAF8F4] p-2 shadow-[0_24px_56px_-18px_rgba(20,18,16,0.26)]"
                  >
                    {matches.length === 0 ? (
                      <div className="px-4 py-3 text-sm text-[#5C564D] flex items-center justify-between gap-3">
                        <span>No encontramos &ldquo;{query}&rdquo; en el catálogo rápido.</span>
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            openOmniCommand();
                          }}
                          className="text-xs font-semibold text-[#E8451E] underline shrink-0"
                        >
                          Buscar global
                        </button>
                      </div>
                    ) : (
                      matches.slice(0, 6).map((item) => (
                        <Link
                          key={item.id}
                          href={item.href}
                          role="option"
                          className="flex items-start justify-between gap-4 rounded-xl px-3.5 py-2.5 hover:bg-[#EFEBE2] transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-[#141210]">
                                {item.label}
                              </span>
                              <span className="font-mono text-[10px] uppercase tracking-wider text-[#5C564D]">
                                {item.category}
                              </span>
                            </div>
                            <p className="text-xs text-[#5C564D] mt-0.5 truncate">
                              {item.description}
                            </p>
                          </div>
                          <ArrowUpRight
                            className="w-4 h-4 text-[#E8451E] shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                        </Link>
                      ))
                    )}
                  </div>
                )}

                {/* Atajos rápidos */}
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-[#7A7266] mr-1">
                    Populares:
                  </span>
                  {FEATURED_CHIPS.map((label) => {
                    const dest = DESTINATIONS.find((d) => d.label === label);
                    if (!dest) return null;
                    return (
                      <Link
                        key={dest.id}
                        href={dest.href}
                        className="rounded-full border border-[#DDD6C8] bg-transparent px-2.5 py-1 text-[11px] font-medium text-[#5C564D] hover:border-[#141210] hover:bg-[#EFEBE2] hover:text-[#141210] transition-colors"
                      >
                        {dest.label}
                      </Link>
                    );
                  })}
                </div>
              </div>

              {/* CTAs */}
              <div className="le-rise le-delay-3 flex flex-wrap items-center gap-x-7 gap-y-4 pt-1">
                <Link href="/signup" className="le-btn-primary text-sm sm:text-[15px]">
                  <span>Empezar gratis</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <a
                  href="#vitrina"
                  className="le-link-underline text-sm sm:text-[15px] text-[#141210] hover:text-[#E8451E] transition-colors"
                >
                  <span>Explorar herramientas</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Columna fotográfica (derecha 5/12) */}
            <div className="lg:col-span-5 relative le-rise le-delay-2">
              <div className="relative mx-auto max-w-md lg:max-w-none">
                {/* Marco editorial principal */}
                <div className="relative aspect-[4/5] w-full overflow-hidden rounded-[2rem] border border-[#DDD6C8] bg-[#EFEBE2] shadow-[0_32px_70px_-30px_rgba(20,18,16,0.35)]">
                  <Image
                    src="/images/landing-v2/hero-editorial-main.jpg"
                    alt="Composición editorial con laptop, cuaderno de lino, lapicera y pisapapeles bermellón sobre papel cálido"
                    fill
                    priority
                    sizes="(max-width: 1024px) 100vw, 42vw"
                    className="object-cover le-scroll-parallax"
                  />
                  {/* Sombra inferior sutil para legibilidad del pie editorial */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#141210]/70 via-[#141210]/20 to-transparent"
                  />
                  <span className="absolute top-5 right-5 rounded-full bg-[#B8F53C] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#0F0E0D] shadow-sm">
                    Live
                  </span>
                  <div className="absolute bottom-5 left-5 right-5 text-[#FAF8F4]">
                    <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#F6F3EC]/80">
                      Edición actual
                    </p>
                    <p className="font-editorial italic text-xl leading-tight">
                      Control digital con calma
                    </p>
                  </div>
                </div>

                {/* Nota editorial flotante superior izquierda */}
                <Link
                  href="/factcheck"
                  className="le-card-lift hidden sm:flex items-center gap-3 absolute -left-8 top-10 rounded-2xl border border-[#DDD6C8] bg-[#FAF8F4]/95 backdrop-blur-sm px-4 py-3 shadow-[0_18px_40px_-20px_rgba(20,18,16,0.28)]"
                >
                  <span
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E8451E]/12 text-[#E8451E] font-mono text-xs font-bold"
                    aria-hidden="true"
                  >
                    FC
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-[#141210] leading-tight">FactCheck</p>
                    <p className="text-[11px] text-[#5C564D] leading-tight">Fuentes verificables</p>
                  </div>
                </Link>

                {/* Nota editorial flotante inferior derecha */}
                <Link
                  href="/api/download/agent/windows"
                  className="le-card-lift hidden sm:flex items-center gap-3 absolute -right-5 -bottom-5 rounded-2xl border border-[#2A2622] bg-[#0F0E0D] px-4 py-3 text-[#F6F3EC] shadow-[0_18px_40px_-18px_rgba(15,14,13,0.5)]"
                >
                  <span className="h-2 w-2 rounded-full bg-[#B8F53C] shrink-0" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-semibold leading-tight">ByeBut Agent</p>
                    <p className="text-[11px] text-[#B0A89C] leading-tight">
                      Disponible para Windows
                    </p>
                  </div>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Marquee editorial continuo (energía Envato sobre banda obsidiana) */}
      <div
        className="le-band-obsidian le-marquee-viewport relative border-y border-[#2A2622] overflow-hidden py-4 flex items-center"
        aria-label="Herramientas del ecosistema ByeBut"
      >
        <div
          className="le-marquee-track items-center gap-8"
          style={marqueePaused ? { animationPlayState: 'paused' } : undefined}
        >
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
            <div
              key={`${item}-${idx}`}
              aria-hidden={idx >= MARQUEE_ITEMS.length}
              className="flex items-center gap-8 shrink-0"
            >
              <span className="font-editorial italic text-xl sm:text-2xl text-[#F6F3EC] tracking-tight">
                {item}
              </span>
              <span
                className="inline-block h-1.5 w-1.5 rounded-full bg-[#B8F53C]"
                aria-hidden="true"
              />
            </div>
          ))}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-[5] w-20 bg-gradient-to-l from-[#0F0E0D] via-[#0F0E0D]/90 to-transparent"
        />
        <button
          type="button"
          onClick={() => setMarqueePaused((p) => !p)}
          aria-label={
            marqueePaused ? 'Reanudar cinta de herramientas' : 'Pausar cinta de herramientas'
          }
          className="absolute right-3 top-1/2 -translate-y-1/2 z-10 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#3A342E] bg-[#0F0E0D] text-[#F6F3EC] hover:border-[#B8F53C] hover:text-[#B8F53C] transition-colors shadow-md"
        >
          {marqueePaused ? (
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Pause className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>
      </div>
    </>
  );
}
