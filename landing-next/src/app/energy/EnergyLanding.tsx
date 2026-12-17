import Link from 'next/link';
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  Car,
  CheckCircle2,
  Cpu,
  Factory,
  Flame,
  Handshake,
  Leaf,
  Lightbulb,
  MonitorPlay,
  Network,
  ShieldCheck,
  Tv,
  Zap,
} from 'lucide-react';
import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

const PROBLEMS = [
  {
    icon: Tv,
    title: 'Los eco-modes son gratis. Y por eso no sirven.',
    desc: 'Samsung, LG y compañía regalan el ahorro de brillo como feature de marketing: sin telemetría exportable, sin deduplicación y sin un solo número verificable. No podés reportar lo que no medís.',
  },
  {
    icon: Building2,
    title: 'Los BEMS miden edificios enteros, no dispositivos.',
    desc: 'Los sistemas de gestión energética (BEMS) ven la factura del edificio. Son ciegos al motor, a la pantalla y al compresor: no podés atribuir el ahorro a ningún activo concreto.',
  },
  {
    icon: Leaf,
    title: 'Las plataformas de carbono estiman por spend, no miden.',
    desc: 'Las APIs de huella de carbono convierten tu factura de luz en emisiones con un factor promedio. Sirven para reportar, no para ahorrar: nadie toca el dispositivo.',
  },
];

const VERBS = [
  {
    n: '01',
    title: 'Identidad',
    desc: 'Pairing por código o QR → el dispositivo queda registrado con tipo, marca y configuración comercial. Cualquier cosa con o sin pantalla puede entrar al protocolo.',
  },
  {
    n: '02',
    title: 'Telemetría',
    desc: 'Cada sesión reporta duración, modo y potencia con una dedup_key idempotente: si el dispositivo reintenta, no cuenta dos veces. Nada se duplica, nada se infla.',
  },
  {
    n: '03',
    title: 'Comandos',
    desc: 'El protocolo también habla de vuelta: eco-dim, standby, curfew, límites de setpoint. Colas de comandos que funcionan incluso sin WebSocket.',
  },
  {
    n: '04',
    title: 'MRV',
    desc: 'Cada kWh ahorrado se convierte en CO₂e con un emission_factor que declara fuente, región y metodología. El resultado es exportable a ESRS E1.',
  },
];

const VERTICALS = [
  {
    icon: MonitorPlay,
    title: 'Pantallas y TVs comerciales',
    desc: 'Salas de entretenimiento, hoteles, DOOH, cartelería digital y signage.',
    saving: '~306 kWh/año por pantalla (105W × 8h idle/día) — estimación de modelo',
  },
  {
    icon: Flame,
    title: 'Electrodomésticos térmicos',
    desc: 'Heladeras, aires acondicionados, calefones y calefacción eléctrica.',
    saving: '40–375 kWh/año por unidad según tipo — estimación de modelo',
  },
  {
    icon: Factory,
    title: 'Motores industriales',
    desc: 'Motores medianos y grandes vía gateways Modbus/BACnet/OPC-UA.',
    saving: '~2,000–16,000 kWh/año por motor — estimación de modelo',
  },
  {
    icon: Cpu,
    title: 'Computación y GPU',
    desc: 'Workstations, PCs gaming y aceleradores de datacenter con atribución por componente.',
    saving: '~225 kWh/año por PC · ~1,000 kWh/año por GPU — estimación',
  },
  {
    icon: Car,
    title: 'EVs y baterías',
    desc: 'Telemetría de flotas, salud de packs BMS y, a futuro, respuesta a la red (V2G).',
    saving: '~100 kWh/año por EV + ~20% más vida útil del pack — estimación',
  },
  {
    icon: Lightbulb,
    title: 'Alumbrado público',
    desc: 'Luminarias LED con dimming por horario y reporte por punto de luz.',
    saving: '~50 kWh/año por luminaria — estimación de modelo',
  },
  {
    icon: Network,
    title: 'Ciudad e IoT masivo',
    desc: 'Smart poles, sensores de tránsito, cargadores EV: dispositivos que despiertan, reportan y duermen.',
    saving: 'Ahorro atribuido por dispositivo, no por factura municipal — estimación',
  },
];

const NUMBERS = [
  {
    value: '~21B',
    label: 'dispositivos IoT conectados hoy',
    note: 'El parque que el protocolo puede alcanzar sin hardware nuevo.',
  },
  {
    value: '53%',
    label: 'de la electricidad global pasa por sistemas motorizados',
    note: 'Fuente: IEA EMSA9. Los motores son el mayor consumo individual.',
  },
  {
    value: '250–300 TWh/año',
    label: 'de ahorro plausible a escala de mercado servible',
    note: 'Estimación de modelo con supuestos declarados — no es una promesa.',
  },
  {
    value: '120–140 Mt CO₂e/año',
    label: 'de carbono evitado equivalente',
    note: 'A factor de emisión global de 0.470 kg CO₂e/kWh.',
  },
];

