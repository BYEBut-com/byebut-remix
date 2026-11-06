import React, { useRef, useState, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Text, Float, Stars, Sparkles, Trail } from '@react-three/drei';
import { motion } from 'framer-motion';
import * as THREE from 'three';

// ========================================
// 3D INTERACTIVE PARTICLE EXPLOSION SYSTEM
// ========================================

function ParticleExplosion({
  position,
  color,
  onExplode,
}: {
  position: [number, number, number];
  color: string;
  onExplode: () => void;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const [exploded, setExploded] = useState(false);
  const particlesRef = useRef<THREE.Points>(null);

  const particles = useMemo(() => {
    const count = 100;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = position[0];
      positions[i * 3 + 1] = position[1];
      positions[i * 3 + 2] = position[2];

      velocities[i * 3] = (Math.random() - 0.5) * 0.5;
      velocities[i * 3 + 1] = (Math.random() - 0.5) * 0.5;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.5;
    }

    return { positions, velocities, count };
  }, [position]);

  useFrame((state, delta) => {
    if (exploded && particlesRef.current) {
      const geometry = particlesRef.current.geometry;
      const positions = geometry.attributes.position.array as Float32Array;

      for (let i = 0; i < particles.count; i++) {
        positions[i * 3] += particles.velocities[i * 3];
        positions[i * 3 + 1] += particles.velocities[i * 3 + 1];
        positions[i * 3 + 2] += particles.velocities[i * 3 + 2];
      }

      geometry.attributes.position.needsUpdate = true;
    }
  });

  const handleClick = () => {
    if (!exploded) {
      setExploded(true);
      onExplode();
    }
  };

  return (
    <group>
      <mesh ref={meshRef} position={position} onClick={handleClick}>
        <sphereGeometry args={[0.5, 32, 32]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.5} />
      </mesh>
      {exploded && (
        <points ref={particlesRef}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              count={particles.count}
              array={particles.positions}
              itemSize={3}
            />
          </bufferGeometry>
          <pointsMaterial size={0.05} color={color} transparent opacity={0.8} />
        </points>
      )}
    </group>
  );
}

// ========================================
// FUTURISTIC GLOWING SPHERE
// ========================================

function GlowingSphere({ position, color }: { position: [number, number, number]; color: string }) {
  const meshRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (meshRef.current) {
      meshRef.current.rotation.y += 0.01;
      meshRef.current.rotation.x += 0.005;
    }
  });

  return (
    <Float speed={2} rotationIntensity={1} floatIntensity={2}>
      <mesh ref={meshRef} position={position}>
        <sphereGeometry args={[1, 64, 64]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.8}
          metalness={0.9}
          roughness={0.1}
        />
      </mesh>
    </Float>
  );
}

// ========================================
// INTERACTIVE CUBE WITH COLOR CHANGE
// ========================================

function InteractiveCube({ position }: { position: [number, number, number] }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const [color, setColor] = useState('#00ff88');

  const colors = ['#00ff88', '#ff00ff', '#00ffff', '#ffff00', '#ff6600'];
  const colorIndex = useRef(0);

  const handleClick = () => {
    colorIndex.current = (colorIndex.current + 1) % colors.length;
    setColor(colors[colorIndex.current]);
  };

  useFrame((state) => {
    if (meshRef.current) {
      meshRef.current.rotation.x += 0.02;
      meshRef.current.rotation.y += 0.02;
    }
  });

  return (
    <mesh ref={meshRef} position={position} onClick={handleClick}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={0.5}
        metalness={0.8}
        roughness={0.2}
      />
    </mesh>
  );
}

// ========================================
// MAIN 3D LANDING COMPONENT
// ========================================

export default function InteractiveLanding() {
  const [explosionCount, setExplosionCount] = useState(0);

  return (
    <div className="w-full h-screen bg-black relative overflow-hidden">
      {/* Overlay UI */}
      <motion.div
        initial={{ opacity: 0, y: -50 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1 }}
        className="absolute top-10 left-10 z-10"
      >
        <h1 className="text-6xl font-bold text-white mb-4">
          <span className="bg-gradient-to-r from-cyan-400 to-purple-500 bg-clip-text text-transparent">
            BYEBUT
          </span>
        </h1>
        <p className="text-xl text-gray-300 mb-2">The Future of Autonomous Development</p>
        <p className="text-sm text-gray-400">
          Click the sphere to explode particles • Click the cube to change colors
        </p>
        <p className="text-sm text-cyan-400 mt-2">Explosions: {explosionCount}</p>
      </motion.div>

      {/* 3D Canvas */}
      <Canvas camera={{ position: [0, 0, 8], fov: 75 }}>
        {/* Lighting */}
        <ambientLight intensity={0.5} />
        <pointLight position={[10, 10, 10]} intensity={1} color="#00ffff" />
        <pointLight position={[-10, -10, -10]} intensity={1} color="#ff00ff" />

        {/* Background Stars */}
        <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />

        {/* Sparkles */}
        <Sparkles count={100} scale={12} size={2} speed={0.4} opacity={0.5} color="#00ffff" />

        {/* Interactive Elements */}
        <GlowingSphere position={[-3, 0, 0]} color="#00ffff" />
        <InteractiveCube position={[3, 0, 0]} />
        <ParticleExplosion
          position={[0, 2, 0]}
          color="#ff00ff"
          onExplode={() => setExplosionCount((c) => c + 1)}
        />

        {/* Floating Text */}
        <Float speed={2} rotationIntensity={0.5} floatIntensity={1}>
          <Text
            position={[0, -2, 0]}
            fontSize={0.5}
            color="#ffffff"
            anchorX="center"
            anchorY="middle"
          >
            CLICK TO INTERACT
          </Text>
        </Float>

        {/* Orbit Controls */}
        <OrbitControls enableZoom={true} enablePan={true} enableRotate={true} />
      </Canvas>

      {/* Gradient Overlay */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent pointer-events-none" />
    </div>
  );
}
