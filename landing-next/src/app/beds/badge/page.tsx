import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { VerticalLegalNotice } from '@/components/legal/VerticalLegalNotice';
import { buildPageMetadata, getPublicBaseUrl } from '@/lib/metadata';
import { BADGE_VARIANTS, badgeHtmlSnippet, bedsVerifyUrl } from './badgeData';
import { CopyButton } from './CopyButton';
import { BadgeIssuer } from './BadgeIssuer';

export const metadata = buildPageMetadata({
  title: 'Snapshot BEDS-2026',
  description:
    'Consulta y comparte snapshots auto-atestiguados de datos energéticos BEDS-2026. El registro no certifica mediciones ni equivale a una auditoría independiente.',
  path: '/beds/badge',
});

export default function BedsBadgePage() {
  return (
    <main className="min-h-screen bg-[#09090b] text-white">
      <Header />
      <VerticalLegalNotice vertical="energy" />

      <section className="mx-auto max-w-5xl px-5 pb-10 pt-20 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-cyan-300">
          ByeBut Energy · Estándar BEDS-2026
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">
          Snapshot <span className="text-cyan-300">BEDS-2026</span>
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-zinc-400">
          El badge enlaza a un snapshot de datos energéticos reportados por dispositivos o flotas.
          Indica la metodología declarada por la fuente; no certifica el origen ni la exactitud de
          esos datos.
        </p>
      </section>

      <section className="mx-auto grid max-w-6xl gap-8 px-5 pb-16 md:grid-cols-3">
        {BADGE_VARIANTS.map((variant) => {
          const html = badgeHtmlSnippet(
            variant.svg,
            bedsVerifyUrl('beds-ORG_ID', getPublicBaseUrl())
          );
          return (
            <article
              key={variant.id}
              className="flex flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-5"
            >
              <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-300">
                Variante {variant.name}
              </h2>
              <p className="mt-1 text-xs text-zinc-500">{variant.tagline}</p>

              <div
                className={`mt-5 flex min-h-[88px] items-center justify-center rounded-xl p-4 ${
                  variant.id === 'dark'
                    ? 'bg-[#09090b]'
                    : variant.id === 'light'
                      ? 'bg-zinc-900'
                      : 'bg-[repeating-conic-gradient(#1e293b_0%_25%,#0B0F19_0%_50%)] bg-[length:16px_16px]'
                }`}
              >
                <div
                  className={variant.id === 'minimal' ? 'text-zinc-100' : ''}
                  dangerouslySetInnerHTML={{ __html: variant.svg }}
                />
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <CopyButton text={variant.svg} label="Copiar SVG" />
                <CopyButton text={html} label="Copiar HTML" />
              </div>

              <p className="mt-4 text-[11px] uppercase tracking-wider text-zinc-500">
                Snippet HTML
              </p>
              <pre className="mt-1 max-h-40 overflow-auto rounded-lg border border-white/10 bg-black/40 p-3 text-[10px] leading-relaxed text-zinc-400">
                {html}
              </pre>
              <p className="mt-2 text-[11px] text-zinc-500">
                Este ejemplo usa{' '}
                <code className="text-cyan-300">{getPublicBaseUrl()}/verify/beds/beds-ORG_ID</code>.{' '}
                Sustituí <code className="text-cyan-300">beds-ORG_ID</code> por el{' '}
                <code className="text-cyan-300">ref_id</code> real que devuelve la emisión; el
                ejemplo no consulta un registro existente.
              </p>
            </article>
          );
        })}
      </section>

      <section className="mx-auto max-w-4xl px-5 pb-16">
        <BadgeIssuer publicBaseUrl={getPublicBaseUrl()} />
      </section>

      <section className="mx-auto max-w-5xl px-5 pb-16">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8">
          <h2 className="text-xl font-semibold">Cómo se consulta el snapshot</h2>
          <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm leading-relaxed text-zinc-400">
            <li>
              <strong className="text-zinc-200">Datos reportados.</strong> El agente BEDS (Smart TV
              / DOOH) registra sesiones con la metodología declarada:{' '}
              <code className="text-cyan-300">measured_agent_reported</code> cuando reporta watts
              reales, o <code className="text-cyan-300">estimated_spec</code> cuando estima por
              especificación de panel.
            </li>
            <li>
              <strong className="text-zinc-200">Registro del snapshot.</strong> Al emitirlo, el
              servicio intenta registrar el snapshot como atestación{' '}
              <code className="text-cyan-300">kind=beds</code>. Si el anclaje no está disponible, la
              emisión lo indica; el registro no demuestra que las mediciones de origen sean
              correctas.
            </li>
            <li>
              <strong className="text-zinc-200">Consulta pública.</strong> Cualquiera puede abrir{' '}
              <code className="text-cyan-300">/verify/beds/&lt;ref&gt;</code> para consultar el
              snapshot y su hash registrado. La página no valida independientemente los datos ni
              prueba por sí sola el estado de consenso de la red.
            </li>
          </ol>
          <p className="mt-4 text-xs leading-relaxed text-zinc-500">
            <strong className="text-amber-300/90">Estado del programa: beta / piloto.</strong> El
            badge es una auto-atestación de datos reportados; no es una certificación formal ni una
            auditoría acreditada. Si la telemetría es estimada, el estado lo declara como{' '}
            <em>estimated</em>. Para información relacionada, consultá{' '}
            <a href="/developers" className="text-cyan-300 underline hover:text-cyan-200">
              /developers
            </a>{' '}
            y el{' '}
            <a href="/beds/onepager" className="text-cyan-300 underline hover:text-cyan-200">
              one-pager del estándar
            </a>
            .
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-5 pb-20 text-center">
        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-8">
          <h2 className="text-xl font-semibold">¿Qué significa el badge?</h2>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400">
            El badge enlaza al snapshot auto-atestiguado asociado a una referencia BEDS-2026. El
            hash permite identificar los datos registrados, pero no confirma de forma independiente
            la fuente, las mediciones ni el ahorro declarado.
          </p>
          <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <a
              href="/contact"
              className="rounded-lg bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-[#09090b] transition-colors hover:bg-cyan-300"
            >
              Consultar estado del programa
            </a>
            <a
              href="/tv"
              className="rounded-lg border border-white/15 px-6 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:bg-white/5"
            >
              Consultar módulo TV
            </a>
          </div>
        </div>
      </section>

      <FooterPremium />
    </main>
  );
}
