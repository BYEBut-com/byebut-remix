import { Button } from "@/components/ui/Button";

export function Hero() {
  return (
    <section className="bg-gradient-to-br from-gray-800 to-gray-900 text-white py-28 text-center">
      <div className="max-w-6xl mx-auto px-5">
        <h1 className="text-5xl font-bold mb-5 leading-tight">
          El bienestar digital
          <br />
          de tu familia, en tus manos.
        </h1>

        <h2 className="text-2xl font-bold mb-7 opacity-95">
          Para padres que quieren acompañar, no espiar.
        </h2>

        <p className="text-xl mb-10 opacity-90 leading-relaxed max-w-2xl mx-auto">
          La primera app donde{" "}
          <strong>vos elegís qué datos compartir</strong> — sin que ninguna
          empresa vea la actividad de tus hijos.
          <br />
          Privacidad por diseño. MVP beta disponible hoy.
        </p>

        <div className="flex gap-5 justify-center flex-wrap mb-16">
          <Button size="lg">Empezá con tu familia (gratis)</Button>
          <Button variant="secondary" size="lg">
            Ver cómo funciona (90 seg)
          </Button>
        </div>

        {/* Hero visual — dispositivos con candado E2E */}
        <div className="mt-16 flex justify-center">
          <svg
            viewBox="0 0 400 300"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full max-w-md drop-shadow-2xl"
            aria-hidden="true"
          >
            {/* Dispositivos */}
            <rect
              x="50" y="80" width="100" height="140"
              rx="8" fill="#E5E7EB" stroke="white" strokeWidth="2"
            />
            <rect
              x="250" y="80" width="100" height="140"
              rx="8" fill="#E5E7EB" stroke="white" strokeWidth="2"
            />
            {/* Pantallas */}
            <rect x="60" y="90" width="80" height="100" rx="4" fill="#10B981" />
            <rect x="260" y="90" width="80" height="100" rx="4" fill="#10B981" />
            {/* Candado central */}
            <g transform="translate(200,140)">
              <circle cx="0" cy="0" r="22" fill="#3B82F6" />
              <path
                d="M-8-4 L-8-9 Q-8-13 -4-13 L4-13 Q8-13 8-9 L8-4 M-10-4 L10-4 L10 7 L-10 7 Z"
                fill="white"
              />
            </g>
            {/* Línea de conexión */}
            <line
              x1="150" y1="150" x2="250" y2="150"
              stroke="white" strokeWidth="2" strokeDasharray="5,5"
            />
          </svg>
        </div>
      </div>
    </section>
  );
}
