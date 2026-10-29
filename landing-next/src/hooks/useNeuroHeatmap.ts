'use client';

/**
 * useNeuroHeatmap — Sistema de mapeo de calor de comportamiento de usuario
 * 100% en el navegador, sin backend externo, SSR-safe.
 *
 * Captura: posición mouse, clicks, scroll velocity, rage clicks, dead zones,
 * reading velocity, y attention heatmap 10×10.
 */

import { useRef, useState, useEffect, useCallback } from 'react';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface HeatmapPoint {
  x: number;        // 0..1 normalizado
  y: number;        // 0..1 normalizado
  intensity: number; // 0..1
  type: 'hover' | 'click' | 'rage_click' | 'dead_zone';
  section: string;
  timestamp: number;
}

export interface NeuroInsights {
  heatmap: HeatmapPoint[];
  attention_score: number;         // 0..1 global
  frustration_signals: string[];   // e.g. ['rage_click_on_pricing', 'dead_zone_hero']
  conversion_readiness: number;    // 0..1, probabilidad de conversión
  recommended_next_section: string;
  engagement_velocity: 'accelerating' | 'stable' | 'decelerating';
  optimal_cta_timing: boolean;     // true cuando está listo para el CTA
}

// ---------------------------------------------------------------------------
// Internal tracking state (mutable refs, no renders on every event)
// ---------------------------------------------------------------------------

interface ClickRecord {
  x: number;
  y: number;
  timestamp: number;
}

interface ScrollSample {
  y: number;
  timestamp: number;
}

const GRID_SIZE = 10; // 10×10 attention matrix
const UPDATE_INTERVAL_MS = 2000;
const RAGE_CLICK_WINDOW_MS = 500;
const RAGE_CLICK_THRESHOLD = 3;
const RAGE_CLICK_RADIUS_PX = 60;
const DEAD_ZONE_TIMEOUT_MS = 5000;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizePosition(
  clientX: number,
  clientY: number,
  rect: DOMRect
): { nx: number; ny: number } {
  const nx = clamp((clientX - rect.left) / rect.width, 0, 1);
  const ny = clamp((clientY - rect.top) / rect.height, 0, 1);
  return { nx, ny };
}

function gridCell(nx: number, ny: number): { col: number; row: number } {
  return {
    col: Math.min(Math.floor(nx * GRID_SIZE), GRID_SIZE - 1),
    row: Math.min(Math.floor(ny * GRID_SIZE), GRID_SIZE - 1),
  };
}

function isRageClick(recent: ClickRecord[], x: number, y: number, now: number): boolean {
  const windowClicks = recent.filter(
    (c) => now - c.timestamp < RAGE_CLICK_WINDOW_MS
  );
  const nearby = windowClicks.filter((c) => {
    const dx = (c.x - x) * window.innerWidth;
    const dy = (c.y - y) * window.innerHeight;
    return Math.sqrt(dx * dx + dy * dy) < RAGE_CLICK_RADIUS_PX;
  });
  return nearby.length >= RAGE_CLICK_THRESHOLD;
}

// Sigmoid para escalar intensidad de la grilla
function gridIntensity(count: number): number {
  return 1 - 1 / (1 + count * 0.3);
}

const SECTION_SEQUENCE = [
  'hero',
  'segment-selector',
  'benefits',
  'innovation-motors',
  'social-proof',
  'pricing',
  'esg',
  'footer',
];

