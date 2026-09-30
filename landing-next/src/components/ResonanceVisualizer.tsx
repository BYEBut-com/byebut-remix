'use client';

import React, { useEffect, useRef } from 'react';

type Mode = 'cymatics' | 'energy' | 'chaos';

interface Props {
  mode: Mode;
  frequency: number;
}

export const ResonanceVisualizer: React.FC<Props> = ({ mode, frequency }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>(0);
  const timeRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    // Handle high DPI displays
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    
    const width = rect.width;
    const height = rect.height;
    const cx = width / 2;
    const cy = height / 2;

    const render = () => {
      timeRef.current += 0.01;
      const t = timeRef.current;
      
      // Clear with fade effect for trails
      ctx.fillStyle = 'rgba(0, 0, 0, 0.1)';
      ctx.fillRect(0, 0, width, height);

      // Normalize frequency to affect rendering (136 to 963 mapped to some multiplier)
      const f_factor = frequency / 432; 

      if (mode === 'cymatics') {
        drawCymatics(ctx, cx, cy, width, height, t, f_factor);
      } else if (mode === 'energy') {
        drawEnergyTopology(ctx, cx, cy, width, height, t, f_factor);
      } else if (mode === 'chaos') {
        drawChaosPrediction(ctx, cx, cy, width, height, t, f_factor);
      }

      animationRef.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationRef.current);
    };
  }, [mode, frequency]);

  return (
    <canvas 
      ref={canvasRef} 
      className="w-full h-full mix-blend-screen"
      style={{ filter: 'drop-shadow(0 0 10px rgba(6, 182, 212, 0.3))' }}
    />
  );
};

// --- RENDER FUNCTIONS ---

function drawCymatics(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, t: number, f: number) {
  const maxRadius = Math.min(w, h) / 2.2;
  const numRings = Math.floor(10 * f) + 5; // changes with frequency
  const points = 120;

  ctx.lineWidth = 1.5;
  
  for (let r = 1; r <= numRings; r++) {
    const radius = (r / numRings) * maxRadius;
    ctx.beginPath();
    
    for (let i = 0; i <= points; i++) {
      const angle = (i / points) * Math.PI * 2;
      
      // Complex cymatic math using sine waves based on frequency
      const k = 4 + (Math.floor(f * 3)); // Number of nodes
      const distortion = Math.sin(angle * k + t * (r % 2 === 0 ? 1 : -1)) * 
                         Math.cos(angle * (k/2) - t) * 15 * f * (r/numRings);
                         
      const x = cx + Math.cos(angle) * (radius + distortion);
      const y = cy + Math.sin(angle) * (radius + distortion);

      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    
    ctx.closePath();
    
    // Color gradient based on radius
    const hue = 160 + (r/numRings) * 40 + (Math.sin(t) * 10);
    const alpha = 1 - (r/numRings) + 0.1;
    ctx.strokeStyle = `hsla(${hue}, 100%, 50%, ${alpha})`;
    ctx.stroke();
  }
}

function drawEnergyTopology(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, t: number, f: number) {
  const gridSize = 30;
  const cols = Math.floor(w / gridSize);
  const rows = Math.floor(h / gridSize);

  ctx.lineWidth = 1;

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const px = x * gridSize + gridSize/2;
      const py = y * gridSize + gridSize/2;

      // Distance from center
      const dx = px - cx;
      const dy = py - cy;
      const dist = Math.sqrt(dx*dx + dy*dy);
      
      // Vector field math
      const angle = Math.atan2(dy, dx);
      const wave = Math.sin(dist * 0.05 - t * f * 2) * 10;
      
      const vx = Math.cos(angle + wave + t) * gridSize * 0.8;
      const vy = Math.sin(angle + wave + t) * gridSize * 0.8;

      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + vx, py + vy);
      
      const intensity = Math.abs(wave) / 10;
      const hue = 180 + intensity * 60; // Cyan to Blue/Emerald
      ctx.strokeStyle = `hsla(${hue}, 100%, 50%, ${0.2 + intensity * 0.6})`;
      ctx.stroke();
      
      // Draw node dots
      ctx.fillStyle = `hsla(${hue}, 100%, 70%, ${0.5})`;
      ctx.beginPath();
      ctx.arc(px, py, 1.5, 0, Math.PI*2);
      ctx.fill();
    }
  }
}

function drawChaosPrediction(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, t: number, f: number) {
  // Strange attractor simulation (e.g. simplified Lorenz/Clifford)
  const iters = 2000 * f;
  
  // Variables for attractor
  let x = Math.sin(t * 0.5);
  let y = Math.cos(t * 0.5);
  
  // Attractor parameters influenced by frequency
  const a = -1.4 + Math.sin(t * 0.1) * 0.2;
  const b = 1.6 * f;
  const c = 1.0;
  const d = 0.7;

  ctx.fillStyle = 'rgba(16, 185, 129, 0.4)'; // Emerald tint
  
  for (let i = 0; i < iters; i++) {
    // Clifford Attractor equations
    const nx = Math.sin(a * y) + c * Math.cos(a * x);
    const ny = Math.sin(b * x) + d * Math.cos(b * y);
    
    x = nx;
    y = ny;
    
    // Scale and center
    const px = cx + x * (w / 6);
    const py = cy + y * (h / 6);
    
    ctx.fillRect(px, py, 1.5, 1.5);
  }
}
