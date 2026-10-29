import { useEffect, useState } from 'react';
import type { UseRealtimeOptions, RealtimeEvent } from '@/types/realtime';

export function useRealtime(optionsOrChannel: string | UseRealtimeOptions) {
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    setIsConnected(true);
    setError(null);
  }, [typeof optionsOrChannel === 'string' ? optionsOrChannel : optionsOrChannel.accountId]);

  return {
    isConnected,
    error,
    subscribe: (_event: string, _callback: (payload: RealtimeEvent) => void) => () => {},
    unsubscribe: () => {},
  };
}
