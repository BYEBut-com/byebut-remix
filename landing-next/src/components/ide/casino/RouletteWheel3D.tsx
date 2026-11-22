'use client';

/**
 * RouletteWheel3D — rueda de ruleta europea REAL en Three.js.
 *
 * - 37 pockets en orden europeo exacto, coloreados verde/rojo/negro.
 * - La rueda gira ~4.5 vueltas con ease-out cúbico mientras la bolilla
 *   orbita en sentido contrario con radio decreciente y cae en el pocket
 *   exacto del resultado (la matemática es determinista: el resultado lo
 *   decide el motor Rust, acá solo se anima).
 * - DPR cap 1.5, dispose completo al desmontar, pausa suave si la pestaña
 *   se oculta (dt clampeado) y fallback silencioso sin WebGL.
 * - Cero assets externos: pockets, rim y cono se generan procedural.
 */

import { useEffect, useRef } from 'react';
import type * as T from 'three';

export interface RouletteWheel3DProps {
  /** Número ganador 0-36 (null = reposo sin resultado). */
  result: number | null;
  /** true mientras la ronda está en curso (giro + caída de bolilla). */
  spinning: boolean;
  /** Lado del lienzo en px (cuadrado). Default 340. */
  size?: number;
  /** Duración total del giro en ms (default 4300). */
  durationMs?: number;
}

// Orden europeo oficial de la rueda.
const EUROPEAN_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5,
  24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

const REDS = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

const WHEEL_RADIUS = 1;
const POCKET_R_IN = 0.52;
const POCKET_R_OUT = 0.965;
const BALL_R = 0.05;
const BALL_R_OUT = 0.9;
const BALL_R_POCKET = 0.78;
const SPIN_TURNS = 4.5;
const SPIN_MS_DEFAULT = 4300;
const BALL_EXTRA_TURNS = 3;

function pocketColor(n: number): number {
  if (n === 0) return 0x0e8a4f; // verde casino
  if (REDS.has(n)) return 0xb3122e; // rojo
  return 0x17181c; // negro
}

function easeOutCubic(t: number): number {
  const u = 1 - t;
  return 1 - u * u * u;
}

