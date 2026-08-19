export function BenefitsPremium() {
  return (
    <section className="py-20 bg-slate-50">
      <div className="max-w-6xl mx-auto px-5">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-slate-900 mb-4">
            Por Qué Elegir ByeBut
          </h2>
          <p className="text-lg text-slate-600 max-w-2xl mx-auto">
            Beneficios que se adaptan a cada tipo de cliente
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-white rounded-xl p-6 shadow-sm">
            <div className="text-3xl mb-3">🔒</div>
            <h3 className="text-lg font-semibold text-slate-900 mb-2">
              Privacidad por Diseño
            </h3>
            <p className="text-slate-600 text-sm">
              Arquitectura híbrida que respeta la soberanía de datos cuando se requiere
            </p>
          </div>

          <div className="bg-white rounded-xl p-6 shadow-sm">
            <div className="text-3xl mb-3">⚡</div>
            <h3 className="text-lg font-semibold text-slate-900 mb-2">
              Implementación Rápida
            </h3>
            <p className="text-slate-600 text-sm">
              Cloud-first para arranque inmediato, on-prem cuando la normativa lo exige
            </p>
          </div>

          <div className="bg-white rounded-xl p-6 shadow-sm">
            <div className="text-3xl mb-3">📊</div>
            <h3 className="text-lg font-semibold text-slate-900 mb-2">
              Métricas Reales
            </h3>
            <p className="text-slate-600 text-sm">
              Datos accionables para tomar decisiones informadas sobre bienestar digital
            </p>
          </div>

          <div className="bg-white rounded-xl p-6 shadow-sm">
            <div className="text-3xl mb-3">🌍</div>
            <h3 className="text-lg font-semibold text-slate-900 mb-2">
              Cumplimiento Global
            </h3>
            <p className="text-slate-600 text-sm">
              Adaptado a regulaciones locales e internacionales de protección de datos
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}