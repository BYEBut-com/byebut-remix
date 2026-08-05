/**
 * CurfewManager Component
 * @ts-nocheck
 */
import { useState, useEffect } from 'react';
import CurfewOverlay from '../CurfewOverlay';

interface CurfewData {
  start_time: string;
  end_time: string;
  remaining_minutes: number;
  strict_mode: boolean;
  nudge_message?: string;
  user_id: string;
  device_id: string;
}

interface CurfewManagerProps {
  wsStatus: string;
  subscribeToCurfewUpdates: (userId: string) => void;
  unsubscribeFromUpdates: (type: string) => void;
  userId?: string;
}

export default function CurfewManager({
  wsStatus,
  subscribeToCurfewUpdates,
  unsubscribeFromUpdates,
  userId,
}: CurfewManagerProps) {
  const [isCurfewActive, setIsCurfewActive] = useState(false);
  const [curfewData, setCurfewData] = useState<CurfewData | null>(null);

  // Subscribe to curfew updates when authenticated and WebSocket is connected
  useEffect(() => {
    if (userId && wsStatus === 'connected') {
      subscribeToCurfewUpdates(userId);

      return () => {
        unsubscribeFromUpdates('curfew');
      };
    }
  }, [userId, wsStatus, subscribeToCurfewUpdates, unsubscribeFromUpdates]);

  // Handle Service Worker messages for curfew enforcement
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      const handleMessage = (event: MessageEvent) => {
        if (event.data.type === 'CURFEW_ACTIVATED') {
          console.log('[CurfewManager] Curfew activado por Service Worker:', event.data.data);
          setIsCurfewActive(true);
          setCurfewData(event.data.data);
        } else if (event.data.type === 'CURFEW_DEACTIVATED') {
          console.log('[CurfewManager] Curfew desactivado por Service Worker');
          setIsCurfewActive(false);
          setCurfewData(null);
        }
      };

      navigator.serviceWorker.addEventListener('message', handleMessage);

      return () => {
        navigator.serviceWorker.removeEventListener('message', handleMessage);
      };
    }
  }, []);

  return (
    <>
      {isCurfewActive && curfewData && (
        <CurfewOverlay
          isActive={isCurfewActive}
          curfewData={curfewData}
          onDeactivate={() => setIsCurfewActive(false)}
        />
      )}
    </>
  );
}