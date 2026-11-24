'use client';

import { useEffect, useRef, useState } from 'react';

interface InteractionMetrics {
  avatarClicks: number;
  chatMessages: number;
  voiceInteractions: number;
  skinChanges: number;
  socialInteractions: number;
  lastInteraction: Date | null;
}

export function useInteractionMetrics() {
  const [metrics, setMetrics] = useState<InteractionMetrics>({
    avatarClicks: 0,
    chatMessages: 0,
    voiceInteractions: 0,
    skinChanges: 0,
    socialInteractions: 0,
    lastInteraction: null,
  });

  const sessionStart = useRef<Date>(new Date());

  useEffect(() => {
    const saved = localStorage.getItem('byebut-interaction-metrics');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setMetrics(parsed);
      } catch {
        /* ignore */
      }
    }
  }, []);

  const recordInteraction = (type: keyof Omit<InteractionMetrics, 'lastInteraction'>) => {
    setMetrics((prev) => {
      const updated = {
        ...prev,
        [type]: prev[type] + 1,
        lastInteraction: new Date(),
      };
      localStorage.setItem('byebut-interaction-metrics', JSON.stringify(updated));
      return updated;
    });
  };

  return {
    metrics,
    recordInteraction,
    sessionDuration: Date.now() - sessionStart.current.getTime(),
  };
}
