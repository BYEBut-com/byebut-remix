import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';

export const dynamic = 'force-static';

export default function PressPage() {
  return (
    <main>
      <Header />
      <div className="min-h-screen bg-zinc-900 py-20">
        <div className="max-w-4xl mx-auto px-5">
          <h1 className="text-4xl font-bold text-zinc-100 mb-6">Sala de Prensa</h1>
          <p className="text-zinc-600 leading-relaxed mb-8">
            Recursos para medios de comunicación y periodistas interesados en ByeBut.
          </p>

          <div className="prose prose-slate max-w-none">
            <h2 className="text-2xl font-bold text-zinc-100 mt-8 mb-4">Sobre ByeBut</h2>
            <p className="text-zinc-600 leading-relaxed mb-4">
              ByeBut desarrolla herramientas web, un agente de dispositivo para Windows y una
              interfaz de línea de comandos. Las capacidades y los flujos de datos dependen de cada
              módulo y su configuración.
            </p>

            <h2 className="text-2xl font-bold text-zinc-100 mt-8 mb-4">Información del producto</h2>
            <div className="grid md:grid-cols-2 gap-4 mb-8">
              <div className="bg-zinc-950 p-4 rounded-lg">
                <p className="text-sm text-zinc-600">Superficies</p>
                <p className="text-lg font-bold text-zinc-100">Web · Agent · CLI</p>
              </div>
              <div className="bg-zinc-950 p-4 rounded-lg">
                <p className="text-sm text-zinc-600">Disponibilidad</p>
                <p className="text-lg font-bold text-zinc-100">Según módulo</p>
              </div>
              <div className="bg-zinc-950 p-4 rounded-lg">
                <p className="text-sm text-zinc-600">Tratamiento de datos</p>
                <p className="text-lg font-bold text-zinc-100">Según función y configuración</p>
              </div>
              <div className="bg-zinc-950 p-4 rounded-lg">
                <p className="text-sm text-zinc-600">Documentación</p>
                <p className="text-lg font-bold text-zinc-100">byebut.com/developers</p>
              </div>
            </div>

            <h2 className="text-2xl font-bold text-zinc-100 mt-8 mb-4">Alcance de esta ficha</h2>
            <p className="text-zinc-600 leading-relaxed mb-4">
              Esta página no publica cifras de usuarios, ahorros, certificaciones, auditorías
              externas ni garantías de despliegue. Para confirmar una capacidad concreta, consultá
              la documentación técnica o escribinos.
            </p>

            <h2 className="text-2xl font-bold text-zinc-100 mt-8 mb-4">Recursos para Medios</h2>
            <div className="bg-blue-50 p-6 rounded-lg mb-6">
              <h3 className="font-bold text-zinc-100 mb-2">Kit de Prensa</h3>
              <p className="text-zinc-600 text-sm mb-4">
                Solicitá logotipos o material de producto; confirmaremos qué recursos están
                disponibles.
              </p>
              <a
                href="mailto:press@byebut.com"
                className="text-emerald-400 hover:underline text-sm"
              >
                Solicitar kit de prensa →
              </a>
            </div>

            <div className="bg-violet-50 p-6 rounded-lg mb-6">
              <h3 className="font-bold text-zinc-100 mb-2">Entrevistas</h3>
              <p className="text-zinc-600 text-sm mb-4">
                Podés solicitar una entrevista con el equipo; la disponibilidad se confirma al
                responder.
              </p>
              <a
                href="mailto:press@byebut.com"
                className="text-emerald-400 hover:underline text-sm"
              >
                Solicitar entrevista →
              </a>
            </div>

            <h2 className="text-2xl font-bold text-zinc-100 mt-8 mb-4">Contacto de Prensa</h2>
            <p className="text-zinc-600 leading-relaxed">
              Para consultas de prensa, entrevistas o recursos mediáticos:{' '}
              <a href="mailto:press@byebut.com" className="text-emerald-400 hover:underline">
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
