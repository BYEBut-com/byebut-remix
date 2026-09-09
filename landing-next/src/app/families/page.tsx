import Link from 'next/link';
import { HeaderSegmentedTheme } from '@/components/sections/HeaderSegmentedTheme';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { TrustBuilders } from '@/components/sections/TrustBuilders';
import { SocialProofReal } from '@/components/sections/SocialProofReal';
import { GRADIENTS, SPACING } from '@/lib/design-constants';

export const dynamic = 'force-static';

export default function FamiliesPage() {
  return (
    <main>
      <HeaderSegmentedTheme segment="families" />
      
      {/* Hero Section */}
      <section className={`bg-gradient-to-br ${GRADIENTS.families.hero} text-white ${SPACING.hero}`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center">
            <h1 className="text-5xl font-bold mb-6">
              Hábitos Digitales Saludables para Familias Felices
            </h1>
            <p className="text-xl text-green-100 max-w-3xl mx-auto mb-8">
              Termina las batallas por el tiempo de pantalla y crea armonía familiar con 
              bienestar digital inteligente diseñado para familias modernas.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/contact"
                className="bg-white text-slate-900 px-8 py-4 rounded-lg font-semibold hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
              >
                Probar Premium 30 Días
              </Link>
              <Link
                href="/contact"
                className="border-2 border-white text-white px-8 py-4 rounded-lg font-semibold hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
              >
                Leer Historias de Familias
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Problem Section */}
      <section className={`${SPACING.section} bg-white`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              Cada Padre Enfrenta el Mismo Desafío Diario
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Batallas por el tiempo de pantalla, regaños constantes, culpa por monitorear - 
              el desafío de la crianza digital es real y agotador.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">
                Batallas por el Tiempo de Pantalla
              </h3>
              <p className="text-gray-700">
                Peleas diarias por la tarea y la hora de dormir, regaños constantes para que se 
                desconecten de los dispositivos, y frustración por el tiempo excesivo de pantalla.
              </p>
            </div>

            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">
                Impacto Académico
              </h3>
              <p className="text-gray-700">
                El tiempo de pantalla afecta la completitud de tareas, las calificaciones y la concentración - 
                creando estrés tanto para padres como para hijos.
              </p>
            </div>

            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">
                Preocupaciones de Salud
              </h3>
              <p className="text-gray-700">
                Interrupción del sueño por la luz azul, fatiga visual, comportamiento sedentario, 
                e impactos en la salud mental por el uso excesivo de redes sociales.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Solution Section */}
      <section className={`${SPACING.section} bg-gray-50`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              ByeBut: Bienestar Digital Enfocado en Familias
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Crea hábitos digitales saludables mientras terminas los conflictos por el tiempo de pantalla - 
              automatizado, inteligente y centrado en la familia.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">📚</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Modo Académico
              </h3>
              <p className="text-gray-600 text-sm">
                Bloquea distracciones durante el tiempo de tarea/estudio
              </p>
            </div>

            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">👨‍👩‍👧‍👦</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Tiempo en Familia
              </h3>
              <p className="text-gray-600 text-sm">
                Designa cenas y actividades familiares sin dispositivos
              </p>
            </div>

            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">😴</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Optimización del Sueño
              </h3>
              <p className="text-gray-600 text-sm">
                "Atardecer digital" gradual para mejor higiene del sueño
              </p>
            </div>

            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">🛡️</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Filtrado de Contenido
              </h3>
              <p className="text-gray-600 text-sm">
                Bloqueo de contenido apropiado por edad y monitoreo de seguridad
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Results Section */}
      <section className={`${SPACING.section} bg-white`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              Resultados Reales para Familias Reales
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Las familias que usan ByeBut ven mejoras dramáticas en la armonía del hogar
            </p>
          </div>

          <div className={`bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 rounded-2xl p-8 text-white`}>
            <div className="grid md:grid-cols-4 gap-6 text-center">
              <div>
                <div className="text-4xl font-bold mb-2">-40%</div>
                <div className="text-green-100">Batallas por Tiempo de Pantalla</div>
              </div>
              <div>
                <div className="text-4xl font-bold mb-2">+35%</div>
                <div className="text-green-100">Completitud de Tareas</div>
              </div>
              <div>
                <div className="text-4xl font-bold mb-2">-70%</div>
                <div className="text-green-100">Conflictos Familiares</div>
              </div>
              <div>
                <div className="text-4xl font-bold mb-2">+50%</div>
                <div className="text-green-100">Tiempo de Calidad en Familia</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section className={`${SPACING.section} bg-gray-50`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              Comienza con Premium 14 Días Gratis
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Probá todas las funciones premium sin compromiso durante 14 días. Después elegí tu plan o pasá al modo gratuito.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <div className="bg-white rounded-2xl shadow-lg p-8 border-2 border-green-500">
              <div className="text-slate-900 font-semibold mb-2">Trial Premium</div>
              <h3 className="text-2xl font-bold text-gray-900 mb-2">
                Probar Premium 14 Días
              </h3>
              <p className="text-gray-600 mb-4">Acceso completo a todas las funciones</p>
              <div className="text-4xl font-bold text-slate-900 mb-4">
                Gratis
              </div>
              <ul className="space-y-3 mb-6">
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                  </svg>
                  Hasta 2 dispositivos de niños
                </li>
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                  </svg>
                  Límites de tiempo de pantalla
                </li>
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                  </svg>
                  Filtrado de contenido
                </li>
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                  </svg>
                  Reportes semanales
                </li>
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                  </svg>
                  App de control en el dispositivo
                </li>
              </ul>
              <Link
                href="/contact"
                className="block text-center bg-green-600 text-white py-3 rounded-lg font-semibold hover:bg-green-700 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
              >
                Probar Premium 30 Días
              </Link>
            </div>

            <div className="bg-white rounded-2xl shadow-lg p-8">
              <h3 className="text-2xl font-bold text-gray-900 mb-2">
                Plan Familiar
              </h3>
              <p className="text-gray-600 mb-4">Hasta 4 dispositivos de niños</p>
              <div className="text-4xl font-bold text-slate-900 mb-4">
                $9.99<span className="text-lg text-gray-500">/mes</span>
              </div>
              <ul className="space-y-3 mb-6">
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                  </svg>
                  Todo en Premium Trial
                </li>
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                  </svg>
                  Programación avanzada
                </li>
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                  </svg>
                  Reportes diarios + alertas
                </li>
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                  </svg>
                  Soporte prioritario
                </li>
              </ul>
              <Link
                href="/contact"
                className="block text-center bg-green-600 text-white py-3 rounded-lg font-semibold hover:bg-green-700 transition-colors"
              >
                Elegir Plan Familiar
              </Link>
            </div>

            <div className="bg-white rounded-2xl shadow-lg p-8">
              <h3 className="text-2xl font-bold text-gray-900 mb-2">
                Plan Familiar Extendido
              </h3>
              <p className="text-gray-600 mb-4">Hasta 6 dispositivos de niños</p>
              <div className="text-4xl font-bold text-slate-900 mb-4">
                $14.99<span className="text-lg text-gray-500">/mes</span>
              </div>
              <ul className="space-y-3 mb-6">
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                  </svg>
                  Todo en Familiar
                </li>
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                  </svg>
                  Gestión multi-hogar
                </li>
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                  </svg>
                  Análisis avanzados
                </li>
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                  </svg>
                  Coaching de bienestar familiar
                </li>
              </ul>
              <Link
                href="/contact"
                className="block text-center bg-green-600 text-white py-3 rounded-lg font-semibold hover:bg-green-700 transition-colors"
              >
                Elegir Plan Extendido
              </Link>
            </div>
          </div>

          <div className="mt-8 text-center">
            <p className="text-gray-600 text-sm">
              Después de 30 días: si no elegís un plan, se degrada automáticamente al modo básico gratuito (1 dispositivo, funciones mínimas).
            </p>
          </div>
        </div>
      </section>

      {/* Trust + Social Proof Section */}
      <TrustBuilders segment="families" />
      <SocialProofReal segment="families" />

      {/* CTA Section */}
      <section className={`${SPACING.section} bg-gradient-to-r ${GRADIENTS.families.hero} text-white`}>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl font-bold mb-4">
            ¿Listo para Crear Armonía Familiar?
          </h2>
          <p className="text-xl text-white/90 mb-8">
            Inicia tu trial Premium de 30 días y descubre la diferencia que ByeBut puede hacer 
            en los hábitos digitales y el ambiente familiar de tu hogar
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/contact"
              className="bg-white text-slate-900 px-8 py-4 rounded-lg font-semibold hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
            >
              Probar Premium 30 Días
            </Link>
            <Link
              href="/contact"
              className="border-2 border-white text-white px-8 py-4 rounded-lg font-semibold hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
            >
              Más Información
            </Link>
          </div>
        </div>
      </section>

      <FooterPremium segment="families" />
    </main>
  );
}