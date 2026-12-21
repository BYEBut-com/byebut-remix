import * as THREE from 'three';
import type { AritaEmotion } from '../robotics/commands';

export interface HumanFaceController {
  texture: THREE.CanvasTexture;
  update: (params: {
    time: number;
    blink: number;
    speaking: boolean;
    lipAmplitude: number;
    degraded: boolean;
    gazeX: number;
    gazeY: number;
    emotion?: AritaEmotion;
  }) => void;
  dispose: () => void;
}

/**
 * Generates a realistic straight medium ash-brown / cool champagne hair strand texture
 * with darker roots, fine silky vertical fiber variation, and a soft glossy sheen band.
 */
export function createHairStrandTexture(width = 512, height = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const baseGrad = ctx.createLinearGradient(0, 0, 0, height);
  baseGrad.addColorStop(0.0, '#3e3126');
  baseGrad.addColorStop(0.22, '#5c4a39');
  baseGrad.addColorStop(0.5, '#78634d');
  baseGrad.addColorStop(0.78, '#66523e');
  baseGrad.addColorStop(1.0, '#46382b');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  for (let x = 0; x < width; x += 1) {
    const wave = Math.sin(x * 0.21) * 0.5 + Math.cos(x * 0.053) * 0.5;
    const jitter = Math.sin(x * 1.91 + 0.6) * 0.5 + 0.5;
    const alpha = 0.08 + jitter * 0.16;
    if (wave > 0.12) {
      ctx.fillStyle = `rgba(218, 198, 168, ${alpha * 0.8})`;
    } else if (wave < -0.18) {
      ctx.fillStyle = `rgba(34, 24, 17, ${alpha * 1.1})`;
    } else {
      ctx.fillStyle = `rgba(116, 94, 72, ${alpha * 0.65})`;
    }
    ctx.fillRect(x, 0, 1 + (jitter > 0.84 ? 1 : 0), height);
  }

  // Glossy horizontal anisotropic salon sheen band
  const sheenGrad = ctx.createLinearGradient(0, height * 0.26, 0, height * 0.52);
  sheenGrad.addColorStop(0.0, 'rgba(255, 244, 224, 0)');
  sheenGrad.addColorStop(0.45, 'rgba(255, 244, 224, 0.25)');
  sheenGrad.addColorStop(0.65, 'rgba(240, 222, 196, 0.14)');
  sheenGrad.addColorStop(1.0, 'rgba(255, 244, 224, 0)');
  ctx.fillStyle = sheenGrad;
  ctx.fillRect(0, height * 0.26, width, height * 0.26);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft feathered alpha-edged bangs texture so ARITA's straight forehead fringe
 * reads as individual silky hair tips rather than a razor-hard solid shell edge.
 */
export function createBangsAlphaTexture(width = 512, height = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, width, height);

  // Solid upper fringe transitioning to natural feathered wispy tips along bottom edge
  for (let x = 0; x < width; x += 2) {
    const wave = Math.sin(x * 0.12) * 0.5 + 0.5;
    const fine = Math.sin(x * 0.77 + 1.1) * 0.5 + 0.5;
    const tipY = height * (0.76 + wave * 0.11 + fine * 0.09);

    const g = ctx.createLinearGradient(0, 0, 0, tipY);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.72, 'rgba(255,255,255,0.96)');
    g.addColorStop(0.92, 'rgba(255,255,255,0.68)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 2, tipY);
  }

  // Subtle side hairline softness
  const leftFade = ctx.createLinearGradient(0, 0, width * 0.06, 0);
  leftFade.addColorStop(0, 'rgba(0,0,0,1)');
  leftFade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = leftFade;
  ctx.fillRect(0, 0, width * 0.06, height);

  const rightFade = ctx.createLinearGradient(width, 0, width * 0.94, 0);
  rightFade.addColorStop(0, 'rgba(0,0,0,1)');
  rightFade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rightFade;
  ctx.fillRect(width * 0.94, 0, width * 0.06, height);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an expressive, realistically proportioned 2D portrait face texture for Humana ARITA.
 * IMPORTANT: Compensates for the curved SphereGeometry facePatch physical aspect ratio (~1.72x
 * horizontal stretch compensation relative to vertical arc!) so eyes, brows, nose & lips look
 * balanced, striking, and natural — inspired by Arisa from Mejores que nosotros.
 */
export function createHumanFaceController(): HumanFaceController {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  let lastDraw = -1;

  // Horizontal compensation factor because vertical arc on oval head is ~1.65x taller than phiLength arc
  const HX = 1.48;

  function update(params: {
    time: number;
    blink: number;
    speaking: boolean;
    lipAmplitude: number;
    degraded: boolean;
    gazeX: number;
    gazeY: number;
    emotion?: AritaEmotion;
  }) {
    if (params.time - lastDraw < 0.032 && !params.speaking && params.blink === 0) return;
    lastDraw = params.time;

    const { blink, speaking, lipAmplitude, degraded, gazeX, gazeY } = params;
    const emotion: AritaEmotion = degraded ? 'alert' : (params.emotion ?? 'neutral');
    const cx = size / 2;

    // 1. Seamless warm fair skin matching skinMat (#d8ae96) exactly at the outer perimeter
    ctx.fillStyle = '#d8ae96';
    ctx.fillRect(0, 0, size, size);

    const skinGrad = ctx.createRadialGradient(
      cx,
      size * 0.46,
      size * 0.04,
      cx,
      size * 0.48,
      size * 0.5
    );
    skinGrad.addColorStop(0, '#ecc5ae');
    skinGrad.addColorStop(0.54, '#e0b79e');
    skinGrad.addColorStop(1, 'rgba(216, 174, 150, 0)');
    ctx.fillStyle = skinGrad;
    ctx.fillRect(0, 0, size, size);

    // Subtle shadow cast by straight bangs across upper forehead
    const bangShadow = ctx.createLinearGradient(0, size * 0.14, 0, size * 0.37);
    bangShadow.addColorStop(0, 'rgba(58, 36, 26, 0.44)');
    bangShadow.addColorStop(0.5, 'rgba(72, 46, 34, 0.18)');
    bangShadow.addColorStop(1, 'rgba(72, 46, 34, 0)');
    ctx.fillStyle = bangShadow;
    ctx.fillRect(0, 0, size, size * 0.37);

    // Soft cheek contouring, rosy blush & sculpted jawline shading
    for (const side of [-1, 1]) {
      const blushX = cx + side * 124;
      ctx.save();
      ctx.translate(blushX, size * 0.56);
      ctx.scale(1.25, 0.86);
      const blush = ctx.createRadialGradient(0, 0, 6, 0, 0, 56);
      blush.addColorStop(0, degraded ? 'rgba(166, 126, 118, 0.14)' : 'rgba(208, 116, 114, 0.28)');
      blush.addColorStop(1, 'rgba(208, 116, 114, 0)');
      ctx.fillStyle = blush;
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Subtle cheekbone highlight
      ctx.save();
      ctx.translate(cx + side * 116, size * 0.505);
      ctx.scale(1.3, 0.72);
      const hi = ctx.createRadialGradient(0, 0, 2, 0, 0, 28);
      hi.addColorStop(0, 'rgba(255, 244, 236, 0.38)');
      hi.addColorStop(1, 'rgba(255, 244, 236, 0)');
      ctx.fillStyle = hi;
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Natural temple & cheek hollow contour giving sculpted oval shape
      const jawSh = ctx.createRadialGradient(
        cx + side * 210,
        size * 0.72,
        16,
        cx + side * 210,
        size * 0.72,
        118
      );
      jawSh.addColorStop(0, 'rgba(116, 76, 62, 0.34)');
      jawSh.addColorStop(1, 'rgba(116, 76, 62, 0)');
      ctx.fillStyle = jawSh;
      ctx.fillRect(0, 0, size, size);
    }

    // 2. Sculpted eye sockets & subtle smoky upper crease
    const eyeY = size * 0.435;
    const eyeSpan = 118;
    for (const side of [-1, 1]) {
      const ex = cx + side * eyeSpan;
      ctx.save();
      ctx.translate(ex, eyeY - 6);
      ctx.scale(1.32, 0.8);
      const socket = ctx.createRadialGradient(0, 0, 8, 0, 0, 58);
      socket.addColorStop(0, 'rgba(104, 70, 58, 0.36)');
      socket.addColorStop(1, 'rgba(104, 70, 58, 0)');
      ctx.fillStyle = socket;
      ctx.beginPath();
      ctx.arc(0, 0, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3. Soft realistic nose bridge shading & delicate nostrils (widened for sphere UV)
    const noseW = 42;
    const noseGrad = ctx.createLinearGradient(cx - noseW, size * 0.43, cx + noseW, size * 0.43);
    noseGrad.addColorStop(0, 'rgba(128, 86, 70, 0)');
    noseGrad.addColorStop(0.24, 'rgba(122, 80, 66, 0.24)');
    noseGrad.addColorStop(0.5, 'rgba(255, 245, 238, 0.38)');
    noseGrad.addColorStop(0.76, 'rgba(122, 80, 66, 0.24)');
    noseGrad.addColorStop(1, 'rgba(128, 86, 70, 0)');
    ctx.fillStyle = noseGrad;
    ctx.fillRect(cx - noseW, size * 0.425, noseW * 2, size * 0.175);

    const tipSh = ctx.createRadialGradient(cx, size * 0.618, 2, cx, size * 0.618, 36);
    tipSh.addColorStop(0, 'rgba(114, 72, 60, 0.3)');
    tipSh.addColorStop(1, 'rgba(114, 72, 60, 0)');
    ctx.fillStyle = tipSh;
    ctx.beginPath();
    ctx.ellipse(cx, size * 0.618, 36, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(96, 54, 46, 0.5)';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(cx + side * 20, size * 0.606, 9.5, 3.3, side * 0.24, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(255, 247, 242, 0.5)';
    ctx.beginPath();
    ctx.ellipse(cx, size * 0.588, 14, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // 4. Expressive Pale Blue-Grey/Sage-Green Eyes (aspect-compensated for curved oval sphere!)
    const eyeW = 58;
    const eyeOpenH = Math.max(2, 20.5 * (1 - blink * 0.94));
    for (const side of [-1, 1]) {
      const ex = cx + side * eyeSpan;
      ctx.save();

      ctx.beginPath();
      ctx.moveTo(ex - eyeW, eyeY + 2);
      ctx.quadraticCurveTo(ex - side * 6, eyeY - eyeOpenH * 1.15, ex + eyeW, eyeY + 1);
      ctx.quadraticCurveTo(ex + side * 4, eyeY + eyeOpenH * 0.88, ex - eyeW, eyeY + 2);
      ctx.closePath();
      ctx.clip();

      // Sclera with slight cool edge shading
      ctx.fillStyle = '#eceff1';
      ctx.fillRect(ex - eyeW - 2, eyeY - 30, eyeW * 2 + 4, 60);

      const sclSh = ctx.createLinearGradient(ex, eyeY - eyeOpenH, ex, eyeY + 6);
      sclSh.addColorStop(0, 'rgba(46, 58, 72, 0.36)');
      sclSh.addColorStop(1, 'rgba(46, 58, 72, 0)');
      ctx.fillStyle = sclSh;
      ctx.fillRect(ex - eyeW, eyeY - eyeOpenH, eyeW * 2, eyeOpenH + 6);

      // Subtle pink inner tear-duct corner
      const innerX = ex - side * (eyeW - 6);
      ctx.fillStyle = 'rgba(206, 126, 122, 0.55)';
      ctx.beginPath();
      ctx.ellipse(innerX, eyeY + 2, 7, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Iris (elliptical on canvas so it projects as a PERFECT CIRCLE on the curved oval head!)
      const ix = ex + gazeX * 7;
      const iy = eyeY + gazeY * 2.6;
      const irisR = 17.5;

      ctx.save();
      ctx.translate(ix, iy);
      ctx.scale(HX, 1.0);

      // Dark limbal ring
      ctx.fillStyle = degraded ? '#475569' : '#1f3640';
      ctx.beginPath();
      ctx.arc(0, 0, irisR, 0, Math.PI * 2);
      ctx.fill();

      const irisGrad = ctx.createRadialGradient(0, 0, 2.5, 0, 0, irisR - 1.5);
      if (degraded) {
        irisGrad.addColorStop(0, '#9fb0bf');
        irisGrad.addColorStop(0.62, '#c29248');
        irisGrad.addColorStop(1, '#334155');
      } else {
        irisGrad.addColorStop(0, '#a4d6de');
        irisGrad.addColorStop(0.54, '#5c93a1');
        irisGrad.addColorStop(1, '#223e49');
      }
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.arc(0, 0, irisR - 1.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(220, 246, 250, 0.32)';
      ctx.lineWidth = 0.9;
      for (let a = 0; a < 18; a++) {
        const ang = (a / 18) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * 6.5, Math.sin(ang) * 6.5);
        ctx.lineTo(Math.cos(ang) * (irisR - 2.6), Math.sin(ang) * (irisR - 2.6));
        ctx.stroke();
      }

      // Pupil
      ctx.fillStyle = '#090e13';
      ctx.beginPath();
      ctx.arc(0, 0, 6.8, 0, Math.PI * 2);
      ctx.fill();

      // Studio catchlights
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-5.2, -5.0, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.arc(4.4, 4.2, 1.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      ctx.restore();

      // Upper lash line (refined dark eyeliner sweeping softly outward)
      ctx.strokeStyle = '#201713';
      ctx.lineWidth = 5.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - eyeW - 3, eyeY + 2);
      ctx.quadraticCurveTo(ex - side * 6, eyeY - eyeOpenH * 1.15 - 1.2, ex + eyeW + 4, eyeY + 1);
      ctx.stroke();

      // Lower lash soft definition
      ctx.strokeStyle = 'rgba(58, 42, 34, 0.44)';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(ex - eyeW * 0.72, eyeY + eyeOpenH * 0.5);
      ctx.quadraticCurveTo(ex, eyeY + eyeOpenH * 0.9, ex + eyeW * 0.74, eyeY + eyeOpenH * 0.48);
      ctx.stroke();

      // Straight ash-brown natural eyebrows modulated by live facial emotion
      ctx.strokeStyle = '#4c3c2e';
      ctx.lineWidth = 7.4;
      ctx.lineCap = 'round';
      const browTilt = emotion === 'alert' ? 6 : emotion === 'focused' ? -3.5 : 0;
      const browLift = emotion === 'happy' ? -5 : emotion === 'curious' && side === 1 ? -9 : 0;
      ctx.beginPath();
      ctx.moveTo(ex - 62, eyeY - 33 + browLift + browTilt * (side === -1 ? -0.45 : 0.45));
      ctx.quadraticCurveTo(
        ex + side * 6,
        eyeY - 40 + browLift,
        ex + 62,
        eyeY - 31 + browLift + browTilt * (side === 1 ? -0.45 : 0.45)
      );
      ctx.stroke();
    }

    // 5. Soft philtrum & chin highlight
    ctx.strokeStyle = 'rgba(130, 84, 70, 0.18)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - 8, size * 0.625);
    ctx.lineTo(cx - 6, size * 0.675);
    ctx.moveTo(cx + 8, size * 0.625);
    ctx.lineTo(cx + 6, size * 0.675);
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, size * 0.835);
    ctx.scale(1.4, 0.8);
    const chinGlow = ctx.createRadialGradient(0, 0, 4, 0, 0, 38);
    chinGlow.addColorStop(0, 'rgba(255, 240, 232, 0.3)');
    chinGlow.addColorStop(1, 'rgba(255, 240, 232, 0)');
    ctx.fillStyle = chinGlow;
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 6. Sculpted Natural Rose Lips (widened with aspect compensation + live emotion & lip-sync!)
    const mouthY = size * 0.708;
    const smileLift =
      emotion === 'happy' ? -7.5 : emotion === 'alert' ? 5.5 : emotion === 'curious' ? -2 : 0;
    const openAmt = speaking
      ? Math.min(1, Math.max(0.08, lipAmplitude))
      : emotion === 'happy'
        ? 0.12
        : 0.03;
    const lipHalfW = (emotion === 'happy' ? 68 : 62) - openAmt * 5;
    const mouthGap = openAmt * 15;

    const upperGrad = ctx.createLinearGradient(cx, mouthY - 15, cx, mouthY + 2);
    upperGrad.addColorStop(0, '#be7073');
    upperGrad.addColorStop(1, '#9e5258');
    ctx.fillStyle = upperGrad;
    ctx.beginPath();
    ctx.moveTo(cx - lipHalfW, mouthY + smileLift);
    ctx.quadraticCurveTo(cx - 28, mouthY - 13, cx - 9, mouthY - 10);
    ctx.quadraticCurveTo(cx, mouthY - 7, cx + 9, mouthY - 10);
    ctx.quadraticCurveTo(cx + 28, mouthY - 13, cx + lipHalfW, mouthY + smileLift);
    ctx.quadraticCurveTo(cx, mouthY - mouthGap * 0.2 + 2.5, cx - lipHalfW, mouthY + smileLift);
    ctx.closePath();
    ctx.fill();

    const lowerGrad = ctx.createLinearGradient(
      cx,
      mouthY + mouthGap * 0.4,
      cx,
      mouthY + mouthGap + 17
    );
    lowerGrad.addColorStop(0, '#c6747a');
    lowerGrad.addColorStop(0.54, '#da9296');
    lowerGrad.addColorStop(1, '#ad646a');
    ctx.fillStyle = lowerGrad;
    ctx.beginPath();
    ctx.moveTo(cx - lipHalfW + 2, mouthY + 1 + smileLift);
    ctx.quadraticCurveTo(
      cx,
      mouthY + mouthGap * 0.35 + 1.5,
      cx + lipHalfW - 2,
      mouthY + 1 + smileLift
    );
    ctx.quadraticCurveTo(cx, mouthY + mouthGap + 18, cx - lipHalfW + 2, mouthY + 1 + smileLift);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 232, 232, 0.38)';
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + mouthGap * 0.65 + 7.5, 22, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    if (mouthGap > 1.8) {
      ctx.fillStyle = '#36181c';
      ctx.beginPath();
      ctx.moveTo(cx - lipHalfW * 0.72, mouthY + 1);
      ctx.quadraticCurveTo(cx, mouthY - 1, cx + lipHalfW * 0.72, mouthY + 1);
      ctx.quadraticCurveTo(cx, mouthY + mouthGap + 2, cx - lipHalfW * 0.72, mouthY + 1);
      ctx.closePath();
      ctx.fill();

      if (mouthGap > 5) {
        ctx.fillStyle = 'rgba(244, 238, 234, 0.82)';
        ctx.beginPath();
        ctx.ellipse(cx, mouthY + 2.6, lipHalfW * 0.44, 2.3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.strokeStyle = 'rgba(104, 46, 52, 0.68)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx - lipHalfW + 3, mouthY + 1.5);
      ctx.quadraticCurveTo(cx, mouthY + 3.0, cx + lipHalfW - 3, mouthY + 1.5);
      ctx.stroke();
    }

    texture.needsUpdate = true;
  }

  return {
    texture,
    update,
    dispose: () => texture.dispose(),
  };
}
