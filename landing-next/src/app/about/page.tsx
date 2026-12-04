import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { Home, Building2, GraduationCap, Leaf } from 'lucide-react';

export const dynamic = 'force-static';

export default function AboutPage() {
  return (
    <main>
      <Header />
      <div className="public-page min-h-screen bg-[#09090b] py-20">
        <div className="max-w-4xl mx-auto px-5">
          <h1 className="text-4xl font-bold text-white mb-4">Sobre Nosotros</h1>
          <p className="text-lg text-zinc-400 leading-relaxed mb-10">
            Nacimos en Buenos Aires para ayudar a familias, escuelas y empresas a construir hábitos
            digitales saludables sin invadir la privacidad.
          </p>

          {/* Timeline Visual */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-12">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
              <div className="flex items-center justify-between mb-3">
                <Home className="w-5 h-5 text-emerald-400" />
                <span className="text-xs font-mono text-emerald-400">2025</span>
              </div>
              <h2 className="font-bold text-zinc-100 mb-1">Familias</h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Límites de pantalla y acuerdos en casa con privacidad local-first.
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
              <div className="flex items-center justify-between mb-3">
                <Building2 className="w-5 h-5 text-emerald-400" />
                <span className="text-xs font-mono text-emerald-400">2026</span>
              </div>
              <h2 className="font-bold text-zinc-100 mb-1">Empresas</h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Bienestar de equipos, compliance (GDPR/LGPD) y reportes ESG.
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
              <div className="flex items-center justify-between mb-3">
                <GraduationCap className="w-5 h-5 text-emerald-400" />
                <span className="text-xs font-mono text-zinc-400">En curso</span>
              </div>
              <h2 className="font-bold text-zinc-100 mb-1">Escuelas</h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Gestión de dispositivos en el aula sin vigilancia invasiva.
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
              <div className="flex items-center justify-between mb-3">
                <Leaf className="w-5 h-5 text-emerald-400" />
                <span className="text-xs font-mono text-zinc-400">Q4 2026</span>
              </div>
              <h2 className="font-bold text-zinc-100 mb-1">Impacto ESG</h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Módulo opcional de CO₂ evitado y reportes auditables.
              </p>
            </div>
          </div>

          {/* Misión y Visión */}
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-6 mb-10">
            <h2 className="text-lg font-bold text-emerald-300 mb-2">Misión y Visión</h2>
            <p className="text-sm text-zinc-300 leading-relaxed">
              Un mundo donde la tecnología sirve al bienestar humano: control inteligente, datos
              protegidos e impacto ambiental transparente.
            </p>
          </div>

          <div className="prose prose-slate max-w-none">
            <h2 className="text-2xl font-bold text-zinc-100 mt-8 mb-4">Nuestros Valores</h2>
            <div className="grid md:grid-cols-2 gap-6 mb-8">
              <div className="bg-zinc-950 p-6 rounded-lg">
                <h3 className="font-bold text-zinc-100 mb-2">Privacidad Primero</h3>
                <p className="text-zinc-600 text-sm">
                  Para familias, empresas y escuelas: los datos sensibles permanecen bajo control
                  del usuario, nunca vendidos ni compartidos sin consentimiento explícito.
                </p>
              </div>
              <div className="bg-zinc-950 p-6 rounded-lg">
                <h3 className="font-bold text-zinc-100 mb-2">Transparencia Total</h3>
                <p className="text-zinc-600 text-sm">
                  Sin sorpresas, sin términos ocultos. Sabés exactamente qué recopilamos, dónde lo
                  procesamos, y cómo lo usamos.
                </p>
              </div>
              <div className="bg-zinc-950 p-6 rounded-lg">
                <h3 className="font-bold text-zinc-100 mb-2">Bienestar Integral</h3>
                <p className="text-zinc-600 text-sm">
                  Nuestras herramientas están diseñadas para fortalecer relaciones y mejorar calidad
                  de vida, no solo para controlar.
                </p>
              </div>
              <div className="bg-zinc-950 p-6 rounded-lg">
                <h3 className="font-bold text-zinc-100 mb-2">Accesibilidad</h3>
                <p className="text-zinc-600 text-sm">
                  El control y bienestar digital debe estar al alcance de todas las familias, PyMEs,
                  y instituciones educativas.
                </p>
              </div>
              <div className="bg-zinc-950 p-6 rounded-lg">
                <h3 className="font-bold text-zinc-100 mb-2">Impacto Ambiental Verificable</h3>
                <p className="text-zinc-600 text-sm">
                  Medimos y certificamos el impacto positivo que generas. No es marketing: es
                  sostenibilidad real.
                </p>
              </div>
              <div className="bg-zinc-950 p-6 rounded-lg">
                <h3 className="font-bold text-zinc-100 mb-2">Innovación Responsable</h3>
                <p className="text-zinc-600 text-sm">
                  Usamos IA y datos locales, pero nunca a costa de privacidad o autonomía.
                </p>
              </div>
            </div>

            <h2 className="text-2xl font-bold text-zinc-100 mt-8 mb-4">
              Nuestro Enfoque: Híbrido y Flexible
            </h2>
            <p className="text-zinc-600 leading-relaxed mb-4">
              Diseñamos ByeBut para adaptarse a diferentes necesidades y regulaciones:
            </p>
            <ul className="list-disc pl-6 text-zinc-600 space-y-2 mb-6">
              <li>
                <strong>Para familias y PyMEs:</strong> Cloud-first con control opcional en el
                dispositivo. Fácil configuración, gestión web, y acceso desde cualquier lugar.
              </li>
              <li>
                <strong>Para instituciones y gobierno:</strong> Modo on-prem/local-first cuando la
                normativa exige soberanía de datos. Desplegamos en su infraestructura para
                garantizar cumplimiento legal.
              </li>
              <li>
                <strong>Control en el dispositivo:</strong> El agente local aplica reglas sin
                dependencia total de conectividad, funcionando incluso en escenarios offline
                limitados.
              </li>
              <li>
                <strong>Privacidad por diseño:</strong> Encriptación, mínima recopilación de datos,
                y transparencia sobre dónde reside la información según el modo de operación.
              </li>
            </ul>

            <h2 className="text-2xl font-bold text-zinc-100 mt-8 mb-4">Nuestro Compromiso</h2>
            <p className="text-zinc-600 leading-relaxed mb-6">
              Seguimos comprometidos con mejorar continuamente ByeBut basándonos en el feedback de
              familias, empresas y escuelas que usan nuestra plataforma. Nosotros también somos
              padres, empleados, y educadores que entendemos los desafíos reales de crear una
              relación saludable con la tecnología.
            </p>

            <h2 className="text-2xl font-bold text-zinc-100 mt-8 mb-4">Contacto</h2>
            <p className="text-zinc-600 leading-relaxed">
              ¿Quieres saber más sobre nosotros? Contáctanos en{' '}
              <a href="mailto:hello@byebut.com" className="text-emerald-400 hover:underline">
                hello@byebut.com
              </a>
            </p>
          </div>
        </div>
      </div>
      <FooterPremium />
    </main>
  );
}
