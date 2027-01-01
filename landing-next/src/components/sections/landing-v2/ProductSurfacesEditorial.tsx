'use client';

/**
 * ProductSurfacesEditorial — recorrido por las superficies web, de escritorio y CLI
 * con límites visibles sobre disponibilidad y alcance.
 */

import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { InfoHint } from '@/components/ui/InfoHint';

interface SurfaceItem {
  id: string;
  index: string;
  badge: string;
  status: string;
  title: string;
  tagline: string;
  description: string;
  bullets: string[];
  cta: string;
  href: string;
  image: string;
  imageAlt: string;
  hintTitle: string;
  hintBody: string;
  hintHref?: string;
}

const SURFACES: SurfaceItem[] = [
  {
    id: 'cloud',
    index: 'A',
    badge: 'Web · API',
    status: 'Alcance por módulo',
    title: 'ByeBut Cloud',
    tagline: 'Superficie web para los módulos de ByeBut',
    description:
      'La disponibilidad de cada módulo y el tratamiento de datos dependen de su configuración. Revisá la ficha correspondiente antes de usarlo.',
    bullets: [
      'Revisá el alcance disponible en cada módulo',
      'Consultá la documentación antes de integrar APIs',
      'Verificá el flujo de datos en el Centro de transparencia',
    ],
    cta: 'Explorar las demos',
    href: '/demo',
    image: '/images/landing-v2/showcase-cloud.jpg',
    imageAlt: 'Escritorio minimalista luminoso con laptop y taza terracota sobre pared crema',
    hintTitle: 'Modalidad de datos',
    hintBody:
      'El procesamiento y almacenamiento dependen del modo elegido y del módulo. Revisá el Centro de transparencia.',
    hintHref: '/privacy-center',
  },
  {
    id: 'agent',
    index: 'B',
    badge: 'Windows',
    status: 'Estado a confirmar',
    title: 'ByeBut Agent',
    tagline: 'Aplicación de escritorio para Windows',
    description:
      'Antes de instalarlo, consultá el alcance, los permisos y las condiciones de uso publicados para esta aplicación.',
    bullets: [
      'Revisá los requisitos de instalación',
      'Confirmá qué datos procesa y envía',
      'Consultá la política de seguridad',
    ],
    cta: 'Revisar seguridad y permisos',
    href: '/security',
    image: '/images/landing-v2/showcase-agent.jpg',
    imageAlt: 'Rincón de estudio luminoso con monitor y lámpara bermellón en hogar moderno',
    hintTitle: 'Antes de instalar',
    hintBody:
      'Revisá el alcance y las prácticas de seguridad antes de instalar software en tu equipo.',
    hintHref: '/security',
  },
  {
    id: 'cli',
    index: 'C',
    badge: 'Developers · Scripting',
    status: 'Ver endpoints y límites',
    title: 'ByeBut CLI',
    tagline: 'Interfaz de línea de comandos',
    description:
      'La documentación pública describe integraciones disponibles. Verificá endpoints, límites y flujo de datos antes de integrarla.',
    bullets: [
      'Consultá la referencia de API y CLI',
      'Verificá la disponibilidad de los servicios',
      'Revisá los límites aplicables a tu integración',
    ],
    cta: 'Ver documentación',
    href: '/developers',
    image: '/images/landing-v2/showcase-cli.jpg',
    imageAlt: 'Detalle de teclas mecánicas negro mate con línea sutil lima editorial',
    hintTitle: 'Integraciones',
    hintBody:
      'Antes de integrar, confirmá endpoints, límites y tratamiento de datos en la documentación.',
    hintHref: '/developers',
  },
];

