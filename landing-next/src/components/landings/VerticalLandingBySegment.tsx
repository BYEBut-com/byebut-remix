'use client';

import VerticalLandingTemplate from './VerticalLandingTemplate';
import { ecoTimingConfig } from '@/config/landings/eco-timing-config';
import { enterpriseConfig } from '@/config/landings/enterprise-config';
import { familyConfig } from '@/config/landings/family-config';
import { governmentConfig } from '@/config/landings/government-config';
import { healthcareConfig } from '@/config/landings/healthcare-config';
import { officeConfig } from '@/config/landings/office-config';
import { retailConfig } from '@/config/landings/retail-config';
import { schoolConfig } from '@/config/landings/school-config';

const CONFIGS = {
  'eco-timing': ecoTimingConfig,
  enterprise: enterpriseConfig,
  family: familyConfig,
  government: governmentConfig,
  healthcare: healthcareConfig,
  office: officeConfig,
  retail: retailConfig,
  school: schoolConfig,
} as const;

export type VerticalLandingKey = keyof typeof CONFIGS;

/**
 * Wrapper client-side: los configs contienen funciones (roiCalculator.calculate)
 * que no pueden cruzar la frontera server→client. Las páginas server solo
 * declaran metadata y renderizan este wrapper con la key del segmento.
 */
export default function VerticalLandingBySegment({ landing }: { landing: VerticalLandingKey }) {
  const config = CONFIGS[landing];
  return <VerticalLandingTemplate {...config} legalVertical={landing} />;
}
