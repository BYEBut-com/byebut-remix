import { PrintButton } from './PrintButton';
import { VerticalLegalNotice } from '@/components/legal/VerticalLegalNotice';

export const metadata = {
  title: 'BEDS-2026 — Concepto y límites | ByeBut Energy',
  description:
    'Descripción conceptual de BEDS-2026: posibles datos, controles y límites para evaluar integraciones energéticas por dispositivo.',
};

const VERBS = [
  {
    verb: 'Identidad',
    desc: 'El registro depende de la integración y la configuración del dispositivo; no se presume compatibilidad.',
  },
  {
    verb: 'Telemetría',
    desc: 'Los datos y su metodología deben confirmarse por integración; una estimación no equivale a medición.',
  },
  {
    verb: 'Comandos',
    desc: 'Los comandos disponibles dependen del dispositivo y el servicio conectado; no se afirma control universal.',
  },
  {
    verb: 'MRV',
    desc: 'Los factores pueden generar estimaciones; no implican validación externa, certificación o conformidad de reportes.',
  },
];

const INCLUDES = [
  'La compatibilidad debe verificarse por dispositivo, firmware y entorno.',
  'Los resultados dependen de entradas y factores declarados.',
  'No se promete una prueba con plazo fijo, un reporte mensual o una certificación.',
  'El precio y el alcance requieren una propuesta específica.',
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
            ByeBut Energy · Concepto BEDS-2026
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
            Evaluación energética{' '}
            <span className="text-cyan-300 print:text-cyan-800">con límites visibles</span>
          </h1>
          <p className="mt-2 text-sm text-zinc-400 print:text-neutral-600">
            Descripción de funciones que podrían evaluarse en una integración. Esta hoja no afirma
            que estén desplegadas para cada dispositivo ni que los resultados estén medidos.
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

        {/* Métricas */}
        <section className="mt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-cyan-300 print:text-cyan-800">
            Métricas y estimaciones
          </h2>
          <p className="mt-2 text-xs text-zinc-500 print:text-neutral-500">
            No publicamos cifras de ahorro ni de retorno sin entradas y evidencia verificables para
            un caso concreto. La calculadora ofrece escenarios estimados, no mediciones.
          </p>
        </section>

        {/* Qué incluye */}
        <section className="mt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-cyan-300 print:text-cyan-800">
            Condiciones y límites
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
              ¿Querés evaluar un caso? Escribinos desde{' '}
              <a
                href="/contact"
                className="font-medium text-cyan-300 underline print:text-cyan-800"
              >
                /contact
              </a>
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
            La disponibilidad, la medición, los reportes y las condiciones comerciales deben
            confirmarse para el dispositivo y el entorno concretos. BEDS-2026 · ByeBut Energy.
          </p>
        </footer>
      </article>
    </main>
  );
}
