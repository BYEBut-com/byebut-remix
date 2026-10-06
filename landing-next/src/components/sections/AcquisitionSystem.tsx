import {
  acquisitionChannels,
  acquisitionFunnel,
  acquisitionPolicy,
} from '@/data/acquisitionSystem';

export function AcquisitionSystem() {
  return (
    <section className="border-t border-[#E5E7EB] bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-12 max-w-3xl text-center">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">
            Sistema de adquisición
          </p>
          <h2 className="text-3xl font-bold tracking-tight text-slate-900 md:text-4xl">
            Marketing real, no ruido de fondo
          </h2>
          <p className="mt-4 text-lg text-slate-600">
            El crecimiento se sostiene con mensajes claros, canales correctos y un lead capture
            honesto.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {acquisitionChannels.map((channel) => (
            <article
              key={channel.id}
              className="rounded-3xl border border-slate-200 bg-slate-50 p-6 shadow-sm"
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <h3 className="text-xl font-bold text-slate-900">{channel.channel}</h3>
                <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-700">
                  {channel.owner}
                </span>
              </div>

              <p className="mb-4 text-sm text-slate-600">
                <span className="font-semibold text-slate-900">Audiencia:</span> {channel.audience}
              </p>

              <p className="mb-3 text-sm leading-6 text-slate-700">
                <span className="font-semibold text-slate-900">Mensaje:</span>{' '}
                {channel.primaryMessage}
              </p>

              <p className="mb-3 text-sm leading-6 text-slate-700">
                <span className="font-semibold text-slate-900">Oferta:</span> {channel.offer}
              </p>

              <div className="flex items-center justify-between gap-3 pt-4 text-sm border-t border-slate-200">
                <span className="text-slate-500">CTA</span>
                <span className="font-semibold text-slate-900">{channel.cta}</span>
              </div>

              <div className="mt-3 text-xs text-slate-500">{channel.metric}</div>
            </article>
          ))}
        </div>

        <div className="mt-16 rounded-3xl border border-slate-200 bg-slate-900 p-8 text-white shadow-xl">
          <div className="mb-8 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300">
              Funnel
            </p>
            <h3 className="mt-2 text-2xl font-bold">De atracción a conversión real</h3>
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {acquisitionFunnel.map((stage, index) => (
              <div
                key={stage.stage}
                className="rounded-2xl border border-slate-700 bg-slate-800/70 p-4"
              >
                <div className="mb-4 flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/15 text-sm font-bold text-emerald-300">
                  {index + 1}
                </div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                  {stage.stage}
                </p>
                <h4 className="text-lg font-bold text-white">{stage.objective}</h4>
                <p className="mt-3 text-sm leading-6 text-slate-300">{stage.action}</p>
                <p className="mt-4 text-xs text-emerald-300">{stage.metric}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 rounded-3xl border border-emerald-200 bg-emerald-50 p-6">
          <h3 className="text-xl font-bold text-slate-900">Regla operativa del lead</h3>
          <ul className="mt-4 space-y-3 text-sm text-slate-700">
            {Object.values(acquisitionPolicy).map((item) => (
              <li key={item} className="flex gap-3">
                <span className="mt-1 h-2.5 w-2.5 rounded-full bg-orange-500" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export default AcquisitionSystem;
