import VerticalLandingTemplate from '@/components/landings/VerticalLandingTemplate';
import { governmentConfig } from '@/config/landings/government-config';

export const dynamic = 'force-static';

export default function GovernmentPage() {
  return <VerticalLandingTemplate {...governmentConfig} />;
}
