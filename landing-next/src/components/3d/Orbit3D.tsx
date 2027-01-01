'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  clearCameraState,
  createProceduralPlanetMaps,
  DEFAULT_CAMERA_STATE,
  fetchBsrePlanetTexture,
  latLonToVector3,
  loadCameraState,
  PLANET_REGIONS,
  saveCameraState,
  scoreToHeatmapColor,
  vector3ToLatLon,
  type CameraState,
  type PlanetMetricsSummary,
  type PlanetRegion,
} from '@/lib/3d/planetUtils';

const PLANET_RADIUS = 1;
const CLOUDS_RADIUS = 1.015;
const ATMOSPHERE_RADIUS = 1.06;
const AUTO_ROTATE_DEG_PER_FRAME = 0.5;
const TARGET_FPS = 60;
const FRAME_INTERVAL_MS = 1000 / TARGET_FPS;

const ATMOSPHERE_VERTEX = `
  varying vec3 vNormal;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ATMOSPHERE_FRAGMENT = `
  varying vec3 vNormal;
  void main() {
    float intensity = pow(0.68 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 2.4);
    gl_FragColor = vec4(0.22, 0.68, 1.0, 1.0) * intensity * 0.9;
  }
`;

interface InstancedMarkersProps {
  regions: PlanetRegion[];
  onSelect: (region: PlanetRegion) => void;
}

function RegionMarkers({ regions, onSelect }: InstancedMarkersProps) {
  const instancedRef = useRef<THREE.InstancedMesh>(null);
  const useInstancing = regions.length > 100;

  useEffect(() => {
    if (!useInstancing || !instancedRef.current) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    regions.forEach((region, index) => {
      const pos = latLonToVector3(region.lat, region.lon, PLANET_RADIUS + 0.025);
      dummy.position.copy(pos);
      dummy.updateMatrix();
      instancedRef.current!.setMatrixAt(index, dummy.matrix);
      color.set(scoreToHeatmapColor(region.healthScore));
      instancedRef.current!.setColorAt(index, color);
    });
    instancedRef.current.instanceMatrix.needsUpdate = true;
    if (instancedRef.current.instanceColor) {
      instancedRef.current.instanceColor.needsUpdate = true;
    }
  }, [regions, useInstancing]);

  if (useInstancing) {
    return (
      <instancedMesh
        ref={instancedRef}
        args={[undefined, undefined, regions.length]}
        onClick={(e) => {
          e.stopPropagation();
          if (typeof e.instanceId === 'number' && regions[e.instanceId]) {
            onSelect(regions[e.instanceId]);
          }
        }}
      >
        <sphereGeometry args={[0.024, 12, 12]} />
        <meshBasicMaterial />
      </instancedMesh>
    );
  }

  return (
    <group>
      {regions.map((region) => {
        const pos = latLonToVector3(region.lat, region.lon, PLANET_RADIUS + 0.028);
        const color = scoreToHeatmapColor(region.healthScore);
        return (
          <mesh
            key={region.id}
            position={[pos.x, pos.y, pos.z]}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(region);
            }}
          >
            <sphereGeometry args={[0.032, 16, 16]} />
            <meshBasicMaterial color={color} />
          </mesh>
        );
      })}
    </group>
  );
}

interface PlanetSceneProps {
  regions: PlanetRegion[];
  metrics: PlanetMetricsSummary;
  selectedRegion: PlanetRegion | null;
  onSelectRegion: (region: PlanetRegion | null) => void;
  autoRotate: boolean;
  isTabVisible: boolean;
  resetTrigger: number;
  initialCamera: CameraState;
}

function PlanetScene({
  regions,
  metrics,
  selectedRegion,
  onSelectRegion,
  autoRotate,
  isTabVisible,
  resetTrigger,
  initialCamera,
}: PlanetSceneProps) {
  const planetGroupRef = useRef<THREE.Group>(null);
  const cloudsRef = useRef<THREE.Mesh>(null);
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const draggingRef = useRef(false);
  const lastFrameRef = useRef(0);
  const { camera } = useThree();

  const maps = useMemo(() => createProceduralPlanetMaps(1024, 512), []);
  const [bsreDiffuse, setBsreDiffuse] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetchBsrePlanetTexture('planet texture detailed', controller.signal).then((tex) => {
      if (tex) setBsreDiffuse(tex);
    });
    return () => {
      controller.abort();
      maps.dispose();
    };
  }, [maps]);

  useEffect(() => {
    return () => {
      bsreDiffuse?.dispose();
    };
  }, [bsreDiffuse]);

  // Apply initial persisted camera state
  useEffect(() => {
    camera.position.set(...initialCamera.position);
    if (controlsRef.current) {
      controlsRef.current.target.set(...initialCamera.target);
      controlsRef.current.update();
    }
  }, [camera, initialCamera]);

  // Handle Reset View trigger
  useEffect(() => {
    if (resetTrigger === 0) return;
    camera.position.set(...DEFAULT_CAMERA_STATE.position);
    if (controlsRef.current) {
      controlsRef.current.target.set(...DEFAULT_CAMERA_STATE.target);
      controlsRef.current.update();
    }
    if (planetGroupRef.current) {
      planetGroupRef.current.rotation.set(0, 0, 0);
    }
    clearCameraState();
  }, [camera, resetTrigger]);

  // 60 FPS capped rotation + Page Visibility API guard
  useFrame(({ clock }) => {
    if (!isTabVisible) return;
    const nowMs = clock.elapsedTime * 1000;
    if (nowMs - lastFrameRef.current < FRAME_INTERVAL_MS) return;
    lastFrameRef.current = nowMs;

    if (autoRotate && !draggingRef.current && planetGroupRef.current) {
      planetGroupRef.current.rotation.y += THREE.MathUtils.degToRad(AUTO_ROTATE_DEG_PER_FRAME);
    }
    if (cloudsRef.current) {
      cloudsRef.current.rotation.y += THREE.MathUtils.degToRad(0.08);
    }
  });

  const handleSurfaceClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (!planetGroupRef.current) return;
      const localPt = planetGroupRef.current.worldToLocal(e.point.clone());
      const { lat, lon } = vector3ToLatLon(localPt);

      // Find nearest region by angular distance
      let nearest = regions[0];
      let bestDist = Infinity;
      for (const r of regions) {
        const dLat = r.lat - lat;
        const dLon = r.lon - lon;
        const d = dLat * dLat + dLon * dLon;
        if (d < bestDist) {
          bestDist = d;
          nearest = r;
        }
      }
      if (nearest) onSelectRegion(nearest);
    },
    [regions, onSelectRegion]
  );

  const selectedPos = useMemo(() => {
    if (!selectedRegion) return null;
    const p = latLonToVector3(selectedRegion.lat, selectedRegion.lon, PLANET_RADIUS + 0.14);
    return [p.x, p.y, p.z] as [number, number, number];
  }, [selectedRegion]);

  return (
    <>
      <ambientLight intensity={0.45} color="#b8d4f0" />
      <directionalLight position={[5, 3, 5]} intensity={2.4} color="#fff4dc" />

      <group ref={planetGroupRef}>
        {/* Planet core sphere: high segmentation 64x64 */}
        <mesh onClick={handleSurfaceClick}>
          <sphereGeometry args={[PLANET_RADIUS, 64, 64]} />
          <meshPhongMaterial
            map={bsreDiffuse ?? maps.diffuse}
            normalMap={maps.normal}
            specularMap={maps.specular}
            specular={new THREE.Color('#66b8d8')}
            shininess={22}
          />
        </mesh>

        {/* Cloud layer */}
        <mesh ref={cloudsRef}>
          <sphereGeometry args={[CLOUDS_RADIUS, 64, 64]} />
          <meshPhongMaterial map={maps.clouds} transparent opacity={0.72} depthWrite={false} />
        </mesh>

        {/* Atmosphere glow shader */}
        <mesh>
          <sphereGeometry args={[ATMOSPHERE_RADIUS, 64, 64]} />
          <shaderMaterial
            vertexShader={ATMOSPHERE_VERTEX}
            fragmentShader={ATMOSPHERE_FRAGMENT}
            transparent
            side={THREE.BackSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        {/* Region heatmap markers */}
        <RegionMarkers regions={regions} onSelect={(r) => onSelectRegion(r)} />

        {/* Selected region floating tooltip */}
        {selectedRegion && selectedPos && (
          <Html position={selectedPos} center distanceFactor={6}>
            <div className="min-w-[190px] rounded-xl border border-cyan-400/40 bg-slate-950/90 p-3 text-xs text-slate-100 shadow-xl backdrop-blur-md">
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="font-semibold text-cyan-300">{selectedRegion.name}</span>
                <button
                  type="button"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    onSelectRegion(null);
                  }}
                  className="text-slate-400 hover:text-white"
                  aria-label="Cerrar tooltip"
                >
                  ×
                </button>
              </div>
              <p className="text-slate-200">{selectedRegion.activeUsersPct}% de usuarios activos</p>
              <div className="mt-2 grid grid-cols-3 gap-1 border-t border-white/10 pt-2 text-[10px] text-slate-300">
                <div>
                  <span className="block text-slate-400">Tiempo</span>
                  <strong>{selectedRegion.screenTimeMin}m</strong>
                </div>
                <div>
                  <span className="block text-slate-400">XP</span>
                  <strong>{selectedRegion.xpTotal.toLocaleString()}</strong>
                </div>
                <div>
                  <span className="block text-slate-400">CO₂</span>
                  <strong>{selectedRegion.carbonSavedKg}kg</strong>
                </div>
              </div>
            </div>
          </Html>
        )}
      </group>

      {/* Floating global metric badge */}
      <Html position={[-1.35, 1.05, 0]} center>
        <div className="pointer-events-none rounded-lg border border-white/15 bg-slate-950/75 px-2.5 py-1.5 text-[10px] text-slate-200 backdrop-blur-sm">
          <span className="text-cyan-300">Screen time:</span> {metrics.screenTimeMin}m ·{' '}
          <span className="text-emerald-300">XP:</span> {metrics.xpTotal.toLocaleString()} ·{' '}
          <span className="text-teal-300">Carbon:</span> {metrics.carbonFootprintKg}kg
        </div>
      </Html>

      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        minDistance={1.5}
        maxDistance={5}
        onStart={() => {
          draggingRef.current = true;
        }}
        onEnd={() => {
          draggingRef.current = false;
          if (!controlsRef.current) return;
          saveCameraState({
            position: [camera.position.x, camera.position.y, camera.position.z],
            target: [
              controlsRef.current.target.x,
              controlsRef.current.target.y,
              controlsRef.current.target.z,
            ],
          });
        }}
      />
    </>
  );
}

export interface Orbit3DProps {
  className?: string;
}

export default function Orbit3D({ className }: Orbit3DProps) {
  const [regions, setRegions] = useState<PlanetRegion[]>(PLANET_REGIONS);
  const [metrics, setMetrics] = useState<PlanetMetricsSummary>({
    screenTimeMin: 136,
    xpTotal: 42960,
    carbonFootprintKg: 129.7,
  });
  const [selectedRegion, setSelectedRegion] = useState<PlanetRegion | null>(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const [isTabVisible, setIsTabVisible] = useState(true);
  const [resetTrigger, setResetTrigger] = useState(0);
  const [initialCamera] = useState<CameraState>(() =>
    typeof window !== 'undefined' ? loadCameraState() : DEFAULT_CAMERA_STATE
  );

  // Page Visibility API: pause rendering when tab is hidden
  useEffect(() => {
    const onVisibility = () => setIsTabVisible(!document.hidden);
    onVisibility();
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Poll /api/v1/metrics/summary every 5s
  useEffect(() => {
    let active = true;
    const fetchMetrics = async () => {
      try {
        const res = await fetch('/api/v1/metrics/summary');
        if (!res.ok) return;
        const data = (await res.json()) as Partial<PlanetMetricsSummary>;
        if (!active) return;
        setMetrics((prev) => ({
          screenTimeMin:
            typeof data.screenTimeMin === 'number' ? data.screenTimeMin : prev.screenTimeMin,
          xpTotal: typeof data.xpTotal === 'number' ? data.xpTotal : prev.xpTotal,
          carbonFootprintKg:
            typeof data.carbonFootprintKg === 'number'
              ? data.carbonFootprintKg
              : prev.carbonFootprintKg,
          updatedAt: new Date().toISOString(),
        }));
        if (Array.isArray(data.regions) && data.regions.length > 0) {
          setRegions((prev) =>
            prev.map((r) => {
              const incoming = data.regions?.find((item) => item.id === r.id);
              return incoming ? { ...r, ...incoming } : r;
            })
          );
        }
      } catch {
        // Keep current metrics when API is offline.
      }
    };

    void fetchMetrics();
    const timer = window.setInterval(() => void fetchMetrics(), 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  return (
    <div
      className={
        'relative h-[480px] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#050a14] ' +
        (className ?? '')
      }
    >
      <Canvas
        camera={{ fov: 42, near: 0.1, far: 100, position: initialCamera.position }}
        frameloop={isTabVisible ? 'always' : 'demand'}
        dpr={[1, 2]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <PlanetScene
          regions={regions}
          metrics={metrics}
          selectedRegion={selectedRegion}
          onSelectRegion={setSelectedRegion}
          autoRotate={autoRotate}
          isTabVisible={isTabVisible}
          resetTrigger={resetTrigger}
          initialCamera={initialCamera}
        />
      </Canvas>

      {/* HUD controls */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
        <div className="pointer-events-auto rounded-full border border-white/15 bg-slate-950/75 px-3 py-1 text-xs font-medium text-cyan-200 backdrop-blur-sm">
          Órbita 3D · Live
        </div>
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            className="rounded-full border border-white/15 bg-slate-950/75 px-3 py-1 text-xs text-slate-200 backdrop-blur-sm hover:border-cyan-400/50 hover:text-white"
          >
            {autoRotate ? 'Pausar rotación' : 'Reanudar rotación'}
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedRegion(null);
              setResetTrigger((n) => n + 1);
            }}
            className="rounded-full border border-white/15 bg-slate-950/75 px-3 py-1 text-xs text-slate-200 backdrop-blur-sm hover:border-cyan-400/50 hover:text-white"
          >
            Reset view
          </button>
        </div>
      </div>

      {/* Heatmap legend */}
      <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-full border border-white/10 bg-slate-950/70 px-3 py-1 text-[10px] text-slate-300 backdrop-blur-sm">
        <span className="h-2 w-2 rounded-full bg-red-500" /> Bajo
        <span className="h-2 w-2 rounded-full bg-amber-400" /> Medio
        <span className="h-2 w-2 rounded-full bg-emerald-500" /> Óptimo
        <span className="ml-2 text-slate-400">· Scroll: zoom (1.5×–5×) · Click: región</span>
      </div>
    </div>
  );
}
