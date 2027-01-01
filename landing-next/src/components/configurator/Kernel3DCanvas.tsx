'use client';

import React, { useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, Grid, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

export type PrimitiveType =
  'hollow_box' | 'box3d' | 'cylinder' | 'cone' | 'sphere' | 'torus' | 'gear';

export interface ConfiguratorGeometry {
  type: PrimitiveType;
  width: number;
  depth: number;
  height: number;
  wallThickness: number;
  radius: number;
  rBase: number;
  rTip: number;
  rMajor: number;
  rMinor: number;
  teeth: number;
  moduleMm: number;
  boreRadius: number;
}

interface CanvasProps {
  geometry: ConfiguratorGeometry;
  color: string;
  metalness: number;
  roughness: number;
}

function buildGearShape(teeth: number, moduleMm: number, boreRadius: number): THREE.Shape {
  const pitchR = 0.5 * moduleMm * teeth;
  const outerR = pitchR + moduleMm;
  const rootR = Math.max(0.2 * moduleMm, pitchR - 1.25 * moduleMm);
  const step = (Math.PI * 2) / teeth;

  const shape = new THREE.Shape();
  for (let i = 0; i < teeth; i++) {
    const base = i * step;
    const pts: [number, number][] = [
      [rootR * Math.cos(base), rootR * Math.sin(base)],
      [outerR * Math.cos(base + step * 0.18), outerR * Math.sin(base + step * 0.18)],
      [outerR * Math.cos(base + step * 0.42), outerR * Math.sin(base + step * 0.42)],
      [rootR * Math.cos(base + step * 0.6), rootR * Math.sin(base + step * 0.6)],
    ];
    if (i === 0) shape.moveTo(pts[0][0], pts[0][1]);
    else shape.lineTo(pts[0][0], pts[0][1]);
    shape.lineTo(pts[1][0], pts[1][1]);
    shape.lineTo(pts[2][0], pts[2][1]);
    shape.lineTo(pts[3][0], pts[3][1]);
  }
  shape.closePath();

  if (boreRadius > 0.1 && boreRadius < rootR * 0.85) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, boreRadius, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  return shape;
}

function ParametricMesh({ geometry, color, metalness, roughness }: CanvasProps) {
  // Normalize scale so any part (from a 20mm gear to a 2000mm wardrobe) fits nicely in view.
  const maxDim = useMemo(() => {
    switch (geometry.type) {
      case 'box3d':
      case 'hollow_box':
        return Math.max(geometry.width, geometry.depth, geometry.height, 10);
      case 'cylinder':
        return Math.max(geometry.radius * 2, geometry.height, 10);
      case 'cone':
        return Math.max(Math.max(geometry.rBase, geometry.rTip) * 2, geometry.height, 10);
      case 'sphere':
        return Math.max(geometry.radius * 2, 10);
      case 'torus':
        return Math.max((geometry.rMajor + geometry.rMinor) * 2, 10);
      case 'gear':
        return Math.max(
          geometry.teeth * geometry.moduleMm + geometry.moduleMm * 2,
          geometry.height,
          10
        );
    }
  }, [geometry]);

  const s = 2.2 / maxDim;

  const gearGeo = useMemo(() => {
    if (geometry.type !== 'gear') return null;
    const shape = buildGearShape(geometry.teeth, geometry.moduleMm, geometry.boreRadius);
    const extrude = new THREE.ExtrudeGeometry(shape, {
      depth: geometry.height,
      bevelEnabled: false,
      curveSegments: 24,
    });
    extrude.rotateX(-Math.PI / 2);
    return extrude;
  }, [geometry]);

  const matProps = { color, metalness, roughness };

  return (
    <group scale={[s, s, s]}>
      {geometry.type === 'box3d' && (
        <mesh position={[0, geometry.height / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[geometry.width, geometry.height, geometry.depth]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
      )}

      {geometry.type === 'hollow_box' &&
        (() => {
          const w = geometry.width;
          const d = geometry.depth;
          const h = geometry.height;
          const t = Math.min(geometry.wallThickness, w * 0.4, d * 0.4, h * 0.8);
          return (
            <group>
              {/* Bottom floor */}
              <mesh position={[0, t / 2, 0]} castShadow receiveShadow>
                <boxGeometry args={[w, t, d]} />
                <meshStandardMaterial {...matProps} />
              </mesh>
              {/* Front / Back walls */}
              <mesh position={[0, h / 2, d / 2 - t / 2]} castShadow receiveShadow>
                <boxGeometry args={[w, h, t]} />
                <meshStandardMaterial {...matProps} />
              </mesh>
              <mesh position={[0, h / 2, -d / 2 + t / 2]} castShadow receiveShadow>
                <boxGeometry args={[w, h, t]} />
                <meshStandardMaterial {...matProps} />
              </mesh>
              {/* Left / Right walls */}
              <mesh position={[-w / 2 + t / 2, h / 2, 0]} castShadow receiveShadow>
                <boxGeometry args={[t, h, d - t * 2]} />
                <meshStandardMaterial {...matProps} />
              </mesh>
              <mesh position={[w / 2 - t / 2, h / 2, 0]} castShadow receiveShadow>
                <boxGeometry args={[t, h, d - t * 2]} />
                <meshStandardMaterial {...matProps} />
              </mesh>
            </group>
          );
        })()}

      {geometry.type === 'cylinder' && (
        <mesh position={[0, geometry.height / 2, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[geometry.radius, geometry.radius, geometry.height, 40]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
      )}

      {geometry.type === 'cone' && (
        <mesh position={[0, geometry.height / 2, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[geometry.rTip, geometry.rBase, geometry.height, 40]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
      )}

      {geometry.type === 'sphere' && (
        <mesh position={[0, geometry.radius, 0]} castShadow receiveShadow>
          <sphereGeometry args={[geometry.radius, 36, 24]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
      )}

      {geometry.type === 'torus' && (
        <mesh
          position={[0, geometry.rMinor, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          castShadow
          receiveShadow
        >
          <torusGeometry args={[geometry.rMajor, geometry.rMinor, 24, 48]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
      )}

      {geometry.type === 'gear' && gearGeo && (
        <mesh geometry={gearGeo} castShadow receiveShadow>
          <meshStandardMaterial {...matProps} />
        </mesh>
      )}
    </group>
  );
}

export default function Kernel3DCanvas(props: CanvasProps) {
  return (
    <div className="relative h-[460px] w-full overflow-hidden rounded-2xl border border-slate-800 bg-[#0B0F19]">
      <Canvas shadows camera={{ position: [3.1, 2.4, 3.1], fov: 40 }}>
        <color attach="background" args={['#0B0F19']} />
        <ambientLight intensity={0.65} />
        <directionalLight position={[5, 8, 5]} intensity={1.4} castShadow />
        <directionalLight position={[-4, 3, -5]} intensity={0.5} color="#38bdf8" />
        <ParametricMesh {...props} />
        <Grid
          infiniteGrid
          fadeDistance={10}
          cellSize={0.5}
          sectionSize={2}
          cellColor="#1e293b"
          sectionColor="#334155"
        />
        <ContactShadows position={[0, 0.002, 0]} opacity={0.4} scale={8} blur={2} far={4} />
        <OrbitControls makeDefault enableDamping dampingFactor={0.08} />
      </Canvas>
      <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-2 rounded-full border border-slate-700/80 bg-slate-900/80 px-3 py-1 text-xs font-medium text-sky-300 backdrop-blur">
        <span className="h-2 w-2 rounded-full bg-emerald-400" />
        ByeBut Kernel 3D · Vista en vivo (CPU / WebGL)
      </div>
      <div className="pointer-events-none absolute bottom-3 right-4 text-[11px] text-slate-400">
        Arrastrá para rotar · Rueda para zoom
      </div>
    </div>
  );
}