export function ProductSurfacesEditorial() {
  return (
    <section className="le-band-stone relative py-20 sm:py-28 border-b border-[#DDD6C8]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mb-16">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#5C564D] mb-3">
            Superficies de ByeBut
          </p>
          <h2 className="font-editorial text-4xl sm:text-5xl lg:text-[3.5rem] font-medium tracking-[-0.03em] leading-[1.03] text-[#141210]">
            Web, escritorio <em className="italic font-normal text-[#E8451E]">y terminal.</em>
          </h2>
        </div>

        <div className="space-y-16 sm:space-y-24">
          {SURFACES.map((surface, idx) => {
            const reversed = idx % 2 === 1;
            return (
              <div
                key={surface.id}
                className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center"
              >
                {/* Imagen */}
                <div className={`lg:col-span-7 ${reversed ? 'lg:order-2' : 'lg:order-1'}`}>
                  <div className="group relative aspect-[16/10] w-full overflow-hidden rounded-[1.75rem] border border-[#DDD6C8] bg-[#FAF8F4] shadow-[0_24px_60px_-32px_rgba(20,18,16,0.3)]">
                    <Image
                      src={surface.image}
                      alt={surface.imageAlt}
                      fill
                      sizes="(max-width: 1024px) 100vw, 58vw"
                      className="object-cover le-img-zoom"
                    />
                    <span className="absolute bottom-3 left-3 rounded-full bg-[#141210]/80 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-white">
                      Imagen ilustrativa
                    </span>
                  </div>
                </div>

                {/* Texto */}
                <div className={`lg:col-span-5 ${reversed ? 'lg:order-1' : 'lg:order-2'}`}>
                  <div className="flex items-center gap-3 mb-4">
                    <span className="font-mono text-xs font-semibold text-[#E8451E]">
                      ({surface.index})
                    </span>
                    <span className="rounded-full border border-[#C8BFB0] bg-[#FAF8F4] px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#5C564D]">
                      {surface.badge}
                    </span>
                    <span className="rounded-full border border-[#C8BFB0] px-3 py-1 font-mono text-[10px] text-[#5C564D]">
                      {surface.status}
                    </span>
                  </div>

                  <h3 className="flex items-center gap-2 font-editorial text-3xl sm:text-4xl font-medium tracking-tight text-[#141210] mb-2">
                    <span>{surface.title}</span>
                    <InfoHint
                      label={`Más información sobre ${surface.title}`}
                      title={surface.hintTitle}
                      href={surface.hintHref}
                    >
                      {surface.hintBody}
                    </InfoHint>
                  </h3>
                  <p className="text-sm font-medium text-[#E8451E] mb-4">{surface.tagline}</p>
                  <p className="text-sm sm:text-base leading-relaxed text-[#5C564D] mb-6">
                    {surface.description}
                  </p>

                  <ul className="space-y-2 border-t border-[#DDD6C8] pt-5 mb-7">
                    {surface.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-2.5 text-sm text-[#2B2723]">
                        <span
                          className="mt-2 h-1.5 w-1.5 rounded-full bg-[#E8451E] shrink-0"
                          aria-hidden="true"
                        />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>

                  <Link
                    href={surface.href}
                    className="le-link-underline text-sm font-semibold text-[#141210] hover:text-[#E8451E] transition-colors"
                  >
                    <span>{surface.cta}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>

        {/* La nota separa las superficies disponibles de las que siguen en desarrollo. */}
        <div className="mt-16 pt-8 border-t border-[#DDD6C8] flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm text-[#5C564D]">
          <p>
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#141210] font-semibold mr-2">
              En desarrollo:
            </span>
            La app móvil nativa y la mensajería no se presentan como productos disponibles.
          </p>
          <Link
            href="/roadmap"
            className="le-link-underline text-xs font-semibold text-[#141210] hover:text-[#E8451E] shrink-0"
          >
            Ver roadmap
          </Link>
        </div>
        <nav aria-label="Probar y verificar ByeBut" className="mt-6 flex flex-wrap gap-5 text-sm">
          <Link href="/demo" className="font-semibold text-[#141210] underline underline-offset-4">
            Explorar demos
          </Link>
          <Link
            href="/status"
            className="font-semibold text-[#141210] underline underline-offset-4"
          >
            Ver estado operativo
          </Link>
          <Link
            href="/contact"
            className="font-semibold text-[#141210] underline underline-offset-4"
          >
            Contactar para una demo
          </Link>
        </nav>
      </div>
    </section>
  );
}
