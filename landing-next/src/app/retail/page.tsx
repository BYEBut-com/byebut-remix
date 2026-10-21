'use client';

import VerticalLandingTemplate from '@/components/landings/VerticalLandingTemplate';
import { retailConfig } from '@/config/landings/retail-config';

export default function RetailPage() {
  return <VerticalLandingTemplate {...retailConfig} />;
}
