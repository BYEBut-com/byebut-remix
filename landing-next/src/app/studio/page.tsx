import DemoGate from '@/components/DemoGate';
import StudioPanel from '@/components/ide/StudioPanel';

export const metadata = {
  title: 'ByeBut Studio — Generador full-stack',
};

export default function StudioPage() {
  return (
    <DemoGate
      demoName="ByeBut Studio"
      pitch="Generador de aplicaciones full-stack con agentes — tu cuenta gratis alcanza para probarlo."
    >
      <StudioPanel />
    </DemoGate>
  );
}
