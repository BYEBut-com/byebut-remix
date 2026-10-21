'use client';

import VerticalLandingTemplate from '@/components/landings/VerticalLandingTemplate';
import { governmentConfig } from '@/config/landings/government-config';

export default function GovernmentPage() {
  return <VerticalLandingTemplate {...governmentConfig} />;
}
