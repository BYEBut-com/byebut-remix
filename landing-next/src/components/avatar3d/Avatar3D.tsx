'use client';

/**
 * Avatar3D — mascota 3D real de ByeBut para la landing principal.
 *
 * - Avatar 100% procedural con Three.js (cero assets): cabeza con ojos que
 *   miran al cursor, párpados que parpadean, mandíbula articulada con dientes,
 *   cejas, brazos con hombro/codo y hover ring dorado.
 * - DRAGGABLE: se agarra y se mueve por toda la pantalla (pointer events,
 *   posición persistida en localStorage). Click = emote + frase aleatoria.
 * - Emotes: happy / wave / thinking / excited / sad / surprised + auto-idle.
 * - Burbuja de diálogo con frases es-UY hardcodeadas (fallback instantáneo).
 * - Performance: import dinámico de three, DPR cap 1.5, pausa con pestaña
 *   oculta, dispose completo al desmontar, fallback silencioso sin WebGL.
 */

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { Hand, MessageCircleQuestion, PartyPopper, Smile, X } from 'lucide-react';
import type { Material, Mesh } from 'three';
import { buildAvatarRig, type AvatarRig } from './avatarRig';
import {
  EMOTES,
  NON_IDLE_EMOTES,
  pickIdlePhrase,
  pickPhrase,
  randomItem,
  type Emote,
} from './avatarEmotes';

const STORAGE_KEY = 'byebut:avatar3d:pos';
const W = 240;
const H = 290;

interface Vec2 {
  x: number;
  y: number;
}

function clampPos(p: Vec2): Vec2 {
  const maxX = Math.max(8, window.innerWidth - W - 8);
  const maxY = Math.max(8, window.innerHeight - H - 8);
  return {
    x: Math.min(Math.max(8, p.x), maxX),
    y: Math.min(Math.max(8, p.y), maxY),
  };
}

