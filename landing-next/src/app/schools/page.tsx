import Link from 'next/link';
import { HeaderSegmentedTheme } from '@/components/sections/HeaderSegmentedTheme';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { TrustBuilders } from '@/components/sections/TrustBuilders';
import { SocialProofReal } from '@/components/sections/SocialProofReal';
import { GRADIENTS, SPACING } from '@/lib/design-constants';

export const dynamic = 'force-static';

export default function SchoolsPage() {
  return (
    <main>
      <HeaderSegmentedTheme segment="schools" />
      
      {/* Hero Section */}
      <section className={`bg-gradient-to-br ${GRADIENTS.schools.hero} text-white ${SPACING.hero}`}>
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center">
            <h1 className="text-5xl font-bold mb-6">
              Entornos de Aprendizaje Digital Productivos
            </h1>
            <p className="text-xl text-purple-100 max-w-3xl mx-auto mb-8">
              Crea aulas enfocadas mientras proteges el bienestar estudiantil - 
              bienestar digital educativo primero para escuelas modernas.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/contact"
                className="bg-white text-slate-900 px-8 py-4 rounded-lg font-semibold hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
              >
                Iniciar Piloto Escolar de 60 Días
              </Link>
              <Link
                href="/contact"
                className="border-2 border-white text-white px-8 py-4 rounded-lg font-semibold hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
              >
                Más Información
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
              Las Escuelas Enfrentan Desafíos Digitales Crecientes
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Distracción estudiantil, carga docente, preocupaciones de padres y requisitos 
              de cumplimiento - el entorno de aprendizaje digital tiene desafíos complejos.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">
                Distracción Estudiantil
              </h3>
              <p className="text-gray-700">
                Estudiantes usando dispositivos para juegos y redes sociales durante clase, 
                reduciendo resultados de aprendizaje y creando desafíos de gestión del aula.
              </p>
            </div>

            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">
                Carga Docente
              </h3>
              <p className="text-gray-700">
                Docentes gastando 15-20% del tiempo de clase monitoreando el uso de dispositivos 
                en lugar de enfocarse en la instrucción y la interacción estudiantil.
              </p>
            </div>

            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">
                Presión de Cumplimiento
              </h3>
              <p className="text-gray-700">
                Distritos requieren métricas de bienestar digital y reportes ESG, 
                pero las escuelas carecen de herramientas para proporcionar estos datos eficientemente.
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
              ByeBut: Bienestar Digital Educativo Primero
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Empodera a los docentes para enfocarse en enseñar mientras asegura 
              entornos de aprendizaje digital productivos y preparación para el cumplimiento.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">📚</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Filtrado de Contenido Educativo
              </h3>
              <p className="text-gray-600 text-sm">
                Solo aplicaciones educativas durante el tiempo de clase
              </p>
            </div>

            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">👨‍🏫</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Panel Docente
              </h3>
              <p className="text-gray-600 text-sm">
                Cumplimiento de un vistazo, carga de monitoreo reducida
              </p>
            </div>

            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">👨‍👩‍👧</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Portal para Padres
              </h3>
              <p className="text-gray-600 text-sm">
                Transparencia sin comprometer la privacidad estudiantil
              </p>
            </div>

            <div className="bg-white rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">📊</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Reportes de Cumplimiento
              </h3>
              <p className="text-gray-600 text-sm">
                Requisitos de reporte automatizados para distrito/estado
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
              Resultados Comprobados para Escuelas
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Las escuelas que usan ByeBut ven mejoras dramáticas en el enfoque del aula y la satisfacción docente
            </p>
          </div>

          <div className={`bg-gradient-to-r ${GRADIENTS.schools.hero} rounded-2xl p-8 text-white`}>
            <div className="grid md:grid-cols-4 gap-6 text-center">
              <div>
                <div className="text-4xl font-bold mb-2">+27%</div>
                <div className="text-purple-100">Tiempo Enfocado</div>
              </div>
              <div>
                <div className="text-4xl font-bold mb-2">-80%</div>
                <div className="text-purple-100">Tiempo de Monitoreo Docente</div>
              </div>
              <div>
                <div className="text-4xl font-bold mb-2">-80%</div>
                <div className="text-purple-100">Quejas de Padres</div>
              </div>
              <div>
                <div className="text-4xl font-bold mb-2">+50%</div>
                <div className="text-purple-100">Satisfacción Docente</div>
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
              Precios Diseñados para Presupuestos Educativos
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Modelo simple por alumno con piloto gratuito para instituciones
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <div className="bg-white rounded-2xl shadow-lg p-8">
              <h3 className="text-2xl font-bold text-gray-900 mb-2">
                Piloto Institucional
              </h3>
              <p className="text-gray-600 mb-4">Hasta 100 estudiantes</p>
              <div className="text-4xl font-bold text-slate-900 mb-4">
                Gratis
              </div>
              <ul className="space-y-3 mb-6">
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                  </svg>
                  Panel docente completo
                </li>
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                  </svg>
                  Portal para padres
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
                  Reportes básicos
                </li>
              </ul>
              <Link
                href="/contact"
                className="block text-center bg-purple-600 text-white py-3 rounded-lg font-semibold hover:bg-purple-700 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
              >
                Iniciar Piloto
              </Link>
            </div>

            <div className="bg-white rounded-2xl shadow-lg p-8 border-2 border-purple-500">
              <div className="text-slate-900 font-semibold mb-2">Más Popular</div>
              <h3 className="text-2xl font-bold text-gray-900 mb-2">
                Plan Institución
              </h3>
              <p className="text-gray-600 mb-4">Escuelas individuales</p>
              <div className="text-4xl font-bold text-slate-900 mb-4">
                $1<span className="text-lg text-gray-500">/alumno/mes</span>
              </div>
              <ul className="space-y-3 mb-6">
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                  </svg>
                  Todo en Piloto
                </li>
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                  </svg>
                  Paneles multi-docente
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
                  Reportes de cumplimiento ESG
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
                className="block text-center bg-purple-600 text-white py-3 rounded-lg font-semibold hover:bg-purple-700 transition-colors"
              >
                Solicitar Cotización
              </Link>
            </div>

            <div className="bg-white rounded-2xl shadow-lg p-8">
              <h3 className="text-2xl font-bold text-gray-900 mb-2">
                Plan Red-Distrito
              </h3>
              <p className="text-gray-600 mb-4">Múltiples escuelas</p>
              <div className="text-4xl font-bold text-slate-900 mb-4">
                $2<span className="text-lg text-gray-500">/alumno/mes</span>
              </div>
              <ul className="space-y-3 mb-6">
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                  </svg>
                  Todo en Institución
                </li>
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                  </svg>
                  Analíticas a nivel distrito
                </li>
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                  </svg>
                  Integraciones personalizadas (LMS, SIS)
                </li>
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                  </svg>
                  Capacitación de desarrollo profesional
                </li>
                <li className="flex items-center">
                  <svg className="w-5 h-5 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                  </svg>
                  Soporte para escritura de subvenciones
                </li>
              </ul>
              <Link
                href="/contact"
                className="block text-center bg-purple-600 text-white py-3 rounded-lg font-semibold hover:bg-purple-700 transition-colors"
              >
                Contactar Ventas
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Trust + Social Proof Section */}
      <TrustBuilders segment="schools" />
      <SocialProofReal segment="schools" />

      {/* CTA Section */}
      <section className={`${SPACING.section} bg-gradient-to-r ${GRADIENTS.schools.hero} text-white`}>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl font-bold mb-4">
            ¿Listo para Transformar el Entorno de Aprendizaje Digital de tu Escuela?
          </h2>
          <p className="text-xl text-white/90 mb-8">
            Inicia tu piloto escolar de 60 días y descubre cómo ByeBut puede ayudar a los docentes 
            a enfocarse en enseñar mientras asegura un aprendizaje digital productivo
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/contact"
              className="bg-white text-slate-900 px-8 py-4 rounded-lg font-semibold hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white transition-colors"
            >
              Iniciar Piloto Escolar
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

      <FooterPremium segment="schools" />
    </main>
  );
}
