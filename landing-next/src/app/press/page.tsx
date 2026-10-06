import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';

export const dynamic = 'force-static';

export default function PressPage() {
  return (
    <main>
      <Header />
      <div className="min-h-screen bg-white py-20">
        <div className="max-w-4xl mx-auto px-5">
          <h1 className="text-4xl font-black text-slate-900 mb-6">Sala de Prensa</h1>
          <p className="text-slate-600 leading-relaxed mb-8">
            Recursos para medios de comunicación y periodistas interesados en ByeBut.
          </p>

          <div className="prose prose-slate max-w-none">
            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Sobre ByeBut</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              ByeBut es una plataforma de bienestar digital con arquitectura híbrida fundada en 2026
              en Buenos Aires, Argentina. Nuestra misión es empoderar a familias e instituciones
              para crear relaciones digitales saludables mediante herramientas que respetan la
              privacidad y se adaptan a diferentes regulaciones.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Datos Clave</h2>
            <div className="grid md:grid-cols-2 gap-4 mb-8">
              <div className="bg-slate-50 p-4 rounded-lg">
                <p className="text-sm text-slate-600">Fundación</p>
                <p className="text-lg font-bold text-slate-900">2026</p>
              </div>
              <div className="bg-slate-50 p-4 rounded-lg">
                <p className="text-sm text-slate-600">Sede</p>
                <p className="text-lg font-bold text-slate-900">Buenos Aires, Argentina</p>
              </div>
              <div className="bg-slate-50 p-4 rounded-lg">
                <p className="text-sm text-slate-600">Arquitectura</p>
                <p className="text-lg font-bold text-slate-900">Híbrida (Cloud + On-Prem)</p>
              </div>
              <div className="bg-slate-50 p-4 rounded-lg">
                <p className="text-sm text-slate-600">Modelo</p>
                <p className="text-lg font-bold text-slate-900">Trial Premium → Suscripción</p>
              </div>
            </div>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Diferenciadores</h2>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>
                Primera plataforma de bienestar digital con modo on-prem para instituciones en
                Latinoamérica
              </li>
              <li>Opción de deployment on-prem disponible para instituciones</li>
              <li>Cifrado en tránsito (TLS) y en reposo (AES-256)</li>
              <li>Desarrollado por padres para padres</li>
              <li>Código abierto en componentes clave</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Recursos para Medios</h2>
            <div className="bg-blue-50 p-6 rounded-lg mb-6">
              <h3 className="font-bold text-slate-900 mb-2">Kit de Prensa</h3>
              <p className="text-slate-600 text-sm mb-4">
                Logotipos, imágenes de producto, hojas de estilo y más.
              </p>
              <a href="mailto:press@byebut.com" className="text-blue-600 hover:underline text-sm">
                Solicitar kit de prensa →
              </a>
            </div>

            <div className="bg-violet-50 p-6 rounded-lg mb-6">
              <h3 className="font-bold text-slate-900 mb-2">Entrevistas</h3>
              <p className="text-slate-600 text-sm mb-4">
                Disponibles para entrevistas con fundadores y equipo técnico.
              </p>
              <a href="mailto:press@byebut.com" className="text-blue-600 hover:underline text-sm">
                Solicitar entrevista →
              </a>
            </div>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Contacto de Prensa</h2>
            <p className="text-slate-600 leading-relaxed">
              Para consultas de prensa, entrevistas o recursos mediáticos:{' '}
              <a href="mailto:press@byebut.com" className="text-blue-600 hover:underline">
                press@byebut.com
              </a>
            </p>
          </div>
        </div>
      </div>
      <FooterPremium />
    </main>
  );
}
