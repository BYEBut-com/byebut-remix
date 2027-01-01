'use client';

/**
 * VitrinaShowcase — Vitrina interactiva estilo Envato sobre banda obsidiana (#0F0E0D)
 *
 * Tabs reales por categoría que filtran herramientas públicas verificadas
 * (cero links a /dashboard/* ni rutas inexistentes). Grilla asimétrica con
 * imágenes ilustrativas de `/images/landing-v2/`.
 */

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';

type CategoryKey = 'all' | 'home' | 'analysis' | 'create' | 'dev';

interface ShowcaseItem {
  id: string;
  name: string;
  tag: string;
  description: string;
  href: string;
  image?: string;
  imageAlt?: string;
  poster?: { eyebrow: string; metric: string; caption: string; tone: 'vermilion' | 'lime' };
  categories: Exclude<CategoryKey, 'all'>[];
  featured?: boolean;
}

const TABS: { id: CategoryKey; label: string }[] = [
  { id: 'all', label: 'Todo' },
  { id: 'home', label: 'Hogar y energía' },
  { id: 'analysis', label: 'Análisis y ESG' },
  { id: 'create', label: 'Crear' },
  { id: 'dev', label: 'Developers' },
];

const ITEMS: ShowcaseItem[] = [
  {
    id: 'factcheck',
    name: 'FactCheck',
    tag: 'Herramienta especializada',
    description:
      'Explorá verificaciones factuales y las fuentes disponibles para cada consulta, en web o API.',
    href: '/factcheck',
    image: '/images/landing-v2/showcase-factcheck.jpg',
    imageAlt: 'Hojas de papel prensa, lupa de latón y cinta bermellón sobre mesa crema',
    categories: ['analysis'],
    featured: true,
  },
  {
    id: 'studio',
    name: 'Studio & Video',
    tag: 'Depende del servicio',
    description:
      'Explorá el flujo de Studio. La disponibilidad de generación depende de los servicios conectados.',
    href: '/studio',
    image: '/images/landing-v2/showcase-studio.jpg',
    imageAlt: 'Collage editorial de papel rasgado, fotogramas 35mm y discos translúcidos bermellón',
    categories: ['create'],
  },
  {
    id: 'energy',
    name: 'ROI Energético & BEDS',
    tag: 'Estimación',
    description:
      'Estimá el consumo de pantallas inactivas y consultá la metodología de eficiencia energética.',
    href: '/roi',
    poster: {
      eyebrow: 'BEDS · Consumo',
      metric: 'kWh',
      caption: 'Estimá pantallas inactivas según tus propios supuestos.',
      tone: 'vermilion',
    },
    categories: ['home', 'analysis'],
  },
  {
    id: 'orbita',
    name: 'Órbita 3D',
    tag: 'Visualización',
    description:
      'Visualización climática; la fuente y actualización de los datos dependen del servicio conectado.',
    href: '/orbita',
    image: '/images/landing-v2/showcase-orbita.jpg',
    imageAlt: 'Horizonte planetario iluminado con sutil arco atmosférico lima sobre fondo oscuro',
    categories: ['analysis', 'create'],
  },
  {
    id: 'cli',
    name: 'ByeBut CLI & APIs',
    tag: 'Integraciones',
    description:
      'Consultá la documentación pública para verificar endpoints, límites, disponibilidad y flujo de datos antes de integrar.',
    href: '/developers',
    image: '/images/hero-home.svg',
    imageAlt: 'Escena BSRE del panel unificado de ByeBut CLI y APIs',
    categories: ['dev'],
    featured: true,
  },
];

const QUICK_LINKS = [
  { label: 'Tasación', href: '/tasacion' },
  { label: 'Carbon', href: '/carbon' },
  { label: 'ESG', href: '/esg' },
  { label: 'Health', href: '/health' },
  { label: 'Education', href: '/education' },
  { label: 'Video Studio', href: '/video-studio' },
  { label: 'Energy BEDS', href: '/energy' },
  { label: 'Games', href: '/games' },
  { label: 'Eco Timing', href: '/eco-timing' },
  { label: 'Seguridad', href: '/security' },
  { label: 'Para negocios', href: '/for-business' },
];

