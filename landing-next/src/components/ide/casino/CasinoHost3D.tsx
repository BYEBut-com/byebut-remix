'use client';

/**
 * CasinoHost3D — host 3D procedural del casino.
 *
 * Versión compacta inline del Avatar3D: mismo rig ByeBut con la paleta
 * `CASINO_HOST_SPEC` (vino/dorado/rojo) y voz `bye-energia` (voice pack).
 * Reacciona a los CasinoHostEvent del panel: emote + frase + TTS real.
 *
 * Sin drag ni portal: vive dentro del flex del panel, canvas fijo.
 * Jaw sync con duración real del audio; blink + sway idle mínimos.
 */

import { useEffect, useRef } from 'react';
import type { Material, Mesh } from 'three';
import { buildAvatarRig, type AvatarRig } from '@/components/avatar3d/avatarRig';
import { CASINO_HOST_SPEC, type ForgeSpec } from '@/components/avatar3d/avatarForge';
import { synthesizeAvatarSpeech } from '@/components/avatar3d/avatarChat';
import { EMOTES, type Emote } from '@/components/avatar3d/avatarEmotes';
import { PHRASES, type CasinoHostEvent } from './CasinoHost';

const W = 132;
const H = 158;

const EVENT_EMOTE: Record<CasinoHostEvent, Emote> = {
  spin: 'thinking',
  win: 'happy',
  bigwin: 'excited',
  jackpot: 'surprised',
  bonus: 'wave',
  bust: 'sad',
  cashout: 'happy',
  idle: 'wave',
};

function pickPhrase(event: CasinoHostEvent): string {
  const list = PHRASES[event];
  // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
  return list[Math.floor(Math.random() * list.length)];
}

interface Props {
  event: CasinoHostEvent;
  message?: string;
  tick?: number;
  /** Frase a hablar — la pasa CasinoHost para sincronizar voz y burbuja. */
  phrase?: string;
  /** Spec del rig (paleta + voice design). Default: CASINO_HOST_SPEC. */
  spec?: ForgeSpec;
  /** voice_id del TTS Piper. Default: 'bye-energia'. */
  voiceId?: string;
  /** Escala CSS del canvas completo. Default: 1. */
  scale?: number;
}

