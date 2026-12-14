import { SPACING } from '@/lib/design-constants';

interface ArchitectureSectionProps {
  gradient?: string;
  cloudFirst?: boolean;
  onPrem?: boolean;
}

export default function ArchitectureSection({
  cloudFirst = true,
  onPrem = false,
}: ArchitectureSectionProps) {
  return (
    <section className={`${SPACING.section} bg-zinc-950`}>
      <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-zinc-100 mb-4">Opciones de operación</h2>
          <p className="text-xl text-zinc-400 max-w-3xl mx-auto">
            La disponibilidad de cada modalidad se confirma para el módulo y el entorno concretos.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-8">
          {cloudFirst && (
            <div className="bg-zinc-900 rounded-2xl shadow-lg p-8">
              <h3 className="text-2xl font-bold text-zinc-100 mb-4">Servicios web</h3>
              <p className="text-zinc-400 mb-4">
                Algunas herramientas de ByeBut usan servicios web. Revisá el flujo de datos y los
                requisitos de cada módulo.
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
                  Disponibilidad según el módulo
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
                  Requisitos según el entorno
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
                  Controles según el servicio
                </li>
              </ul>
            </div>
          )}

          {onPrem && (
            <div className="bg-zinc-900 rounded-2xl shadow-lg p-8">
              <h3 className="text-2xl font-bold text-zinc-100 mb-4">Despliegue específico</h3>
              <p className="text-zinc-400 mb-4">
                Consultá disponibilidad y condiciones antes de asumir un despliegue local o privado.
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
                  Disponibilidad por confirmar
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
                  Controles según el proyecto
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
                  Integraciones a evaluar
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
                  Alcance por confirmar
                </li>
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
