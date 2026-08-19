import Link from 'next/link';

export function SegmentSelectorPremium() {
  return (
    <section className="py-20 bg-white">
      <div className="max-w-6xl mx-auto px-5">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-slate-900 mb-4">
            Soluciones Para Cada Necesidad
          </h2>
          <p className="text-lg text-slate-600 max-w-2xl mx-auto">
            Una plataforma que se adapta a diferentes tipos de clientes y requerimientos
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          <Link href="/families" className="group no-underline">
            <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-2xl p-8 hover:shadow-xl transition-all duration-300 border border-green-100">
              <h3 className="text-2xl font-bold text-slate-900 mb-3 group-hover:text-green-600 transition-colors">
                Familias
              </h3>
              <p className="text-slate-600 mb-4">
                Control parental para crear hábitos digitales saludables en el hogar
              </p>
              <div className="text-green-600 font-semibold flex items-center gap-2">
                Ver soluciones familiares
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </div>
          </Link>

          <Link href="/schools" className="group no-underline">
            <div className="bg-gradient-to-br from-purple-50 to-pink-50 rounded-2xl p-8 hover:shadow-xl transition-all duration-300 border border-purple-100">
              <h3 className="text-2xl font-bold text-slate-900 mb-3 group-hover:text-purple-600 transition-colors">
                Escuelas
              </h3>
              <p className="text-slate-600 mb-4">
                Entornos de aprendizaje digitales productivos con cumplimiento de normativas
              </p>
              <div className="text-purple-600 font-semibold flex items-center gap-2">
                Ver soluciones educativas
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </div>
          </Link>

          <Link href="/enterprise" className="group no-underline">
            <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-2xl p-8 hover:shadow-xl transition-all duration-300 border border-blue-100">
              <h3 className="text-2xl font-bold text-slate-900 mb-3 group-hover:text-blue-600 transition-colors">
                Empresas
              </h3>
              <p className="text-slate-600 mb-4">
                Productividad digital empresarial con métricas de impacto y sostenibilidad
              </p>
              <div className="text-blue-600 font-semibold flex items-center gap-2">
                Ver soluciones empresariales
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </div>
          </Link>
        </div>
      </div>
    </section>
  );
}