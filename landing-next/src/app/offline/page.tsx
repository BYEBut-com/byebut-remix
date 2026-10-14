import { WifiOff } from 'lucide-react';

export const metadata = {
  title: 'Offline - ByeBut',
  description: 'Connection lost. Please check your internet connection.',
};

export default function OfflinePage() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-[#0B0F19] text-white p-4">
      <div className="text-center space-y-6">
        {/* WiFi Off Icon */}
        <div className="flex justify-center">
          <WifiOff className="w-20 h-20 text-gray-500" />
        </div>

        {/* Title */}
        <h1 className="text-3xl font-bold">You're offline</h1>

        {/* Subtitle */}
        <p className="text-gray-400 text-lg">Check your connection and try again</p>

        {/* Retry Button */}
        <button
          onClick={() => window.location.reload()}
          className="mt-8 px-8 py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors touch-target"
        >
          Try again
        </button>
      </div>

      {/* CSS for touch targets */}
      <style jsx>{`
        @supports (padding: max(0px)) {
          .touch-target {
            padding: max(12px, calc((44px - 1em) / 2));
            min-width: 44px;
            min-height: 44px;
          }
        }
      `}</style>
    </div>
  );
}
