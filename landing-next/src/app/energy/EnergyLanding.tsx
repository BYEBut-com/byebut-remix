import Link from 'next/link';
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  Car,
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
    title: 'El consumo depende de cada dispositivo.',
    desc: 'Para estimar un escenario hacen falta datos del dispositivo, su uso, una referencia de consumo y los supuestos aplicados.',
  },
  {
    icon: Building2,
    title: 'Una factura no describe cada activo.',
    desc: 'Un análisis por dispositivo requiere telemetría compatible y una metodología declarada. La disponibilidad depende de la integración.',
  },
  {
    icon: Leaf,
    title: 'Los factores de carbono son supuestos.',
    desc: 'Los resultados cambian según el factor de emisión, la fuente y el alcance elegidos; una estimación no equivale a una medición independiente.',
  },
];

const VERBS = [
  {
    n: '01',
    title: 'Identidad',
    desc: 'El registro depende del dispositivo, la integración y la configuración; la compatibilidad debe verificarse caso a caso.',
  },
  {
    n: '02',
    title: 'Telemetría',
    desc: 'La disponibilidad y calidad de datos de consumo dependen de la integración; esta página no afirma telemetría activa para cada dispositivo.',
  },
  {
    n: '03',
    title: 'Comandos',
    desc: 'Los comandos posibles dependen del dispositivo y del servicio conectado; no se garantiza control remoto universal ni operación offline.',
  },
  {
    n: '04',
    title: 'MRV',
    desc: 'Los cálculos pueden estimar impacto a partir de factores declarados; no implican validación externa, certificación ni compatibilidad de reportes.',
  },
];

const VERTICALS = [
  {
    icon: MonitorPlay,
    title: 'Pantallas y TVs comerciales',
    desc: 'Salas de entretenimiento, hoteles, DOOH, cartelería digital y signage.',
    saving: 'Caso a evaluar; no se publica aquí un ahorro general medido.',
  },
  {
    icon: Flame,
    title: 'Electrodomésticos térmicos',
    desc: 'Heladeras, aires acondicionados, calefones y calefacción eléctrica.',
    saving: 'Compatibilidad y datos deben confirmarse por modelo.',
  },
  {
    icon: Factory,
    title: 'Motores industriales',
    desc: 'Motores medianos y grandes vía gateways Modbus/BACnet/OPC-UA.',
    saving: 'La integración y metodología deben confirmarse por equipo.',
  },
  {
    icon: Cpu,
    title: 'Computación y GPU',
    desc: 'Workstations, PCs gaming y aceleradores de datacenter con atribución por componente.',
    saving: 'No se afirma una integración general ni ahorro medido.',
  },
  {
    icon: Car,
    title: 'EVs y baterías',
    desc: 'Telemetría de flotas, salud de packs BMS y, a futuro, respuesta a la red (V2G).',
    saving: 'No se afirma disponibilidad general de integración.',
  },
  {
    icon: Lightbulb,
    title: 'Alumbrado público',
    desc: 'Luminarias LED con dimming por horario y reporte por punto de luz.',
    saving: 'Caso potencial sujeto a integración y datos disponibles.',
  },
  {
    icon: Network,
    title: 'Ciudad e IoT masivo',
    desc: 'Smart poles, sensores de tránsito, cargadores EV: dispositivos que despiertan, reportan y duermen.',
    saving: 'Caso potencial; no implica compatibilidad o contrato disponible.',
  },
];

const NUMBERS = [
  {
    value: 'No publicado',
    label: 'Ahorro medido en pilotos',
    note: 'No se presentan resultados de pilotos verificados en esta página.',
  },
  {
    value: 'Pendiente',
    label: 'Compatibilidad por dispositivo',
    note: 'Debe confirmarse para el modelo, firmware e integración concretos.',
  },
  {
    value: 'A confirmar',
    label: 'Precio empresarial universal',
    note: 'No se publica una tarifa única para todos los dispositivos y proyectos.',
  },
  {
    value: 'No validado',
    label: 'Carbono evitado verificado',
    note: 'Los cálculos dependen de factores declarados; no se publica una certificación externa.',
  },
];

const STEPS = [
  {
    n: '1',
    title: 'Definí el escenario',
    desc: 'Ingresá los parámetros requeridos por la calculadora. El resultado es una estimación basada en esos datos y supuestos.',
  },
  {
    n: '2',
    title: 'Verificá compatibilidad',
    desc: 'Confirmá por separado si el dispositivo, la integración y el entorno permiten recopilar datos o ejecutar acciones.',
  },
  {
    n: '3',
    title: 'Acordá condiciones',
    desc: 'Cualquier prueba, precio, medición o reporte requiere una propuesta explícita; no se promete un plazo o resultado universal.',
  },
];

