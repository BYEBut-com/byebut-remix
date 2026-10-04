export default function EsgSkeletonLoader() {
  return (
    <div
      data-testid="esg-skeleton"
      className="space-y-8 p-6 md:p-8 lg:p-10 max-w-7xl mx-auto animate-pulse"
    >
      {/* Header skeleton */}
      <div className="space-y-2">
        <div className="h-8 w-64 bg-gray-200 rounded" />
        <div className="h-4 w-96 bg-gray-200 rounded" />
      </div>

      {/* Metrics grid skeleton — 4 cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="bg-white rounded-lg border border-gray-200 p-6 space-y-3"
          >
            <div className="h-4 w-24 bg-gray-200 rounded" />
            <div className="h-8 w-32 bg-gray-200 rounded" />
            <div className="h-3 w-16 bg-gray-200 rounded" />
          </div>
        ))}
      </div>

      {/* Charts skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {Array.from({ length: 2 }).map((_, i) => (
          <div
            key={i}
            className="bg-white rounded-lg border border-gray-200 p-6 h-72"
          >
            <div className="h-4 w-40 bg-gray-200 rounded mb-4" />
            <div className="h-52 bg-gray-100 rounded" />
          </div>
        ))}
      </div>

      {/* Merkle root skeleton */}
      <div className="bg-white rounded-lg border border-gray-200 p-6 space-y-3">
        <div className="h-5 w-48 bg-gray-200 rounded" />
        <div className="h-12 w-full bg-gray-100 rounded" />
        <div className="h-4 w-32 bg-gray-200 rounded" />
      </div>

      {/* Achievements skeleton */}
      <div className="space-y-2">
        <div className="h-5 w-40 bg-gray-200 rounded" />
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-4 w-3/4 bg-gray-200 rounded" />
        ))}
      </div>
    </div>
  );
}
