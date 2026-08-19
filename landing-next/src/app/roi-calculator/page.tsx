import Link from 'next/link';
import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';

export const dynamic = 'force-static';

export default function ROICalculatorRedirect() {
  return (
    <main>
      <Header />
      <section className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white py-20">
        <div className="max-w-4xl mx-auto px-5 text-center">
          <h1 className="text-3xl font-bold mb-4">
            Calculadora ROI Movida
          </h1>
          <p className="text-lg text-slate-300 mb-8">
            Por favor contacta directamente con nuestro equipo de ventas para obtener información sobre ROI empresarial.
          </p>
          <Link
            href="/enterprise"
            className="bg-white text-slate-900 px-8 py-4 rounded-lg font-semibold hover:bg-slate-100 transition-colors"
          >
            Ver Soluciones Empresariales
          </Link>
        </div>
      </section>
      <FooterPremium />
    </main>
  );
}