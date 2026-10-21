'use client';

import VerticalLandingTemplate from '@/components/landings/VerticalLandingTemplate';
import { healthcareConfig } from '@/config/landings/healthcare-config';

export default function HealthcarePage() {
  return <VerticalLandingTemplate {...healthcareConfig} />;
}
