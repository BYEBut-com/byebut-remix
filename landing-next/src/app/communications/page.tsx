import Link from 'next/link';
import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';

export const dynamic = 'force-static';

export default function CommunicationsPolicyPage() {
  return (
    <main>
      <Header />
      <article className="min-h-screen bg-zinc-900 py-20">
        <div className="mx-auto max-w-4xl px-5">
          <h1 className="mb-6 text-4xl font-bold text-zinc-100">Comunicaciones del servicio</h1>
          <p className="mb-6 leading-relaxed text-zinc-300">
            Los canales, preferencias y tipos de mensajes dependen del servicio y de su
            configuración. Esta página no establece una frecuencia fija ni garantiza la
            disponibilidad de un canal o control específico.
          </p>
          <p className="leading-relaxed text-zinc-300">
            Para conocer los flujos de datos revisados, consultá la{' '}
            <Link href="/privacy-updated" className="text-emerald-400 hover:underline">
              información de privacidad vigente
            </Link>
            . Para una consulta, usá el{' '}
            <Link href="/contact" className="text-emerald-400 hover:underline">
              formulario de contacto
            </Link>
            .
          </p>
        </div>
      </article>
      <FooterPremium />
    </main>
  );
}
