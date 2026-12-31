'use client';

/**
 * ProductSurfacesEditorial — Recorrido estilo revista por las 3 superficies reales:
 * ByeBut Cloud, ByeBut Agent (Windows) y ByeBut CLI.
 * Mobile y @ByeBut van como nota discreta "En roadmap" sin inflar la página.
 */

import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { InfoHint } from '@/components/ui/InfoHint';

interface SurfaceItem {
  id: string;
  index: string;
  badge: string;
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
    title: 'ByeBut Cloud',
    tagline: 'Tu centro de operaciones en el navegador',
    description:
      'Dashboards por espacio de trabajo, herramientas de consulta y APIs listas para conectar. El alcance y el flujo de datos dependen de cada módulo y su configuración.',
    bullets: [
      'Acceso directo desde cualquier navegador',
      'Paneles ordenados por objetivo de uso',
      'APIs de FactCheck, predicción y carbono',
    ],
    cta: 'Crear cuenta gratis',
    href: '/signup',
    image: '/images/landing-v2/showcase-cloud.jpg',
    imageAlt: 'Escritorio minimalista luminoso con laptop y taza terracota sobre pared crema',
    hintTitle: 'También como App PWA',
    hintBody:
      'Podés instalar ByeBut directo desde tu navegador (sin APK ni Play Store/App Store) en celular o compu.',
    hintHref: '/mobile',
  },
  {
    id: 'agent',
    index: 'B',
    badge: 'Windows',
    title: 'ByeBut Agent',
    tagline: 'Liviano en segundo plano, claro en la bandeja',
    description:
      'Un agente de escritorio para PC con Windows que reporta estado y aplica las reglas disponibles que configurás desde tu panel.',
    bullets: [
      'Instalador directo para Windows',
      'Registro simple vinculado a tu cuenta',
      'Respeto por las reglas visibles del espacio',
    ],
    cta: 'Descargar para Windows',
    href: '/api/download/agent/windows',
    image: '/images/landing-v2/showcase-agent.jpg',
    imageAlt: 'Rincón de estudio luminoso con monitor y lámpara bermellón en hogar moderno',
    hintTitle: '¿Qué corre en tu PC?',
    hintBody:
      'Un proceso liviano de escritorio que podés pausar o desinstalar en cualquier momento desde Windows.',
    hintHref: '/security',
  },
  {
    id: 'cli',
    index: 'C',
    badge: 'Developers · Scripting',
    title: 'ByeBut CLI',
    tagline: 'Operá todo desde tu terminal',
    description:
      'Pensada para quienes automatizan: ejecutá tareas, verificá contratos y consumí salidas estructuradas en JSON dentro de tus scripts o pipelines.',
    bullets: [
      'Salidas --json listas para scripting',
      'Chequeos de salud y flujos reproducibles',
      'Documentación pública para extender el sistema',
    ],
    cta: 'Ver documentación',
    href: '/developers',
    image: '/images/landing-v2/showcase-cli.jpg',
    imageAlt: 'Detalle de teclas mecánicas negro mate con línea sutil lima editorial',
    hintTitle: 'Pensada para automatizar',
    hintBody:
      'Si no programás, no la necesitás: con ByeBut Cloud o la App PWA ya tenés todo lo visual.',
    hintHref: '/developers',
  },
];

export function ProductSurfacesEditorial() {
  return (
    <section className="le-band-stone relative py-20 sm:py-28 border-b border-[#DDD6C8]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mb-16">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#5C564D] mb-3">
            Superficies reales hoy
          </p>
          <h2 className="font-editorial text-4xl sm:text-5xl lg:text-[3.5rem] font-medium tracking-[-0.03em] leading-[1.03] text-[#141210]">
            En el navegador, en tu PC{' '}
            <em className="italic font-normal text-[#E8451E]">o en la terminal.</em>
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

        {/* Nota discreta sobre roadmap (honesta, sin inflar cards falsas) */}
        <div className="mt-16 pt-8 border-t border-[#DDD6C8] flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm text-[#5C564D]">
          <p>
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#141210] font-semibold mr-2">
              En roadmap:
            </span>
            App móvil nativa y mensajería @ByeBut. Mientras tanto, el panel web funciona en el
            navegador del teléfono y el bot de FactCheck corre por mensajería.
          </p>
          <Link
            href="/roadmap"
            className="le-link-underline text-xs font-semibold text-[#141210] hover:text-[#E8451E] shrink-0"
          >
            Ver roadmap
          </Link>
        </div>
      </div>
    </section>
  );
}
