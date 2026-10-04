import VerticalLandingTemplate from '@/components/landings/VerticalLandingTemplate';
import { healthcareConfig } from '@/config/landings/healthcare-config';

export const dynamic = 'force-static';

export default function HealthcarePage() {
  return <VerticalLandingTemplate {...healthcareConfig} />;
}
