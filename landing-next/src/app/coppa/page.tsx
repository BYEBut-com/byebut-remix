import Link from 'next/link';
import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';

export const dynamic = 'force-static';

export const metadata = {
  title: 'Privacidad de menores | ByeBut',
  description:
    'Información sobre privacidad de menores y cómo consultar el alcance de cada servicio de ByeBut.',
};

export default function COPPAPage() {
  return (
    <main>
      <Header />
      <div className="public-page min-h-screen bg-zinc-900 py-20">
        <div className="max-w-4xl mx-auto px-5">
          <h1 className="text-4xl font-bold text-zinc-100 mb-6">
            Información sobre privacidad de menores
          </h1>
          <p className="text-zinc-400 leading-relaxed mb-8">
            Esta página no es una certificación ni una declaración de cumplimiento legal. El
            tratamiento de datos depende del servicio, sus proveedores y su configuración.
          </p>

          <div className="prose prose-slate max-w-none">
            <h2 className="text-2xl font-bold text-zinc-100 mt-8 mb-4">
              Antes de usar una función con datos de menores
            </h2>
            <p className="text-zinc-400 leading-relaxed mb-4">
              Revisá la{' '}
              <Link href="/privacy-updated" className="text-emerald-400 hover:underline">
                Política de Privacidad
              </Link>{' '}
              y la información del módulo concreto. No asumás que los datos se procesan solo en un
              dispositivo, que no se transmiten a servicios remotos o que existe una modalidad de
              despliegue determinada.
            </p>
            <p className="text-zinc-400 leading-relaxed mb-4">
              Si el uso previsto involucra información personal de menores, confirmá primero el
              alcance disponible, las responsabilidades de las personas adultas responsables y las
              condiciones aplicables en tu jurisdicción.
            </p>

            <h2 className="text-2xl font-bold text-zinc-100 mt-8 mb-4">
              Consultas sobre privacidad
            </h2>
            <p className="text-zinc-400 leading-relaxed">
              Para consultar el tratamiento de datos de una función, escribinos mediante el{' '}
              <Link href="/contact" className="text-emerald-400 hover:underline">
                formulario de contacto
              </Link>
              . No incluyas datos personales de menores en la consulta.
            </p>
          </div>
        </div>
      </div>
      <FooterPremium />
    </main>
  );
}
