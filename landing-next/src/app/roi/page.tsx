import { Suspense } from 'react';
import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { RoiSimulator } from './RoiSimulator';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Calculadora ROI — Ahorro energético en pantallas | ByeBut',
  description:
    'Estimá cuánto ahorran tus pantallas en idle con ByeBut TV Engine: kWh, USD, CO₂ y ROI por industria. Link personalizado para cada prospecto.',
};

export default function RoiPage() {
  return (
    <main className="min-h-screen bg-[#0B0F19] text-white">
      <Header />
      <Suspense
        fallback={
          <section className="max-w-5xl mx-auto px-5 py-24 text-center text-slate-400">
            Cargando calculadora…
          </section>
        }
      >
        <RoiSimulator />
      </Suspense>
      <FooterPremium />
    </main>
  );
}
