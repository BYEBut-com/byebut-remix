import DemoGate from '@/components/DemoGate';
import CasinoPanel from '@/components/ide/casino/CasinoPanel';

export const metadata = {
  title: 'ByeBut Games — Casino play-money',
};

export default function CasinoPage() {
  return (
    <DemoGate
      demoName="ByeBut Games"
      pitch="Slots, ruleta y crash con fairness verificable — play-money para probar."
    >
      <CasinoPanel />
    </DemoGate>
  );
}
