'use client';

import VerticalLandingTemplate from '@/components/landings/VerticalLandingTemplate';
import { casinoConfig } from '@/config/landings/casino-config';

export default function CasinoPage() {
  return <VerticalLandingTemplate {...casinoConfig} />;
}
