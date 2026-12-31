/**
 * Model3DViewer Component
 *
 * React Three Fiber viewer para renderizar modelos 3D generados por byebut-sculpt.
 * Soporta carga de GLB, GLTF, y STL (mediante conversión a GLB).
 *
 * Features:
 * - Orbital controls (mouse rotate/zoom/pan)
 * - Auto-frame to fit
 * - Lighting setup (key + fill + ambient)
 * - Material inspection
 * - Performance monitoring (FPS)
 * - Loading/error states
 */

import React, { Suspense, useRef, useEffect, useState } from 'react';
import { Canvas, useThree, useFrame } from '@react-three/fiber';
import { OrbitControls, Environment, useGLTF, Center, Html } from '@react-three/drei';
import { Vector3, Group } from 'three';

interface Model3DViewerProps {
  /** URL to GLB/GLTF/STL file (GLB preferred) */
  url: string;
  /** Width in pixels */
  width?: number;
  /** Height in pixels */
  height?: number;
  /** Auto-rotate speed (default 0, range 0-1) */
  autoRotate?: number;
  /** Zoom level multiplier (default 1) */
  zoom?: number;
  /** Enable debug info (FPS, model stats) */
  debug?: boolean;
  /** Callback when model loads */
  onLoad?: (gltf: any) => void;
  /** Callback on error */
  onError?: (error: Error) => void;
}

/**
 * GLTFModelLoader — loads and frames the model, with auto-rotate option
 */
function GLTFModelLoader({
  url,
  autoRotate = 0,
  onLoad,
  onError,
  debug = false,
}: {
  url: string;
  autoRotate?: number;
  onLoad?: (gltf: any) => void;
  onError?: (error: Error) => void;
  debug?: boolean;
}) {
  const groupRef = useRef<Group>(null);
  const { camera } = useThree();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const gltf = useGLTF(url, true);

  useEffect(() => {
    if (gltf && groupRef.current) {
      setLoading(false);

      // Calculate bounding box to frame camera
      const box = new (require('three').Box3)().setFromObject(groupRef.current);
      const size = box.getSize(new Vector3());
      const maxDim = Math.max(size.x, size.y, size.z);
      const fov = (('fov' in camera ? camera.fov : 45) as number) * (Math.PI / 180);
      let cameraZ = Math.abs(maxDim / 2 / Math.tan(fov / 2));
      cameraZ *= 1.5; // Add padding

      camera.position.set(0, 0, cameraZ);
      camera.lookAt(box.getCenter(new Vector3()));

      onLoad?.(gltf);
    }
  }, [gltf, camera, onLoad]);

  useFrame(() => {
    if (groupRef.current && autoRotate > 0) {
      groupRef.current.rotation.y += autoRotate * 0.002;
    }
  });

  return (
    <Center>
      <group ref={groupRef}>
        <primitive object={gltf.scene} />
      </group>
    </Center>
  );
}

/**
 * FPS Monitor — shows real-time frame rate
 */
function FPSMonitor() {
  const { gl } = useThree();
  const [fps, setFps] = useState(0);
  const frameCount = useRef(0);
  const lastTime = useRef(performance.now());

  useFrame(() => {
    frameCount.current++;
    const now = performance.now();

    if (now >= lastTime.current + 1000) {
      setFps(frameCount.current);
      frameCount.current = 0;
      lastTime.current = now;
    }
  });

  return (
    <Html position={[-5, 5, 0]} style={{ fontSize: '12px', color: 'white', userSelect: 'none' }}>
      <div style={{ background: 'rgba(0,0,0,0.5)', padding: '8px 12px', borderRadius: '4px' }}>
        FPS: {fps}
      </div>
    </Html>
  );
}

/**
 * Error Fallback Component
 */
function ErrorFallback({ error }: { error: Error }) {
  return (
    <Html center>
      <div
        style={{
          background: 'rgba(255, 0, 0, 0.9)',
          color: 'white',
          padding: '16px',
          borderRadius: '8px',
          maxWidth: '300px',
          textAlign: 'center',
        }}
      >
        <p style={{ margin: '0 0 8px 0', fontWeight: 'bold' }}>Error loading model</p>
        <p style={{ margin: '0', fontSize: '12px' }}>{error.message}</p>
      </div>
    </Html>
  );
}

/**
 * Loading Fallback Component
 */