export function CasinoHost3D({
  event,
  tick = 0,
  phrase,
  spec = CASINO_HOST_SPEC,
  voiceId = 'bye-energia',
  scale = 1,
}: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<{
    play: (e: Emote) => void;
    speak: (text: string) => void;
  } | null>(null);
  const lastRef = useRef('');

  // Escena Three.js (una sola vez).
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let disposed = false;
    let cleanup: (() => void) | null = null;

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
      const halfH = 2.7;
      const aspect = W / H;
      const camera = new THREE.OrthographicCamera(
        -halfH * aspect,
        halfH * aspect,
        halfH,
        -halfH,
        0.1,
        50
      );
      camera.position.set(0, 1.5, 8);
      camera.lookAt(0, 1.35, 0);

      // Luces casino: key dorada + rim rojo + fill esmeralda.
      scene.add(new THREE.AmbientLight(0x3b4a5f, 0.85));
      const key = new THREE.DirectionalLight(0xffd77a, 1.7);
      key.position.set(3, 5, 6);
      scene.add(key);
      const rim = new THREE.PointLight(0xe11d48, 14, 20);
      rim.position.set(-4, 3, -3);
      scene.add(rim);
      const fill = new THREE.PointLight(0xd4af37, 5, 15);
      fill.position.set(3, -1, 4);
      scene.add(fill);

      const rig: AvatarRig = buildAvatarRig(THREE, spec.rig);
      scene.add(rig.root);

      const clock = new THREE.Clock();
      let activeEmote: Emote = 'idle';
      let emoteStart = -10;
      // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
      let nextBlink = 2 + Math.random() * 2;
      let blinkStart = -10;
      let talkingUntil = 0;

      const playEmote = (e: Emote) => {
        if (e === 'idle') return;
        activeEmote = e;
        emoteStart = clock.getElapsedTime();
        talkingUntil = emoteStart + Math.min(EMOTES[e].durationMs / 1000, 3.2);
      };

      // TTS real: jaw sync con la duración del audio. La frase llega del
      // CasinoHost (fallback inmediato + posible línea LLM).
      const speak = (text: string) => {
        void synthesizeAvatarSpeech(text, {
          voiceId,
          design: spec.voiceDesign,
        }).then((audio) => {
          if (!audio) return;
          const dur = Number.isFinite(audio.duration) ? audio.duration : 2.5;
          talkingUntil = clock.getElapsedTime() + Math.max(1.2, dur);
          void audio.play().catch(() => {});
        });
      };
      apiRef.current = { play: playEmote, speak };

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
      const tickFn = () => {
        raf = requestAnimationFrame(tickFn);
        const dt = Math.min(0.05, clock.getDelta());
        const t = clock.getElapsedTime();

        const emoteDur = EMOTES[activeEmote].durationMs / 1000;
        if (activeEmote !== 'idle' && t - emoteStart > emoteDur) {
          activeEmote = 'idle';
        }
        const ep = activeEmote === 'idle' ? 0 : Math.min(1, (t - emoteStart) / 0.18);
        const ewave = activeEmote === 'idle' ? 0 : Math.sin((t - emoteStart) * 9) * ep;

        if (t > nextBlink) {
          blinkStart = t;
          // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
          nextBlink = t + 2.2 + Math.random() * 3.2;
        }
        const bp = (t - blinkStart) / 0.22;
        const lidCover = bp >= 0 && bp <= 1 ? (bp < 0.5 ? bp * 2 : (1 - bp) * 2) : 0;

        const talking = t < talkingUntil;
        const talkJaw = talking ? 0.22 + 0.4 * Math.abs(Math.sin(t * 9.5)) : 0;

        const d = {
          headX: 0,
          headY: Math.sin(t * 0.7) * 0.12,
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
            d.browY = 0.04;
            break;
          case 'thinking':
            d.headZ = 0.3 * ep;
            d.headX = -0.18 * ep;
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

        rig.head.rotation.set(cur.headX, cur.headY, cur.headZ);
        rig.head.position.y = 2.25 + cur.headBob;
        rig.body.position.y = cur.bodyY;
        rig.root.rotation.y = cur.rootY;

        rig.shoulderL.rotation.set(cur.shLX, 0, cur.shLZ);
        rig.shoulderR.rotation.set(cur.shRX, 0, cur.shRZ);
        rig.elbowL.rotation.x = cur.elL;
        rig.elbowR.rotation.x = cur.elR;

        const lidS = Math.max(0.001, lidCover);
        rig.lidL.scale.set(1, lidS, 0.6);
        rig.lidR.scale.set(1, lidS, 0.6);

        rig.browL.position.y = rig.browBaseY.l + cur.browY;
        rig.browR.position.y = rig.browBaseY.r + cur.browY;
        if (activeEmote === 'sad') {
          rig.browL.rotation.z = 0.28 + ep * 0.35;
          rig.browR.rotation.z = -0.28 - ep * 0.35;
        } else {
          rig.browL.rotation.z = 0.28 - cur.browY * 2;
          rig.browR.rotation.z = -0.28 + cur.browY * 2;
        }

        rig.jaw.rotation.x = cur.jaw * 0.5;
        rig.jaw.position.y = rig.jawBaseY - cur.jaw * 0.16;

        const h = cur.bodyY - 0.55;
        rig.shadow.scale.setScalar(1 - h * 0.25);
        (rig.shadow.material as Material).opacity = 0.38 - h * 0.12;
        rig.hoverRing.rotation.z = t * 0.8;

        renderer.render(scene, camera);
      };
      tickFn();

      const onVis = () => {
        if (document.hidden) cancelAnimationFrame(raf);
        else tickFn();
      };
      document.addEventListener('visibilitychange', onVis);

      cleanup = () => {
        cancelAnimationFrame(raf);
        document.removeEventListener('visibilitychange', onVis);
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
      /* Sin WebGL: el host 3D no se muestra, el SVG sigue andando. */
      mount.style.display = 'none';
    });

    return () => {
      disposed = true;
      cleanup?.();
    };
  }, [spec, voiceId]);

  // Evento → emote (dedup por kind+tick). La voz va por el efecto
  // de `phrase` para que burbuja y audio hablen la MISMA línea.
  useEffect(() => {
    const key = `${event}:${tick}`;
    if (key === lastRef.current) return;
    lastRef.current = key;
    if (event === 'idle') return;
    apiRef.current?.play(EVENT_EMOTE[event]);
  }, [event, tick]);

  // Frase → TTS con debounce de 1.8s: si el LLM enriquece la línea antes de
  // que arranque el audio, solo se habla la versión final (sin doble voz).
  const lastSpokenRef = useRef('');
  useEffect(() => {
    const text = (phrase ?? pickPhrase(event)).trim();
    if (!text || text === lastSpokenRef.current) return;
    const id = setTimeout(() => {
      lastSpokenRef.current = text;
      apiRef.current?.speak(text);
    }, 1800);
    return () => clearTimeout(id);
  }, [phrase, event]);

  return (
    <div
      style={{
        width: Math.round(W * scale),
        height: Math.round(H * scale),
        position: 'relative',
        flexShrink: 0,
        overflow: 'hidden',
      }}
      aria-label="Host 3D del casino"
      role="img"
    >
      <div
        ref={mountRef}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      />
    </div>
  );
}
