'use client';

import React, { useEffect, useRef, useState } from 'react';

interface RevealOnScrollProps {
  children: React.ReactNode;
  delayMs?: number;
  className?: string;
}

/**
 * Entrada GPU-only (transform + opacity) que respeta prefers-reduced-motion.
 */
export function RevealOnScroll({ children, delayMs = 0, className = '' }: RevealOnScrollProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setVisible(true);
      return;
    }

    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{
        transitionDelay: `${delayMs}ms`,
        transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
      }}
      className={`transition-[transform,opacity] duration-500 will-change-transform ${
        visible ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
      } ${className}`}
    >
      {children}
    </div>
  );
}

interface SpotlightBentoCardProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Tarjeta Bento con spotlight sutil que sigue al cursor (GPU-friendly).
 */
export function SpotlightBentoCard({ children, className = '' }: SpotlightBentoCardProps) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  return (
    <div
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      }}
      onMouseLeave={() => setPos(null)}
      className={`relative overflow-hidden rounded-xl border border-slate-800 bg-[#111827] p-5 transition-colors hover:border-slate-700 ${className}`}
    >
      {pos && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-px opacity-60 transition-opacity duration-300"
          style={{
            background: `radial-gradient(240px circle at ${pos.x}px ${pos.y}px, rgba(16, 185, 129, 0.12), transparent 70%)`,
          }}
        />
      )}
      <div className="relative z-10">{children}</div>
    </div>
  );
}

/**
 * Barra de progreso de lectura/narrativa usando CSS Scroll-Driven Animations
 * (`animation-timeline: scroll()`) sin JavaScript. Respeta prefers-reduced-motion.
 */
export function ScrollProgressBar() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-50 h-0.5 w-full origin-left bg-gradient-to-r from-emerald-500 via-cyan-400 to-emerald-400"
      style={{
        animation: 'byebut-scroll-progress linear both',
        animationTimeline: 'scroll(root block)',
      }}
    />
  );
}
