import { Header } from "@/components/sections/Header";
import { FooterPremium } from "@/components/sections/FooterPremium";

export const dynamic = 'force-static';

export default function ContactPage() {
  return (
    <main>
      <Header />
      <div className="min-h-screen bg-white py-20">
        <div className="max-w-4xl mx-auto px-5">
          <h1 className="text-4xl font-black text-slate-900 mb-6">Contacto</h1>
          <p className="text-slate-600 leading-relaxed mb-8">
            Estamos aquí para ayudarte. ¿Tienes preguntas sobre ByeBut? ¡Contáctanos!
          </p>
          
          <div className="grid md:grid-cols-2 gap-8 mb-12">
            <div className="bg-slate-50 p-6 rounded-lg">
              <h2 className="text-xl font-bold text-slate-900 mb-4">Soporte Técnico</h2>
              <p className="text-slate-600 text-sm mb-4">
                ¿Problemas con la aplicación? ¿Necesitas ayuda con la configuración?
              </p>
              <a href="mailto:support@byebut.com" className="text-slate-700 hover:underline text-sm">
                support@byebut.com
              </a>
            </div>

            <div className="bg-slate-50 p-6 rounded-lg">
              <h2 className="text-xl font-bold text-slate-900 mb-4">Consultas Generales</h2>
              <p className="text-slate-600 text-sm mb-4">
                Preguntas sobre funcionalidades, precios o colaboración.
              </p>
              <a href="mailto:hello@byebut.com" className="text-slate-700 hover:underline text-sm">
                hello@byebut.com
              </a>
            </div>

            <div className="bg-slate-50 p-6 rounded-lg">
              <h2 className="text-xl font-bold text-slate-900 mb-4">Prensa y Medios</h2>
              <p className="text-slate-600 text-sm mb-4">
                Solicitudes de entrevistas, artículos o cobertura mediática.
              </p>
              <a href="mailto:press@byebut.com" className="text-slate-700 hover:underline text-sm">
                press@byebut.com
              </a>
            </div>

            <div className="bg-slate-50 p-6 rounded-lg">
              <h2 className="text-xl font-bold text-slate-900 mb-4">Asuntos Legales</h2>
              <p className="text-slate-600 text-sm mb-4">
                Preguntas sobre términos, privacidad o compliance.
              </p>
              <a href="mailto:legal@byebut.com" className="text-slate-700 hover:underline text-sm">
                legal@byebut.com
              </a>
            </div>
          </div>

          <div className="bg-gradient-to-br from-slate-50 to-slate-100 p-8 rounded-lg">
            <h2 className="text-2xl font-bold text-slate-900 mb-4">Síguenos</h2>
            <p className="text-slate-600 mb-6">
              Mantente al día con las novedades de ByeBut en nuestras redes sociales.
            </p>
            <div className="flex gap-4">
              <a 
                href="https://x.com/byebut" 
                className="flex items-center gap-2 text-slate-700 hover:text-slate-700 transition-colors"
                target="_blank"
                rel="noopener noreferrer"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                </svg>
                <span className="text-sm font-medium">@byebut</span>
              </a>
              <a 
                href="https://github.com/byebut" 
                className="flex items-center gap-2 text-slate-700 hover:text-slate-700 transition-colors"
                target="_blank"
                rel="noopener noreferrer"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                  <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/>
                </svg>
                <span className="text-sm font-medium">GitHub</span>
              </a>
            </div>
          </div>

          <div className="mt-12 text-center">
            <p className="text-slate-500 text-sm">
              Responderemos a tu consulta dentro de las 24-48 horas hábiles.
            </p>
          </div>
        </div>
      </div>
      <FooterPremium />
    </main>
  );
}