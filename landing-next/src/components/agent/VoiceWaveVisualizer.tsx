'use client';

import { useEffect, useRef } from 'react';

interface VoiceWaveVisualizerProps {
  isActive: boolean;
  color?: string;
  bars?: number;
}

export function VoiceWaveVisualizer({
  isActive,
  color = '#10B981',
  bars = 24,
}: VoiceWaveVisualizerProps) {
  const barsRef = useRef<HTMLDivElement[]>([]);

  useEffect(() => {
    if (!isActive) {
      barsRef.current.forEach((bar) => {
        if (bar) bar.style.height = '4px';
      });
      return;
    }

    let animId: number;
    const animate = () => {
      barsRef.current.forEach((bar, i) => {
        if (!bar) return;
        const base = 4;
        const wave =
          Math.sin(Date.now() / 200 + i * 0.6) * 16 +
          Math.sin(Date.now() / 130 + i * 0.3) * 10 +
          base;
        bar.style.height = `${Math.max(base, wave)}px`;
      });
      animId = requestAnimationFrame(animate);
    };
    animId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animId);
  }, [isActive]);

  return (
    <div
      className="flex items-center gap-[3px]"
      aria-label={isActive ? 'Escuchando…' : 'Micrófono inactivo'}
      role="img"
    >
      {Array.from({ length: bars }).map((_, i) => (
        <div
          key={i}
          ref={(el) => {
            if (el) barsRef.current[i] = el;
          }}
          style={{
            width: '3px',
            height: '4px',
            borderRadius: '2px',
            backgroundColor: isActive ? color : '#374151',
            transition: 'background-color 0.3s',
          }}
        />
      ))}
    </div>
  );
}
