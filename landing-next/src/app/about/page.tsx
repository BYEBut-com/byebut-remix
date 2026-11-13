import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';

export const dynamic = 'force-static';

export default function AboutPage() {
  return (
    <main>
      <Header />
      <div className="public-page min-h-screen bg-white py-20">
        <div className="max-w-4xl mx-auto px-5">
          <h1 className="text-4xl font-black text-slate-900 mb-6">Sobre Nosotros</h1>
          <p className="text-slate-600 leading-relaxed mb-8">
            ByeBut comenzó como una solución para familias argentinas y evolucionó a una plataforma
            integral que sirve a familias, empresas y escuelas en su viaje hacia el bienestar
            digital.
          </p>

          <div className="prose prose-slate max-w-none">
            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Capítulo 1: Las Familias (2025)
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              ByeBut nació de una necesidad real: ayudar a las familias argentinas a crear
              relaciones más saludables con la tecnología. Fundado en 2025 en Buenos Aires, nuestros
              fundadores notaron cómo el tiempo excesivo de pantalla estaba afectando la dinámica
              familiar. Las soluciones existentes eran invasivas, costosas, o requerían datos en la
              nube.
            </p>
            <p className="text-slate-600 leading-relaxed mb-6">
              Decidimos crear algo diferente: una herramienta que respetara la privacidad familiar
              mientras proporcionara control efectivo sobre el tiempo de pantalla. Hoy, miles de
              familias usan ByeBut para:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Proteger a menores de contenido inapropiado sin vigilancia invasiva</li>
              <li>Establecer límites de tiempo de pantalla que efectivamente funcionan</li>
              <li>Iniciar conversaciones más saludables sobre la tecnología en casa</li>
              <li>Recibir alertas cuando hábitos digitales se salen de los límites acordados</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Capítulo 2: Las Empresas (2026)
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              En 2026, reconocimos que el problema del bienestar digital no es solo familiar. Las
              empresas enfrentan desafíos similares: cómo gestionar productividad digital sin quemar
              a los equipos. ByeBut para empresas ofrece:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Gestión de dispositivos corporativos con políticas centralizadas</li>
              <li>Métricas de wellness de equipos y bienestar laboral</li>
              <li>Cumplimiento normativo automatizado (GDPR, LGPD)</li>
              <li>Reportes ESG para demostraciones de sostenibilidad corporativa</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Capítulo 3: Las Escuelas (En Desarrollo)
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Creemos que la educación digital segura es un derecho. Estamos desarrollando
              soluciones para escuelas:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Seguridad digital estudiantil durante el horario de clase</li>
              <li>Gestión de dispositivos escolares sin invasión de privacidad</li>
              <li>Educación sobre uso saludable de tecnología</li>
              <li>Reportes de bienestar para docentes y directivos</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Capítulo 4: Impacto Ambiental (En Roadmap)
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Para Q4 2026, añadiremos medición de impacto ambiental como módulo opcional. Cuando
              reduces tiempo de pantalla, reduces consumo de energía. ByeBut convertirá esa
              reducción en reportes ESG certificados:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Cálculo real de CO₂ evitado por reducción de pantalla</li>
              <li>Certificados de sostenibilidad auditables (GRI 305, SASB, TCFD)</li>
              <li>Integración con mercados de carbono (opcional)</li>
              <li>Diferenciador empresarial: reportes ESG automáticos para inversores</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Nuestra Misión</h2>
            <p className="text-slate-600 leading-relaxed mb-6">
              Empoderar a familias, organizaciones y escuelas a crear relaciones digitales
              saludables mediante control inteligente y bienestar medido.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Nuestra Visión</h2>
            <p className="text-slate-600 leading-relaxed mb-6">
              Un mundo donde la tecnología sirve al bienestar humano, no al revés. Donde familias,
              empresas y escuelas tienen el control, los datos están protegidos, y el impacto
              ambiental es transparente y medible.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Nuestros Valores</h2>
            <div className="grid md:grid-cols-2 gap-6 mb-8">
              <div className="bg-slate-50 p-6 rounded-lg">
                <h3 className="font-bold text-slate-900 mb-2">Privacidad Primero</h3>
                <p className="text-slate-600 text-sm">
                  Para familias, empresas y escuelas: los datos sensibles permanecen bajo control
                  del usuario, nunca vendidos ni compartidos sin consentimiento explícito.
                </p>
              </div>
              <div className="bg-slate-50 p-6 rounded-lg">
                <h3 className="font-bold text-slate-900 mb-2">Transparencia Total</h3>
                <p className="text-slate-600 text-sm">
                  Sin sorpresas, sin términos ocultos. Sabés exactamente qué recopilamos, dónde lo
                  procesamos, y cómo lo usamos.
                </p>
              </div>
              <div className="bg-slate-50 p-6 rounded-lg">
                <h3 className="font-bold text-slate-900 mb-2">Bienestar Integral</h3>
                <p className="text-slate-600 text-sm">
                  Nuestras herramientas están diseñadas para fortalecer relaciones y mejorar calidad
                  de vida, no solo para controlar.
                </p>
              </div>
              <div className="bg-slate-50 p-6 rounded-lg">
                <h3 className="font-bold text-slate-900 mb-2">Accesibilidad</h3>
                <p className="text-slate-600 text-sm">
                  El control y bienestar digital debe estar al alcance de todas las familias, PyMEs,
                  y instituciones educativas.
                </p>
              </div>
              <div className="bg-slate-50 p-6 rounded-lg">
                <h3 className="font-bold text-slate-900 mb-2">Impacto Ambiental Verificable</h3>
                <p className="text-slate-600 text-sm">
                  Medimos y certificamos el impacto positivo que generas. No es marketing: es
                  sostenibilidad real.
                </p>
              </div>
              <div className="bg-slate-50 p-6 rounded-lg">
                <h3 className="font-bold text-slate-900 mb-2">Innovación Responsable</h3>
                <p className="text-slate-600 text-sm">
                  Usamos IA y datos locales, pero nunca a costa de privacidad o autonomía.
                </p>
              </div>
            </div>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Nuestro Enfoque: Híbrido y Flexible
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Diseñamos ByeBut para adaptarse a diferentes necesidades y regulaciones:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>
                <strong>Para familias y PyMEs:</strong> Cloud-first con control opcional en el
                dispositivo. Fácil configuración, gestión web, y acceso desde cualquier lugar.
              </li>
              <li>
                <strong>Para instituciones y gobierno:</strong> Modo on-prem/local-first cuando la
                normativa exige soberanía de datos. Desplegamos en su infraestructura para
                garantizar cumplimiento legal.
              </li>
              <li>
                <strong>Control en el dispositivo:</strong> El agente local aplica reglas sin
                dependencia total de conectividad, funcionando incluso en escenarios offline
                limitados.
              </li>
              <li>
                <strong>Privacidad por diseño:</strong> Encriptación, mínima recopilación de datos,
                y transparencia sobre dónde reside la información según el modo de operación.
              </li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Nuestro Compromiso</h2>
            <p className="text-slate-600 leading-relaxed mb-6">
              Seguimos comprometidos con mejorar continuamente ByeBut basándonos en el feedback de
              familias, empresas y escuelas que usan nuestra plataforma. Nosotros también somos
              padres, empleados, y educadores que entendemos los desafíos reales de crear una
              relación saludable con la tecnología.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Contacto</h2>
            <p className="text-slate-600 leading-relaxed">
              ¿Quieres saber más sobre nosotros? Contáctanos en{' '}
              <a href="mailto:hello@byebut.com" className="text-blue-600 hover:underline">
                hello@byebut.com
              </a>
            </p>
          </div>
        </div>
      </div>
      <FooterPremium />
    </main>
  );
}