const STEPS = [
  {
    n: '1',
    title: 'Simulador personalizado',
    desc: 'Contanos cuántas pantallas o dispositivos tenés y en qué industria. El simulador de ROI calcula kWh, USD y CO₂ con tu tarifa real — y te genera un link compartible.',
  },
  {
    n: '2',
    title: 'Piloto de 30 días',
    desc: 'Activamos el agente en una zona o flota acotada. Telemetría real desde el día uno: cada modo, cada sesión, cada kWh con dedup.',
  },
  {
    n: '3',
    title: 'Contrato por dispositivo',
    desc: 'Precio por pantalla o por activo (ancla comercial: USD 8–12.5/pantalla/mes en flotas de signage). Reporte MRV mensual con desglose por dispositivo y export ESRS E1.',
  },
];

const FAQS = [
  {
    q: '¿Necesito hardware nuevo?',
    a: 'No para pantallas: la PWA /tv corre en cualquier navegador de TV, signage o slot terminal. Para otros dispositivos se usa un smart plug (watts medidos), un gateway edge para industrial, o la librería BEDS en firmware OEM.',
  },
  {
    q: '¿Sirve para marcas que no son Samsung o LG?',
    a: 'Sí. BEDS-2026 es un protocolo abierto y multi-vendor: cualquier fabricante, CMS player o integrador puede implementarlo. De hecho, la estrategia es que los CMS players lo adopten como capa de eficiencia para todas sus pantallas.',
  },
  {
    q: '¿Esto es un eco-mode más?',
    a: 'No. Un eco-mode del fabricante es una feature cerrada que no exporta nada. BEDS es un protocolo: reporta telemetría deduplicada, recibe comandos y genera evidencia MRV exportable. El eco-dim es solo uno de los comandos posibles.',
  },
  {
    q: '¿Cómo se verifica el ahorro?',
    a: 'Cada sesión lleva dedup_key idempotente y su emission_factor con fuente, región y metodología declaradas. Los agregados admiten atestación criptográfica con anclaje blockchain (self-attestation, accredited:false). No es una certificación ISO 14064/14065 — la verificación por tercero es roadmap.',
  },
  {
    q: '¿Qué pasa con mis datos?',
    a: 'La telemetría es mínima por diseño: watts, duración y modo por dispositivo. Los reportes se agregan por flota u organización y son exportables; no se venden datos crudos de tus dispositivos.',
  },
];

