'use client';

import VerticalLandingTemplate from '@/components/landings/VerticalLandingTemplate';
import { officeConfig } from '@/config/landings/office-config';

export default function OfficePage() {
  return <VerticalLandingTemplate {...officeConfig} />;
}
