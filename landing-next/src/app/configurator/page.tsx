import type { Metadata } from 'next';
import Kernel3DConfigurator from '@/components/configurator/Kernel3DConfigurator';

export const metadata: Metadata = {
  title: 'Configurador 3D & Cotizador USD/UYU | ByeBut Kernel 3D',
  description:
    'Configurador paramétrico 3D en vivo para carpintería en melamina, packaging y repuestos industriales. Cotización instantánea en USD/UYU y exportación GLB, STL, OBJ, DXF y SVG.',
};

export default function ConfiguratorPage() {
  return (
    <main className="min-h-screen bg-[#070A12] text-slate-100">
      <Kernel3DConfigurator />
    </main>
  );
}
