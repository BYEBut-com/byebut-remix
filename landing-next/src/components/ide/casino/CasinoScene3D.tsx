'use client';

/**
 * CasinoScene3D — escena WebGL real (Three.js) de fondo para ByeBut Games.
 *
 * - Import dinámico de `three`: el bundle solo se descarga en /games/casino.
 * - Monedas y fichas doradas flotando + campo de partículas + niebla.
 * - Parallax sutil con el mouse; `celebrateKey` dispara lluvia de monedas.
 * - Pausa con pestaña oculta; DPR cap 1.5; cleanup completo (dispose).
 * - Fallback: si no hay WebGL devuelve null (el padre pone gradiente).
 */

import { useEffect, useRef } from 'react';
import type { Material, Mesh, Object3D, Vector3 } from 'three';

interface Props {
  celebrateKey?: number;
}

export function CasinoScene3D({ celebrateKey = 0 }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const celebrateRef = useRef(celebrateKey);
  celebrateRef.current = celebrateKey;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let disposed = false;
    let cleanup: (() => void) | null = null;

    (async () => {
      const THREE = await import('three');
      if (disposed || !mountRef.current) return;

      const el = mountRef.current;
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
      renderer.setSize(el.clientWidth, el.clientHeight);
      el.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.fog = new THREE.FogExp2(0x0c0c0e, 0.045);

      const camera = new THREE.PerspectiveCamera(
        50,
        el.clientWidth / Math.max(1, el.clientHeight),
        0.1,
        100
      );
      camera.position.set(0, 2.2, 13);

      // Luces: dorada clave + esmeralda de contorno + ambiente.
      scene.add(new THREE.AmbientLight(0x334155, 0.9));
      const key = new THREE.DirectionalLight(0xffd77a, 2.2);
      key.position.set(4, 6, 6);
      scene.add(key);
      const rim = new THREE.PointLight(0x10b981, 18, 30);
      rim.position.set(-5, 3, -2);
      scene.add(rim);

      const goldMat = new THREE.MeshStandardMaterial({
        color: 0xd4af37,
        metalness: 0.92,
        roughness: 0.22,
        emissive: 0x3a2c05,
        emissiveIntensity: 0.5,
      });
      const feltMat = new THREE.MeshStandardMaterial({
        color: 0x065f46,
        metalness: 0.35,
        roughness: 0.6,
      });

      interface Floater {
        mesh: Object3D;
        baseY: number;
        speed: number;
        phase: number;
        spin: number;
      }
      const floaters: Floater[] = [];

      const addCoin = (x: number, y: number, z: number, s: number, tilt = 0) => {
        const coin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.9 * s, 0.9 * s, 0.16 * s, 40),
          goldMat
        );
        coin.rotation.x = Math.PI / 2 + tilt;
        coin.position.set(x, y, z);
        scene.add(coin);
        floaters.push({
          mesh: coin,
          baseY: y,
          // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
          speed: 0.4 + Math.random() * 0.5,
          // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
          phase: Math.random() * 6,
          // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
          spin: 0.3 + Math.random() * 0.7,
        });
      };

      const addChip = (x: number, y: number, z: number, s: number, color: number) => {
        const g = new THREE.Group();
        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(0.8 * s, 0.8 * s, 0.22 * s, 32),
          new THREE.MeshStandardMaterial({ color: 0xf5f5f4, roughness: 0.4 })
        );
        const top = new THREE.Mesh(
          new THREE.CylinderGeometry(0.55 * s, 0.55 * s, 0.24 * s, 32),
          new THREE.MeshStandardMaterial({
            color,
            roughness: 0.4,
            emissive: color,
            emissiveIntensity: 0.15,
          })
        );
        g.add(base, top);
        g.position.set(x, y, z);
        g.rotation.x = Math.PI / 2 + 0.25;
        scene.add(g);
        floaters.push({
          mesh: g,
          baseY: y,
          // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
          speed: 0.3 + Math.random() * 0.4,
          // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
          phase: Math.random() * 6,
          spin: 0.2,
        });
      };

      addCoin(-4.5, 0.6, -3, 1.5);
      addCoin(4.8, 1.4, -4, 1.1, 0.4);
      addCoin(5.5, -0.4, -1.5, 0.9, -0.3);
      addCoin(-6, 1.8, -5, 0.8);
      addChip(-3.2, 2.4, -2, 1.1, 0xdc2626);
      addChip(3.4, -1.2, -2.5, 0.9, 0x2563eb);
      addChip(1.5, 2.8, -4, 0.7, 0xf5c542);

      // Mesa de paño en la base.
      const table = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.5, 0.4, 64), feltMat);
      table.position.y = -3.4;
      table.rotation.x = 0.12;
      scene.add(table);
      const tableRim = new THREE.Mesh(
        new THREE.TorusGeometry(7.5, 0.12, 12, 80),
        new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.9, roughness: 0.3 })
      );
      tableRim.rotation.x = Math.PI / 2 + 0.12;
      tableRim.position.y = -3.35;
      scene.add(tableRim);

      // Campo de partículas tipo polvo dorado.
      const pCount = 350;
      const pGeo = new THREE.BufferGeometry();
      const pos = new Float32Array(pCount * 3);
      for (let i = 0; i < pCount; i++) {
        // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
        pos[i * 3] = (Math.random() - 0.5) * 24;
        // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
        pos[i * 3 + 1] = (Math.random() - 0.5) * 10;
        // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
        pos[i * 3 + 2] = (Math.random() - 0.5) * 14 - 2;
      }
      pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const points = new THREE.Points(
        pGeo,
        new THREE.PointsMaterial({
          color: 0xd4af37,
          size: 0.06,
          transparent: true,
          opacity: 0.7,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      scene.add(points);

      // Lluvia de monedas para celebraciones.
      const burstCoins: { mesh: Mesh; vel: Vector3; life: number }[] = [];
      const spawnBurst = () => {
        for (let i = 0; i < 26; i++) {
          const m = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 20), goldMat);
          m.rotation.x = Math.PI / 2;
          // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
          m.position.set((Math.random() - 0.5) * 6, -3 + Math.random() * 2, -2 - Math.random() * 3);
          scene.add(m);
          burstCoins.push({
            mesh: m,
            vel: new THREE.Vector3(
              // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
              (Math.random() - 0.5) * 3,
              // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
              4 + Math.random() * 5,
              // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
              (Math.random() - 0.5) * 2
            ),
            // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
            life: 140 + Math.random() * 60,
          });
        }
      };

      // Parallax con el mouse.
      let mx = 0;
      let my = 0;
      const onMove = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        mx = ((e.clientX - r.left) / r.width - 0.5) * 2;
        my = ((e.clientY - r.top) / r.height - 0.5) * 2;
      };
      el.addEventListener('pointermove', onMove);

      let raf = 0;
      let lastCelebrate = celebrateRef.current;
      const clock = new THREE.Clock();
      const tick = () => {
        raf = requestAnimationFrame(tick);
        const t = clock.getElapsedTime();
        points.rotation.y = t * 0.02;

        for (const f of floaters) {
          f.mesh.position.y = f.baseY + Math.sin(t * f.speed + f.phase) * 0.5;
          f.mesh.rotation.z += 0.004 * f.spin;
        }
        tableRim.rotation.z = t * 0.05;

        // Burst de monedas.
        if (celebrateRef.current !== lastCelebrate) {
          lastCelebrate = celebrateRef.current;
          spawnBurst();
        }
        for (let i = burstCoins.length - 1; i >= 0; i--) {
          const b = burstCoins[i];
          b.life--;
          b.vel.y -= 0.16;
          b.mesh.position.add(b.vel);
          b.mesh.rotation.z += 0.15;
          if (b.life <= 0 || b.mesh.position.y < -4) {
            scene.remove(b.mesh);
            b.mesh.geometry.dispose();
            burstCoins.splice(i, 1);
          }
        }

        camera.position.x += (mx * 1.4 - camera.position.x) * 0.04;
        camera.position.y += (2.2 - my * 0.9 - camera.position.y) * 0.04;
        camera.lookAt(0, 0.4, -2);
        renderer.render(scene, camera);
      };
      tick();

      const onResize = () => {
        const w = el.clientWidth;
        const h = el.clientHeight;
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      const ro = new ResizeObserver(onResize);
      ro.observe(el);

      const onVis = () => {
        if (document.hidden) cancelAnimationFrame(raf);
        else tick();
      };
      document.addEventListener('visibilitychange', onVis);

      cleanup = () => {
        cancelAnimationFrame(raf);
        el.removeEventListener('pointermove', onMove);
        document.removeEventListener('visibilitychange', onVis);
        ro.disconnect();
        scene.traverse((o) => {
          const mesh = o as Mesh;
          if (mesh.geometry) mesh.geometry.dispose();
          const mat = mesh.material as Material | Material[] | undefined;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat?.dispose();
        });
        renderer.dispose();
        renderer.domElement.remove();
      };
    })().catch(() => {
      /* WebGL no disponible: fallback silencioso al fondo CSS */
    });

    return () => {
      disposed = true;
      cleanup?.();
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="pointer-events-none absolute inset-0"
      aria-hidden
      style={{ opacity: 0.85 }}
    />
  );
}
