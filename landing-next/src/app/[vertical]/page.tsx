import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import '@/styles/landing-editorial.css';
import { UnfoldingHeader } from '@/components/interactive/UnfoldingHeader';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { EDITORIAL_THEME } from '@/styles/theme';
import { getVertical, VERTICAL_LIST, VERTICAL_SLUGS } from '@/data/verticals';

export function generateStaticParams() {
  return VERTICAL_SLUGS.map((vertical) => ({ vertical }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ vertical: string }>;
}): Promise<Metadata> {
  const { vertical } = await params;
  const data = getVertical(vertical);
  if (!data) {
    return { title: 'ByeBut' };
  }
  return {
    title: `${data.title} — ${data.tagline}`,
    description: data.description,
    alternates: { canonical: `https://byebut.com/${data.slug}` },
    openGraph: {
      title: `${data.title} — ${data.tagline}`,
      description: data.description,
      url: `https://byebut.com/${data.slug}`,
      type: 'website',
    },
  };
}

export default async function VerticalLandingPage({
  params,
}: {
  params: Promise<{ vertical: string }>;
}) {
  const { vertical } = await params;
  const data = getVertical(vertical);

  if (!data) {
    notFound();
  }

  const accent = EDITORIAL_THEME.verticalAccents[data.slug];
  const siblings = VERTICAL_LIST.filter((item) => item.slug !== data.slug);

  return (
    <main
      className="landing-editorial public-page antialiased relative min-h-screen"
      style={{ backgroundColor: EDITORIAL_THEME.colors.paper, color: EDITORIAL_THEME.colors.ink }}
    >
      <UnfoldingHeader variant="editorial" />

      {/* Hero editorial por vertical */}
      <section className="mx-auto max-w-6xl px-6 pt-28 pb-16 md:pt-36 md:pb-24">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <span
              className="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-widest"
              style={{ backgroundColor: accent.soft, color: accent.primary }}
            >
              BSRE · {data.heroArchetype}
            </span>
            <h1 className="mt-5 font-serif text-4xl font-semibold leading-tight tracking-tight md:text-6xl">
              {data.title}
            </h1>
            <p className="mt-3 text-xl font-medium md:text-2xl" style={{ color: accent.primary }}>
              {data.tagline}
            </p>
            <p
              className="mt-5 max-w-xl text-base leading-relaxed md:text-lg"
              style={{ color: EDITORIAL_THEME.colors.inkMuted }}
            >
              {data.description}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                href={data.ctaHref}
                className="inline-flex items-center justify-center rounded-full px-7 py-3.5 text-sm font-semibold text-white transition-colors"
                style={{ backgroundColor: EDITORIAL_THEME.colors.accent }}
              >
                {EDITORIAL_THEME.cta.primaryLabel}
              </Link>
              <a
                href="#otras-verticales"
                className="inline-flex items-center justify-center rounded-full border px-6 py-3.5 text-sm font-semibold transition-colors"
                style={{
                  borderColor: EDITORIAL_THEME.colors.border,
                  color: EDITORIAL_THEME.colors.ink,
                }}
              >
                {EDITORIAL_THEME.cta.secondaryLabel}
              </a>
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              {data.highlights.map((item) => (
                <span
                  key={item}
                  className="rounded-full border px-3 py-1 text-xs font-medium"
                  style={{
                    borderColor: EDITORIAL_THEME.colors.border,
                    color: EDITORIAL_THEME.colors.inkMuted,
                    backgroundColor: EDITORIAL_THEME.colors.paperAlt,
                  }}
                >
                  {item}
                </span>
              ))}
            </div>
          </div>

          <div
            className="lg:col-span-6 group relative overflow-hidden rounded-3xl border shadow-sm transition-transform duration-500 hover:scale-[1.02]"
            style={{ borderColor: EDITORIAL_THEME.colors.border }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={data.heroImage}
              alt={data.heroImageAlt}
              width={1200}
              height={675}
              className="h-auto w-full object-cover transition-transform duration-700 group-hover:scale-110"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
          </div>
        </div>
      </section>

      {/* Features con hover y transiciones */}
      <section
        className="border-y py-16 md:py-24"
        style={{
          backgroundColor: EDITORIAL_THEME.colors.paperAlt,
          borderColor: EDITORIAL_THEME.colors.border,
        }}
      >
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="font-serif text-3xl font-semibold md:text-4xl">
            Qué incluye {data.title}
          </h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {data.features.map((feature, index) => (
              <article
                key={feature.title}
                className="rounded-2xl border p-6 transition-all duration-300 hover:scale-[1.03] hover:shadow-lg"
                style={{
                  backgroundColor: EDITORIAL_THEME.colors.paper,
                  borderColor: EDITORIAL_THEME.colors.border,
                }}
              >
                <span
                  className="text-xs font-semibold uppercase tracking-widest"
                  style={{ color: accent.primary }}
                >
                  0{index + 1}
                </span>
                <h3 className="mt-3 font-serif text-xl font-semibold">{feature.title}</h3>
                <p
                  className="mt-2 text-sm leading-relaxed"
                  style={{ color: EDITORIAL_THEME.colors.inkMuted }}
                >
                  {feature.description}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Highlights en carrusel horizontal scroll */}
      <section
        className="py-12 md:py-16"
        style={{ backgroundColor: EDITORIAL_THEME.colors.obsidian }}
      >
        <div className="mx-auto max-w-6xl px-6">
          <h3
            className="font-serif text-xl font-semibold mb-6"
            style={{ color: EDITORIAL_THEME.colors.textOnDark }}
          >
            Destacados
          </h3>
          <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide">
            {data.highlights.map((item) => (
              <span
                key={item}
                className="flex-shrink-0 rounded-full border px-5 py-2 text-sm font-medium transition-all duration-300 hover:bg-white/10"
                style={{
                  borderColor: EDITORIAL_THEME.colors.border,
                  color: EDITORIAL_THEME.colors.textOnDark,
                }}
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Links a otras verticales */}
      <section id="otras-verticales" className="mx-auto max-w-6xl px-6 py-16 md:py-20">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <h2 className="font-serif text-2xl font-semibold md:text-3xl">
            Explorá otras verticales
          </h2>
          <Link
            href="/"
            className="text-sm font-medium underline underline-offset-4"
            style={{ color: EDITORIAL_THEME.colors.accent }}
          >
            Volver al inicio
          </Link>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {siblings.map((item) => (
            <Link
              key={item.slug}
              href={`/${item.slug}`}
              className="rounded-2xl border p-5 transition-colors hover:opacity-90"
              style={{
                borderColor: EDITORIAL_THEME.colors.border,
                backgroundColor: EDITORIAL_THEME.colors.paperAlt,
              }}
            >
              <p className="font-serif text-lg font-semibold">{item.title}</p>
              <p className="mt-1 text-sm" style={{ color: EDITORIAL_THEME.colors.inkMuted }}>
                {item.tagline}
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* CTA final + FooterPremium */}
      <div
        className="le-band-obsidian relative z-10"
        style={{ backgroundColor: EDITORIAL_THEME.colors.obsidian }}
      >
        <section className="mx-auto max-w-4xl px-6 py-16 text-center md:py-20">
          <h2
            className="font-serif text-3xl font-semibold md:text-4xl"
            style={{ color: EDITORIAL_THEME.colors.textOnDark }}
          >
            Probá {data.title} hoy
          </h2>
          <p
            className="mx-auto mt-3 max-w-xl text-base"
            style={{ color: EDITORIAL_THEME.colors.textOnDarkMuted }}
          >
            Empezá gratis y configurá tu espacio en pocos minutos.
          </p>
          <Link
            href={data.ctaHref}
            className="mt-7 inline-flex items-center justify-center rounded-full px-8 py-3.5 text-sm font-semibold text-white transition-colors"
            style={{ backgroundColor: EDITORIAL_THEME.colors.accent }}
          >
            {EDITORIAL_THEME.cta.primaryLabel}
          </Link>
        </section>
        <FooterPremium />
      </div>
    </main>
  );
}
