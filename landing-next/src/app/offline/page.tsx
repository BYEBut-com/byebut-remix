'use client';

import { WifiOff } from 'lucide-react';

export default function OfflinePage() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-[#09090b] text-white p-4">
      <div className="text-center space-y-6">
        {/* WiFi Off Icon */}
        <div className="flex justify-center">
          <WifiOff className="w-20 h-20 text-zinc-400" />
        </div>

        {/* Title */}
        <h1 className="text-3xl font-bold">You're offline</h1>

        {/* Subtitle */}
        <p className="text-gray-400 text-lg">Check your connection and try again</p>

        {/* Retry Button */}
        <button
          onClick={() => window.location.reload()}
          className="mt-8 px-8 py-3 min-w-[44px] min-h-[44px] bg-emerald-500 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