export const ENERGY_FAQS = [
  {
    q: '¿Necesito hardware nuevo?',
    a: 'Depende del dispositivo y de la integración. No asumimos compatibilidad con una PWA, gateway o fabricante sin validarlo.',
  },
  {
    q: '¿Sirve para marcas que no son Samsung o LG?',
    a: 'La compatibilidad debe verificarse por dispositivo, firmware y servicio. Esta página no declara soporte multi-vendor general.',
  },
  {
    q: '¿Esto es un eco-mode más?',
    a: 'La propuesta de BEDS describe funciones de datos y control; su disponibilidad requiere una integración verificada. Una estimación no prueba ahorro real.',
  },
  {
    q: '¿Cómo se verifica el ahorro?',
    a: 'La calculadora produce estimaciones a partir de los datos y factores seleccionados. Esta página no presenta mediciones de piloto ni certificaciones de terceros.',
  },
  {
    q: '¿Qué pasa con mis datos?',
    a: 'El flujo de datos depende del módulo y la configuración. Revisá el Centro de transparencia y la política de privacidad antes de conectar dispositivos.',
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
            BEDS-2026 · Herramientas de energía
          </Badge>
          <h1 className="text-4xl sm:text-6xl font-bold tracking-tight leading-[1.05]">
            Evaluá un escenario energético.
            <br />
            <span className="text-emerald-400">Sin confundir estimación con medición.</span>
          </h1>
          <p className="mt-6 text-lg sm:text-xl text-white/75 max-w-3xl mx-auto font-light">
            La calculadora estima resultados según los datos y supuestos ingresados. La
            disponibilidad de telemetría, comandos y reportes depende de la integración concreta y
            debe confirmarse antes de contratar.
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
                Consultar el módulo de TV <ArrowRight className="w-5 h-5 ml-2" />
              </Button>
            </Link>
          </div>
          <p className="mt-6 text-xs text-white/40">
            Los resultados de la calculadora son estimaciones, no mediciones ni promesas de ahorro.
          </p>
          <div className="mt-10 grid sm:grid-cols-4 gap-3 text-left max-w-4xl mx-auto">
            {[
              { n: '1', t: 'Ingresá datos', d: 'Valores declarados' },
              { n: '2', t: 'Calculá escenario', d: 'Factores seleccionados' },
              { n: '3', t: 'Revisá límites', d: 'Compatibilidad por integrar' },
              { n: '4', t: 'Consultá condiciones', d: 'Alcance por proyecto' },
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
              Una evaluación responsable identifica los datos disponibles, la metodología y los
              límites de cada integración antes de estimar resultados.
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
              BEDS-2026: funciones propuestas y límites
            </h2>
            <p className="mt-4 text-white/70 text-lg font-light">
              ByeBut Energy Device Standard. Esta página describe una propuesta técnica; no implica
              que cualquier dispositivo sea compatible ni que todas las funciones estén desplegadas.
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
              <strong className="text-white">Disponibilidad por integración.</strong> No se afirma
              soporte universal ni una implementación activa para cada dispositivo. La página del
              módulo TV describe una superficie relacionada:{' '}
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
              Casos que podrían evaluarse. Las tarjetas no confirman disponibilidad ni resultados
              medidos para esos dispositivos.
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
              Estado de evidencia
            </span>
            <h2 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.1]">
              Qué no se presenta como resultado medido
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
              { k: 'A confirmar', v: 'precio según alcance y condiciones del proyecto' },
              { k: 'No publicado', v: 'plazo de prueba universal' },
              { k: 'No garantizado', v: 'ahorro o plazo de retorno' },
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
            No se presentan cifras de ahorro, precios ni resultados de pilotos como hechos medidos.
            Cualquier estimación depende de los datos, factores y condiciones del caso concreto.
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
                Programa de integraciones
              </Badge>
              <CardTitle className="text-2xl sm:text-3xl">
                Consultá el estado del programa
              </CardTitle>
              <CardDescription className="text-white/70 text-base font-light">
                Esta página no anuncia acuerdos activos, casos de éxito, beneficios de marca ni
                ahorros verificados. Consultanos para confirmar si existe una opción aplicable.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Link href="/contact">
                <Button
                  size="lg"
                  variant="outline"
                  className="border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10"
                >
                  <Handshake className="w-5 h-5 mr-2" /> Consultar disponibilidad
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
            {ENERGY_FAQS.map((f) => (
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
            Evaluá la compatibilidad antes de estimar resultados.
          </h2>
          <p className="mt-4 text-white/70 font-light">
            Usá la calculadora como estimación inicial y consultá qué integraciones están
            disponibles antes de planificar una prueba.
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
                Consultar /tv
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <FooterPremium />
    </main>
  );
}
