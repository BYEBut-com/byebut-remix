import { Suspense } from 'react';
import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import DemoGate from '@/components/DemoGate';
import { RoiSimulator } from './RoiSimulator';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Calculadora ROI — Ahorro energético en pantallas | ByeBut',
  description:
    'Estimá cuánto ahorran tus pantallas en idle con ByeBut TV Engine: kWh, USD, CO₂ y ROI por industria. Link personalizado para cada prospecto.',
};

export default function RoiPage() {
  return (
    <main className="min-h-screen bg-[#09090b] text-white">
      <Header />
      <Suspense
        fallback={
          <section className="max-w-5xl mx-auto px-5 py-24 text-center text-zinc-400">
            Cargando calculadora…
          </section>
        }
      >
        <DemoGate
          demoName="Calculadora ROI"
          pitch="Estimá el ahorro en idle de tus pantallas: kWh, USD, CO₂ y retorno."
        >
          <RoiSimulator />
        </DemoGate>
      </Suspense>
      <FooterPremium />
    </main>
  );
}
