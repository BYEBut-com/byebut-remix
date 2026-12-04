import Link from 'next/link';
import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { VerticalPricingSection } from '@/components/sections/VerticalPricingSection';

export const dynamic = 'force-static';

export default function TechStartupsPage() {
  return (
    <main className="public-page">
      <Header />

      {/* Hero Section */}
      <section className="bg-zinc-900 from-zinc-700 to-zinc-800 text-white py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h1 className="text-5xl font-bold mb-6">
              Productividad de Ingeniería y Cumplimiento de Impacto Digital
            </h1>
            <p className="text-xl text-zinc-300 max-w-3xl mx-auto mb-8">
              Recuperá tiempo de ingeniería perdido en distracciones digitales y medí el consumo
              energético de tus equipos. Diseñado para startups tecnológicas en crecimiento.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/contact"
                className="bg-emerald-500 text-zinc-950 px-8 py-4 rounded-lg font-semibold hover:bg-emerald-400 transition-colors"
              >
                Solicitar Demo
              </Link>
              <Link
                href="/enterprise"
                className="border-2 border-white text-white px-8 py-4 rounded-lg font-semibold hover:bg-white/10 transition-colors"
              >
                Ver Planes Empresariales
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Problem Section */}
      <section className="py-20 bg-zinc-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-zinc-100 mb-4">
              La Crisis de Productividad de Ingeniería
            </h2>
            <p className="text-xl text-zinc-400 max-w-3xl mx-auto">
              Las distracciones digitales fragmentan la atención de los equipos de ingeniería y
              suman costos energéticos evitables.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">Distracciones Digitales</h3>
              <p className="text-gray-700">
                Los ingenieros pierden 2-3 horas diarias en redes sociales, noticias y navegación no
                laboral, destruyendo el trabajo profundo y la resolución creativa de problemas.
              </p>
            </div>

            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">Costos Energéticos</h3>
              <p className="text-gray-700">
                Los costos energéticos de estaciones de trabajo crecen 15-20% con cada ingeniero
                añadido, con PCs inactivos desperdiciando energía significativa fuera del horario
                laboral.
              </p>
            </div>

            <div className="bg-red-50 rounded-lg p-6">
              <h3 className="text-xl font-semibold text-red-800 mb-3">
                Cumplimiento de Impacto Digital
              </h3>
              <p className="text-gray-700">
                Los inversores requieren métricas de impacto digital para financiamiento, pero la
                medición de huella de carbono digital es compleja y a menudo ignorada.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Solution Section */}
      <section className="py-20 bg-zinc-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-zinc-100 mb-4">
              ByeBut: Diseñado para Equipos de Ingeniería
            </h2>
            <p className="text-xl text-zinc-400 max-w-3xl mx-auto">
              Plataforma de bienestar digital con IA que crea entornos de ingeniería productivos
              mientras protege el bienestar del equipo.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-zinc-900 rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">🎯</div>
              <h3 className="text-lg font-semibold text-zinc-100 mb-2">Seguimiento Inteligente</h3>
              <p className="text-zinc-400 text-sm">
                Monitoreo automatizado sin invasión de privacidad
              </p>
            </div>

            <div className="bg-zinc-900 rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">⚡</div>
              <h3 className="text-lg font-semibold text-zinc-100 mb-2">Modo Enfoque</h3>
              <p className="text-zinc-400 text-sm">
                Bloquea distracciones durante sesiones de trabajo profundo
              </p>
            </div>

            <div className="bg-zinc-900 rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">🌱</div>
              <h3 className="text-lg font-semibold text-zinc-100 mb-2">Optimización Energética</h3>
              <p className="text-zinc-400 text-sm">
                Reducción del consumo en estaciones de trabajo (medición en desarrollo)
              </p>
            </div>

            <div className="bg-zinc-900 rounded-lg p-6 shadow-md">
              <div className="text-3xl mb-3">📊</div>
              <h3 className="text-lg font-semibold text-zinc-100 mb-2">Reportes de Impacto</h3>
              <p className="text-zinc-400 text-sm">
                Métricas de sostenibilidad (huella de carbono en desarrollo)
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Section */}
      <section className="py-20 bg-zinc-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-zinc-100 mb-4">Qué podés medir con ByeBut</h2>
            <p className="text-xl text-zinc-400 max-w-3xl mx-auto">
              Señales de productividad y sostenibilidad que tu equipo puede verificar en el panel,
              sin métricas inventadas.
            </p>
          </div>

          <div className="bg-zinc-900 from-zinc-700 to-zinc-800 rounded-2xl p-8 text-white">
            <div className="grid md:grid-cols-4 gap-6 text-center">
              <div>
                <div className="text-2xl font-bold mb-2">Tiempo de enfoque</div>
                <div className="text-blue-100 text-sm">
                  Bloques de concentración y señales de interrupción por persona
                </div>
              </div>
              <div>
                <div className="text-2xl font-bold mb-2">Consumo por dispositivo</div>
                <div className="text-blue-100 text-sm">
                  Estimación de energía por estación de trabajo, con datos reales del equipo
                </div>
              </div>
              <div>
                <div className="text-2xl font-bold mb-2">Huella digital</div>
                <div className="text-blue-100 text-sm">
                  CO₂ estimado y reportes de impacto para stakeholders (en desarrollo)
                </div>
              </div>
              <div>
                <div className="text-2xl font-bold mb-2">Bienestar del equipo</div>
                <div className="text-blue-100 text-sm">
                  Patrones de fatiga y carga laboral con alertas tempranas
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Architecture Section */}
      <section className="py-20 bg-zinc-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-zinc-100 mb-4">Arquitectura Híbrida Flexible</h2>
            <p className="text-xl text-zinc-400 max-w-3xl mx-auto">
              Despliegue según tus necesidades: cloud-first para rapidez, on-prem para soberanía de
              datos
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8">
            <div className="bg-zinc-900 rounded-2xl shadow-lg p-8">
              <h3 className="text-2xl font-bold text-zinc-100 mb-4">Cloud-First</h3>
              <p className="text-zinc-400 mb-4">
                Ideal para startups que buscan implementación rápida y mínima infraestructura
                propia.
              </p>
              <ul className="space-y-3">
                <li className="flex items-center">
                  <svg
                    className="w-5 h-5 text-green-500 mr-2"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                  Implementación en 24-48 horas
                </li>
                <li className="flex items-center">
                  <svg
                    className="w-5 h-5 text-green-500 mr-2"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                  Gestión desde dashboard web
                </li>
                <li className="flex items-center">
                  <svg
                    className="w-5 h-5 text-green-500 mr-2"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                  Actualizaciones automáticas
                </li>
                <li className="flex items-center">
                  <svg
                    className="w-5 h-5 text-green-500 mr-2"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                  Seguridad industrial estándar
                </li>
              </ul>
            </div>

            <div className="bg-zinc-900 rounded-2xl shadow-lg p-8">
              <h3 className="text-2xl font-bold text-zinc-100 mb-4">On-Prem/Local-First</h3>
              <p className="text-zinc-400 mb-4">
                Para empresas con requisitos de soberanía de datos o normativas estrictas.
              </p>
              <ul className="space-y-3">
                <li className="flex items-center">
                  <svg
                    className="w-5 h-5 text-green-500 mr-2"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                  Datos en tu infraestructura
                </li>
                <li className="flex items-center">
                  <svg
                    className="w-5 h-5 text-green-500 mr-2"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                  Control de acceso y registros de auditoría
                </li>
                <li className="flex items-center">
                  <svg
                    className="w-5 h-5 text-green-500 mr-2"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                  Integración con sistemas existentes
                </li>
                <li className="flex items-center">
                  <svg
                    className="w-5 h-5 text-green-500 mr-2"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                  Control total sobre datos
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Section (SSOT @byebut/pricing) */}
      <VerticalPricingSection
        segment="tech-startups"
        title="Precios para startups tecnológicas"
        subtitle="Planes transparentes, sin costos ocultos, que escalan con tu equipo"
      />

      {/* CTA Section */}
      <section className="py-20 bg-zinc-900 from-zinc-700 to-zinc-800 text-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl font-bold mb-4">
            ¿Listo para Transformar la Productividad de tu Equipo de Ingeniería?
          </h2>
          <p className="text-xl text-white/90 mb-8">
            Agenda una demo de 15 minutos para ver cómo ByeBut puede ayudar a tu equipo a trabajar
            más rápido mientras reduce costos
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/enterprise"
              className="bg-emerald-500 text-zinc-950 px-8 py-4 rounded-lg font-semibold hover:bg-emerald-400 transition-colors"
            >
              Ver Planes Empresariales
            </Link>
            <Link
              href="/contact"
              className="border-2 border-white text-white px-8 py-4 rounded-lg font-semibold hover:bg-white/10 transition-colors"
            >
              Solicitar Demo
            </Link>
          </div>
        </div>
      </section>

      <FooterPremium />
    </main>
  );
}
