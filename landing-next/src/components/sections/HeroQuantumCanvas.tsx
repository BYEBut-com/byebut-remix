'use client';

import { useRef, useEffect, useCallback } from 'react';

// ─── Tipos ─────────────────────────────────────────────────────────────────────

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  color: string;
  mass: number;
}

interface MouseState {
  x: number;
  y: number;
}

interface HeroQuantumCanvasProps {
  segment?: string | null;
  scrollDepth?: number; // 0..1
  className?: string;
}

// ─── Paleta de colores por segmento ────────────────────────────────────────────

function getSegmentColors(segment: string | null | undefined): [string, string] {
  switch (segment) {
    case 'family':
    case 'families':
      return ['#059669', '#10b981']; // emerald / emerald-light
    case 'enterprise':
      return ['#2563eb', '#0ea5e9']; // blue / sky
    case 'school':
    case 'schools':
      return ['#4f46e5', '#6366f1']; // indigo / indigo-light
    case 'healthcare':
      return ['#0d9488', '#14b8a6']; // teal / teal-light
    case 'casino':
      return ['#0891b2', '#06b6d4']; // cyan / cyan-light
    case 'retail':
      return ['#0284c7', '#38bdf8']; // sky / sky-light
    case 'government':
      return ['#1d4ed8', '#3b82f6']; // blue-deep / blue
    case 'office':
      return ['#475569', '#64748b']; // slate / slate-light
    case 'video-studio':
    case 'tech-startups':
      return ['#7c3aed', '#8b5cf6']; // violet / violet-light
    case 'web3':
      return ['#0f766e', '#2dd4bf']; // teal-deep / teal-light
    case 'esg':
      return ['#16a34a', '#22c55e']; // green / green-light
    case null:
    case undefined:
      return ['#059669', '#0d9488']; // emerald / teal (default)
    default:
      return ['#0d9488', '#14b8a6']; // teal / teal-light
  }
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

function randomBetween(min: number, max: number): number {
  // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
  return Math.random() * (max - min) + min;
}

// Misma densidad que el hero original (~100 partículas por viewport 1920×900).
// El canvas ahora cubre toda la página: la cantidad escala con el área para
// que la sensación visual sea idéntica en el hero y en el resto del scroll.
function particleCountFor(width: number, height: number): number {
  return Math.max(80, Math.min(1400, Math.round((width * height) / 17_500)));
}

function hexToRgb(hex: string): [number, number, number] {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return [0, 0, 0];
  return [parseInt(result[1], 16), parseInt(result[2], 16), parseInt(result[3], 16)];
}

function rgbaFromHex(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

// ─── Inicialización de partículas ──────────────────────────────────────────────

function createParticles(
  count: number,
  width: number,
  height: number,
  colors: [string, string]
): Particle[] {
  return Array.from({ length: count }, () => {
    // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
    const useFirst = Math.random() < 0.6;
    const color = useFirst ? colors[0] : colors[1];
    return {
      // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
      x: Math.random() * width,
      // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
      y: Math.random() * height,
      vx: randomBetween(-0.15, 0.15),
      vy: randomBetween(-0.15, 0.15),
      radius: randomBetween(2, 5),
      alpha: randomBetween(0.4, 0.9),
      color,
      mass: randomBetween(0.8, 2.5),
    };
  });
}

// ─── Componente principal ──────────────────────────────────────────────────────

export function HeroQuantumCanvas({
  segment,
  scrollDepth = 0,
  className = '',
}: HeroQuantumCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Refs para estado mutable sin re-renders
  const particlesRef = useRef<Particle[]>([]);
  const mouseRef = useRef<MouseState>({ x: -9999, y: -9999 });
  const animFrameRef = useRef<number | null>(null);
  const scrollDepthRef = useRef<number>(scrollDepth);
  const colorsRef = useRef<[string, string]>(getSegmentColors(segment));

  // Sincronizar scrollDepth y segment en refs para uso en el loop sin closure stale
  useEffect(() => {
    scrollDepthRef.current = scrollDepth;
  }, [scrollDepth]);

  useEffect(() => {
    colorsRef.current = getSegmentColors(segment);
    // Re-colorear partículas existentes al cambiar segmento
    const colors = colorsRef.current;
    particlesRef.current.forEach((p) => {
      // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
      const useFirst = Math.random() < 0.6;
      p.color = useFirst ? colors[0] : colors[1];
    });
  }, [segment]);

  // Loop de animación principal
  const startLoop = useCallback((canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) => {
    const CONNECTION_DISTANCE = 120;

    // Inicializar partículas si el canvas acaba de redimensionarse o es la primera vez
    if (particlesRef.current.length === 0) {
      particlesRef.current = createParticles(
        particleCountFor(canvas.width, canvas.height),
        canvas.width,
        canvas.height,
        colorsRef.current
      );
    }

    const tick = () => {
      const depth = scrollDepthRef.current; // 0..1
      const speedMultiplier = 1 + depth * 0.2;
      const connectionAlphaBoost = 1 + depth * 0.25;

      // Clear
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const particles = particlesRef.current;
      const mouse = mouseRef.current;

      // ── Actualizar partículas ──────────────────────────────────────────────
      for (const p of particles) {
        // Mouse repulsion
        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 150 && dist > 0) {
          const force = (150 - dist) / 150;
          p.vx += (dx / dist) * force * 0.12;
          p.vy += (dy / dist) * force * 0.12;
        }

        // Damping
        p.vx *= 0.98;
        p.vy *= 0.98;

        // Mover con multiplicador de velocidad
        p.x += p.vx * speedMultiplier;
        p.y += p.vy * speedMultiplier;

        // Wrap edges
        if (p.x < 0) p.x = canvas.width;
        if (p.x > canvas.width) p.x = 0;
        if (p.y < 0) p.y = canvas.height;
        if (p.y > canvas.height) p.y = 0;
      }

      // ── Dibujar conexiones ─────────────────────────────────────────────────
      // Grilla espacial uniforme: con ~900 partículas en página completa el
      // O(n²) original sería inviable a 60fps. Celda = CONNECTION_DISTANCE
      // garantiza que dos partículas a <120px siempre caen en celdas vecinas.
      const cell = CONNECTION_DISTANCE;
      const grid = new Map<string, number[]>();
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const key = Math.floor(p.x / cell) + ',' + Math.floor(p.y / cell);
        const bucket = grid.get(key);
        if (bucket) bucket.push(i);
        else grid.set(key, [i]);
      }

      for (let i = 0; i < particles.length; i++) {
        const a = particles[i];
        const gx = Math.floor(a.x / cell);
        const gy = Math.floor(a.y / cell);
        for (let ox = -1; ox <= 1; ox++) {
          for (let oy = -1; oy <= 1; oy++) {
            const bucket = grid.get(gx + ox + ',' + (gy + oy));
            if (!bucket) continue;
            for (const j of bucket) {
              if (j <= i) continue;
              const b = particles[j];
              const cdx = a.x - b.x;
              const cdy = a.y - b.y;
              const cdist = Math.sqrt(cdx * cdx + cdy * cdy);

              if (cdist < CONNECTION_DISTANCE) {
                // Atenuación por distancia
                const rawAlpha = (1 - cdist / CONNECTION_DISTANCE) * 0.15 * connectionAlphaBoost;
                const lineAlpha = Math.min(rawAlpha, 0.55);
                ctx.beginPath();
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(b.x, b.y);
                ctx.strokeStyle = `rgba(5,150,105,${lineAlpha})`;
                ctx.lineWidth = 0.8;
                ctx.stroke();
              }
            }
          }
        }
      }

      // ── Dibujar partículas ─────────────────────────────────────────────────
      for (const p of particles) {
        const [r, g, b] = hexToRgb(p.color);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${r},${g},${b},${p.alpha})`;
        ctx.fill();

        // Halo sutil
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 2.5, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${r},${g},${b},${p.alpha * 0.1})`;
        ctx.fill();
      }

      animFrameRef.current = requestAnimationFrame(tick);
    };

    animFrameRef.current = requestAnimationFrame(tick);
  }, []);

  // Montaje y cleanup
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Tamaño inicial
    const setSize = () => {
      const parent = canvas.parentElement;
      const w = parent ? parent.clientWidth : window.innerWidth;
      const h = parent ? parent.clientHeight : window.innerHeight;

      // Escalar por devicePixelRatio: sin esto, en pantallas retina el
      // canvas se dibuja a resolución CSS y el navegador lo estira →
      // partículas borrosas y sin vida. Cap en 2 para no castigar GPUs.
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Re-crear partículas al redimensionar para que cubran todo el canvas
      particlesRef.current = createParticles(particleCountFor(w, h), w, h, colorsRef.current);
    };

    setSize();

    // Listeners
    const handleResize = () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
      setSize();
      startLoop(canvas, ctx);
    };

    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouseRef.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    };

    const handleMouseLeave = () => {
      mouseRef.current = { x: -9999, y: -9999 };
    };

    window.addEventListener('resize', handleResize, { passive: true });
    // El canvas cubre la página completa y vive detrás del contenido (z-0):
    // el wrapper pointer-events-none nunca recibe eventos, así que el mouse
    // se trackea desde window y se convierte a coordenadas del canvas.
    window.addEventListener('mousemove', handleMouseMove as EventListener, {
      passive: true,
    });
    document.documentElement.addEventListener('mouseleave', handleMouseLeave);

    // El canvas ahora cubre la página completa (no solo el viewport): el alto
    // cambia cuando las secciones dinámicas terminan de montar, así que hay
    // que observar el tamaño real del contenedor, no solo el del window.
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' && canvas.parentElement
        ? new ResizeObserver(() => {
            if (animFrameRef.current !== null) {
              cancelAnimationFrame(animFrameRef.current);
              animFrameRef.current = null;
            }
            setSize();
            startLoop(canvas, ctx);
          })
        : null;
    if (resizeObserver && canvas.parentElement) {
      resizeObserver.observe(canvas.parentElement);
    }

    // Arrancar loop
    startLoop(canvas, ctx);

    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove as EventListener);
      document.documentElement.removeEventListener('mouseleave', handleMouseLeave);
      resizeObserver?.disconnect();
    };
  }, [startLoop]);

  return (
    <canvas
      ref={canvasRef}
      className={`absolute inset-0 w-full h-full pointer-events-none ${className}`}
      aria-hidden="true"
    />
  );
}
