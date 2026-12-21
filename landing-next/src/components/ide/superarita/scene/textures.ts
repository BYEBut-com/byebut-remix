import * as THREE from 'three';

/** Generates a procedural brushed metal micro-relief map (linear grayscale for bump/roughness). */
export function createBrushedMetalTexture(size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const streak = 112 + Math.floor(Math.sin(y * 0.45) * 10 + (Math.random() - 0.5) * 34);
    const val = Math.max(70, Math.min(185, streak));
    ctx.fillStyle = `rgb(${val},${val},${val})`;
    ctx.fillRect(0, y, size, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

/** Generates a woven carbon-fiber twill albedo texture. */
export function createCarbonFiberTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cell = 8;

  ctx.fillStyle = '#111622';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const diag = ((x + y) / cell) % 2 === 0;
      const g = ctx.createLinearGradient(x, y, diag ? x + cell : x, diag ? y + cell : y + cell);
      if (diag) {
        g.addColorStop(0, '#1e2738');
        g.addColorStop(0.5, '#2b364c');
        g.addColorStop(1, '#121826');
      } else {
        g.addColorStop(0, '#141a28');
        g.addColorStop(0.5, '#20293b');
        g.addColorStop(1, '#0e131e');
      }
      ctx.fillStyle = g;
      ctx.fillRect(x, y, cell, cell);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.needsUpdate = true;
  return tex;
}

/** Generates the dark sci-fi studio technical floor grid with radial calibration rings. */
export function createFloorGridTexture(size = 1024, maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#05080f';
  ctx.fillRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.02,
    size / 2,
    size / 2,
    size * 0.44
  );
  grad.addColorStop(0, 'rgba(6, 182, 212, 0.11)');
  grad.addColorStop(0.28, 'rgba(15, 23, 42, 0.06)');
  grad.addColorStop(1, 'rgba(5, 8, 15, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Fine precision grid
  const minor = size / 32;
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.045)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= 32; i++) {
    const p = i * minor;
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
  }
  ctx.stroke();

  // Major cross-grid
  const major = size / 8;
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.11)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  for (let i = 0; i <= 8; i++) {
    const p = i * major;
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
  }
  ctx.stroke();

  // Concentric calibration rings around robot pedestal
  const cx = size / 2;
  const cy = size / 2;
  const radii = [size * 0.095, size * 0.16, size * 0.27, size * 0.4];
  radii.forEach((r, idx) => {
    ctx.strokeStyle =
      idx === 0
        ? 'rgba(34, 211, 238, 0.42)'
        : idx === 1
          ? 'rgba(34, 211, 238, 0.22)'
          : 'rgba(148, 163, 184, 0.10)';
    ctx.lineWidth = idx === 0 ? 2 : 1.25;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Cardinal tick marks on inner calibration ring
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
  ctx.lineWidth = 1.5;
  const rInner = size * 0.095;
  for (let a = 0; a < 36; a++) {
    const ang = (a / 36) * Math.PI * 2;
    const len = a % 9 === 0 ? 18 : a % 3 === 0 ? 10 : 5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * rInner, cy + Math.sin(ang) * rInner);
    ctx.lineTo(cx + Math.cos(ang) * (rInner + len), cy + Math.sin(ang) * (rInner + len));
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Generates a soft radial contact shadow disc texture. */
export function createContactShadowTexture(size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.04,
    size / 2,
    size / 2,
    size * 0.48
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.5, 'rgba(0, 0, 0, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export interface VisorDisplayController {
  texture: THREE.CanvasTexture;
  update: (params: {
    time: number;
    lipAmplitude: number;
    degraded: boolean;
    speaking: boolean;
    blink: number;
    loadPct: number;
  }) => void;
  dispose: () => void;
}

/** Creates the live ARITA optical visor canvas with expressive eyes and real-time lip-sync equalizer. */
export function createVisorDisplayController(): VisorDisplayController {
  const width = 512;
  const height = 224;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  let lastDraw = -1;

  function drawRoundedRect(x: number, y: number, w: number, h: number, r: number) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function update(params: {
    time: number;
    lipAmplitude: number;
    degraded: boolean;
    speaking: boolean;
    blink: number;
    loadPct: number;
  }) {
    // Throttle canvas repaint slightly when idle to stay crisp and lightweight
    if (params.time - lastDraw < 0.03 && !params.speaking && params.blink === 0) return;
    lastDraw = params.time;

    const { time, lipAmplitude, degraded, speaking, blink, loadPct } = params;
    const primary = degraded ? '#f59e0b' : loadPct > 78 ? '#fbbf24' : '#22d3ee';
    const glow = degraded ? 'rgba(245, 158, 11, 0.55)' : 'rgba(34, 211, 238, 0.65)';
    const dim = degraded ? 'rgba(245, 158, 11, 0.16)' : 'rgba(34, 211, 238, 0.14)';

    // Deep obsidian optical plane
    ctx.fillStyle = '#04070f';
    ctx.fillRect(0, 0, width, height);

    // Subtle horizontal scanlines for micro-LED optical matrix authenticity
    ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
    for (let y = 0; y < height; y += 6) {
      ctx.fillRect(0, y, width, 1);
    }

    // Subtle framing ticks
    ctx.strokeStyle = dim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(42, 26);
    ctx.lineTo(82, 26);
    ctx.moveTo(width - 42, 26);
    ctx.lineTo(width - 82, 26);
    ctx.stroke();

    // Eyes: gentle horizontal micro-gaze drift
    const gazeX = degraded ? 0 : Math.sin(time * 0.65) * 4;
    const eyeHBase = degraded ? 12 : 28;
    const eyeH = Math.max(4, eyeHBase * (1 - blink * 0.92));
    const eyeW = 74;
    const eyeY = 92 - eyeH / 2;

    ctx.save();
    ctx.shadowColor = glow;
    ctx.shadowBlur = speaking ? 20 : 14;
    ctx.fillStyle = primary;

    // Left eye
    drawRoundedRect(width * 0.31 - eyeW / 2 + gazeX, eyeY, eyeW, eyeH, 10);
    ctx.fill();

    // Right eye
    drawRoundedRect(width * 0.69 - eyeW / 2 + gazeX, eyeY, eyeW, eyeH, 10);
    ctx.fill();

    // Bright inner optical iris
    if (eyeH > 8) {
      ctx.fillStyle = '#e0f2fe';
      ctx.shadowBlur = 0;
      const irisW = 24;
      const irisH = Math.max(4, eyeH * 0.5);
      drawRoundedRect(width * 0.31 - irisW / 2 + gazeX * 1.4, 92 - irisH / 2, irisW, irisH, 5);
      ctx.fill();
      drawRoundedRect(width * 0.69 - irisW / 2 + gazeX * 1.4, 92 - irisH / 2, irisW, irisH, 5);
      ctx.fill();
    }
    ctx.restore();

    // Mouth / Lip-sync vocal waveform equalizer
    const bars = 17;
    const barW = 7;
    const gap = 6;
    const totalW = bars * barW + (bars - 1) * gap;
    const startX = (width - totalW) / 2;
    const mouthCenterY = 158;

    ctx.save();
    ctx.fillStyle = primary;
    ctx.shadowColor = glow;
    ctx.shadowBlur = speaking ? 16 : 6;

    for (let i = 0; i < bars; i++) {
      const distFromCenter = Math.abs(i - (bars - 1) / 2) / ((bars - 1) / 2);
      const envelope = 1 - distFromCenter * distFromCenter * 0.72;
      const wave = speaking
        ? 0.4 + 0.6 * Math.abs(Math.sin(time * 18 + i * 0.95))
        : 0.12 + 0.08 * Math.sin(time * 2.4 + i * 0.5);
      const activeAmp = speaking ? Math.max(0.18, lipAmplitude) : degraded ? 0.1 : 0.14;
      const barH = Math.max(
        4,
        (degraded ? 10 : 46) * envelope * wave * activeAmp + (speaking ? 6 : 3)
      );
      const x = startX + i * (barW + gap);
      drawRoundedRect(x, mouthCenterY - barH / 2, barW, barH, 3);
      ctx.fill();
    }
    ctx.restore();

    texture.needsUpdate = true;
  }

  return {
    texture,
    update,
    dispose: () => {
      texture.dispose();
    },
  };
}
