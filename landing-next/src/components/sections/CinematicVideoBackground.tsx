'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type { Segment } from '@/lib/segments';

interface CinematicVideoBackgroundProps {
  segment?: Segment | null;
  className?: string;
  opacity?: number;
}

const TEMPLATE_MAP: Record<string, { id: string; gradient: string; accentColor: string }> = {
  families: {
    id: 'nature',
    gradient:
      'radial-gradient(ellipse at 50% 20%, rgba(16, 185, 129, 0.15) 0%, rgba(5, 150, 105, 0.05) 50%, rgba(10, 15, 29, 0.95) 100%)',
    accentColor: '#10B981',
  },
  enterprise: {
    id: 'cinematic',
    gradient:
      'radial-gradient(ellipse at 50% 20%, rgba(59, 130, 246, 0.16) 0%, rgba(6, 182, 212, 0.05) 50%, rgba(10, 15, 29, 0.95) 100%)',
    accentColor: '#3B82F6',
  },
  schools: {
    id: 'cyberpunk',
    gradient:
      'radial-gradient(ellipse at 50% 20%, rgba(99, 102, 241, 0.16) 0%, rgba(59, 130, 246, 0.05) 50%, rgba(10, 15, 29, 0.95) 100%)',
    accentColor: '#6366F1',
  },
  web3: {
    id: 'cosmic',
    gradient:
      'radial-gradient(ellipse at 50% 20%, rgba(45, 212, 191, 0.16) 0%, rgba(16, 185, 129, 0.06) 50%, rgba(7, 10, 19, 0.95) 100%)',
    accentColor: '#2DD4BF',
  },
};

export function CinematicVideoBackground({
  segment = 'families',
  className = '',
  opacity = 0.65,
}: CinematicVideoBackgroundProps) {
  const activeSegmentKey = (segment as string) || 'families';
  const currentConfig = TEMPLATE_MAP[activeSegmentKey] || TEMPLATE_MAP.families;

  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [videoFailed, setVideoFailed] = useState(false);
  const [sidecarAvailable, setSidecarAvailable] = useState<boolean | null>(null);

  // Health-check same-origin: evita ERR_CONNECTION_REFUSED en consola
  // cuando el media sidecar (:8083) no está corriendo.
  useEffect(() => {
    let cancelled = false;
    fetch('/api/media-health', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setSidecarAvailable(Boolean(data?.available));
      })
      .catch(() => {
        if (!cancelled) setSidecarAvailable(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setVideoFailed(false);
    if (sidecarAvailable !== true) {
      setVideoSrc(null);
      return;
    }
    // Media Sidecar template stream URL
    const url = `http://127.0.0.1:8083/api/v1/media/templates/${currentConfig.id}.mp4`;
    setVideoSrc(url);
  }, [currentConfig.id, sidecarAvailable]);

  return (
    <div
      className={`fixed inset-0 pointer-events-none overflow-hidden select-none z-0 ${className}`}
      aria-hidden="true"
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={currentConfig.id}
          initial={{ opacity: 0 }}
          animate={{ opacity }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
          className="absolute inset-0 w-full h-full"
        >
          {/* Deep Cinematic Ambient Gradient Backdrop */}
          <div
            className="absolute inset-0 w-full h-full transition-all duration-1000"
            style={{ background: currentConfig.gradient }}
          />

          {/* Sidecar Cinematic Video Stream (with graceful fallback to atmospheric gradient mesh) */}
          {videoSrc && !videoFailed && (
            <video
              key={videoSrc}
              autoPlay
              loop
              muted
              playsInline
              onError={() => setVideoFailed(true)}
              className="absolute inset-0 w-full h-full object-cover mix-blend-screen opacity-40 filter contrast-125 saturate-150"
            >
              <source src={videoSrc} type="video/mp4" />
            </video>
          )}

          {/* Volumetric Vignette & Scanline Aura */}
          <div className="absolute inset-0 bg-radial-vignette opacity-80" />
          <div
            className="absolute inset-0 opacity-[0.03] mix-blend-overlay pointer-events-none"
            style={{
              backgroundImage:
                'repeating-linear-gradient(0deg, #fff, #fff 1px, transparent 1px, transparent 2px)',
              backgroundSize: '100% 2px',
            }}
          />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
