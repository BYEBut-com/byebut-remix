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
  return Math.random() * (max - min) + min;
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
    const useFirst = Math.random() < 0.6;
    const color = useFirst ? colors[0] : colors[1];
    return {
      x: Math.random() * width,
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
      const useFirst = Math.random() < 0.6;
      p.color = useFirst ? colors[0] : colors[1];
    });
  }, [segment]);

  // Loop de animación principal
  const startLoop = useCallback((canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) => {
    const PARTICLE_COUNT = 100;
    const CONNECTION_DISTANCE = 120;

    // Inicializar partículas si el canvas acaba de redimensionarse o es la primera vez
    if (particlesRef.current.length === 0) {
      particlesRef.current = createParticles(
        PARTICLE_COUNT,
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
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const a = particles[i];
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

      canvas.width = w;
      canvas.height = h;

      // Re-crear partículas al redimensionar para que cubran todo el canvas
      particlesRef.current = createParticles(100, w, h, colorsRef.current);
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
    // Los eventos de mouse van al parent para no interferir con pointer-events-none del canvas
    const parent = canvas.parentElement ?? window;
    parent.addEventListener('mousemove', handleMouseMove as EventListener, { passive: true });
    parent.addEventListener('mouseleave', handleMouseLeave as EventListener, { passive: true });

    // Arrancar loop
    startLoop(canvas, ctx);

    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
      window.removeEventListener('resize', handleResize);
      parent.removeEventListener('mousemove', handleMouseMove as EventListener);
      parent.removeEventListener('mouseleave', handleMouseLeave as EventListener);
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
