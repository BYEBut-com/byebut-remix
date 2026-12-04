'use client';

const layers = [
  {
    title: 'Panel de administración',
    address: 'Navegador · :3000',
    detail: 'Muestra ejecuciones, predicciones, tiempos y resultados.',
    tone: 'border-emerald-500/40 bg-emerald-500/10 text-cyan-100',
  },
  {
    title: 'API de la aplicación',
    address: 'Express · :3002',
    detail: 'Valida la sesión y protege el acceso a los servicios internos.',
    tone: 'border-emerald-500/40 bg-emerald-500/10 text-violet-100',
  },
  {
    title: 'Orquestador y agentes',
    address: 'Rust · :8084',
    detail: 'Asigna la tarea, ejecuta el agente y devuelve su resultado.',
    tone: 'border-emerald-400/40 bg-emerald-400/10 text-emerald-100',
  },
];

export function SwarmArchitectureDiagram() {
  return (
    <section className="mb-8 rounded-2xl border border-white/10 bg-[#111827] p-5 text-zinc-100 sm:p-6">
      <div className="mb-5">
        <h2 className="text-xl font-semibold">Cómo circula una ejecución</h2>
        <p className="mt-1 text-sm text-zinc-400">
          El panel consulta la API protegida; el orquestador pregunta al predictor y registra el
          resultado.
        </p>
      </div>

      <div className="grid items-stretch gap-3 lg:grid-cols-[1fr_auto_1fr_auto_1fr]">
        {layers.map((layer, index) => (
          <div key={layer.address} className="contents">
            <article className={`min-w-0 rounded-xl border p-4 ${layer.tone}`}>
              <p className="text-sm font-semibold">{layer.title}</p>
              <p className="mt-1 font-mono text-xs opacity-75">{layer.address}</p>
              <p className="mt-3 text-xs leading-5 text-zinc-300">{layer.detail}</p>
            </article>
            {index < layers.length - 1 ? (
              <div
                className="flex items-center justify-center text-lg text-zinc-500"
                aria-hidden="true"
              >
                <span className="lg:hidden">↓</span>
                <span className="hidden lg:inline">→</span>
              </div>
            ) : null}
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-fuchsia-400/25 bg-fuchsia-400/5 p-4">
          <p className="text-sm font-medium text-fuchsia-100">Predictor · Rust :8087</p>
          <p className="mt-1 text-xs leading-5 text-zinc-400">
            El orquestador consulta puntaje, confianza y duración estimada; luego envía el resultado
            real como retroalimentación asíncrona.
          </p>
        </div>
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
          <p className="text-sm font-medium text-amber-100">Registro de actividad</p>
          <p className="mt-1 text-xs leading-5 text-zinc-400">
            El bus conserva eventos; el panel actualiza salidas recientes y métricas cada 30
            segundos.
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-lg border border-white/10 bg-zinc-950/50 px-4 py-3 text-xs leading-5 text-zinc-400">
        <span className="font-medium text-zinc-200">Límite actual:</span> el modo predictor puede
        cambiar la elección automática solo para ciertas familias de pruebas y seguridad. En otras
        tareas puede puntuar al agente ya elegido sin reemplazarlo.
      </div>
    </section>
  );
}
