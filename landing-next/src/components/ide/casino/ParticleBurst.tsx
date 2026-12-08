'use client';

/**
 * ParticleBurst — celebraciones con partículas canvas 2D (cero dependencias).
 *
 * `burst` es un contador: cada incremento lanza una nueva explosión.
 * `intensity` 0..1 controla cantidad/tamaño. `kind`:
 *  - coins: monedas doradas con giro fake (scaleX oscilante = rotación 3D)
 *  - confetti: rectángulos de colores con tumble
 *  - sparks: chispas radiales para LDW / premios chicos
 *
 * Costo: una sola RAF mientras hay partículas vivas (~1.6s máx por burst).
 */

import { useEffect, useRef } from 'react';

export type BurstKind = 'coins' | 'confetti' | 'sparks';

interface Props {
  burst: number;
  intensity?: number; // 0..1
  kind?: BurstKind;
  /** Origen normalizado 0..1 dentro del contenedor padre (default: centro-abajo). */
  originX?: number;
  originY?: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 'coin' | 'rect' | 'spark';
  squash: number; // fase del giro fake de moneda
}

const CONFETTI_COLORS = ['#F5C542', '#34D399', '#F87171', '#60A5FA', '#F472B6', '#A78BFA'];
const MAX_PARTICLES = 160;

export function ParticleBurst({
  burst,
  intensity = 0.6,
  kind = 'coins',
  originX = 0.5,
  originY = 0.85,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const rafRef = useRef<number>(0);
  const runningRef = useRef(false);

  useEffect(() => {
    if (burst === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const ox = rect.width * originX;
    const oy = rect.height * originY;
    const count = Math.floor(MAX_PARTICLES * (0.35 + intensity * 0.65));
    const particles = particlesRef.current;

    for (let i = 0; i < count && particles.length < MAX_PARTICLES; i++) {
      // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
      const speed = (kind === 'sparks' ? 3.5 : 5) * (0.4 + intensity) * (0.5 + Math.random());
      particles.push({
        // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
        x: ox + (Math.random() - 0.5) * rect.width * 0.25,
        y: oy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
        rot: Math.random() * Math.PI * 2,
        // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
        vr: (Math.random() - 0.5) * 0.3,
        // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
        size: kind === 'sparks' ? 2 + Math.random() * 3 : 6 + Math.random() * 10 * intensity,
        life: 0,
        // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
        maxLife: kind === 'sparks' ? 50 + Math.random() * 40 : 90 + Math.random() * 50,
        color:
          kind === 'coins'
            ? '#F5C542'
            : kind === 'confetti'
              ? CONFETTI_COLORS[i % CONFETTI_COLORS.length]
              : // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
                Math.random() > 0.5
                ? '#F5C542'
                : '#34D399',
        shape: kind === 'coins' ? 'coin' : kind === 'confetti' ? 'rect' : 'spark',
        // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
        squash: Math.random() * Math.PI * 2,
      });
    }

    if (runningRef.current || particles.length === 0) return;
    runningRef.current = true;

    const step = () => {
      ctx.clearRect(0, 0, rect.width, rect.height);
      const gravity = kind === 'sparks' ? 0.12 : kind === 'coins' ? 0.22 : 0.16;
      let alive = false;

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life++;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        alive = true;
        p.vy += gravity;
        p.vx *= 0.985;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        p.squash += 0.35;

        const t = 1 - p.life / p.maxLife;
        ctx.globalAlpha = Math.min(1, t * 2);

        if (p.shape === 'coin') {
          // Moneda con giro fake: scaleX = cos(squash) da efecto 3D de rotación.
          const sx = Math.abs(Math.cos(p.squash)) * 0.9 + 0.1;
          const r = p.size / 2;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.scale(sx, 1);
          const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
          grad.addColorStop(0, '#FFF3C4');
          grad.addColorStop(0.5, p.color);
          grad.addColorStop(1, '#B8860B');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(120,80,0,0.6)';
          ctx.lineWidth = 1;
          ctx.stroke();
          // "$" grabado
          ctx.scale(1 / sx, 1);
          ctx.fillStyle = 'rgba(140,90,0,0.85)';
          ctx.font = `bold ${r}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('$', 0, 1);
          ctx.restore();
        } else if (p.shape === 'rect') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
          ctx.restore();
        } else {
          // spark: línea brillante en dirección de movimiento
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 2.5, p.y - p.vy * 2.5);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }

      if (alive && particles.length > 0) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        ctx.clearRect(0, 0, rect.width, rect.height);
        particles.length = 0;
        runningRef.current = false;
      }
    };

    rafRef.current = requestAnimationFrame(step);
  }, [burst, intensity, kind, originX, originY]);

  // Pausar si la pestaña se oculta (ahorro de batería).
  useEffect(() => {
    const onVis = () => {
      if (document.hidden && runningRef.current) {
        cancelAnimationFrame(rafRef.current);
        runningRef.current = false;
        // Las partículas quedan; el próximo burst las retoma.
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(
    () => () => {
      cancelAnimationFrame(rafRef.current);
      runningRef.current = false;
    },
    []
  );

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden
    />
  );
}