function smoothstep(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

interface SceneHandles {
  renderer: T.WebGLRenderer;
  scene: T.Scene;
  camera: T.PerspectiveCamera;
  wheel: T.Group;
  ball: T.Mesh;
  raf: number;
  /** Rotación actual de la rueda (radianes, eje Y). */
  wheelRot: number;
  /** Ángulo actual de la bolilla en el plano XZ. */
  ballAngle: number;
  /** Radio actual de la bolilla. */
  ballRadius: number;
  /** Altura base de la bolilla sobre la cara de la rueda. */
  ballBaseY: number;
  anim: {
    active: boolean;
    start: number;
    fromRot: number;
    toRot: number;
    fromAngle: number;
    toAngle: number;
  } | null;
}

export function RouletteWheel3D({
  result,
  spinning,
  size = 340,
  durationMs = SPIN_MS_DEFAULT,
}: RouletteWheel3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const handlesRef = useRef<SceneHandles | null>(null);
  const propsRef = useRef({ result, spinning });
  propsRef.current = { result, spinning };
  const durationRef = useRef(durationMs);
  durationRef.current = durationMs;

  // ---------- Escena estática: se crea una sola vez ----------
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let disposed = false;
    let cleanup: (() => void) | null = null;

    (async () => {
      let THREE: typeof T;
      try {
        THREE = await import('three');
      } catch {
        return; // sin three.js: fallback silencioso
      }
      if (disposed || !mountRef.current) return;

      let renderer: T.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: true,
          powerPreference: 'low-power',
        });
      } catch {
        return; // sin WebGL: fallback silencioso
      }

      renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
      renderer.setSize(size, size);
      mount.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 50);
      // Ángulo bajo (~26°): se ve el canto del aro y la cara de la rueda
      // sin el "efecto dona" cenital que hacía ilegibles los números.
      camera.position.set(0, 1.15, 2.45);
      camera.lookAt(0, -0.02, 0);

      // Anillo de paño debajo de la rueda: da contexto de mesa y evita
      // que el gabinete parezca flotar en el vacío.
      const feltGeo = new THREE.CylinderGeometry(1.35, 1.35, 0.05, 96);
      const feltMat = new THREE.MeshStandardMaterial({
        color: 0x0a3d2c,
        roughness: 0.9,
        metalness: 0.05,
      });
      const felt = new THREE.Mesh(feltGeo, feltMat);
      felt.position.y = -0.085;
      scene.add(felt);

      // Luces: ambiente + key cálida + rim frío para dar volumen metálico.
      scene.add(new THREE.AmbientLight(0x8899bb, 0.8));
      const key = new THREE.DirectionalLight(0xffe9c4, 2.1);
      key.position.set(2.5, 4, 2.5);
      scene.add(key);
      const rim = new THREE.PointLight(0x67e8f9, 7, 12);
      rim.position.set(-2.5, 1.2, -2.2);
      scene.add(rim);
      const goldSpot = new THREE.PointLight(0xffd977, 5, 8);
      goldSpot.position.set(0, 2.2, 0.6);
      scene.add(goldSpot);

      // ---- Rueda: grupo que rota sobre Y ----
      const wheel = new THREE.Group();
      scene.add(wheel);

      const step = (Math.PI * 2) / EUROPEAN_ORDER.length;
      const gap = 0.012; // separación angular entre pockets

      // Disco base oscuro (da cuerpo a la rueda vista de costado).
      const baseGeo = new THREE.CylinderGeometry(
        WHEEL_RADIUS + 0.02,
        WHEEL_RADIUS + 0.02,
        0.12,
        96
      );
      const baseMat = new THREE.MeshStandardMaterial({
        color: 0x101218,
        roughness: 0.55,
        metalness: 0.35,
      });
      const base = new THREE.Mesh(baseGeo, baseMat);
      wheel.add(base);

      // 37 pockets: sectores anulares con su número.
      EUROPEAN_ORDER.forEach((num, i) => {
        const a = i * step;
        const shape = new THREE.Shape();
        const a0 = a - step / 2 + gap;
        const a1 = a + step / 2 - gap;
        shape.moveTo(Math.cos(a0) * POCKET_R_IN, Math.sin(a0) * POCKET_R_IN);
        shape.lineTo(Math.cos(a0) * POCKET_R_OUT, Math.sin(a0) * POCKET_R_OUT);
        shape.absarc(0, 0, POCKET_R_OUT, a0, a1, false);
        shape.lineTo(Math.cos(a1) * POCKET_R_IN, Math.sin(a1) * POCKET_R_IN);
        shape.absarc(0, 0, POCKET_R_IN, a1, a0, true);
        const geo = new THREE.ShapeGeometry(shape, 4);
        const mat = new THREE.MeshStandardMaterial({
          color: pocketColor(num),
          roughness: 0.42,
          metalness: 0.15,
        });
        const pocket = new THREE.Mesh(geo, mat);
        pocket.rotation.x = Math.PI / 2; // apoyar en XZ preservando el ángulo
        pocket.position.y = 0.062;
        wheel.add(pocket);

        // Número: sprite con canvas propio (siempre mira a cámara).
        const labelSize = 128;
        const cv = document.createElement('canvas');
        cv.width = labelSize;
        cv.height = labelSize;
        const ctx = cv.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, labelSize, labelSize);
          ctx.font = `800 ${num === 0 ? 58 : 68}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = num === 0 ? '#eafff3' : '#f5f5f7';
          ctx.shadowColor = 'rgba(0,0,0,0.55)';
          ctx.shadowBlur = 6;
          ctx.fillText(String(num), labelSize / 2, labelSize / 2 + 4);
        }
        const tex = new THREE.CanvasTexture(cv);
        tex.colorSpace = THREE.SRGBColorSpace;
        const spriteMat = new THREE.SpriteMaterial({
          map: tex,
          transparent: true,
          depthWrite: false,
        });
        const sprite = new THREE.Sprite(spriteMat);
        const lr = 0.75;
        sprite.position.set(Math.cos(a) * lr, 0.105, Math.sin(a) * lr);
        sprite.scale.set(0.42, 0.42, 1);
        wheel.add(sprite);
      });

      // Aro metálico exterior + cono central dorado (la "torre" de la ruleta).
      const rimGeo = new THREE.TorusGeometry(WHEEL_RADIUS + 0.015, 0.045, 16, 128);
      const rimMat = new THREE.MeshStandardMaterial({
        color: 0xd4af37,
        roughness: 0.25,
        metalness: 0.9,
      });
      const rimMesh = new THREE.Mesh(rimGeo, rimMat);
      rimMesh.rotation.x = Math.PI / 2;
      rimMesh.position.y = 0.06;
      wheel.add(rimMesh);

      // Anillos divisorios dorados: borde interior y exterior de la
      // corona de pockets — la estructura concéntrica de la rueda real.
      const ringMat = new THREE.MeshStandardMaterial({
        color: 0xc9a227,
        roughness: 0.3,
        metalness: 0.85,
      });
      [POCKET_R_IN - 0.015, POCKET_R_OUT + 0.01].forEach((rr) => {
        const ringGeo = new THREE.TorusGeometry(rr, 0.012, 10, 128);
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.068;
        wheel.add(ring);
      });

      // Pista exterior donde corre la bolilla (aro cromado).
      const trackGeo = new THREE.TorusGeometry(0.93, 0.018, 12, 128);
      const trackMat = new THREE.MeshStandardMaterial({
        color: 0xe8e8ee,
        roughness: 0.15,
        metalness: 1,
      });
      const track = new THREE.Mesh(trackGeo, trackMat);
      track.rotation.x = Math.PI / 2;
      track.position.y = 0.075;
      wheel.add(track);

      const coneGeo = new THREE.CylinderGeometry(0.1, POCKET_R_IN + 0.02, 0.34, 48);
      const coneMat = new THREE.MeshStandardMaterial({
        color: 0xd4af37,
        roughness: 0.22,
        metalness: 0.95,
      });
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.y = 0.24;
      wheel.add(cone);
      const knobGeo = new THREE.SphereGeometry(0.11, 24, 16);
      const knob = new THREE.Mesh(knobGeo, coneMat);
      knob.position.y = 0.44;
      wheel.add(knob);

      // ---- Bolilla ----
      const ballGeo = new THREE.SphereGeometry(BALL_R, 20, 14);
      const ballMat = new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.18,
        metalness: 0.05,
        emissive: 0x223044,
        emissiveIntensity: 0.35,
      });
      const ball = new THREE.Mesh(ballGeo, ballMat);
      scene.add(ball);

      const handles: SceneHandles = {
        renderer,
        scene,
        camera,
        wheel,
        ball,
        raf: 0,
        wheelRot: 0,
        ballAngle: 0,
        ballRadius: BALL_R_POCKET,
        ballBaseY: 0.062 + BALL_R + 0.012,
        anim: null,
      };
      handlesRef.current = handles;

      // Aplica la pose actual de la bolilla (reposo o resultado).
      const placeBall = () => {
        const { result: res, spinning: spin } = propsRef.current;
        if (spin && res !== null) return; // la animación maneja la pose
        const target = res ?? 0;
        // pocket i del número `target` en el orden europeo
        const idx = EUROPEAN_ORDER.indexOf(target);
        // ángulo mundo del pocket = ángulo local - rotación de la rueda
        const worldA = idx * step - handles.wheelRot;
        handles.ballAngle = worldA;
        handles.ballRadius = BALL_R_POCKET;
        ball.position.set(
          Math.cos(worldA) * BALL_R_POCKET,
          handles.ballBaseY,
          Math.sin(worldA) * BALL_R_POCKET
        );
      };
      placeBall();

      // ---------- Bucle de render ----------
      let last = performance.now();
      const tick = (now: number) => {
        if (disposed) return;
        // dt clampeado: si la pestaña estuvo oculta, la animación no salta.
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;

        const anim = handles.anim;
        if (anim) {
          const t = Math.min(1, (now - anim.start) / durationRef.current);
          const e = easeOutCubic(t);
          handles.wheelRot = anim.fromRot + (anim.toRot - anim.fromRot) * e;
          wheel.rotation.y = handles.wheelRot;

          // Bolilla: mismo ease para el ángulo (gira al revés de la rueda)
          // y smoothstep para el radio (cae recién al final).
          const eb = easeOutCubic(t);
          handles.ballAngle = anim.fromAngle + (anim.toAngle - anim.fromAngle) * eb;
          const drop = smoothstep((t - 0.55) / 0.45);
          handles.ballRadius =
            BALL_R_OUT + (BALL_R_POCKET - BALL_R_OUT) * drop;
          const hop = Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.1;
          ball.position.set(
            Math.cos(handles.ballAngle) * handles.ballRadius,
            handles.ballBaseY + hop * (1 - drop),
            Math.sin(handles.ballAngle) * handles.ballRadius
          );

          if (t >= 1) {
            handles.anim = null;
            placeBall();
          }
        }

        renderer.render(scene, camera);
        handles.raf = requestAnimationFrame(tick);
      };
      handles.raf = requestAnimationFrame(tick);

      cleanup = () => {
        cancelAnimationFrame(handles.raf);
        scene.traverse((obj) => {
          const mesh = obj as T.Mesh;
          if (mesh.geometry) mesh.geometry.dispose();
          const mat = mesh.material as T.Material | T.Material[] | undefined;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else if (mat) mat.dispose();
          const sprite = obj as T.Sprite;
          const smat = sprite.material as T.SpriteMaterial | undefined;
          if (smat?.map) smat.map.dispose();
        });
        renderer.dispose();
        renderer.domElement.remove();
      };
    })();

    return () => {
      disposed = true;
      cleanup?.();
      handlesRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size]);

  // ---------- Disparo de la animación al cambiar props ----------
  useEffect(() => {
    const h = handlesRef.current;
    if (!h) return;
    const { result: res, spinning: spin } = propsRef.current;

    if (spin && res !== null) {
      // Comienza (o continúa) el giro desde la pose actual.
      const toRot = h.wheelRot + SPIN_TURNS * Math.PI * 2;
      const idx = EUROPEAN_ORDER.indexOf(res);
      // ángulo mundo objetivo del pocket = local - rotación final
      const targetWorld = idx * stepOf() - toRot;
      // La bolilla gira en sentido contrario: elegimos el equivalente
      // módulo 2π más bajo para que complete ~BALL_EXTRA_TURNS vueltas
      // hacia atrás y termine exactamente sobre el pocket.
      const k =
        Math.ceil((targetWorld - h.ballAngle) / (Math.PI * 2)) +
        BALL_EXTRA_TURNS;
      const toAngle = targetWorld - Math.PI * 2 * k;
      h.anim = {
        active: true,
        start: performance.now(),
        fromRot: h.wheelRot,
        toRot,
        fromAngle: h.ballAngle,
        toAngle,
      };
      h.ballRadius = BALL_R_OUT;
      return;
    }

    if (!spin && res !== null && !h.anim) {
      //Reposo: bolilla sobre el pocket del último resultado.
      const idx = EUROPEAN_ORDER.indexOf(res);
      const worldA = idx * stepOf() - h.wheelRot;
      h.ballAngle = worldA;
      h.ballRadius = BALL_R_POCKET;
      h.ball.position.set(
        Math.cos(worldA) * BALL_R_POCKET,
        h.ballBaseY,
        Math.sin(worldA) * BALL_R_POCKET
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, spinning]);

  return (
    <div
      ref={mountRef}
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}

function stepOf(): number {
  return (Math.PI * 2) / EUROPEAN_ORDER.length;
}

export default RouletteWheel3D;
