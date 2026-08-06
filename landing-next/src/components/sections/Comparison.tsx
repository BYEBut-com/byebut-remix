type CellValue = {
  text: string;
  color: "green" | "red" | "yellow" | "gray" | "neutral";
};

type ComparisonRow = {
  feature: string;
  mvp: CellValue;
  roadmap: CellValue;
  competition: CellValue;
};

const rows: ComparisonRow[] = [
  {
    feature: "Datos sensibles en la nube",
    mvp: { text: "❌ No", color: "green" },
    roadmap: { text: "❌ No", color: "green" },
    competition: { text: "✅ Sí (Q, B, G)", color: "red" },
  },
  {
    feature: "E2E encryption",
    mvp: { text: "❌ No (MVP)", color: "red" },
    roadmap: { text: "✅ Sí (de serie)", color: "green" },
    competition: { text: "❌ No (Q, B, G)", color: "red" },
  },
  {
    feature: "Relay ciego (servidores no leen)",
    mvp: { text: "❌ No (MVP)", color: "red" },
    roadmap: { text: "✅ Sí", color: "green" },
    competition: { text: "❌ No", color: "red" },
  },
  {
    feature: "Trackers de terceros",
    mvp: { text: "1 (Sentry/diagnósticos)", color: "green" },
    roadmap: { text: "1 (Sentry/diagnósticos)", color: "green" },
    competition: { text: "3-5 (Google, Firebase…)", color: "red" },
  },
  {
    feature: "Código relay auditable",
    mvp: { text: "⚠️ Auditoría en progreso", color: "yellow" },
    roadmap: { text: "✅ Open source Q4", color: "green" },
    competition: { text: "❌ Cerrado", color: "red" },
  },
  {
    feature: "Control parental funcional",
    mvp: { text: "✅ MVP beta", color: "green" },
    roadmap: { text: "✅ Full features", color: "green" },
    competition: { text: "✅ Completo", color: "green" },
  },
  {
    feature: "Costo mensual",
    mvp: { text: "Beta gratis", color: "green" },
    roadmap: { text: "$7-10/familia", color: "green" },
    competition: { text: "$10-14 (o gratis+datos)", color: "neutral" },
  },
];

const colorMap: Record<CellValue["color"], string> = {
  green: "text-emerald-600 font-bold",
  red: "text-red-500 font-bold",
  yellow: "text-amber-500",
  gray: "text-gray-400",
  neutral: "text-gray-600",
};

export function Comparison() {
  return (
    <section className="py-20 bg-gray-50">
      <div className="max-w-6xl mx-auto px-5">
        <h2 className="text-4xl font-bold text-center mb-4">
          ByeBut vs Competencia
        </h2>

        <div className="overflow-x-auto mt-10">
          <table className="w-full border-collapse bg-white rounded-xl overflow-hidden shadow-sm">
            <thead>
              <tr>
                <th className="bg-gray-900 text-white p-5 text-left font-semibold">
                  Característica
                </th>
                <th className="bg-emerald-500 text-white p-5 text-left font-semibold">
                  ByeBut MVP
                </th>
                <th className="bg-blue-500 text-white p-5 text-left font-semibold">
                  ByeBut Roadmap Q4
                </th>
                <th className="bg-gray-900 text-white p-5 text-left font-semibold">
                  Competencia*
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ feature, mvp, roadmap, competition }, i) => (
                <tr
                  key={feature}
                  className={i % 2 === 0 ? "bg-white hover:bg-gray-50" : "bg-gray-50 hover:bg-gray-100"}
                >
                  <td className="p-5 font-semibold text-gray-900 border-b border-gray-200">
                    {feature}
                  </td>
                  <td className={`p-5 border-b border-gray-200 ${colorMap[mvp.color]}`}>
                    {mvp.text}
                  </td>
                  <td className={`p-5 border-b border-gray-200 ${colorMap[roadmap.color]}`}>
                    {roadmap.text}
                  </td>
                  <td className={`p-5 border-b border-gray-200 ${colorMap[competition.color]}`}>
                    {competition.text}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="text-center mt-7 text-sm text-gray-500">
          *Q=Qustodio, B=Bark, G=Google Family Link
          <br />
          <strong className="text-gray-700">
            Diferenciador clave:
          </strong>{" "}
          Ventaja defendible de 2-3 años en arquitectura LocalFirst vs
          competencia centralizada.
        </p>
      </div>
    </section>
  );
}
