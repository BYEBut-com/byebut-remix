import VerticalLandingTemplate from '@/components/landings/VerticalLandingTemplate';
import { casinoConfig } from '@/config/landings/casino-config';

export const dynamic = 'force-static';

export default function CasinoPage() {
  return <VerticalLandingTemplate {...casinoConfig} />;
}
