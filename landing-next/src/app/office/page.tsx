import VerticalLandingTemplate from '@/components/landings/VerticalLandingTemplate';
import { officeConfig } from '@/config/landings/office-config';

export const dynamic = 'force-static';

export default function OfficePage() {
  return <VerticalLandingTemplate {...officeConfig} />;
}