function getRecommendedNextSection(currentSection: string): string {
  const idx = SECTION_SEQUENCE.indexOf(currentSection);
  if (idx === -1 || idx >= SECTION_SEQUENCE.length - 1) return 'pricing';
  return SECTION_SEQUENCE[idx + 1];
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useNeuroHeatmap(currentSection: string = 'hero'): {
  insights: NeuroInsights;
  heatmapPoints: HeatmapPoint[];
  containerRef: React.RefObject<HTMLDivElement | null>;
} {
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Mutable refs — updated on every event, NOT causing re-renders
  const clicksRef = useRef<ClickRecord[]>([]);
  const rageClicksRef = useRef<HeatmapPoint[]>([]);
  const hoverGridRef = useRef<number[][]>(
    Array.from({ length: GRID_SIZE }, () => new Array<number>(GRID_SIZE).fill(0))
  );
  const clickPointsRef = useRef<HeatmapPoint[]>([]);
  const lastMouseRef = useRef<{ x: number; y: number; timestamp: number }>({
    x: 0,
    y: 0,
    timestamp: Date.now(),
  });
  const deadZonesRef = useRef<HeatmapPoint[]>([]);

  // Scroll tracking
  const scrollSamplesRef = useRef<ScrollSample[]>([]);
  const scrollDepthRef = useRef<number>(0);

  // Session timing
  const sessionStartRef = useRef<number>(Date.now());
  const prevConversionRef = useRef<number>(0);
  const conversionHistoryRef = useRef<number[]>([]);

  // Frustration signals accumulated
  const frustrationRef = useRef<Set<string>>(new Set());

  // React state — updated every UPDATE_INTERVAL_MS
  const [heatmapPoints, setHeatmapPoints] = useState<HeatmapPoint[]>([]);
  const [insights, setInsights] = useState<NeuroInsights>({
    heatmap: [],
    attention_score: 0,
    frustration_signals: [],
    conversion_readiness: 0,
    recommended_next_section: getRecommendedNextSection(currentSection),
    engagement_velocity: 'stable',
    optimal_cta_timing: false,
  });

  // ---------------------------------------------------------------------------
  // Compute insights from accumulated refs
  // ---------------------------------------------------------------------------
  const computeInsights = useCallback(() => {
    const now = Date.now();
    const timeOnPageSec = (now - sessionStartRef.current) / 1000;

    // --- Attention score from grid ---
    const flatGrid = hoverGridRef.current.flat();
    const maxCell = Math.max(...flatGrid, 1);
    const attentionScore = clamp(flatGrid.reduce((sum, v) => sum + v, 0) / (maxCell * GRID_SIZE * GRID_SIZE), 0, 1);

    // --- Scroll depth ---
    const scrollDepth = scrollDepthRef.current;

    // --- Scroll velocity (px/s over last 3 samples) ---
    const samples = scrollSamplesRef.current;
    let scrollVelocity = 0;
    if (samples.length >= 2) {
      const latest = samples[samples.length - 1];
      const oldest = samples[Math.max(0, samples.length - 4)];
      const dt = (latest.timestamp - oldest.timestamp) / 1000;
      scrollVelocity = dt > 0 ? Math.abs(latest.y - oldest.y) / dt : 0;
    }

    // --- Click count ---
    const clickCount = clickPointsRef.current.length;
    const clickCountNorm = clamp(clickCount / 20, 0, 1); // 20 clicks = saturation

    // --- Time on page normalized (3 min = saturation) ---
    const timeNorm = clamp(timeOnPageSec / 180, 0, 1);

    // --- Section engagement (based on current section position in sequence) ---
    const sectionIdx = SECTION_SEQUENCE.indexOf(currentSection);
    const sectionEngagement = sectionIdx >= 0
      ? clamp(sectionIdx / (SECTION_SEQUENCE.length - 1), 0, 1)
      : 0.3;

    // --- Conversion readiness: weighted formula ---
    const conversionReadiness = clamp(
      scrollDepth * 0.3 +
      timeNorm * 0.25 +
      clickCountNorm * 0.2 +
      sectionEngagement * 0.25,
      0,
      1
    );

    // --- Engagement velocity ---
    conversionHistoryRef.current.push(conversionReadiness);
    if (conversionHistoryRef.current.length > 5) {
      conversionHistoryRef.current.shift();
    }
    let engagementVelocity: 'accelerating' | 'stable' | 'decelerating' = 'stable';
    const history = conversionHistoryRef.current;
    if (history.length >= 3) {
      const delta = conversionReadiness - prevConversionRef.current;
      if (delta > 0.03) engagementVelocity = 'accelerating';
      else if (delta < -0.03) engagementVelocity = 'decelerating';
    }
    prevConversionRef.current = conversionReadiness;

    // --- Rage click detection → frustration signals ---
    const recentRageClicks = rageClicksRef.current.filter(
      (p) => now - p.timestamp < 30000 // últimos 30s
    );
    const newFrustrationSignals = new Set(frustrationRef.current);
    recentRageClicks.forEach((p) => {
      newFrustrationSignals.add(`rage_click_on_${p.section}`);
    });
    frustrationRef.current = newFrustrationSignals;

    // --- Dead zones: áreas sin actividad > 5s ---
    const timeSinceMove = now - lastMouseRef.current.timestamp;
    if (timeSinceMove > DEAD_ZONE_TIMEOUT_MS) {
      const { x, y } = lastMouseRef.current;
      const deadZoneKey = `dead_zone_${currentSection}`;
      frustrationRef.current.add(deadZoneKey);
      // Register dead zone point (deduplicado por sección)
      const exists = deadZonesRef.current.some((d) => d.section === currentSection);
      if (!exists) {
        deadZonesRef.current.push({
          x,
          y,
          intensity: 0.4,
          type: 'dead_zone',
          section: currentSection,
          timestamp: now,
        });
      }
    }

    // --- Optimal CTA timing ---
    const hasRecentRageClick = recentRageClicks.some(
      (p) => now - p.timestamp < 5000
    );
    const optimalCtaTiming = conversionReadiness > 0.65 && !hasRecentRageClick;

    // --- Build heatmap points ---
    const gridPoints: HeatmapPoint[] = [];
    for (let row = 0; row < GRID_SIZE; row++) {
      for (let col = 0; col < GRID_SIZE; col++) {
        const count = hoverGridRef.current[row][col];
        if (count > 0) {
          gridPoints.push({
            x: (col + 0.5) / GRID_SIZE,
            y: (row + 0.5) / GRID_SIZE,
            intensity: gridIntensity(count),
            type: 'hover',
            section: currentSection,
            timestamp: now,
          });
        }
      }
    }

    const allPoints: HeatmapPoint[] = [
      ...gridPoints,
      ...clickPointsRef.current.slice(-50), // últimos 50 clicks
      ...rageClicksRef.current.slice(-10),
      ...deadZonesRef.current.slice(-5),
    ];

    const newInsights: NeuroInsights = {
      heatmap: allPoints,
      attention_score: attentionScore,
      frustration_signals: Array.from(frustrationRef.current),
      conversion_readiness: conversionReadiness,
      recommended_next_section: getRecommendedNextSection(currentSection),
      engagement_velocity: engagementVelocity,
      optimal_cta_timing: optimalCtaTiming,
    };

    setHeatmapPoints(allPoints);
    setInsights(newInsights);
  }, [currentSection]);

  // ---------------------------------------------------------------------------
  // Event handlers (attached via refs, never recreated)
  // ---------------------------------------------------------------------------

  const handleMouseMove = useCallback((e: MouseEvent) => {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const { nx, ny } = normalizePosition(e.clientX, e.clientY, rect);
    const { col, row } = gridCell(nx, ny);
    hoverGridRef.current[row][col] += 1;
    lastMouseRef.current = { x: nx, y: ny, timestamp: Date.now() };
  }, []);

  const handleClick = useCallback(
    (e: MouseEvent) => {
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const { nx, ny } = normalizePosition(e.clientX, e.clientY, rect);
      const now = Date.now();

      const isRage = isRageClick(clicksRef.current, nx, ny, now);

      clicksRef.current.push({ x: nx, y: ny, timestamp: now });
      // Keep last 100 clicks
      if (clicksRef.current.length > 100) {
        clicksRef.current = clicksRef.current.slice(-100);
      }

      const point: HeatmapPoint = {
        x: nx,
        y: ny,
        intensity: isRage ? 1 : 0.6,
        type: isRage ? 'rage_click' : 'click',
        section: currentSection,
        timestamp: now,
      };

      if (isRage) {
        rageClicksRef.current.push(point);
        if (rageClicksRef.current.length > 50) {
          rageClicksRef.current = rageClicksRef.current.slice(-50);
        }
      } else {
        clickPointsRef.current.push(point);
        if (clickPointsRef.current.length > 200) {
          clickPointsRef.current = clickPointsRef.current.slice(-200);
        }
      }
    },
    [currentSection]
  );

  const handleScroll = useCallback(() => {
    if (typeof window === 'undefined') return;
    const scrollY = window.scrollY;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const depth = docHeight > 0 ? clamp(scrollY / docHeight, 0, 1) : 0;
    scrollDepthRef.current = Math.max(scrollDepthRef.current, depth);

    const now = Date.now();
    scrollSamplesRef.current.push({ y: scrollY, timestamp: now });
    if (scrollSamplesRef.current.length > 20) {
      scrollSamplesRef.current = scrollSamplesRef.current.slice(-20);
    }
  }, []);

  // ---------------------------------------------------------------------------
  // Attach / detach listeners
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const container = containerRef.current;
    if (!container) return;

    container.addEventListener('mousemove', handleMouseMove, { passive: true });
    container.addEventListener('click', handleClick);
    window.addEventListener('scroll', handleScroll, { passive: true });

    const intervalId = setInterval(computeInsights, UPDATE_INTERVAL_MS);

    return () => {
      container.removeEventListener('mousemove', handleMouseMove);
      container.removeEventListener('click', handleClick);
      window.removeEventListener('scroll', handleScroll);
      clearInterval(intervalId);
    };
  }, [handleMouseMove, handleClick, handleScroll, computeInsights]);

  return { insights, heatmapPoints, containerRef };
}
