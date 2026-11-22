'use client';

/**
 * CasinoAvatar — avatar del host con vida propia (P1 research §7).
 *
 * Sobre el SVG procedural del roster (`concierge/avatars.tsx`) agrega:
 *  - Blink: parpadeo aleatorio cada 2.5–6.5s (scaleY rápido del rostro).
 *  - Eye-tracking: el rostro deriva unos px hacia el cursor (parallax).
 *  - Drag con inercia: se puede arrastrar; al soltar vuelve con spring.
 *  - Bounce de evento: un "pop" corto cuando llega un evento del juego.
 *
 * Todo respeta prefers-reduced-motion (sin blink/track/drag animado).
 */

import { useEffect, useRef, useState } from 'react';
import { AvatarFace, type AvatarId } from '@/components/concierge/avatars';
import { reducedMotion } from './gameFeel';

interface Props {
  id: AvatarId;
  speaking?: boolean;
  /** Incrementar para re-disparar el pop de evento. */
  pulse?: number;
}

const BLINK_MIN = 2500;
const BLINK_MAX = 6500;
const TRACK_RANGE = 3.2; // px máximos de deriva del rostro
const DRAG_LIMIT = 46; // px máximos de arrastre antes de spring-back

export function CasinoAvatar({ id, speaking = false, pulse = 0 }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [blink, setBlink] = useState(false);
  const [track, setTrack] = useState({ x: 0, y: 0 });
  const [drag, setDrag] = useState<{ x: number; y: number; vx: number; vy: number } | null>(
    null
  );
  const [popping, setPopping] = useState(false);
  const dragState = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    baseX: number;
    baseY: number;
    lastX: number;
    lastY: number;
    lastT: number;
    vx: number;
    vy: number;
  } | null>(null);
  const rafRef = useRef(0);

  // ── Blink aleatorio ──────────────────────────────────────────────
  useEffect(() => {
    if (reducedMotion()) return;
    let t1: ReturnType<typeof setTimeout>;
    let t2: ReturnType<typeof setTimeout>;
    const schedule = () => {
      t1 = setTimeout(() => {
        setBlink(true);
        t2 = setTimeout(() => {
          setBlink(false);
          schedule();
        }, 130);
      }, BLINK_MIN + Math.random() * (BLINK_MAX - BLINK_MIN));
    };
    schedule();
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  // ── Eye-tracking al cursor (parallax sutil) ──────────────────────
  useEffect(() => {
    if (reducedMotion()) return;
    const onMove = (e: PointerEvent) => {
      const el = wrapRef.current;
      if (!el || dragState.current?.active) return;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 220));
      const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 220));
      setTrack({ x: dx * TRACK_RANGE, y: dy * TRACK_RANGE });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  // ── Drag con inercia + spring-back ───────────────────────────────
  const onPointerDown = (e: React.PointerEvent) => {
    if (reducedMotion() || e.button !== 0) return;
    const el = wrapRef.current;
    if (!el) return;
    el.setPointerCapture(e.pointerId);
    const r = el.getBoundingClientRect();
    dragState.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      baseX: drag?.x ?? 0,
      baseY: drag?.y ?? 0,
      lastX: e.clientX,
      lastY: e.clientY,
      lastT: performance.now(),
      vx: 0,
      vy: 0,
    };
    setDrag((d) => d ?? { x: 0, y: 0, vx: 0, vy: 0 });
    void r;
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const s = dragState.current;
    if (!s?.active) return;
    const nx = Math.max(-DRAG_LIMIT, Math.min(DRAG_LIMIT, s.baseX + (e.clientX - s.startX)));
    const ny = Math.max(-DRAG_LIMIT, Math.min(DRAG_LIMIT, s.baseY + (e.clientY - s.startY)));
    const now = performance.now();
    const dt = Math.max(1, now - s.lastT);
    s.vx = ((e.clientX - s.lastX) / dt) * 16;
    s.vy = ((e.clientY - s.lastY) / dt) * 16;
    s.lastX = e.clientX;
    s.lastY = e.clientY;
    s.lastT = now;
    setDrag({ x: nx, y: ny, vx: s.vx, vy: s.vy });
  };

  const onPointerUp = () => {
    const s = dragState.current;
    if (!s?.active) return;
    s.active = false;
    // Inercia: el avatar sigue con la velocidad y decae con spring al centro.
    const step = () => {
      setDrag((d) => {
        if (!d) return d;
        const vx = d.vx * 0.86;
        const vy = d.vy * 0.86;
        const nx = d.x + vx;
        const ny = d.y + vy;
        const settled = Math.abs(nx) < 0.4 && Math.abs(ny) < 0.4 && Math.abs(vx) < 0.4;
        if (settled) {
          cancelAnimationFrame(rafRef.current);
          return null;
        }
        return { x: nx, y: ny, vx, vy };
      });
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  };

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  // ── Pop de evento (win/jackpot/bust…) ────────────────────────────
  useEffect(() => {
    if (pulse === 0 || reducedMotion()) return;
    setPopping(true);
    const t = setTimeout(() => setPopping(false), 450);
    return () => clearTimeout(t);
  }, [pulse]);

  const dragX = drag?.x ?? 0;
  const dragY = drag?.y ?? 0;

  return (
    <div
      ref={wrapRef}
      className={`casino-avatar-wrap relative h-full w-full ${drag ? 'casino-avatar-wrap--dragging' : ''}`}
      style={{
        transform: `translate(${dragX}px, ${dragY}px)`,
        transition: drag ? 'none' : 'transform 0.25s cubic-bezier(0.2,1.4,0.4,1)',
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      title="Arrastrá al host"
    >
      {/* Rostro: deriva hacia el cursor + pop de evento. */}
      <div
        className={popping ? 'casino-float-y h-full w-full' : 'h-full w-full'}
        style={{
          transform: `translate(${track.x}px, ${track.y}px) scale(${popping ? 1.12 : 1})`,
          transition: 'transform 0.18s ease-out',
        }}
      >
        <div
          className={`casino-avatar-blinkable h-full w-full ${blink ? 'casino-avatar-blinkable--blink' : ''}`}
        >
          <AvatarFace id={id} speaking={speaking} />
        </div>
      </div>
    </div>
  );
}
