import Link from 'next/link';
import {
  Image as ImageIcon,
  Video,
  Zap,
  ArrowRight,
  ShieldCheck,
  Clock,
  Server,
} from 'lucide-react';
import { HeaderSegmentedTheme } from '@/components/sections/HeaderSegmentedTheme';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { GRADIENTS, SPACING } from '@/lib/design-constants';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

const heroGradient = 'from-blue-900 via-slate-900 to-gray-900';

const FEATURES = [
  {
    icon: ImageIcon,
    title: 'Imágenes síncronas',
    desc: 'POST /generate devuelve PNG/JPG en la misma respuesta (~7s). Motor BSRE procedural — bytes reales, no placeholders.',
  },
  {
    icon: Video,
    title: 'Video corto síncrono',
    desc: 'Genera MP4 hasta 15s en una llamada. No hay jobs async ni webhooks: request/response directo.',
  },
  {
    icon: ShieldCheck,
    title: 'API key por organización',
    desc: 'Claves bb_* con quota mensual configurable. La misma credencial de Carbon API y Tasación.',
  },
  {
    icon: Clock,
    title: 'Respuesta inline base64',
    desc: 'La media viaja en media_data (data URI) — guardala en tu storage. Sin URLs persistentes ni CDN.',
  },
  {
    icon: Server,
    title: 'Rate limit doble',
    desc: 'Límite por organización (1000 req/min) + 30 generaciones/min por API key en /generate.',
  },
  {
    icon: Zap,
    title: 'Huella de carbono declarada',
    desc: 'Cada generación devuelve carbon_footprint_g — estimación por CPU, no medición real.',
  },
];

const FAQS = [
  {
    q: '¿Qué formatos soporta?',
    a: 'Imágenes PNG/JPG y video MP4 hasta 15 segundos. La respuesta devuelve bytes inline en base64.',
  },
  {
    q: '¿Es síncrono o asíncrono?',
    a: 'Síncrono: POST /generate devuelve la media en la misma respuesta. No hay jobs async ni webhooks.',
  },
  {
    q: '¿Cómo se factura?',
    a: 'USD 200/mes con 10.000 calls incluidas y USD 0.01 por call extra. Cada request autenticado consume 1 unidad de quota; POST /generate consume además 1 crédito por imagen o 1 por segundo de video.',
  },
];

export default function MediaForgeLanding() {
  return (
    <main className="landing-editorial public-page antialiased relative min-h-screen">
      <HeaderSegmentedTheme segment="enterprise" />

      {/* HERO */}
      <section className={`bg-zinc-900 ${heroGradient} ${SPACING.hero}`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12 text-center">
          <Badge className="mb-6 bg-white/10 text-white border-white/20 hover:bg-white/10">
            <ImageIcon className="w-3.5 h-3.5 mr-1.5" />
            API pública B2B — MediaForge
          </Badge>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.05]">
            Imágenes y video por API
          </h1>
          <p className="mt-6 text-lg sm:text-xl text-white/85 max-w-3xl mx-auto font-light">
            Generación de assets con motor BSRE (Sovereign Render), expuesta como API REST con la
            misma API key bb_* de Carbon API. Respuesta síncrona con media inline base64 — sin SDK,
            sin mocks.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row gap-4 justify-center">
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

      {/* FEATURES */}
      <section className={`${SPACING.section} bg-[#0B0F19]`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-14">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Assets generados donde viven tus datos
            </h2>
            <p className="mt-4 text-lg text-zinc-400 font-light max-w-3xl mx-auto">
              Pensada para backends que necesitan imágenes y clips cortos sin salir de su stack.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((f) => (
              <Card key={f.title} className="bg-white/5 border-white/10">
                <CardHeader>
                  <div className="w-12 h-12 rounded-lg bg-[#E8451E]/15 border border-[#E8451E]/25 flex items-center justify-center mb-2">
                    <f.icon className="w-6 h-6 text-[#E8451E]" />
                  </div>
                  <CardTitle className="text-white text-lg">{f.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-zinc-400 text-sm leading-relaxed">
                    {f.desc}
                  </CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className={`${SPACING.section} bg-[#0B0F19]`}>
        <div className="w-full max-w-4xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-14">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Preguntas frecuentes
            </h2>
          </div>
          <div className="space-y-4">
            {FAQS.map((faq, i) => (
              <Card key={i} className="bg-white/5 border-white/10">
                <CardHeader>
                  <CardTitle className="text-white text-lg">{faq.q}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-zinc-400 text-sm leading-relaxed">
                    {faq.a}
                  </CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className={`${SPACING.sectionCompact} bg-[#0B0F19]`}>
        <div className="w-full max-w-4xl mx-auto px-6 sm:px-8 lg:px-12 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            ¿Tu producto necesita generar media?
          </h2>
          <p className="mt-4 text-lg text-zinc-400 font-light max-w-2xl mx-auto">
            Emití una API key para tu organización y consumí MediaForge desde donde quieras. Para
            volúmenes, SLA o modelos dedicados, hablamos.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center">
            <Link href="/enterprise">
              <Button
                size="lg"
                className="bg-[#E8451E] hover:bg-[#c93a1a] text-white px-8 font-semibold"
              >
                Contactar ventas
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
