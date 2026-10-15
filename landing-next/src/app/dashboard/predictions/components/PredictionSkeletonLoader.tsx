export default function PredictionSkeletonLoader() {
  return (
    <div className="space-y-8 pb-16">
      {/* Hero skeleton */}
      <div className="h-48 bg-slate-200 rounded-3xl animate-pulse" />

      {/* Tabs skeleton */}
      <div className="flex gap-2 border-b border-slate-200">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-12 w-32 bg-slate-200 rounded-lg animate-pulse" />
        ))}
      </div>

      {/* Metrics grid skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-32 bg-slate-200 rounded-2xl animate-pulse" />
        ))}
      </div>

      {/* Domain cards skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="h-48 bg-slate-200 rounded-2xl animate-pulse" />
        ))}
      </div>
    </div>
  );
}