export function VitrinaShowcase() {
  const [active, setActive] = useState<CategoryKey>('all');

  const filtered =
    active === 'all' ? ITEMS : ITEMS.filter((item) => item.categories.includes(active));

  return (
    <section
      id="vitrina"
      className="le-band-obsidian relative py-20 sm:py-28 border-b border-[#2A2622]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Encabezado asimétrico */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 mb-12">
          <div className="max-w-2xl">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#B8F53C] mb-3">
              Vitrina del ecosistema
            </p>
            <h2 className="font-editorial text-4xl sm:text-5xl lg:text-[3.75rem] font-medium tracking-[-0.03em] leading-[1.02] text-[#F6F3EC]">
              Explorá las superficies y{' '}
              <em className="italic font-normal text-[#E8451E]">sus condiciones.</em>
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#B0A89C]">
              Las tarjetas combinan módulos y herramientas especializadas. La etiqueta de cada una
              aclara si muestra una estimación, una visualización o una función sujeta a servicios
              conectados.
            </p>
          </div>

          {/* Tabs de filtro reales */}
          <div
            role="tablist"
            aria-label="Filtrar herramientas por categoría"
            className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0"
          >
            {TABS.map((tab) => {
              const isSelected = active === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActive(tab.id)}
                  className={`whitespace-nowrap shrink-0 rounded-full px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors ${
                    isSelected
                      ? 'bg-[#B8F53C] text-[#0F0E0D] font-semibold'
                      : 'border border-[#2A2622] text-[#B0A89C] hover:border-[#F6F3EC]/40 hover:text-[#F6F3EC]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Grilla editorial asimétrica */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((item) => {
            const spanClass = active === 'all' && item.featured ? 'lg:col-span-2' : 'lg:col-span-1';
            const aspectClass =
              active === 'all' && item.featured ? 'aspect-[16/9] lg:aspect-[16/8]' : 'aspect-[4/3]';
            return (
              <Link
                key={item.id}
                href={item.href}
                className={`group le-card-lift relative flex flex-col overflow-hidden rounded-3xl border border-[#2A2622] bg-[#171513] hover:border-[#B8F53C]/50 ${spanClass}`}
              >
                <div className={`relative w-full overflow-hidden bg-[#1D1B18] ${aspectClass}`}>
                  {item.image ? (
                    <>
                      <Image
                        src={item.image}
                        alt={item.imageAlt ?? item.name}
                        fill
                        sizes={
                          item.featured
                            ? '(max-width: 1024px) 100vw, 66vw'
                            : '(max-width: 1024px) 100vw, 33vw'
                        }
                        className="object-cover le-img-zoom"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-[#171513]/70 via-transparent to-transparent"
                      />
                      <span className="absolute bottom-3 left-3 rounded-full bg-[#0F0E0D]/80 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-white">
                        Imagen ilustrativa
                      </span>
                    </>
                  ) : (
                    <div
                      className={`flex h-full w-full flex-col justify-between p-6 sm:p-7 ${
                        item.poster?.tone === 'lime'
                          ? 'bg-[#B8F53C] text-[#0F0E0D]'
                          : 'bg-[#E8451E] text-[#FAF8F4]'
                      }`}
                    >
                      <span className="self-end font-mono text-[10px] uppercase tracking-[0.18em] opacity-80">
                        {item.poster?.eyebrow}
                      </span>
                      <div>
                        <p className="font-editorial italic text-6xl sm:text-7xl leading-none tracking-[-0.04em]">
                          {item.poster?.metric}
                        </p>
                        <p className="mt-2 text-xs sm:text-sm font-medium opacity-90 max-w-[16rem]">
                          {item.poster?.caption}
                        </p>
                      </div>
                    </div>
                  )}
                  <span
                    className={`absolute top-4 left-4 rounded-full px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] ${
                      item.image
                        ? 'bg-[#0F0E0D]/80 backdrop-blur-sm border border-white/10 text-[#B8F53C]'
                        : 'bg-[#0F0E0D] text-[#F6F3EC]'
                    }`}
                  >
                    {item.tag}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between p-6">
                  <div>
                    <div className="flex items-start justify-between gap-4">
                      <h3 className="font-editorial text-2xl sm:text-[1.7rem] font-medium tracking-tight text-[#F6F3EC] group-hover:text-[#B8F53C] transition-colors">
                        {item.name}
                      </h3>
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#2A2622] text-[#F6F3EC] group-hover:bg-[#E8451E] group-hover:border-[#E8451E] transition-colors"
                        aria-hidden="true"
                      >
                        <ArrowUpRight className="w-4 h-4" />
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-[#B0A89C] max-w-xl">
                      {item.description}
                    </p>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>

        {/* Índice compacto de todas las superficies públicas restantes */}
        <div className="mt-12 pt-8 border-t border-[#2A2622] flex flex-col md:flex-row md:items-center justify-between gap-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#B0A89C] shrink-0">
            Más superficies públicas
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
            {QUICK_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="le-link-underline text-sm text-[#F6F3EC] hover:text-[#B8F53C] transition-colors"
              >
                {link.label}
              </Link>
            ))}
          </div>
          <Link
            href="/demo"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#B8F53C] hover:text-[#F6F3EC] transition-colors shrink-0"
          >
            <span>Ver demos</span>
            <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
