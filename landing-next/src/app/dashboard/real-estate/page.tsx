import { RealEstateHubDashboard } from '@/components/real-estate/RealEstateHubDashboard';
import { ComplianceDisclaimer } from '@/components/legal/ComplianceDisclaimer';

export default function RealEstatePage() {
  return (
    <>
      <RealEstateHubDashboard />
      <div className="px-6 pb-6">
        <ComplianceDisclaimer
          vertical="Tasación inmobiliaria"
          note="Las valuaciones son estimaciones del modelo y no una tasación oficial habilitada."
        />
      </div>
    </>
  );
}
