import Link from 'next/link';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Política de Privacidad | ByeBut',
  description:
    'Información sobre los flujos de datos verificados en el sitio público y las funciones de ByeBut.',
};

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-zinc-950 py-12 px-4">
      <article className="max-w-4xl mx-auto bg-zinc-900 rounded-2xl p-8">
        <h1 className="text-3xl font-bold text-zinc-100 mb-6">Política de Privacidad</h1>
        <p className="text-zinc-400 leading-relaxed mb-8">
          Este resumen describe flujos verificados en el sitio y el backend. El tratamiento de datos
          de cada función depende del módulo, de los servicios involucrados y de la configuración.
          No promete almacenamiento exclusivamente local, ausencia de transferencias ni un período
          de retención universal.
        </p>

        <div className="space-y-8">
          <section>
            <h2 className="text-xl font-semibold text-zinc-100 mb-3">
              Sitio público y contenido de la home
            </h2>
            <ul className="list-disc pl-6 text-zinc-300 space-y-2">
              <li>
                La home puede solicitar contenido publicado a{' '}
                <code>GET /api/v1/landing/content</code>, con segmento e idioma. El endpoint entrega
                secciones publicadas; si no responde o no hay contenido, la página usa contenido
                local.
              </li>
              <li>
                La solicitud del navegador incluye credenciales de sesión. El endpoint público no
                exige una sesión autenticada.
              </li>
              <li>
                El FAQ visible y su JSON-LD se generan desde las mismas entradas validadas; ambos
                usan el mismo contenido local de respaldo.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-zinc-100 mb-3">Eventos de navegación</h2>
            <ul className="list-disc pl-6 text-zinc-300 space-y-2">
              <li>
                La home envía eventos a <code>POST /api/v1/landing/intelligence/track</code>: UUID
                de sesión, sección, acción y, según el evento, duración, ruta y metadatos agregados
                como profundidad de scroll, tiempo o clics.
              </li>
              <li>
                El UUID se guarda en <code>sessionStorage</code> por pestaña. Es seudónimo; no
                equivale a anonimato. El cliente actual no incluye <code>userId</code> en estos
                eventos.
              </li>
              <li>
                El backend persiste eventos y actualiza un resumen por sesión. El cuerpo de tracking
                no envía la dirección IP; la solicitud HTTP puede transportar metadatos de conexión
                propios del protocolo.
              </li>
              <li>No se declara un plazo universal de conservación de estos eventos.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-zinc-100 mb-3">
              Cuenta, dispositivos y funciones remotas
            </h2>
            <ul className="list-disc pl-6 text-zinc-300 space-y-2">
              <li>
                Las funciones autenticadas pueden procesar información de cuenta y de dispositivos
                para entregar el servicio. Los campos y el flujo dependen del módulo.
              </li>
              <li>
                El modo predeterminado documentado es <code>cloud</code>. No todas las funciones
                operan exclusivamente en el dispositivo ni sin conexión.
              </li>
              <li>
                Algunas funciones de IA pueden comunicarse con proveedores remotos. Revisá el
                alcance y la configuración del módulo antes de enviar información sensible.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-zinc-100 mb-3">
              Consultas, retención y seguridad
            </h2>
            <p className="text-zinc-300 leading-relaxed">
              Los períodos de retención, las opciones de eliminación y los controles técnicos deben
              confirmarse para el servicio concreto. Esta página no declara certificaciones,
              auditorías externas ni un algoritmo de cifrado universal. Para consultas sobre un
              servicio o una solicitud relacionada con tu cuenta, escribinos mediante el{' '}
              <Link href="/contact" className="text-emerald-400 hover:underline">
                formulario de contacto
              </Link>
              .
            </p>
          </section>
        </div>
      </article>
    </main>
  );
}
