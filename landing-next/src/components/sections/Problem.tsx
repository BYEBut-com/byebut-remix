export function Problem() {
  const items = [
    { icon: "📱", text: "Qué apps usan y cuándo" },
    { icon: "🌐", text: "Qué sitios visitan y qué buscan" },
    { icon: "📍", text: "Dónde están en cada momento" },
    { icon: "💬", text: "En algunos casos, capturas de pantalla y mensajes" },
  ];

  return (
    <section id="problema" className="py-20 bg-gray-50">
      <div className="max-w-6xl mx-auto px-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-14 items-center">
          {/* Texto */}
          <div>
            <h2 className="text-4xl font-bold mb-5">
              El problema que nadie te cuenta
            </h2>
            <p className="text-lg text-gray-600 mb-4">
              Las apps tradicionales de control parental envían{" "}
              <strong>todos los datos de actividad de tus hijos</strong> a sus
              servidores:
            </p>
            <ul className="space-y-2 mb-6">
              {items.map(({ icon, text }) => (
                <li key={text} className="flex items-start gap-2 text-gray-700">
                  <span aria-hidden="true">{icon}</span>
                  {text}
                </li>
              ))}
            </ul>
            <p className="text-lg text-gray-700">
              <strong>Resultado:</strong> Un archivo histórico completo de la
              infancia digital de tu hijo, almacenado y procesado por una
              empresa privada.
            </p>
          </div>

          {/* Visual */}
          <div className="bg-white p-8 rounded-xl shadow-sm flex justify-center">
            <svg
              viewBox="0 0 200 200"
              xmlns="http://www.w3.org/2000/svg"
              className="w-48 h-48"
              aria-hidden="true"
            >
              <path
                d="M50 100 Q40 90 50 80 Q60 70 75 75 Q85 60 100 65 Q120 55 125 75 Q145 80 140 100 L60 100"
                fill="#EF4444"
                opacity="0.2"
              />
              <circle cx="80" cy="60" r="5" fill="#EF4444" />
              <circle cx="100" cy="50" r="5" fill="#EF4444" />
              <circle cx="120" cy="70" r="5" fill="#EF4444" />
              <circle
                cx="100" cy="130" r="30"
                fill="none" stroke="#EF4444" strokeWidth="2"
              />
              <text
                x="100" y="140"
                textAnchor="middle"
                fill="#EF4444"
                fontSize="35"
                fontWeight="bold"
              >
                !
              </text>
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
}
