import Link from 'next/link';
import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';

export const dynamic = 'force-static';

export default function GDPRPage() {
  return (
    <main>
      <Header />
      <article className="min-h-screen bg-zinc-900 py-20">
        <div className="mx-auto max-w-4xl px-5">
          <h1 className="mb-6 text-4xl font-bold text-zinc-100">Información sobre privacidad</h1>
          <p className="mb-6 leading-relaxed text-zinc-300">
            Esta página no declara cumplimiento legal ni certificaciones. El tratamiento de datos
            depende del módulo y de su configuración.
          </p>
          <p className="leading-relaxed text-zinc-300">
            Consultá la{' '}
            <Link href="/privacy-updated" className="text-emerald-400 hover:underline">
              información de privacidad vigente
            </Link>
            . Para una consulta sobre una función o tu cuenta, usá el{' '}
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
