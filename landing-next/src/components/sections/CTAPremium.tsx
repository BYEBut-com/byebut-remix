import Link from 'next/link';

export function CTAPremium() {
  return (
    <section className="py-20 bg-gradient-to-r from-slate-900 to-slate-800 text-white">
      <div className="max-w-4xl mx-auto px-5 text-center">
        <h2 className="text-3xl font-bold mb-4">
          Comienza Tu Transformación Digital
        </h2>
        <p className="text-xl text-slate-300 mb-8">
          Elige el segmento que mejor se adapte a tus necesidades y descubre cómo ByeBut puede ayudarte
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
    </section>
  );
}