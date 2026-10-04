import VerticalLandingTemplate from '@/components/landings/VerticalLandingTemplate';
import { retailConfig } from '@/config/landings/retail-config';

export const dynamic = 'force-static';

export default function RetailPage() {
  return <VerticalLandingTemplate {...retailConfig} />;
}
