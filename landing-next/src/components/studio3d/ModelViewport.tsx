'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Canvas, useLoader, useThree } from '@react-three/fiber';
import { OrbitControls, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { TransformGizmo } from './TransformGizmo';
import { useEditor } from './EditorContext';

// NOTA tipos: el repo tiene dos @types/three (local 0.180 vs root 0.187) y los
// elementos JSX de R3F no resuelven en tsc — mismo estado que
// components/model3d/Model3DViewer.tsx. En runtime Turbopack compila bien.
// Para no sumar errores nuevos al type-check, los tags intrínsecos se
// acceden vía alias `any` (en runtime son los strings de three reales).

const AnyTag = (name: string): any => name;
const Primitive = AnyTag('primitive');
const AmbientLight = AnyTag('ambientLight');
const DirectionalLight = AnyTag('directionalLight');
const OrbitControlsAny: any = OrbitControls;
const Group = AnyTag('group');

const SUPPORTED = new Set(['glb', 'gltf', 'stl', 'obj']);

function fileExt(url: string): string {
  return url.split('?')[0].split('.').pop()?.toLowerCase() || '';
}

/**
 * Encuadra la cámara sobre el bounding box del modelo apenas carga.
 * Funciona para cualquier up-axis (sculpt exporta Z-up, glTF espera Y-up).
 */
function FramedObject({
  object,
  onReady,
}: {
  object: THREE.Object3D;
  onReady?: () => void;
}) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as { target: any; update: () => void } | null;
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) return;
    done.current = true;

    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 1e-3);
    const dist = maxDim * 1.6 + maxDim * 0.05;

    camera.position.set(
      center.x + dist * 0.65,
      center.y + dist * 0.55,
      center.z + dist * 0.85
    );
    camera.near = Math.max(dist / 1000, 1e-4);
    camera.far = dist * 100;
    camera.updateProjectionMatrix();
    camera.lookAt(center as any);

    if (controls) {
      controls.target.copy(center);
      controls.update();
    }
    onReady?.();
  }, [object, camera, controls, onReady]);

  return <Primitive object={object} />;
}

function normalizeMaterials(object: THREE.Object3D) {
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh && (!mesh.material || (Array.isArray(mesh.material) && mesh.material.length === 0))) {
      mesh.material = new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        metalness: 0.35,
        roughness: 0.5,
      });
    }
  });
}

function GLBModel({ url, onReady }: { url: string; onReady?: () => void }) {
  const gltf = useGLTF(url);
  return (
    <FramedObject object={gltf.scene as unknown as THREE.Object3D} onReady={onReady} />
  );
}

function STLModel({ url, onReady }: { url: string; onReady?: () => void }) {
  const geometry = useLoader(STLLoader as any, url);
  const mesh = React.useMemo(
    () =>
      new THREE.Mesh(
        geometry,
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.35, roughness: 0.5 })
      ),
    [geometry]
  );
  return <FramedObject object={mesh} onReady={onReady} />;
}

function OBJModel({ url, onReady }: { url: string; onReady?: () => void }) {
  const group = useLoader(OBJLoader as any, url);
  useEffect(() => {
    normalizeMaterials(group);
  }, [group]);
  return <FramedObject object={group} onReady={onReady} />;
}

function ModelFor({ url, onReady }: { url: string; onReady?: () => void }) {
  const ext = fileExt(url);
  if (ext === 'glb' || ext === 'gltf') return <GLBModel url={url} onReady={onReady} />;
  if (ext === 'stl') return <STLModel url={url} onReady={onReady} />;
  if (ext === 'obj') return <OBJModel url={url} onReady={onReady} />;
  return null;
}

/** ID del SceneObject que representa al modelo cargado en el viewport */
export const MODEL_OBJECT_ID = 'main-model';

/**
 * Envuelve el modelo en un grupo que aplica el transform del SceneObject
 * registrado en EditorContext. Así el gizmo (y el Inspector) mueven el
 * modelo real, no un proxy invisible.
 */
function ModelTransformGroup({ url, onReady }: { url: string; onReady?: () => void }) {
  const editor = useEditor();
  const t = editor.state.sceneObjects.get(MODEL_OBJECT_ID)?.transform;

  return (
    <Group
      position={t?.position ?? [0, 0, 0]}
      rotation={t?.rotation ?? [0, 0, 0]}
      scale={t?.scale ?? [1, 1, 1]}
    >
      <ModelFor url={url} onReady={onReady} />
    </Group>
  );
}

/**
 * Contenedor que renderiza el modelo + el gizmo dentro del Canvas
 */
function SceneContent({
  url,
  onReady,
  snapEnabled,
  gridSize,
}: {
  url: string;
  onReady?: () => void;
  snapEnabled: boolean;
  gridSize: number;
}) {
  return (
    <>
      {/* Modelo 3D (transform aplicado desde EditorContext) */}
      <ModelTransformGroup url={url} onReady={onReady} />
      
      {/* Transform Gizmo (si hay objeto seleccionado) */}
      <TransformGizmo
        initialMode="translate"
        snapEnabled={snapEnabled}
        gridSize={gridSize}
      />
    </>
  );
}

class ViewerBoundary extends React.Component<
  { children: React.ReactNode; onError: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function StudioModelViewport({
  url,
  fallbackUrl,
  className,
}: {
  url: string;
  fallbackUrl?: string | null;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const editor = useEditor();
  const supported = SUPPORTED.has(fileExt(url));

  // Registrar el modelo cargado como SceneObject para que la jerarquía,
  // el Inspector y el gizmo puedan seleccionarlo y transformarlo.
  // Se auto-selecciona para que el gizmo sea usable apenas carga.
  useEffect(() => {
    if (!supported) return;
    if (!editor.state.sceneObjects.has(MODEL_OBJECT_ID)) {
      editor.addObject({
        id: MODEL_OBJECT_ID,
        name: 'Modelo',
        type: 'mesh',
        visible: true,
        locked: false,
        transform: {
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
        },
        children: [],
      });
    }
    if (editor.state.selectedObjectId !== MODEL_OBJECT_ID) {
      editor.selectObject(MODEL_OBJECT_ID);
    }
  }, [url, supported]);

  if (!supported || failed) {
    return fallbackUrl ? (
      <img src={fallbackUrl} alt="Vista previa del modelo 3D" className={className} />
    ) : (
      <div className={`${className ?? ''} flex items-center justify-center text-xs text-slate-500`}>
        Vista 3D no disponible para este formato
      </div>
    );
  }

  return (
    <div className={`relative ${className ?? ''}`}>
      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-400">
          Cargando modelo 3D…
        </div>
      )}
      <Canvas
        camera={{ fov: 45, near: 0.01, far: 100000 }}
        gl={{ antialias: true, alpha: true }}
        style={{ width: '100%', height: '100%' }}
      >
        <AmbientLight intensity={0.55} />
        <DirectionalLight position={[60, 80, 100]} intensity={1.1} />
        <DirectionalLight position={[-40, -30, -60]} intensity={0.35} />
        <Suspense fallback={null}>
          <ViewerBoundary onError={() => setFailed(true)}>
            <SceneContent
              url={url}
              onReady={() => setReady(true)}
              snapEnabled={editor.state.snapEnabled}
              gridSize={editor.state.gridSize}
            />
          </ViewerBoundary>
        </Suspense>
        <OrbitControlsAny makeDefault enableDamping dampingFactor={0.08} />
      </Canvas>
    </div>
  );
}
