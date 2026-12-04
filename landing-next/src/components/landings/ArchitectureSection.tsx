import { GRADIENTS, SPACING } from '@/lib/design-constants';

interface ArchitectureSectionProps {
  gradient?: string;
  cloudFirst?: boolean;
  onPrem?: boolean;
}

export default function ArchitectureSection({
  gradient,
  cloudFirst = true,
  onPrem = true,
}: ArchitectureSectionProps) {
  const heroGradient = gradient || GRADIENTS.enterprise.hero;

  return (
    <section className={`${SPACING.section} bg-zinc-950`}>
      <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-zinc-100 mb-4">Arquitectura Híbrida Flexible</h2>
          <p className="text-xl text-zinc-400 max-w-3xl mx-auto">
            Despliegue según tus necesidades: cloud-first para rapidez, on-prem para soberanía de
            datos
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-8">
          {cloudFirst && (
            <div className="bg-zinc-900 rounded-2xl shadow-lg p-8">
              <h3 className="text-2xl font-bold text-zinc-100 mb-4">Cloud-First</h3>
              <p className="text-zinc-400 mb-4">
                Ideal para empresas que buscan implementación rápida y mínima infraestructura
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
          )}

          {onPrem && (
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
          )}
        </div>
      </div>
    </section>
  );
}
