import { InnovationHubPanel } from '@/components/dashboard/InnovationHubPanel';

export const metadata = {
  title: 'Innovation Hub | ByeBut Admin',
};

export default function AdminInnovationPage() {
  return (
    <main className="mx-auto max-w-7xl px-6 py-8">
      <InnovationHubPanel autoRun={false} />
    </main>
  );
}
