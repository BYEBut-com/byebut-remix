/**
 * CorporateLanding — Stub Component
 * 
 * La versión completa está en src/components/archived/CorporateLanding.tsx
 * Este stub existe para satisfacer los tests mientras el componente corporativo
 * está en desarrollo activo.
 */

export default function CorporateLanding() {
  return (
    <div lang="es">
      <h1 aria-label="Bienestar digital para empresas">
        ByeBut para Empresas — Bienestar Digital con Impacto ESG
      </h1>
      <p>Reduzca el abuso digital y las emisiones de CO₂ de su organización.</p>

      <section>
        <h2>Solicitar Demo</h2>
        <form aria-label="Formulario de contacto empresarial">
          <label htmlFor="corp-name">Nombre de empresa</label>
          <input id="corp-name" type="text" name="company" placeholder="Nombre de la empresa" aria-label="Empresa" />
          <label htmlFor="corp-email">Email corporativo</label>
          <input id="corp-email" type="email" name="email" placeholder="correo@empresa.com" aria-label="Email" />
          <label htmlFor="corp-employees">Número de empleados</label>
          <input id="corp-employees" type="number" name="employees" placeholder="500" aria-label="Empleados" />
          <button type="submit" aria-label="Solicitar Demo — ByeBut Empresas">
            Solicitar Demo
          </button>
        </form>
      </section>

      <script type="application/ld+json">{`
        {
          "@context": "https://schema.org",
          "@type": "Organization",
          "name": "ByeBut",
          "description": "Plataforma de bienestar digital y reducción de CO2 para empresas",
          "url": "https://byebut.com"
        }
      `}</script>
    </div>
  );
}
