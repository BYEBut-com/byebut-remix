export function CTAFinal() {
  const perks = [
    "Compatible con Android y Web",
    "Datos cifrados end-to-end (Q4 2026)",
    "Cancelá cuando quieras, tus datos son tuyos",
  ];

  return (
    <section className="bg-gradient-to-br from-blue-500 to-blue-700 text-white text-center py-20 px-5">
      <div className="max-w-2xl mx-auto">
        <h2 className="text-4xl font-bold mb-5">
          Empezá hoy. Tus datos, tus reglas.
        </h2>
        <p className="text-xl mb-10 opacity-90">
          Probá ByeBut gratis durante 30 días. Sin tarjeta de crédito. Sin
          compromisos.
          <br />
          Si no te convence, exportás tus datos y listo.
        </p>

        <button className="bg-white text-blue-600 font-semibold px-9 py-4 rounded-lg text-lg hover:bg-blue-50 transition-colors">
          Crear cuenta familiar (gratis)
        </button>

        <ul className="mt-12 space-y-2 text-sm text-blue-100">
          {perks.map((p) => (
            <li key={p}>✓ {p}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
