// LEGACY / UNUSED — no importar en pages; candidato a archive

import { ScrollReveal } from "@/components/ui/ScrollReveal";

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
    feature: "Datos en la nube centralizados",
    mvp: { text: "❌ No", color: "green" },
    roadmap: { text: "❌ No", color: "green" },
    competition: { text: "✅ Sí (Q, B, G)", color: "red" },
  },
  {
    feature: "Cifrado de punta a punta (E2E)",
    mvp: { text: "❌ No (MVP)", color: "red" },
    roadmap: { text: "✅ Sí (de serie)", color: "green" },
    competition: { text: "❌ No (Q, B, G)", color: "red" },
  },
  {
    feature: "Relay de datos ciego",
    mvp: { text: "❌ No (MVP)", color: "red" },
    roadmap: { text: "✅ Sí", color: "green" },
    competition: { text: "❌ No", color: "red" },
  },
  {
    feature: "Trackers y analíticas de terceros",
    mvp: { text: "1 (Diagnósticos)", color: "green" },
    roadmap: { text: "1 (Diagnósticos)", color: "green" },
    competition: { text: "3-5 (Firebase, Google...)", color: "red" },
  },
  {
    feature: "Auditorías de seguridad",
    mvp: { text: "⚠️ En proceso", color: "yellow" },
    roadmap: { text: "✅ Auditoría independiente Q4", color: "green" },
    competition: { text: "❌ Privativo", color: "red" },
  },
  {
    feature: "Control parental funcional",
    mvp: { text: "✅ MVP Beta", color: "green" },
    roadmap: { text: "✅ Completo", color: "green" },
    competition: { text: "✅ Completo", color: "green" },
  },
  {
    feature: "Costo mensual familiar",
    mvp: { text: "Beta gratis", color: "green" },
    roadmap: { text: "$7/mes", color: "green" },
    competition: { text: "$10 - $14/mes", color: "neutral" },
  },
];

const colorMap: Record<CellValue["color"], string> = {
  green: "text-emerald-600 font-bold bg-emerald-50/50 px-2.5 py-1 rounded-md text-xs inline-block",
  red: "text-red-600 font-bold bg-red-50/50 px-2.5 py-1 rounded-md text-xs inline-block",
  yellow: "text-violet-600 font-bold bg-violet-50/50 px-2.5 py-1 rounded-md text-xs inline-block",
  gray: "text-slate-400 bg-slate-50 px-2.5 py-1 rounded-md text-xs inline-block",
  neutral: "text-slate-600 bg-slate-100/80 px-2.5 py-1 rounded-md text-xs inline-block",
};

export function Comparison() {
  return (
    <section className="py-24 bg-white relative overflow-hidden">
      <div className="max-w-6xl mx-auto px-5 relative z-10">
        
        {/* Title */}
        <div className="text-center max-w-2xl mx-auto mb-16">
          <ScrollReveal direction="up">
            <span className="text-blue-600 font-extrabold uppercase tracking-wider text-xs bg-blue-50 px-3 py-1.5 rounded-md">
              Comparativa Técnica
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-4 mb-4">
              Por qué somos diferentes
            </h2>
            <p className="text-lg text-slate-500">
              ByeBut no es una app de control parental más. Compara nuestra arquitectura de privacidad nativa.
            </p>
          </ScrollReveal>
        </div>

        {/* Table wrapper */}
        <ScrollReveal direction="scale">
          <div className="overflow-x-auto rounded-2xl border border-slate-100 shadow-xl shadow-slate-100/55 bg-white">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-100">
                  <th className="p-6 text-sm font-extrabold text-slate-800 bg-slate-50/80">
                    Característica
                  </th>
                  <th className="p-6 text-sm font-extrabold text-emerald-700 bg-emerald-50/40">
                    ByeBut MVP (Hoy)
                  </th>
                  <th className="p-6 text-sm font-extrabold text-blue-700 bg-blue-50/40">
                    ByeBut Roadmap Q4
                  </th>
                  <th className="p-6 text-sm font-extrabold text-slate-600 bg-slate-50/80">
                    Competidores*
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(({ feature, mvp, roadmap, competition }, i) => (
                  <tr
                    key={feature}
                    className="hover:bg-slate-50/60 transition-colors"
                  >
                    <td className="p-6 text-sm font-bold text-slate-800">
                      {feature}
                    </td>
                    <td className="p-6 text-sm">
                      <span className={colorMap[mvp.color]}>{mvp.text}</span>
                    </td>
                    <td className="p-6 text-sm">
                      <span className={colorMap[roadmap.color]}>{roadmap.text}</span>
                    </td>
                    <td className="p-6 text-sm">
                      <span className={colorMap[competition.color]}>{competition.text}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ScrollReveal>

        {/* Notes */}
        <ScrollReveal direction="up" delay={200}>
          <div className="text-center mt-8 space-y-2">
            <p className="text-xs text-slate-400">
              * Q = Qustodio, B = Bark, G = Google Family Link. Todas las marcas registradas pertenecen a sus respectivos dueños.
            </p>
            <p className="text-sm text-slate-600 font-semibold max-w-xl mx-auto">
              🎯 <strong className="text-slate-800">Ventaja técnica defendible:</strong> ByeBut cuenta con un desarrollo a la vanguardia en arquitectura Local-First de 2 a 3 años por encima del mercado centralizado actual.
            </p>
          </div>
        </ScrollReveal>

      </div>
    </section>
  );
}
