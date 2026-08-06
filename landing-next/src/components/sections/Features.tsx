const features = [
  {
    icon: "⏰",
    title: "Límites inteligentes",
    bullets: [
      { label: "Curfew dinámico", desc: "Ajusta horarios según contexto (exámenes, fin de semana, vacaciones)" },
      { label: "Por app y categoría", desc: "Límites granulares sin bloquear todo" },
    ],
  },
  {
    icon: "📊",
    title: "Foco y productividad",
    bullets: [
      { label: "Time Well Spent", desc: "Mide no solo cuánto, sino cómo usa el tiempo" },
      { label: "XP por hábitos", desc: "Gamificación de lectura, ejercicio y descanso" },
    ],
  },
  {
    icon: "🌱",
    title: "Huella de carbono",
    bullets: [
      { label: "CO₂ tracking", desc: "Calcula el impacto ambiental del tiempo de pantalla" },
      { label: "Desafíos familiares", desc: "Reducir consumo energético digital juntos" },
    ],
  },
  {
    icon: "🔐",
    title: "Sincronización segura (Q4 2026)",
    bullets: [
      { label: "E2E encryption", desc: "Cifrado de punta a punta entre dispositivos (en desarrollo)" },
      { label: "Backup local", desc: "Exportá tus datos cuando quieras" },
    ],
  },
];

export function Features() {
  return (
    <section id="features" className="py-20 bg-gray-50">
      <div className="max-w-6xl mx-auto px-5">
        <h2 className="text-4xl font-bold text-center mb-12">
          Todo lo que necesitás,
          <br />
          sin sacrificar privacidad
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-7">
          {features.map(({ icon, title, bullets }) => (
            <article
              key={title}
              className="bg-white p-7 rounded-xl shadow-sm hover:-translate-y-1 hover:shadow-lg transition-all duration-300"
            >
              <div className="text-4xl mb-4" aria-hidden="true">
                {icon}
              </div>
              <h3 className="text-xl font-bold mb-4">{title}</h3>
              {bullets.map(({ label, desc }) => (
                <p key={label} className="text-sm text-gray-500 mb-2">
                  <strong className="text-gray-700">{label}:</strong> {desc}
                </p>
              ))}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