export default function EnergyLanding() {
  return (
    <main className="min-h-screen bg-[#09090b] text-white">
      <Header />

      {/* Hero */}
      <section className="relative overflow-hidden py-24 sm:py-32">
        <div className="absolute inset-0 opacity-30 bg-zinc-900 from-emerald-900 via-teal-900 to-zinc-900" />
        <div className="relative z-10 max-w-5xl mx-auto px-6 text-center">
          <Badge className="mb-6 bg-emerald-500/10 text-emerald-300 border-emerald-500/30">
            BEDS-2026 · ByeBut Energy Device Standard
          </Badge>
          <h1 className="text-4xl sm:text-6xl font-bold tracking-tight leading-[1.05]">
            El eco-mode te dice que ahorraste.
            <br />
            <span className="text-emerald-400">BEDS te demuestra cuánto.</span>
          </h1>
          <p className="mt-6 text-lg sm:text-xl text-white/75 max-w-3xl mx-auto font-light">
            Protocolo abierto de eficiencia energética a nivel dispositivo: telemetría deduplicada,
            comandos remotos y MRV con emission factors trazables. Con evidencia verificable, por
            cada dispositivo.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-4">
            <Link href="/roi?industry=casino">
              <Button
                size="lg"
                className="bg-emerald-500 hover:bg-emerald-600 text-black font-bold"
              >
                <Zap className="w-5 h-5 mr-2" /> Calcular mi ahorro
              </Button>
            </Link>
            <Link href="/tv">
              <Button
                size="lg"
                variant="outline"
                className="border-white/20 text-white hover:bg-white/10"
              >
                Ver el agente en vivo <ArrowRight className="w-5 h-5 ml-2" />
              </Button>
            </Link>
          </div>
          <p className="mt-6 text-xs text-white/40">
            La calculadora usa supuestos de modelo declarados — es una estimación, no una promesa de
            ahorro.
          </p>
          <div className="mt-10 grid sm:grid-cols-4 gap-3 text-left max-w-4xl mx-auto">
            {[
              { n: '1', t: 'Conectá dispositivo', d: 'PWA /tv o gateway edge' },
              { n: '2', t: 'Medí consumo', d: 'Telemetría deduplicada' },
              { n: '3', t: 'Aplicá eco-dim', d: 'Comandos remotos seguros' },
              { n: '4', t: 'Exportá MRV', d: 'Evidencia verificable' },
            ].map((s) => (
              <div
                key={s.n}
                className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-xs"
              >
                <span className="text-emerald-400 font-bold mr-1.5">{s.n}.</span>
                <span className="text-white font-semibold">{s.t}</span>
                <p className="text-white/60 mt-0.5">{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Problema */}
      <section className="relative py-20 bg-[#09090b]">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-3xl mb-14">
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-amber-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
              El problema
            </span>
            <h2 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.1]">
              Nadie mide el dispositivo. Todos miden la factura.
            </h2>
            <p className="mt-4 text-white/70 text-lg font-light">
              Hay ~21.000 millones de dispositivos IoT conectados y el 53% de la electricidad global
              pasa por sistemas motorizados. Sin medición a nivel dispositivo, el ahorro energético
              es una promesa de marketing.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {PROBLEMS.map((p) => (
              <Card key={p.title} className="bg-white/5 border-white/10">
                <CardHeader>
                  <p.icon className="w-8 h-8 text-emerald-400 mb-3" />
                  <CardTitle className="text-lg">{p.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-white/65 text-sm leading-relaxed">
                    {p.desc}
                  </CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Qué es BEDS-2026 */}
      <section className="relative py-20">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-3xl mb-14">
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
              El estándar
            </span>
            <h2 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.1]">
              BEDS-2026: cuatro verbos, un protocolo abierto
            </h2>
            <p className="mt-4 text-white/70 text-lg font-light">
              ByeBut Energy Device Standard. Un contrato mínimo y abierto que cualquier dispositivo
              puede implementar — con o sin pantalla — para reportar telemetría energética y recibir
              comandos de eficiencia.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {VERBS.map((v) => (
              <div key={v.n} className="rounded-xl border border-white/10 bg-white/5 p-6">
                <span className="text-3xl font-bold text-emerald-400/60">{v.n}</span>
                <h3 className="text-xl font-bold mt-2 mb-3">{v.title}</h3>
                <p className="text-white/65 text-sm leading-relaxed font-light">{v.desc}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 flex items-start gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-5 max-w-3xl">
            <ShieldCheck className="w-5 h-5 text-emerald-400 mt-0.5 shrink-0" />
            <p className="text-sm text-white/70 leading-relaxed">
              <strong className="text-white">Protocolo abierto, multi-vendor.</strong> BEDS-2026 no
              es un producto de una sola marca: es una especificación que cualquier fabricante, CMS
              player o integrador puede implementar. La primera implementación viva es la PWA{' '}
              <Link href="/tv" className="text-emerald-300 underline underline-offset-2">
                /tv
              </Link>
              .
            </p>
          </div>
        </div>
      </section>

      {/* Verticales */}
      <section className="relative py-20 bg-[#09090b]">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-3xl mb-14">
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-cyan-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
              Dominios
            </span>
            <h2 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.1]">
              El mismo protocolo, cualquier dispositivo
            </h2>
            <p className="mt-4 text-white/70 text-lg font-light">
              La tabla maestra de ahorro por tipo de dispositivo, con los supuestos declarados.
              Todos los números son estimaciones de modelo — el piloto los convierte en mediciones.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {VERTICALS.map((v) => (
              <Card key={v.title} className="bg-white/5 border-white/10">
                <CardHeader>
                  <v.icon className="w-8 h-8 text-emerald-400 mb-3" />
                  <CardTitle className="text-lg">{v.title}</CardTitle>
                  <CardDescription className="text-white/50 text-xs">{v.desc}</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-emerald-300/90 font-medium leading-relaxed">
                    {v.saving}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Números honestos */}
      <section className="relative py-20">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-3xl mb-14">
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
              Números honestos
            </span>
            <h2 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.1]">
              Las cifras del modelo, con los supuestos a la vista
            </h2>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {NUMBERS.map((n) => (
              <div key={n.label} className="rounded-xl border border-white/10 bg-white/5 p-6">
                <p className="text-4xl sm:text-5xl font-bold text-emerald-400">{n.value}</p>
                <p className="mt-3 text-sm font-semibold text-white/85">{n.label}</p>
                <p className="mt-2 text-xs text-white/50 leading-relaxed font-light">{n.note}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 grid sm:grid-cols-3 gap-4 max-w-4xl">
            {[
              { k: 'USD 8–12.5', v: 'ancla de precio por pantalla/mes en flotas de signage' },
              {
                k: '< 6 meses',
                v: 'payback estimado para salas de entretenimiento con tarifa típica',
              },
              { k: '30 días', v: 'piloto medido antes de cualquier contrato' },
            ].map((s) => (
              <div
                key={s.k}
                className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-center"
              >
                <p className="text-2xl font-bold text-amber-300">{s.k}</p>
                <p className="mt-1 text-xs text-white/60 leading-relaxed">{s.v}</p>
              </div>
            ))}
          </div>
          <p className="mt-6 text-xs text-white/40 max-w-3xl">
            Disclaimer: todos los valores de esta sección son estimaciones de un modelo
            económico-energético con supuestos declarados (factor de emisión 0.470 kg CO₂e/kWh
            global, tarifas y penetraciones supuestas). No constituyen promesas de ahorro ni
            resultados garantizados.
          </p>
        </div>
      </section>

      {/* Cómo funciona */}
      <section className="relative py-20 bg-[#09090b]">
        <div className="max-w-6xl mx-auto px-6">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-center mb-14">
            Cómo funciona para tu empresa
          </h2>
          <div className="grid md:grid-cols-3 gap-8">
            {STEPS.map((s) => (
              <div key={s.n} className="text-center">
                <div className="w-14 h-14 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center mx-auto mb-5">
                  <span className="text-2xl font-bold text-emerald-400">{s.n}</span>
                </div>
                <h3 className="text-xl font-bold mb-3">{s.title}</h3>
                <p className="text-white/65 font-light leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
          <div className="mt-12 text-center">
            <Link href="/roi?industry=casino">
              <Button
                size="lg"
                className="bg-emerald-500 hover:bg-emerald-600 text-black font-bold"
              >
                <BadgeCheck className="w-5 h-5 mr-2" /> Empezar con el simulador
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Partners */}
      <section className="relative py-20">
        <div className="max-w-4xl mx-auto px-6">
          <Card className="bg-zinc-900 from-emerald-500/10 to-emerald-500/5 border-emerald-500/20">
            <CardHeader>
              <Badge className="mb-3 bg-emerald-500/10 text-emerald-300 border-emerald-500/30 w-fit">
                Para partners
              </Badge>
              <CardTitle className="text-2xl sm:text-3xl">El marketing es bidireccional</CardTitle>
              <CardDescription className="text-white/70 text-base font-light">
                Si tu empresa ya opera pantallas o flotas — salas de entretenimiento, hoteles, DOOH,
                cartelería, flotas industriales — el ahorro verificado también es tu caso de éxito
                publicable.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <ul className="text-sm text-white/70 space-y-2">
                <li className="flex gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" /> Badge{' '}
                  <strong>“Powered by BEDS”</strong> para el sitio de tu empresa.
                </li>
                <li className="flex gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" /> Co-branding
                  del reporte ESG: “reporte de eficiencia auditado por ByeBut”.
                </li>
                <li className="flex gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" /> Contenido
                  conjunto: webinar o caso de éxito con tus números reales.
                </li>
              </ul>
              <Link href="/contact">
                <Button
                  size="lg"
                  variant="outline"
                  className="border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10"
                >
                  <Handshake className="w-5 h-5 mr-2" /> Hablemos de partnership
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-20 bg-[#09090b]">
        <div className="max-w-3xl mx-auto px-6">
          <h2 className="text-3xl font-bold tracking-tight text-center mb-12">
            Preguntas frecuentes
          </h2>
          <div className="space-y-6">
            {FAQS.map((f) => (
              <div key={f.q} className="border-b border-white/10 pb-6">
                <h3 className="text-lg font-bold mb-2">{f.q}</h3>
                <p className="text-white/65 font-light leading-relaxed">{f.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA final */}
      <section className="py-20 text-center">
        <div className="max-w-3xl mx-auto px-6">
          <Leaf className="w-12 h-12 text-emerald-400 mx-auto mb-6" />
          <h2 className="text-3xl sm:text-5xl font-bold tracking-tight">
            Medí el ahorro antes de prometerlo.
          </h2>
          <p className="mt-4 text-white/70 font-light">
            Calculá tu escenario en 2 minutos, mirá el agente en vivo y decidí si el piloto de 30
            días tiene sentido para tu operación.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <Link href="/roi?industry=casino">
              <Button
                size="lg"
                className="bg-emerald-500 hover:bg-emerald-600 text-black font-bold"
              >
                Calcular mi ahorro <ArrowRight className="w-5 h-5 ml-2" />
              </Button>
            </Link>
            <Link href="/tv">
              <Button
                size="lg"
                variant="outline"
                className="border-white/20 text-white hover:bg-white/10"
              >
                Ver /tv en vivo
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <FooterPremium />
    </main>
  );
}
