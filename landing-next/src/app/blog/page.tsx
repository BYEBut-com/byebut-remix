import { Header } from "@/components/sections/Header";
import { Footer } from "@/components/sections/Footer";

export const dynamic = 'force-static';

export default function BlogPage() {
  return (
    <main>
      <Header />
      <div className="min-h-screen bg-white py-20">
        <div className="max-w-4xl mx-auto px-5">
          <h1 className="text-4xl font-black text-slate-900 mb-6">Blog</h1>
          <p className="text-slate-600 leading-relaxed mb-8">
            Artículos sobre control parental, bienestar digital y tecnología consciente.
          </p>
          
          <div className="space-y-8">
            <article className="border-b border-slate-200 pb-8">
              <div className="flex items-center gap-2 mb-3">
                <span className="bg-blue-100 text-blue-700 text-xs font-bold px-2 py-1 rounded">CONTROL PARENTAL</span>
                <span className="text-slate-400 text-xs">Agosto 2026</span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900 mb-3">
                Por Qué Elegimos Local-First para ByeBut
              </h2>
              <p className="text-slate-600 leading-relaxed mb-4">
                Exploramos las razones detrás de nuestra decisión de arquitectura Local-First y cómo beneficia a las familias argentinas...
              </p>
              <a href="#" className="text-blue-600 hover:underline text-sm font-medium">
                Leer más →
              </a>
            </article>

            <article className="border-b border-slate-200 pb-8">
              <div className="flex items-center gap-2 mb-3">
                <span className="bg-violet-100 text-violet-700 text-xs font-bold px-2 py-1 rounded">BIENESTAR DIGITAL</span>
                <span className="text-slate-400 text-xs">Julio 2026</span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900 mb-3">
                5 Estrategias para Conversaciones Saludables sobre Pantallas
              </h2>
              <p className="text-slate-600 leading-relaxed mb-4">
                Guía práctica para hablar con tus hijos sobre el tiempo de pantalla sin conflictos...
              </p>
              <a href="#" className="text-blue-600 hover:underline text-sm font-medium">
                Leer más →
              </a>
            </article>

            <article className="border-b border-slate-200 pb-8">
              <div className="flex items-center gap-2 mb-3">
                <span className="bg-green-100 text-green-700 text-xs font-bold px-2 py-1 rounded">SEGURIDAD</span>
                <span className="text-slate-400 text-xs">Junio 2026</span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900 mb-3">
                Cómo Funciona la Encriptación E2E en ByeBut
              </h2>
              <p className="text-slate-600 leading-relaxed mb-4">
                Detalles técnicos sobre nuestra implementación de encriptación de extremo a extremo...
              </p>
              <a href="#" className="text-blue-600 hover:underline text-sm font-medium">
                Leer más →
              </a>
            </article>

            <article className="border-b border-slate-200 pb-8">
              <div className="flex items-center gap-2 mb-3">
                <span className="bg-orange-100 text-orange-700 text-xs font-bold px-2 py-1 rounded">FAMILIA</span>
                <span className="text-slate-400 text-xs">Mayo 2026</span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900 mb-3">
                El Impacto del Tiempo de Pantalla en el Desarrollo Infantil
              </h2>
              <p className="text-slate-600 leading-relaxed mb-4">
                Resumen de investigaciones recientes sobre los efectos de las pantallas en niños y adolescentes...
              </p>
              <a href="#" className="text-blue-600 hover:underline text-sm font-medium">
                Leer más →
              </a>
            </article>
          </div>

          <div className="mt-12 text-center">
            <p className="text-slate-500 text-sm mb-4">
              Más artículos próximamente
            </p>
            <div className="flex justify-center gap-4">
              <a 
                href="https://x.com/byebut" 
                className="text-slate-400 hover:text-blue-600 transition-colors"
                target="_blank"
                rel="noopener noreferrer"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                </svg>
              </a>
              <a 
                href="https://github.com/byebut" 
                className="text-slate-400 hover:text-blue-600 transition-colors"
                target="_blank"
                rel="noopener noreferrer"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6">
                  <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/>
                </svg>
              </a>
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </main>
  );
}