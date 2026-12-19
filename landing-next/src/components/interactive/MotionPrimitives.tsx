'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { prefersReducedMotion, runDirectionalTransition } from '@/lib/chronos-engine';

interface RevealOnScrollProps {
  children: React.ReactNode;
  delayMs?: number;
  className?: string;
  distancePx?: number;
}

/**
 * Entrada GPU-only (transform + opacity) que respeta prefers-reduced-motion.
 * Mantiene compatibilidad total con consumidores previos.
 */
export function RevealOnScroll({
  children,
  delayMs = 0,
  className = '',
  distancePx = 16,
}: RevealOnScrollProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (prefersReducedMotion()) {
      setVisible(true);
      return;
    }
    const el = ref.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.92 && rect.bottom > 0) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1 }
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
        transform: visible ? 'translate3d(0, 0, 0)' : `translate3d(0, ${distancePx}px, 0)`,
      }}
      className={`transition-[transform,opacity] duration-500 will-change-transform ${visible ? 'opacity-100' : 'opacity-0'} ${className}`}
    >
      {children}
    </div>
  );
}

interface SpotlightBentoCardProps {
  children: React.ReactNode;
  className?: string;
  vertical?: string;
}

/**
 * Tarjeta Bento v2 — Spotlight GPU con CSS custom properties (--mx / --my).
 * Cero re-renders de React al mover el puntero.
 */
export function SpotlightBentoCard({
  children,
  className = '',
  vertical,
}: SpotlightBentoCardProps) {
  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || prefersReducedMotion()) return;
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
  }, []);

  return (
    <div
      data-vertical={vertical}
      onPointerMove={handlePointerMove}
      className={`chronos-spotlight rounded-xl border border-slate-800/90 bg-[#0F1422]/85 p-5 backdrop-blur-sm hover:border-slate-700/90 ${className}`}
    >
      <div className="relative z-10">{children}</div>
    </div>
  );
}

interface MagneticSurfaceProps {
  children: React.ReactNode;
  className?: string;
  strength?: number;
}

/**
 * Micro-desplazamiento magnético GPU-only (translate3d) para CTAs y badges.
 * Desactivado automáticamente en pantallas táctiles y prefers-reduced-motion.
 */
export function MagneticSurface({
  children,
  className = '',
  strength = 0.22,
}: MagneticSurfaceProps) {
  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType !== 'mouse' || prefersReducedMotion()) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const x = (e.clientX - (rect.left + rect.width / 2)) * strength;
      const y = (e.clientY - (rect.top + rect.height / 2)) * strength;
      e.currentTarget.style.setProperty('--mag-x', `${x.toFixed(1)}px`);
      e.currentTarget.style.setProperty('--mag-y', `${y.toFixed(1)}px`);
    },
    [strength]
  );

  const handlePointerLeave = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.style.setProperty('--mag-x', '0px');
    e.currentTarget.style.setProperty('--mag-y', '0px');
  }, []);

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`chronos-magnetic ${className}`}
    >
      {children}
    </div>
  );
}

interface KineticNumberProps {
  value: number;
  decimals?: number;
  suffix?: string;
  prefix?: string;
  durationMs?: number;
  className?: string;
}

/**
 * Contador interpolado con easing exponencial suave y números tabulares.
 * Muestra el valor final de inmediato en SSR o prefers-reduced-motion.
 */
export function KineticNumber({
  value,
  decimals = 0,
  suffix = '',
  prefix = '',
  durationMs = 680,
  className = '',
}: KineticNumberProps) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    if (typeof window === 'undefined' || prefersReducedMotion()) {
      setDisplay(value);
      prevRef.current = value;
      return;
    }
    const start = prevRef.current;
    if (start === value) return;
    const startTime = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(start + (value - start) * eased);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        prevRef.current = value;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, durationMs]);

  const formatted =
    decimals > 0 ? display.toFixed(decimals) : Math.round(display).toLocaleString('es-UY');

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

