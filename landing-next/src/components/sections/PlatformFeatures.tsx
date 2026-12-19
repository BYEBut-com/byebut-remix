import { Brain, Scale, Leaf, ShieldCheck, Lock, Zap, PiggyBank } from 'lucide-react';
import { RevealOnScroll, SpotlightBentoCard } from '@/components/interactive/MotionPrimitives';

/**
 * PlatformFeatures — "Qué hace por vos".
 *
 * Los 5 motores del rust-sidecar (Local AI NLP, Rule Engine, Crypto
 * Envelope, CO2 Tracker, Security Sentry) contados como beneficios de
 * billetera: menos costo de nube, menos kWh, datos bajo tu control.
 * Sin métricas inventadas — cada claim apunta a una capacidad real.
 */

const FEATURES = [
  {
    name: 'IA que corre en tu dispositivo',
    description:
      'El procesamiento local evita enviar tus datos a la nube por cada consulta: menos costo operativo y menos exposición.',
    icon: Brain,
    vertical: 'developers',
  },
  {
    name: 'Reglas que automatizan y ahorran',
    description:
      'El motor de reglas apaga, posterga y optimiza dispositivos según tus límites: menos kWh consumidos, menos factura.',
    icon: Scale,
    vertical: 'enterprise',
  },
  {
    name: 'Tu ahorro, medido en kilos',
    description:
      'El tracker de CO₂ convierte cada kWh ahorrado en un número visible: el retorno del plan se puede verificar, no prometer.',
    icon: Leaf,
    vertical: 'carbon',
  },
  {
    name: 'Seguridad sin licencias extra',
    description:
      'El sentry de seguridad vigila en el dispositivo, no en un servidor remoto: protección incluida, no otra suscripción.',
    icon: ShieldCheck,
    vertical: 'government',
  },
  {
    name: 'Datos cifrados bajo tu control',
    description:
      'El envelope criptográfico mantiene credenciales y datos cifrados de punta a punta: nadie más — ni nosotros — los abre.',
    icon: Lock,
    vertical: 'legal',
  },
  {
    name: 'Una plataforma, cero sprawl',
    description:
      'Cloud, agente Windows y CLI en un solo ecosistema: menos herramientas sueltas, menos plata en suscripciones paralelas.',
    icon: PiggyBank,
    vertical: 'fintech',
  },
] as const;

export function PlatformFeatures() {
  return (
    <section className="relative py-20 sm:py-28 bg-transparent border-t border-zinc-800/60">
      <div className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 mb-4">
            <Zap className="w-3 h-3 text-emerald-400" aria-hidden="true" />
            <p className="text-xs font-medium text-emerald-400 tracking-wide uppercase">
              Qué hace por vos
            </p>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-zinc-50 mb-4">
            Motores que trabajan para tu billetera
          </h2>
          <p className="text-base sm:text-lg text-zinc-400 font-normal leading-relaxed">
            Debajo de cada pantalla hay un motor real — IA local, reglas, cifrado, medición. La
            diferencia es que acá se nota en la factura.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map((feature, idx) => {
            const Icon = feature.icon;
            return (
              <RevealOnScroll key={feature.name} delayMs={idx * 60}>
                <SpotlightBentoCard
                  vertical={feature.vertical}
                  className="h-full rounded-xl border-zinc-800/60 bg-zinc-900/40 p-5"
                >
                  <div className="w-10 h-10 rounded-lg bg-zinc-950/70 border border-zinc-800/80 flex items-center justify-center mb-3">
                    <Icon className="w-5 h-5 text-[var(--chronos-accent)]" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-sm font-bold text-zinc-50 mb-1.5">
                    {feature.name}
                  </h3>
                  <p className="text-xs text-zinc-400 leading-relaxed">{feature.description}</p>
                </SpotlightBentoCard>
              </RevealOnScroll>
            );
          })}
        </div>
      </div>
    </section>
  );
}
