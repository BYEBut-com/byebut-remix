import { LoadingSkeleton } from '@/components/dashboard/widgets/LoadingSkeleton';

export default function EsgSkeletonLoader() {
  return (
    <div data-testid="esg-skeleton" className="p-6 md:p-8 lg:p-10 max-w-7xl mx-auto">
      <LoadingSkeleton cardsCount={4} hasHero={true} hasCharts={true} />
    </div>
  );
}