export function Avatar3D() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<{ play: (e: Emote) => void } | null>(null);
  const posRef = useRef<Vec2>({ x: 16, y: 16 });
  const [closed, setClosed] = useState(false);
  const [mounted, setMounted] = useState(false);

  // Portal a <body>: el avatar es position:fixed y NO debe quedar atrapado
  // por overflow/transform de las secciones de la landing que lo montan.
  useEffect(() => setMounted(true), []);

  // Posición inicial: abajo a la izquierda, por encima del footer.
  useEffect(() => {
    let p: Vec2 | null = null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) p = JSON.parse(raw) as Vec2;
    } catch {
      /* ignore */
    }
    if (!p || typeof p.x !== 'number' || typeof p.y !== 'number') {
      p = {
        x: 20,
        y: Math.max(20, window.innerHeight - H - 150),
      };
    }
    posRef.current = clampPos(p);
    const el = wrapRef.current;
    if (el) {
      el.style.transform = `translate3d(${posRef.current.x}px, ${posRef.current.y}px, 0)`;
    }
  }, [mounted]);

  // ---------- Escena Three.js + animación ----------
  useEffect(() => {
    const mount = mountRef.current;
    const wrap = wrapRef.current;
    if (!mount || !wrap) return;
    let disposed = false;
    let cleanup: (() => void) | null = null;

    let bubbleTimer: ReturnType<typeof setTimeout> | null = null;
    const showBubble = (text: string) => {
      const b = bubbleRef.current;
      if (!b) return;
      b.textContent = text;
      b.classList.add('avatar3d-bubble--show');
      if (bubbleTimer) clearTimeout(bubbleTimer);
      bubbleTimer = setTimeout(() => {
        b.classList.remove('avatar3d-bubble--show');
      }, 3400);
    };

    (async () => {
      const THREE = await import('three');
      if (disposed || !mountRef.current) return;

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'low-power',
      });
      renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
      renderer.setSize(W, H);
      mount.appendChild(renderer.domElement);

      const scene = new THREE.Scene();

      // Cámara ortográfica: el avatar vive en "screen space", el drag es CSS.
      // Encoded sobre el modelo: la cabeza llega a y≈3.5 (emotes excitan más),
      // así que el centro del encuadre va en ~1.35 para no cortarla arriba.
      const halfH = 2.6;
      const aspect = W / H;
      const camera = new THREE.OrthographicCamera(
        -halfH * aspect,
        halfH * aspect,
        halfH,
        -halfH,
        0.1,
        50
      );
      camera.position.set(0, 1.45, 8);
      camera.lookAt(0, 1.3, 0);

      // Luces: key cálida + rim esmeralda + fill dorado.
      scene.add(new THREE.AmbientLight(0x3b4a5f, 0.85));
      const key = new THREE.DirectionalLight(0xfff1d6, 1.6);
      key.position.set(3, 5, 6);
      scene.add(key);
      const rim = new THREE.PointLight(0x10b981, 12, 20);
      rim.position.set(-4, 3, -3);
      scene.add(rim);
      const goldFill = new THREE.PointLight(0xd4af37, 5, 15);
      goldFill.position.set(3, -1, 4);
      scene.add(goldFill);

      const rig: AvatarRig = buildAvatarRig(THREE);
      scene.add(rig.root);

      // ---------- Estado animado ----------
      const clock = new THREE.Clock();
      let activeEmote: Emote = 'idle';
      let emoteStart = -10;
      let nextAutoEmote = 14 + Math.random() * 10;
      let nextBlink = 1.5 + Math.random() * 2;
      let blinkStart = -10;
      let nextIdlePhrase = 18 + Math.random() * 14;
      let talkingUntil = 0;

      // Look-at del mouse (global, no del wrapper).
      let lookX = 0;
      let lookY = 0;
      const onMouse = (e: PointerEvent) => {
        lookX = (e.clientX / window.innerWidth) * 2 - 1;
        lookY = -((e.clientY / window.innerHeight) * 2 - 1);
      };
      window.addEventListener('pointermove', onMouse, { passive: true });

      const playEmote = (e: Emote) => {
        if (e === 'idle') return;
        activeEmote = e;
        const t = clock.getElapsedTime();
        emoteStart = t;
        const phrase = pickPhrase(e);
        if (phrase) {
          showBubble(phrase);
          talkingUntil = t + Math.min(EMOTES[e].durationMs / 1000, 3.4);
        } else {
          talkingUntil = t + 0.6;
        }
      };
      apiRef.current = { play: playEmote };

      // Pose actual (lerp hacia targets cada frame).
      const cur = {
        headX: 0,
        headY: 0,
        headZ: 0,
        bodyY: 0.55,
        headBob: 0,
        shLX: 0.18,
        shLZ: 0.42,
        shRX: 0.18,
        shRZ: -0.42,
        elL: 0.35,
        elR: 0.35,
        browY: 0,
        eyeS: 1,
        jaw: 0,
        rootY: 0,
      };

      let raf = 0;
      const tick = () => {
        raf = requestAnimationFrame(tick);
        const dt = Math.min(0.05, clock.getDelta());
        const t = clock.getElapsedTime();

        // Fin de emote.
        const emoteDur = EMOTES[activeEmote].durationMs / 1000;
        if (activeEmote !== 'idle' && t - emoteStart > emoteDur) {
          activeEmote = 'idle';
        }
        const ep = activeEmote === 'idle' ? 0 : Math.min(1, (t - emoteStart) / 0.18);
        const ewave = activeEmote === 'idle' ? 0 : Math.sin((t - emoteStart) * 9) * ep;

        // Auto-emotes e idle phrases.
        if (t > nextAutoEmote) {
          playEmote(randomItem(NON_IDLE_EMOTES));
          nextAutoEmote = t + 22 + Math.random() * 20;
        }
        if (t > nextIdlePhrase) {
          showBubble(pickIdlePhrase());
          nextIdlePhrase = t + 26 + Math.random() * 20;
        }

        // Parpadeo.
        let lidCover = 0;
        if (t > nextBlink) {
          blinkStart = t;
          nextBlink = t + 2.2 + Math.random() * 3.2;
        }
        const bp = (t - blinkStart) / 0.22;
        if (bp >= 0 && bp <= 1) {
          lidCover = bp < 0.5 ? bp * 2 : (1 - bp) * 2;
        }

        // Talk loop: mandíbula articulada mientras "habla".
        const talking = t < talkingUntil;
        const talkJaw = talking ? 0.22 + 0.4 * Math.abs(Math.sin(t * 9.5)) : 0;

        // ---------- Targets ----------
        const d = {
          headX: lookY * 0.22,
          headY: lookX * 0.3,
          headZ: 0,
          bodyY: 0.55 + Math.sin(t * 2.1) * 0.045,
          headBob: Math.sin(t * 2.1 + 0.6) * 0.03,
          shLX: 0.18,
          shLZ: 0.42,
          shRX: 0.18,
          shRZ: -0.42,
          elL: 0.35,
          elR: 0.35,
          browY: 0,
          eyeS: 1,
          jaw: talkJaw,
          rootY: 0,
        };

        const bounce = Math.abs(Math.sin(t * 7)) * ep;
        switch (activeEmote) {
          case 'happy':
            d.bodyY += bounce * 0.24;
            d.headBob += bounce * 0.08;
            d.shLX = -2.2;
            d.shLZ = 0.9;
            d.shRX = -2.2;
            d.shRZ = -0.9;
            d.elL = 0.5;
            d.elR = 0.5;
            d.browY = 0.07;
            d.jaw = Math.max(d.jaw, 0.18 + bounce * 0.15);
            break;
          case 'wave':
            d.shRX = -1.5;
            d.shRZ = -0.55 + ewave * 0.55;
            d.elR = 0.3 + Math.max(0, ewave) * 0.45;
            d.headZ = 0.12 * ep;
            d.headY = lookX * 0.3 - 0.15 * ep;
            d.browY = 0.04;
            break;
          case 'thinking':
            d.headZ = 0.3 * ep;
            d.headX = lookY * 0.15 - 0.18 * ep;
            d.shRX = -0.95;
            d.shRZ = -0.5;
            d.elR = 1.7;
            d.browY = 0.05;
            break;
          case 'excited':
            d.bodyY += Math.abs(Math.sin(t * 9)) * 0.3 * ep;
            d.shLX = -2.5;
            d.shLZ = 1.0;
            d.shRX = -2.5;
            d.shRZ = -1.0;
            d.elL = 1.3;
            d.elR = 1.3;
            d.browY = 0.1;
            d.jaw = Math.max(d.jaw, 0.3 * ep);
            d.rootY = Math.sin(t * 6) * 0.12 * ep;
            break;
          case 'sad':
            d.bodyY -= 0.16 * ep;
            d.headX += 0.32 * ep;
            d.shLX = 0.7;
            d.shRX = 0.7;
            d.shLZ = 0.25;
            d.shRZ = -0.25;
            d.elL = 0.15;
            d.elR = 0.15;
            d.browY = -0.02;
            break;
          case 'surprised':
            d.eyeS = 1.3;
            d.browY = 0.13;
            d.jaw = Math.max(d.jaw, 0.55 * ep);
            d.bodyY += Math.abs(Math.sin(t * 10)) * 0.12 * ep;
            break;
          default:
            break;
        }

        // Lerp suave hacia targets.
        const k = 1 - Math.exp(-dt * 9);
        const L = (a: number, b: number) => a + (b - a) * k;
        cur.headX = L(cur.headX, d.headX);
        cur.headY = L(cur.headY, d.headY);
        cur.headZ = L(cur.headZ, d.headZ);
        cur.bodyY = L(cur.bodyY, d.bodyY);
        cur.headBob = L(cur.headBob, d.headBob);
        cur.shLX = L(cur.shLX, d.shLX);
        cur.shLZ = L(cur.shLZ, d.shLZ);
        cur.shRX = L(cur.shRX, d.shRX);
        cur.shRZ = L(cur.shRZ, d.shRZ);
        cur.elL = L(cur.elL, d.elL);
        cur.elR = L(cur.elR, d.elR);
        cur.browY = L(cur.browY, d.browY);
        cur.eyeS = L(cur.eyeS, d.eyeS);
        cur.jaw = L(cur.jaw, d.jaw);
        cur.rootY = L(cur.rootY, d.rootY);

        // ---------- Aplicar ----------
        rig.head.rotation.set(cur.headX, cur.headY, cur.headZ);
        rig.head.position.y = 2.25 + cur.headBob;
        rig.body.position.y = cur.bodyY;
        rig.root.rotation.y = cur.rootY;
        rig.root.scale.setScalar(0.92 * (1 + Math.sin(t * 2.1) * 0.008));

        rig.shoulderL.rotation.set(cur.shLX, 0, cur.shLZ);
        rig.shoulderR.rotation.set(cur.shRX, 0, cur.shRZ);
        rig.elbowL.rotation.x = cur.elL;
        rig.elbowR.rotation.x = cur.elR;

        // Ojos: look-at con clamp + scale (sorpresa) + parpadeo.
        const px = THREE.MathUtils.clamp(lookX * 0.05, -0.045, 0.045);
        const py = THREE.MathUtils.clamp(lookY * 0.04, -0.035, 0.035);
        rig.pupilL.position.x = px;
        rig.pupilR.position.x = px;
        rig.pupilL.position.y = py;
        rig.pupilR.position.y = py;
        rig.eyeL.rotation.y = lookX * 0.25;
        rig.eyeR.rotation.y = lookX * 0.25;
        rig.eyeL.scale.setScalar(cur.eyeS);
        rig.eyeR.scale.setScalar(cur.eyeS);
        const lidS = Math.max(0.001, lidCover);
        rig.lidL.scale.set(1, lidS, 0.6);
        rig.lidR.scale.set(1, lidS, 0.6);

        // Cejas.
        rig.browL.position.y = rig.browBaseY.l + cur.browY;
        rig.browR.position.y = rig.browBaseY.r + cur.browY;
        // Sad: cejas internas levantadas.
        if (activeEmote === 'sad') {
          rig.browL.rotation.z = 0.28 + ep * 0.35;
          rig.browR.rotation.z = -0.28 - ep * 0.35;
        } else {
          rig.browL.rotation.z = 0.28 - cur.browY * 2;
          rig.browR.rotation.z = -0.28 + cur.browY * 2;
        }

        // Mandíbula: rotación + traslación hacia abajo = boca que se abre.
        rig.jaw.rotation.x = cur.jaw * 0.5;
        rig.jaw.position.y = rig.jawBaseY - cur.jaw * 0.16;

        // Sombra fake sigue el bounce.
        const h = cur.bodyY - 0.55;
        rig.shadow.scale.setScalar(1 - h * 0.25);
        (rig.shadow.material as Material).opacity = 0.38 - h * 0.12;
        rig.hoverRing.rotation.z = t * 0.8;

        renderer.render(scene, camera);
      };
      tick();

      const onVis = () => {
        if (document.hidden) {
          cancelAnimationFrame(raf);
        } else {
          tick();
        }
      };
      document.addEventListener('visibilitychange', onVis);

      cleanup = () => {
        cancelAnimationFrame(raf);
        window.removeEventListener('pointermove', onMouse);
        document.removeEventListener('visibilitychange', onVis);
        if (bubbleTimer) clearTimeout(bubbleTimer);
        scene.traverse((o) => {
          const m = o as Mesh;
          if (m.geometry) m.geometry.dispose();
          const mat = m.material as Material | Material[] | undefined;
          if (Array.isArray(mat)) mat.forEach((mm) => mm.dispose());
          else mat?.dispose();
        });
        renderer.dispose();
        renderer.domElement.remove();
        apiRef.current = null;
      };
    })().catch(() => {
      /* Sin WebGL: fallback silencioso, la landing sigue igual. */
      wrap.style.display = 'none';
    });

    return () => {
      disposed = true;
      cleanup?.();
    };
  }, [mounted]);

  // ---------- Drag & click ----------
  const dragState = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    pid: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, origX: 0, origY: 0, pid: -1 });

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const d = dragState.current;
    d.active = true;
    d.moved = false;
    d.pid = e.pointerId;
    d.startX = e.clientX;
    d.startY = e.clientY;
    d.origX = posRef.current.x;
    d.origY = posRef.current.y;
    wrapRef.current?.setPointerCapture(e.pointerId);
    wrapRef.current?.classList.add('avatar3d-dragging');
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragState.current;
    if (!d.active || e.pointerId !== d.pid) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    d.moved = true;
    posRef.current = clampPos({ x: d.origX + dx, y: d.origY + dy });
    const el = wrapRef.current;
    if (el) {
      el.style.transform = `translate3d(${posRef.current.x}px, ${posRef.current.y}px, 0)`;
    }
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragState.current;
    if (!d.active || e.pointerId !== d.pid) return;
    d.active = false;
    wrapRef.current?.classList.remove('avatar3d-dragging');
    try {
      wrapRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      /* noop */
    }
    if (!d.moved) {
      // Click = emote aleatorio + frase.
      apiRef.current?.play(randomItem(NON_IDLE_EMOTES));
    } else {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(posRef.current));
      } catch {
        /* noop */
      }
    }
  };

  const restore = () => {
    setClosed(false);
    const el = wrapRef.current;
    if (el) el.style.display = '';
  };

  if (!mounted) return null;

  return createPortal(
    <>
      <div
        ref={wrapRef}
        className="avatar3d-wrap"
        role="button"
        aria-label="Avatar ByeBut 3D — arrastralo o tocá para que reaccione"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        style={closed ? { display: 'none' } : undefined}
      >
        {/* Burbuja de diálogo */}
        <div ref={bubbleRef} className="avatar3d-bubble" aria-live="polite" />

        {/* Canvas 3D */}
        <div ref={mountRef} className="avatar3d-canvas" />

        {/* Toolbar de emotes (accesible, iconos lucide — no emoji) */}
        <div className="avatar3d-toolbar" onPointerDown={(e) => e.stopPropagation()}>
          <button
            type="button"
            title="Saludar"
            aria-label="Saludar"
            onClick={() => apiRef.current?.play('wave')}
          >
            <Hand size={13} strokeWidth={2.4} />
          </button>
          <button
            type="button"
            title="Contame algo"
            aria-label="Contame algo"
            onClick={() => apiRef.current?.play('thinking')}
          >
            <MessageCircleQuestion size={13} strokeWidth={2.4} />
          </button>
          <button
            type="button"
            title="¡Viva!"
            aria-label="Emoción fuerte"
            onClick={() => apiRef.current?.play('excited')}
          >
            <PartyPopper size={13} strokeWidth={2.4} />
          </button>
          <button
            type="button"
            title="¿Estás bien?"
            aria-label="¿Estás bien?"
            onClick={() => apiRef.current?.play('sad')}
          >
            <Smile size={13} strokeWidth={2.4} />
          </button>
          <button
            type="button"
            title="Cerrar"
            aria-label="Cerrar avatar"
            onClick={() => setClosed(true)}
          >
            <X size={13} strokeWidth={2.4} />
          </button>
        </div>
      </div>

      {/* Botón flotante para restaurar el avatar si se cerró. */}
      {closed && (
        <button
          type="button"
          className="avatar3d-restore"
          style={{
            left: posRef.current.x,
            top: posRef.current.y,
          }}
          onClick={restore}
          aria-label="Mostrar avatar"
          title="Mostrar avatar"
        >
          <Smile size={15} strokeWidth={2.2} />
        </button>
      )}
    </>,
    document.body
  );
}
