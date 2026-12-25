import { PrintButton } from './PrintButton';
import { VerticalLegalNotice } from '@/components/legal/VerticalLegalNotice';

export const metadata = {
  title: 'BEDS-2026 — One-pager | ByeBut Energy',
  description:
    'Estándar BEDS-2026 de ByeBut: identidad, telemetría, comandos y evidencia MRV para flotas de dispositivos energéticos. Piloto de 30 días (acceso anticipado, en evaluación regulatoria).',
};

const VERBS = [
  {
    verb: 'Identidad',
    desc: 'Cada dispositivo/pantalla se registra y se asocia a tu organización. Nada de telemetría anónima.',
  },
  {
    verb: 'Telemetría',
    desc: 'Sesiones de consumo reportadas por el agente: kWh, horas idle, methodology (medido vs estimado).',
  },
  {
    verb: 'Comandos',
    desc: 'eco_dim, eco_bright, lock, power_off y curfew por horario. Atenuación real, no solo reporte.',
  },
  {
    verb: 'MRV',
    desc: 'Evidencia de energía evitada y CO₂ basada en medición: insumo orientativo para reportes ESRS/CSRD.',
  },
];

const INCLUDES = [
  'Piloto de 30 días sobre una zona o piso — sin compromiso de flota completa',
  'Reporte mensual de consumo exportable por organización (formato orientativo a ESRS/CSRD)',
  'Badge "Powered by BEDS" para tu sitio (ver /beds/badge)',
  'Precio por pantalla/mes según vertical: salas de entretenimiento $12.5 · DOOH $8 · hotelería $3.5 · escuelas $1.5',
];

export default function BedsOnepagerPage() {
  return (
    <main className="min-h-screen bg-[#09090b] py-10 text-white print:bg-zinc-900 print:py-0 print:text-black">
      <style>{`
        @page { size: letter; margin: 14mm; }
        @media print {
          .beds-sheet { box-shadow: none !important; }
        }
      `}</style>

      <div className="print:hidden">
        <VerticalLegalNotice vertical="energy" />
      </div>

      <div className="mx-auto mb-6 flex max-w-[720px] justify-end px-5 print:hidden">
        <PrintButton />
      </div>

      <article className="beds-sheet mx-auto max-w-[720px] rounded-2xl border border-white/10 bg-white/[0.03] p-8 print:rounded-none print:border-0 print:bg-transparent print:p-0 sm:p-10">
        {/* Header */}
        <header className="border-b-2 border-emerald-500/60 pb-5 print:border-neutral-800">
          <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-cyan-300 print:text-cyan-800">
            ByeBut Energy · Estándar BEDS-2026
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
            Energía de dispositivos,{' '}
            <span className="text-cyan-300 print:text-cyan-800">con evidencia</span>
          </h1>
          <p className="mt-2 text-sm text-zinc-400 print:text-neutral-600">
            Identidad + telemetría + comandos + MRV para flotas de pantallas y dispositivos — el
            estándar que convierte el ahorro energético en un número auditable.
          </p>
        </header>

        {/* Problema */}
        <section className="mt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-cyan-300 print:text-cyan-800">
            El problema en 3 líneas
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-zinc-300 print:text-neutral-800">
            <li>Los eco-modes de fábrica son gratis… pero no generan evidencia de ahorro.</li>
            <li>
              Los BEMS (sistemas de gestión energética de edificio) son ciegos al dispositivo
              individual.
            </li>
            <li>Las carbon APIs estiman; BEDS mide y reporta por dispositivo.</li>
          </ul>
        </section>

        {/* Qué es BEDS */}
        <section className="mt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-cyan-300 print:text-cyan-800">
            Qué es BEDS
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {VERBS.map((v) => (
              <div
                key={v.verb}
                className="rounded-xl border border-white/10 bg-white/[0.03] p-3 print:rounded-none print:border-neutral-300 print:bg-transparent"
              >
                <p className="text-sm font-bold text-cyan-300 print:text-cyan-800">{v.verb}</p>
                <p className="mt-1 text-[11px] leading-snug text-zinc-400 print:text-neutral-700">
                  {v.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Sus números */}
        <section className="mt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-cyan-300 print:text-cyan-800">
            Sus números — ejemplo estimado
          </h2>
          <p className="mt-2 text-xs text-zinc-500 print:text-neutral-500">
            Sala de entretenimiento con 1,500 pantallas · 8 h idle/día · tarifa $0.18/kWh · modelo
            calculateCommercialROI (estimado, no medido).
          </p>
          <div className="mt-3 grid grid-cols-3 gap-3 text-center">
            {[
              { value: '~460 MWh', label: 'energía evitada / año' },
              { value: '~$270k', label: 'beneficio anual del cliente' },
              { value: '~193 t', label: 'CO₂ evitado / año' },
            ].map((n) => (
              <div
                key={n.label}
                className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3 print:rounded-none print:border-neutral-300 print:bg-transparent"
              >
                <p className="text-xl font-bold text-cyan-300 print:text-cyan-800 sm:text-2xl">
                  {n.value}
                </p>
                <p className="mt-1 text-[11px] text-zinc-400 print:text-neutral-700">{n.label}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Qué incluye */}
        <section className="mt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-cyan-300 print:text-cyan-800">
            Qué incluye
          </h2>
          <ul className="mt-2 space-y-1.5 text-sm text-zinc-300 print:text-neutral-800">
            {INCLUDES.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="mt-0.5 text-cyan-300 print:text-cyan-800">▸</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Footer */}
        <footer className="mt-8 border-t border-white/10 pt-4 print:border-neutral-300">
          <div className="flex flex-col gap-2 text-xs text-zinc-400 print:text-neutral-600 sm:flex-row sm:items-center sm:justify-between">
            <p>
              ¿Hablamos? Escribinos desde{' '}
              <a
                href="/contact"
                className="font-medium text-cyan-300 underline print:text-cyan-800"
              >
                /contact
              </a>{' '}
              — te armamos un piloto de 30 días.
            </p>
            <p className="flex gap-3">
              <a href="/energy" className="hover:text-cyan-300 print:hover:text-cyan-800">
                Energy
              </a>
              <a href="/roi" className="hover:text-cyan-300 print:hover:text-cyan-800">
                ROI
              </a>
              <a href="/tv" className="hover:text-cyan-300 print:hover:text-cyan-800">
                TV
              </a>
              <a href="/beds/badge" className="hover:text-cyan-300 print:hover:text-cyan-800">
                Badge
              </a>
            </p>
          </div>
          <p className="mt-3 text-[10px] text-zinc-600 print:text-neutral-500">
            Todos los números de esta hoja son estimaciones del modelo comercial de ByeBut
            (metodología: estimated) hasta contar con medición real en piloto. BEDS-2026 · ByeBut
            Energy.
          </p>
        </footer>
      </article>
    </main>
  );
}
