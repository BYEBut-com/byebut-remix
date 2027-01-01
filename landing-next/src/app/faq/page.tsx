import { FAQ } from '@/components/sections/FAQ';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { Header } from '@/components/sections/Header';
import { buildPageMetadata } from '@/lib/metadata';

export const metadata = buildPageMetadata({
  title: 'Preguntas frecuentes de ByeBut',
  description:
    'Respuestas sobre planes, disponibilidad por módulo, modalidades de datos y herramientas de ByeBut.',
  path: '/faq',
});

export default function FAQPage() {
  return (
    <main className="public-page antialiased">
      <Header />
      <FAQ />
      <FooterPremium />
    </main>
  );
}
