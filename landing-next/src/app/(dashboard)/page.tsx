import { Suspense } from 'react';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Dashboard | ByeBut',
  description: 'ByeBut Unified Platform Dashboard - Monitor devices, track carbon footprint, and manage your digital wellness',
};

/**
 * Dashboard Overview Page (RSC)
 * Main landing page after login - displays widgets and stats
 */
export default function DashboardPage() {
  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">
          Welcome to your unified platform dashboard
        </p>
      </div>

      {/* Dashboard Stats Summary */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Suspense fallback={<StatCardSkeleton />}>
          <StatCard
            title="Total Devices"
            value="0"
            description="Registered devices"
            trend="+0 this week"
          />
        </Suspense>
        
        <Suspense fallback={<StatCardSkeleton />}>
          <StatCard
            title="Screen Time"
            value="0h"
            description="Today's usage"
            trend="-0% from yesterday"
          />
        </Suspense>

        <Suspense fallback={<StatCardSkeleton />}>
          <StatCard
            title="CO₂ Saved"
            value="0.0 kg"
            description="This week"
            trend="+0.0 kg this month"
          />
        </Suspense>

        <Suspense fallback={<StatCardSkeleton />}>
          <StatCard
            title="Eco Points"
            value="0"
            description="Current balance"
            trend="Rank: --"
          />
        </Suspense>
      </div>

      {/* Widget Grid - Will be implemented in task 2.16 */}
      <div className="rounded-lg border border-dashed p-8 text-center">
        <h3 className="text-lg font-semibold mb-2">Widget Grid</h3>
        <p className="text-sm text-muted-foreground">
          Customizable widget grid will be implemented in task 2.16
        </p>
      </div>
    </div>
  );
}

/**
 * StatCard Component (RSC)
 * Displays a single stat with title, value, description and trend
 */
function StatCard({
  title,
  value,
  description,
  trend,
}: {
  title: string;
  value: string;
  description: string;
  trend: string;
}) {
  return (
    <div className="rounded-lg border bg-card p-6 shadow-sm">
      <div className="flex flex-col space-y-1.5">
        <h3 className="text-sm font-medium text-muted-foreground">{title}</h3>
        <p className="text-2xl font-bold">{value}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
        <p className="text-xs font-medium text-primary">{trend}</p>
      </div>
    </div>
  );
}

/**
 * StatCardSkeleton Component
 * Loading state for stat cards
 */
function StatCardSkeleton() {
  return (
    <div className="rounded-lg border bg-card p-6 shadow-sm animate-pulse">
      <div className="flex flex-col space-y-1.5">
        <div className="h-4 w-24 bg-muted rounded" />
        <div className="h-8 w-16 bg-muted rounded" />
        <div className="h-3 w-32 bg-muted rounded" />
        <div className="h-3 w-20 bg-muted rounded" />
      </div>
    </div>
  );
}
