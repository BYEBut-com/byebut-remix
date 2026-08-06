import { Button } from "@/components/ui/Button";

const familyFeatures = [
  "Hasta 5 dispositivos",
  "Sincronización E2E (Q4)",
  "Todas las features",
  "Curfew dinámico",
  "Analytics local",
  "CO₂ tracking",
  "Soporte por email",
  "30 días gratis",
];

const institutionalFeatures = [
  "Deployment on-premise",
  "Dashboard agregado anónimo",
  "SSO / SAML",
  "Onboarding personalizado",
  "SLA prioritario",
  "Soporte 24/7",
  "Análisis de cohortes",
  "Reportes personalizados",
];

export function Pricing() {
  return (
    <section id="pricing" className="py-20 bg-gray-50">
      <div className="max-w-6xl mx-auto px-5">
        <h2 className="text-4xl font-bold text-center mb-4">
          Transparente. Sin sorpresas. Sin vender tus datos.
        </h2>
        <p className="text-center text-gray-500 text-lg mb-12 max-w-xl mx-auto">
          Cobramos para <strong>no tener que monetizar tus datos</strong>.
          <br />
          <strong className="text-emerald-600">
            MVP actual: Beta gratis | Proyección Q4 2026: break-even Q2 2027
          </strong>
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-7 max-w-3xl mx-auto">
          {/* Plan Familiar */}
          <div className="bg-white border-2 border-gray-200 rounded-xl p-10 text-center">
            <h3 className="text-2xl font-bold mb-4">Plan Familiar (Q4 2026)</h3>
            <div className="text-4xl font-bold text-blue-500 mb-2">
              $7
              <span className="text-base text-gray-500 font-normal">/mes</span>
            </div>
            <p className="text-gray-500 mb-7">o $70/año (2 meses gratis)</p>

            <ul className="text-left space-y-0 mb-7">
              {familyFeatures.map((f) => (
                <li
                  key={f}
                  className="py-2.5 border-b border-gray-100 text-sm text-gray-600 before:content-['✓_'] before:text-emerald-500 before:font-bold"
                >
                  {f}
                </li>
              ))}
            </ul>

            <Button className="w-full mt-2">Acceso beta (hoy gratis)</Button>
          </div>

          {/* Plan Institucional — Próximamente */}
          <div className="bg-white border-2 border-blue-500 rounded-xl p-10 text-center shadow-blue-100 shadow-lg scale-105">
            <h3 className="text-2xl font-bold mb-4">Plan Institucional</h3>
            <div className="text-2xl font-bold text-gray-400 mb-2">
              Próximamente
            </div>
            <p className="text-gray-500 mb-7">Para escuelas y empresas</p>

            <ul className="text-left space-y-0 mb-7">
              {institutionalFeatures.map((f) => (
                <li
                  key={f}
                  className="py-2.5 border-b border-gray-100 text-sm text-gray-600 before:content-['✓_'] before:text-emerald-500 before:font-bold"
                >
                  {f}
                </li>
              ))}
            </ul>

            <button
              disabled
              aria-disabled="true"
              className="w-full mt-2 px-6 py-3 rounded-lg border-2 border-gray-300 text-gray-400 font-semibold cursor-not-allowed bg-white"
            >
              Disponible Q1 2027
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
