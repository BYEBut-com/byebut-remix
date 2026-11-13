import { FAQ } from '@/components/sections/FAQ';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { Header } from '@/components/sections/Header';

export const metadata = {
  title: 'Preguntas frecuentes | ByeBut',
  description: 'Respuestas sobre privacidad, hábitos, planes e impacto de ByeBut.',
};

export default function FAQPage() {
  return (
    <main className="public-page antialiased">
      <Header />
      <FAQ />
      <FooterPremium />
    </main>
  );
}
