const steps = [
  {
    num: "1️⃣",
    title: "Almacena todo localmente",
    desc: "Cada dispositivo de tu familia guarda sus propios datos",
  },
  {
    num: "2️⃣",
    title: "Sincroniza segura (Q4 2026)",
    desc: "Si querés compartir entre dispositivos, usaremos E2E encryption de punta a punta",
  },
  {
    num: "3️⃣",
    title: "Relay ciego",
    desc: "Nuestros servidores solo conectan, pero NO pueden descifrar",
  },
];

export function Solution() {
  return (
    <section id="solucion" className="py-20 bg-white">
      <div className="max-w-6xl mx-auto px-5">
        <h2 className="text-4xl font-bold text-center mb-4">
          ByeBut invierte esta ecuación
        </h2>
        <h3 className="text-2xl font-bold text-center text-blue-500 mb-12">
          LocalFirst: tus datos viven en tus dispositivos
        </h3>

        <div className="bg-gray-50 rounded-xl p-10 mb-12">
          <p className="text-xl text-gray-900 text-center mb-8">
            En lugar de enviar información sensible a la nube, ByeBut:
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
            {steps.map(({ num, title, desc }) => (
              <div
                key={title}
                className="bg-white p-6 rounded-lg border-l-4 border-blue-500"
              >
                <h4 className="font-bold text-gray-900 mb-2">
                  {num} {title}
                </h4>
                <p className="text-gray-500 text-sm">{desc}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="text-center text-lg text-gray-600 italic">
          <strong>Analogía:</strong> Es como WhatsApp, pero para el bienestar
          digital familiar.
        </p>
      </div>
    </section>
  );
}
