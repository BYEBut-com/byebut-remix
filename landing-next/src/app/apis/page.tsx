import type { Metadata } from 'next';
import Link from 'next/link';
import { Leaf, Image as ImageIcon, Gauge, Timer, ArrowRight } from 'lucide-react';
import { HeaderSegmentedTheme } from '@/components/sections/HeaderSegmentedTheme';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export const metadata: Metadata = {
  title: 'APIs B2B | Carbon, MediaForge, Tasación, Bench — ByeBut',
  description:
    'APIs públicas de ByeBut para integración enterprise: Carbon API (inventario de emisiones Scope 1/2/3), MediaForge (generación de imágenes y video), Motor de Tasación (evaluaciones con accuracy medido) y Bench (benchmarking verificable).',
  keywords: [
    'APIs B2B',
    'carbon API',
    'generación de imágenes API',
    'motor de tasación API',
    'benchmarking API',
  ],
  openGraph: {
    title: 'APIs B2B | ByeBut',
    description:
      'APIs públicas para enterprise: Carbon, MediaForge, Tasación y Bench. API key unificada bb_*.',
    url: 'https://byebut.com/apis',
    type: 'website',
  },
  alternates: { canonical: 'https://byebut.com/apis' },
};

export const dynamic = 'force-dynamic';

const APIS = [
  {
    title: 'Carbon API',
    description:
      'Inventario de emisiones Scope 1/2/3 por organización con factores trazables, dual reporting location/market y export ESRS E1 para CSRD.',
    icon: Leaf,
    href: '/carbon',
    accent: 'text-emerald-400',
    bg: 'bg-emerald-500/15 border-emerald-500/25',
  },
  {
    title: 'MediaForge',
    description:
      'Generación de imágenes y video corto síncrono vía API con motor BSRE. Respuesta inline base64, cuota mensual.',
    icon: ImageIcon,
    href: '/mediaforge',
    accent: 'text-violet-400',
    bg: 'bg-violet-500/15 border-violet-500/25',
  },
  {
    title: 'Motor de Tasación',
    description:
      'Evaluaciones de dominio con accuracy medido. Ensemble multi-método con confianza calibrada y físicas reales donde aplica.',
    icon: Gauge,
    href: '/tasacion',
    accent: 'text-sky-400',
    bg: 'bg-sky-500/15 border-sky-500/25',
  },
  {
    title: 'ByeBut Bench',
    description:
      'Benchmarking verificable de endpoints IA y plataformas. Suites fijas, score 0-100 con rubric publicado y commit-reveal.',
    icon: Timer,
    href: '/bench',
    accent: 'text-cyan-400',
    bg: 'bg-cyan-500/15 border-cyan-500/25',
  },
];

export default function ApisPage() {
  return (
    <main className="landing-editorial public-page antialiased relative min-h-screen">
      <HeaderSegmentedTheme segment="enterprise" />

      {/* HERO */}
      <section className="bg-zinc-900 bg-gradient-to-br from-blue-900 via-slate-900 to-gray-900 py-24 sm:py-32 md:py-40">
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12 text-center">
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.05] text-white">
            APIs B2B de ByeBut
          </h1>
          <p className="mt-6 text-lg sm:text-xl text-white/85 max-w-3xl mx-auto font-light">
            APIs públicas para integración enterprise. Misma API key bb_* para todas, quota mensual
            por organización.
          </p>
        </div>
      </section>

      {/* CARDS */}
      <section className="py-20 sm:py-24 md:py-28 bg-[#0B0F19]">
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="grid sm:grid-cols-2 gap-6">
            {APIS.map((api) => (
              <Link key={api.href} href={api.href}>
                <Card className="bg-white/5 border-white/10 hover:border-white/20 transition-colors h-full">
                  <CardHeader>
                    <div
                      className={`w-12 h-12 rounded-lg ${api.bg} flex items-center justify-center mb-3`}
                    >
                      <api.icon className={`w-6 h-6 ${api.accent}`} />
                    </div>
                    <CardTitle className="text-white text-xl">{api.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <CardDescription className="text-zinc-400 text-sm leading-relaxed mb-4">
                      {api.description}
                    </CardDescription>
                    <div className="flex items-center text-[#E8451E] text-sm font-medium">
                      Ver landing <ArrowRight className="w-4 h-4 ml-1" />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16 sm:py-20 md:py-24 bg-[#0B0F19]">
        <div className="w-full max-w-4xl mx-auto px-6 sm:px-8 lg:px-12 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            ¿Necesitás integración enterprise?
          </h2>
          <p className="mt-4 text-lg text-zinc-400 font-light max-w-2xl mx-auto">
            Para volúmenes, SLA o despliegues soberanos, hablamos.
          </p>
          <div className="mt-8">
            <Link href="/enterprise">
              <Button
                size="lg"
                className="bg-[#E8451E] hover:bg-[#c93a1a] text-white px-8 font-semibold"
              >
                Contactar Enterprise
                <ArrowRight className="w-5 h-5 ml-2" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <FooterPremium segment="enterprise" />
    </main>
  );
}