export interface ChronosTabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  badge?: string;
}

interface ChronosTabsProps<T extends string> {
  items: ReadonlyArray<ChronosTabItem<T>>;
  value: T;
  onChange: (next: T, direction: 'forward' | 'backward') => void;
  ariaLabel: string;
  className?: string;
  tabClassName?: string;
  useViewTransition?: boolean;
}

/**
 * Tabs accesibles con indicador deslizante basado en CSS Anchor Positioning
 * (fallback border-block-end automático para navegadores sin soporte) y
 * navegación por teclado completa (ArrowLeft/ArrowRight/Home/End).
 */
export function ChronosTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  className = '',
  tabClassName = '',
  useViewTransition = false,
}: ChronosTabsProps<T>) {
  const reactId = useId().replace(/:/g, '');
  const anchorName = `--chronos-tab-${reactId}`;
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const selectIndex = (nextIdx: number) => {
    const nextItem = items[nextIdx];
    if (!nextItem || nextItem.id === value) return;
    const currentIdx = items.findIndex((item) => item.id === value);
    const direction: 'forward' | 'backward' = nextIdx >= currentIdx ? 'forward' : 'backward';
    if (useViewTransition) {
      runDirectionalTransition(() => onChange(nextItem.id, direction), direction);
    } else {
      onChange(nextItem.id, direction);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let targetIdx: number | null = null;
    if (e.key === 'ArrowRight') targetIdx = (idx + 1) % items.length;
    else if (e.key === 'ArrowLeft') targetIdx = (idx - 1 + items.length) % items.length;
    else if (e.key === 'Home') targetIdx = 0;
    else if (e.key === 'End') targetIdx = items.length - 1;
    if (targetIdx === null) return;
    e.preventDefault();
    buttonRefs.current[targetIdx]?.focus();
    selectIndex(targetIdx);
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      style={{ ['--chronos-tab-anchor' as string]: anchorName }}
      className={`chronos-tablist gap-1 border-b border-white/10 ${className}`}
    >
      {items.map((item, idx) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            ref={(el) => {
              buttonRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            id={`chronos-tab-${reactId}-${item.id}`}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => selectIndex(idx)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            style={selected ? ({ anchorName } as React.CSSProperties) : undefined}
            className={`chronos-tab inline-flex items-center justify-center gap-2 whitespace-nowrap px-4 py-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#090d16] ${
              selected ? 'text-white' : 'text-slate-400 hover:text-slate-200'
            } ${tabClassName}`}
          >
            {item.icon}
            <span>{item.label}</span>
            {item.badge && (
              <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

interface ViewTransitionStageProps {
  stageKey: string | number;
  direction?: 'forward' | 'backward';
  children: React.ReactNode;
  className?: string;
}

/**
 * Contenedor direccional GPU-only para pasos de onboarding, tabs y sub-vistas.
 */
export function ViewTransitionStage({
  stageKey,
  direction = 'forward',
  children,
  className = '',
}: ViewTransitionStageProps) {
  return (
    <div
      key={stageKey}
      className={`${direction === 'backward' ? 'chronos-stage-backward' : 'chronos-stage-forward'} ${className}`}
    >
      {children}
    </div>
  );
}

interface AmbientAuraProps {
  vertical?: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * Campo atmosférico reactivo al atributo data-vertical.
 */
export function AmbientAura({ vertical, children, className = '' }: AmbientAuraProps) {
  return (
    <div data-vertical={vertical} className={`chronos-aura ${className}`}>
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
      className="pointer-events-none fixed left-0 top-0 z-50 h-0.5 w-full origin-left bg-gradient-to-r from-emerald-500 via-cyan-400 to-indigo-400"
      style={{
        animation: 'byebut-scroll-progress linear both',
        animationTimeline: 'scroll(root block)',
      }}
    />
  );
}