function LoadingFallback() {
  return (
    <Html center>
      <div
        style={{
          background: 'rgba(100, 100, 100, 0.9)',
          color: 'white',
          padding: '16px',
          borderRadius: '8px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '12px',
        }}
      >
        <div
          style={{
            width: '24px',
            height: '24px',
            border: '3px solid rgba(255,255,255,0.3)',
            borderTop: '3px solid white',
            borderRadius: '50%',
            animation: 'spin 1s linear infinite',
          }}
        />
        <p style={{ margin: '0', fontSize: '14px' }}>Loading model...</p>
      </div>
      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </Html>
  );
}

/**
 * Main Model3DViewer Component
 */
export function Model3DViewer({
  url,
  width = 800,
  height = 600,
  autoRotate = 0,
  zoom = 1,
  debug = false,
  onLoad,
  onError,
}: Model3DViewerProps) {
  const [error, setError] = useState<Error | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const handleError = (err: Error) => {
    setError(err);
    setIsLoading(false);
    onError?.(err);
  };

  const handleLoad = (gltf: any) => {
    setIsLoading(false);
    onLoad?.(gltf);
  };

  return (
    <div
      style={{
        width: `${width}px`,
        height: `${height}px`,
        border: '1px solid #ccc',
        borderRadius: '8px',
        overflow: 'hidden',
        background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      }}
    >
      <Canvas
        camera={{ fov: 50, near: 0.1, far: 10000, zoom }}
        style={{ width: '100%', height: '100%' }}
      >
        {/* Lighting setup */}
        <ambientLight intensity={0.5} />
        <directionalLight position={[10, 10, 10]} intensity={1} />
        <directionalLight position={[-10, -10, -10]} intensity={0.5} />

        {/* Environment for reflections */}
        <Environment preset="studio" />

        {/* Controls */}
        <OrbitControls
          enableDamping
          dampingFactor={0.05}
          autoRotate={autoRotate > 0}
          autoRotateSpeed={autoRotate}
        />

        {/* Model */}
        <Suspense fallback={<LoadingFallback />}>
          {error ? (
            <ErrorFallback error={error} />
          ) : (
            <GLTFModelLoader
              url={url}
              autoRotate={autoRotate}
              onLoad={handleLoad}
              onError={handleError}
              debug={debug}
            />
          )}
        </Suspense>

        {/* Debug Info */}
        {debug && <FPSMonitor />}
      </Canvas>
    </div>
  );
}

/**
 * AssetPreviewCard — Card component for displaying 3D asset with metadata
 */
export function AssetPreviewCard({
  title,
  description,
  modelUrl,
  thumbnailUrl,
  metadata,
}: {
  title: string;
  description?: string;
  modelUrl: string;
  thumbnailUrl?: string;
  metadata?: Record<string, string | number>;
}) {
  const [showViewer, setShowViewer] = useState(false);

  return (
    <div
      style={{
        border: '1px solid #e0e0e0',
        borderRadius: '12px',
        padding: '16px',
        maxWidth: '400px',
      }}
    >
      <h3 style={{ margin: '0 0 8px 0' }}>{title}</h3>
      {description && (
        <p style={{ margin: '0 0 12px 0', color: '#666', fontSize: '14px' }}>{description}</p>
      )}

      {thumbnailUrl && !showViewer && (
        <img
          src={thumbnailUrl}
          alt={title}
          style={{
            width: '100%',
            height: '240px',
            objectFit: 'cover',
            borderRadius: '8px',
            cursor: 'pointer',
            marginBottom: '12px',
          }}
          onClick={() => setShowViewer(true)}
        />
      )}

      {showViewer && <Model3DViewer url={modelUrl} width={400} height={300} debug={false} />}

      {metadata && (
        <div
          style={{
            marginTop: '12px',
            padding: '8px',
            background: '#f5f5f5',
            borderRadius: '6px',
            fontSize: '12px',
          }}
        >
          {Object.entries(metadata).map(([key, value]) => (
            <div
              key={key}
              style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}
            >
              <span style={{ color: '#666' }}>{key}:</span>
              <span style={{ fontWeight: 'bold' }}>{value}</span>
            </div>
          ))}
        </div>
      )}

      {!showViewer && (
        <button
          onClick={() => setShowViewer(true)}
          style={{
            width: '100%',
            padding: '10px',
            marginTop: '12px',
            background: '#667eea',
            color: 'white',
            border: 'none',
            borderRadius: '6px',
            cursor: 'pointer',
            fontWeight: 'bold',
          }}
        >
          View 3D
        </button>
      )}
    </div>
  );
}
