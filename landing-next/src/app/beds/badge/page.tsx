import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { BADGE_VARIANTS, badgeHtmlSnippet } from './badgeData';
import { CopyButton } from './CopyButton';

export const metadata = {
  title: 'Badge Powered by BEDS-2026 | ByeBut',
  description:
    'Badge oficial del estándar BEDS-2026 de ByeBut: señal de adopción para casinos, hoteles y empresas con eficiencia energética verificada — telemetría + evidencia MRV.',
};

export default function BedsBadgePage() {
  return (
    <main className="min-h-screen bg-[#0B0F19] text-white">
      <Header />

      <section className="mx-auto max-w-5xl px-5 pb-10 pt-20 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-cyan-300">
          ByeBut Energy · Estándar BEDS-2026
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">
          Badge <span className="text-cyan-300">Powered by BEDS</span>
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-slate-400">
          El distintivo oficial para mostrar que tu dispositivo, pantalla o flota reporta{' '}
          <strong className="text-slate-200">eficiencia energética verificada</strong> por el
          estándar BEDS-2026 — telemetría real + evidencia MRV, no solo un eco-mode.
        </p>
      </section>

      <section className="mx-auto grid max-w-6xl gap-8 px-5 pb-16 md:grid-cols-3">
        {BADGE_VARIANTS.map((variant) => {
          const html = badgeHtmlSnippet(variant.svg);
          return (
            <article
              key={variant.id}
              className="flex flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-5"
            >
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                Variante {variant.name}
              </h2>
              <p className="mt-1 text-xs text-slate-500">{variant.tagline}</p>

              <div
                className={`mt-5 flex min-h-[88px] items-center justify-center rounded-xl p-4 ${
                  variant.id === 'dark'
                    ? 'bg-[#0B0F19]'
                    : variant.id === 'light'
                      ? 'bg-white'
                      : 'bg-[repeating-conic-gradient(#1e293b_0%_25%,#0B0F19_0%_50%)] bg-[length:16px_16px]'
                }`}
              >
                <div
                  className={variant.id === 'minimal' ? 'text-slate-100' : ''}
                  dangerouslySetInnerHTML={{ __html: variant.svg }}
                />
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <CopyButton text={variant.svg} label="Copiar SVG" />
                <CopyButton text={html} label="Copiar HTML" />
              </div>

              <p className="mt-4 text-[11px] uppercase tracking-wider text-slate-500">
                Snippet HTML
              </p>
              <pre className="mt-1 max-h-40 overflow-auto rounded-lg border border-white/10 bg-black/40 p-3 text-[10px] leading-relaxed text-slate-400">
                {html}
              </pre>
              <p className="mt-2 text-[11px] text-slate-500">
                Reemplazá <code className="text-cyan-300">tudominio.com/verify</code> por la URL de
                verificación de tu sitio.
              </p>
            </article>
          );
        })}
      </section>

      <section className="mx-auto max-w-3xl px-5 pb-20 text-center">
        <div className="rounded-2xl border border-cyan-400/20 bg-cyan-400/5 p-8">
          <h2 className="text-xl font-semibold">¿Qué significa el badge?</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            Este dispositivo, pantalla o reporte de eficiencia energética está verificado por el
            estándar <strong className="text-slate-200">BEDS-2026</strong> de ByeBut: cada sesión
            reporta telemetría de consumo y genera evidencia MRV (Measurement, Reporting &
            Verification) auditable — no un simple modo ahorro sin datos detrás.
          </p>
          <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <a
              href="/contact"
              className="rounded-lg bg-cyan-400 px-6 py-2.5 text-sm font-semibold text-[#0B0F19] transition-colors hover:bg-cyan-300"
            >
              Solicitar verificación BEDS
            </a>
            <a
              href="/tv"
              className="rounded-lg border border-white/15 px-6 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:bg-white/5"
            >
              Ver el agente TV
            </a>
          </div>
        </div>
      </section>

      <FooterPremium />
    </main>
  );
}
