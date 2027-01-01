import type { Metadata } from 'next';
import Link from 'next/link';
import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { buildPageMetadata } from '@/lib/metadata';

export const metadata: Metadata = buildPageMetadata({
  title: 'ByeBut para organizaciones',
  description:
    'Evaluá herramientas de ByeBut para organizaciones. El alcance, los datos, los precios y la disponibilidad dependen del módulo y de las condiciones acordadas.',
  path: '/for-business',
});

const VERTICALS = [
  {
    name: 'Energía y dispositivos',
    desc: 'Explorá herramientas de estimación energética y la metodología publicada; los resultados dependen de los datos ingresados.',
    href: '/energy',
    tag: 'Herramienta especializada',
  },
  {
    name: 'Organizaciones',
    desc: 'Conversá sobre módulos, límites, tratamiento de datos y condiciones antes de definir un alcance.',
    href: '/enterprise',
    tag: 'Alcance a evaluar',
  },
  {
    name: 'Integraciones',
    desc: 'Consultá la documentación pública de APIs y CLI antes de integrar un servicio.',
    href: '/developers',
    tag: 'Developers',
  },
];

export default function ForBusinessPage() {
  return (
    <main className="min-h-screen bg-[#09090b] text-white">
      <Header />
      {/* Hero */}
      <section className="mx-auto max-w-5xl px-6 pb-16 pt-24 text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-cyan-300">
          ByeBut for Business
        </p>
        <h1 className="mx-auto mt-4 max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
          Herramientas para organizaciones,{' '}
          <span className="text-cyan-300">con alcance explicado antes de contratar</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-zinc-400">
          La disponibilidad, el tratamiento de datos y los resultados dependen del módulo, sus
          entradas y la configuración. Coordiná una conversación para revisar el caso de uso y las
          condiciones aplicables.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <Link
            href="/contact"
            className="rounded-lg bg-cyan-500 px-6 py-3 text-sm font-semibold text-black transition hover:bg-cyan-400"
          >
            Solicitar una demo empresarial
          </Link>
          <Link
            href="/beds/onepager"
            className="rounded-lg border border-white/15 px-6 py-3 text-sm font-semibold text-zinc-200 transition hover:border-cyan-400/60 hover:text-cyan-300"
          >
            Ver herramientas de energía
          </Link>
        </div>
      </section>

      {/* Verticales */}
      <section className="mx-auto max-w-5xl px-6 py-12">
        <h2 className="text-2xl font-bold tracking-tight">Por industria</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {VERTICALS.map((v) => (
            <Link
              key={v.name}
              href={v.href}
              className="group rounded-xl border border-white/10 bg-white/[0.03] p-5 transition hover:border-cyan-400/50"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-zinc-100 group-hover:text-cyan-300">{v.name}</h3>
                <span className="rounded-full border border-cyan-400/30 px-2 py-0.5 text-[10px] uppercase tracking-wider text-cyan-300">
                  {v.tag}
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">{v.desc}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Alcance y transparencia */}
      <section className="mx-auto max-w-6xl px-6 py-12">
        <h2 className="text-2xl font-bold tracking-tight">Antes de definir un alcance</h2>
        <p className="mt-2 text-sm text-zinc-500">
          No publicamos una tarifa empresarial única ni un piloto de duración fija para todos los
          módulos. La propuesta se confirma según el producto, el volumen y los requisitos del
          proyecto.
        </p>

        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {[
            {
              title: 'Módulos',
              body: 'Las funciones y los límites se revisan por producto; no se asume que todo módulo esté habilitado para cada organización.',
            },
            {
              title: 'Datos',
              body: 'Los modos local, cloud e híbrido tienen flujos distintos. La modalidad y los proveedores deben confirmarse para el uso previsto.',
            },
            {
              title: 'Precios',
              body: 'La página de precios muestra el catálogo publicado. Las condiciones empresariales se confirman por escrito antes de contratar.',
            },
          ].map((item) => (
            <article
              key={item.title}
              className="rounded-xl border border-white/10 bg-white/[0.03] p-6"
            >
              <h3 className="font-semibold text-zinc-100">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">{item.body}</p>
            </article>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap gap-4 text-sm">
          <Link className="text-cyan-300 underline underline-offset-4" href="/privacy-center">
            Centro de transparencia
          </Link>
          <Link className="text-cyan-300 underline underline-offset-4" href="/security">
            Seguridad
          </Link>
          <Link className="text-cyan-300 underline underline-offset-4" href="/pricing">
            Precios publicados
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-6 py-16 text-center">
        <h2 className="text-2xl font-bold tracking-tight">Coordinemos una demo</h2>
        <p className="mx-auto mt-3 max-w-xl text-sm text-zinc-400">
          Contanos el caso de uso. Confirmaremos qué está disponible, qué evidencia existe y qué
          condiciones aplican antes de proponer una prueba o un contrato.
        </p>
        <Link
          href="/contact?type=enterprise"
          className="mt-6 inline-block rounded-lg bg-cyan-500 px-8 py-3 text-sm font-semibold text-black transition hover:bg-cyan-400"
        >
          Solicitar demo empresarial
        </Link>
      </section>
      <FooterPremium />
    </main>
  );
}
