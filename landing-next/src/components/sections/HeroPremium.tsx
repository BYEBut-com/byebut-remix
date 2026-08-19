import Link from 'next/link';

export function HeroPremium() {
  return (
    <section className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white py-24">
      <div className="max-w-6xl mx-auto px-5">
        <div className="text-center">
          <h1 className="text-5xl md:text-6xl font-bold mb-6 leading-tight">
            Controla el Tiempo de Pantalla
          </h1>
          <p className="text-xl text-slate-300 max-w-3xl mx-auto mb-10 leading-relaxed">
            Solución flexible para cada necesidad: gestión desde la nube o instalación en tus servidores según tus requerimientos.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/families"
              className="bg-white text-slate-900 px-8 py-4 rounded-lg font-semibold hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-blue-500 transition-colors"
            >
              Para Familias
            </Link>
            <Link
              href="/schools"
              className="border-2 border-white text-white px-8 py-4 rounded-lg font-semibold hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
            >
              Para Escuelas
            </Link>
            <Link
              href="/enterprise"
              className="border-2 border-white text-white px-8 py-4 rounded-lg font-semibold hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
            >
              Para Empresas
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}