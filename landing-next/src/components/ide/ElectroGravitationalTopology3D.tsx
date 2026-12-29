'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Activity, Shield, Cpu, RefreshCw, Layers, Zap } from 'lucide-react';

interface MeshNode {
  id: string;
  name: string;
  engine: string;
  role: string;
  x: number;
  y: number;
  z: number;
  status: 'healthy' | 'active' | 'warning';
  connections: string[];
  metrics: {
    latencyMs: number;
    tasksProcessed: number;
    gravitationalWeight: number; // Peso gravitacional según criticidad del motor
  };
}

const INITIAL_NODES: MeshNode[] = [
  {
    id: 'diana',
    name: 'DebtTrackerAgent',
    engine: 'DIANA',
    role: 'AST Debt Intelligence & Remediation',
    x: -120,
    y: -70,
    z: 20,
    status: 'healthy',
    connections: ['spark', 'guardian', 'nexus'],
    metrics: { latencyMs: 25, tasksProcessed: 142, gravitationalWeight: 88 },
  },
  {
    id: 'spark',
    name: 'AutoRepairAgent',
    engine: 'SPARK',
    role: 'Performance, OOM & Auto-Recovery',
    x: 130,
    y: -80,
    z: -30,
    status: 'active',
    connections: ['omnitest', 'diana', 'nexus'],
    metrics: { latencyMs: 12, tasksProcessed: 310, gravitationalWeight: 94 },
  },
  {
    id: 'omnitest',
    name: 'TestExecutionAgent',
    engine: 'OMNI-TEST',
    role: 'Test Impact & Flaky Detection',
    x: 140,
    y: 80,
    z: 40,
    status: 'healthy',
    connections: ['spark', 'chronos', 'nexus'],
    metrics: { latencyMs: 38, tasksProcessed: 95, gravitationalWeight: 76 },
  },
  {
    id: 'chronos',
    name: 'DependencyFixAgent',
    engine: 'CHRONOS',
    role: 'Dependency Resolver & DAG BICC',
    x: -110,
    y: 90,
    z: -20,
    status: 'healthy',
    connections: ['guardian', 'omnitest', 'nexus'],
    metrics: { latencyMs: 19, tasksProcessed: 180, gravitationalWeight: 82 },
  },
  {
    id: 'guardian',
    name: 'SecurityAgent',
    engine: 'GUARDIAN',
    role: 'Zero-Knowledge & SAST Sentinel',
    x: 0,
    y: -140,
    z: 50,
    status: 'active',
    connections: ['diana', 'chronos', 'nexus'],
    metrics: { latencyMs: 8, tasksProcessed: 520, gravitationalWeight: 99 },
  },
  {
    id: 'nexus',
    name: 'MultiAgentOrchestrator',
    engine: 'NEXUS',
    role: 'P2P Mesh Gravitational Core',
    x: 0,
    y: 0,
    z: 0,
    status: 'active',
    connections: ['diana', 'spark', 'omnitest', 'chronos', 'guardian'],
    metrics: { latencyMs: 4, tasksProcessed: 1247, gravitationalWeight: 100 },
  },
];

export default function ElectroGravitationalTopology3D() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [selectedNode, setSelectedNode] = useState<MeshNode | null>(INITIAL_NODES[5]);
  const [rotation, setRotation] = useState({ x: 0.25, y: 0.35 });
  const [isAutoRotating, setIsAutoRotating] = useState(true);
  const isDragging = useRef(false);
  const lastMousePos = useRef({ x: 0, y: 0 });

  useEffect(() => {
    let animId: number;
    let autoAngle = 0;

    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const width = canvas.width;
      const height = canvas.height;
      const cx = width / 2;
      const cy = height / 2;

      ctx.clearRect(0, 0, width, height);

      // Fondo cuántico con grid de campo gravitacional
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
      ctx.lineWidth = 1;
      for (let r = 50; r <= 220; r += 40) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (isAutoRotating) {
        autoAngle += 0.006;
      }

      const rotY = rotation.y + (isAutoRotating ? autoAngle : 0);
      const rotX = rotation.x;

      // Transformación 3D (rotación y proyección en perspectiva)
      const projected = INITIAL_NODES.map((node) => {
        // Rotación alrededor de Y
        const x1 = node.x * Math.cos(rotY) - node.z * Math.sin(rotY);
        const z1 = node.z * Math.cos(rotY) + node.x * Math.sin(rotY);

        // Rotación alrededor de X
        const y2 = node.y * Math.cos(rotX) - z1 * Math.sin(rotX);
        const z2 = z1 * Math.cos(rotX) + node.y * Math.sin(rotX);

        // Proyección con perspectiva
        const fov = 380;
        const scale = fov / (fov + z2 + 180);
        const px = cx + x1 * scale;
        const py = cy + y2 * scale;

        return { ...node, px, py, scale, zDepth: z2 };
      });

      // Dibujar enlaces gravitacionales con gradientes dinámicos
      projected.forEach((source) => {
        source.connections.forEach((targetId) => {
          const target = projected.find((n) => n.id === targetId);
          if (!target) return;

          const isSelectedLink =
            selectedNode && (source.id === selectedNode.id || target.id === selectedNode.id);

          ctx.beginPath();
          ctx.moveTo(source.px, source.py);
          ctx.lineTo(target.px, target.py);

          if (isSelectedLink) {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
            ctx.lineWidth = 2.2;
          } else {
            ctx.strokeStyle = 'rgba(99, 102, 241, 0.2)';
            ctx.lineWidth = 1;
          }
          ctx.stroke();

          // Partícula cuántica de flujo gravitacional
          const pulse = (Date.now() / 1000 + source.metrics.gravitationalWeight * 0.05) % 1;
          const fx = source.px + (target.px - source.px) * pulse;
          const fy = source.py + (target.py - source.py) * pulse;
          ctx.beginPath();
          ctx.arc(fx, fy, 2, 0, Math.PI * 2);
          ctx.fillStyle = isSelectedLink ? '#38bdf8' : '#a855f7';
          ctx.fill();
        });
      });

      // Ordenar nodos por profundidad z para renderizado correcto
      const sorted = [...projected].sort((a, b) => a.zDepth - b.zDepth);

      // Dibujar nodos
      sorted.forEach((node) => {
        const isSelected = selectedNode?.id === node.id;
        const radius = (node.id === 'nexus' ? 14 : 10) * node.scale;

        // Aura de potencial gravitacional
        const gradient = ctx.createRadialGradient(
          node.px,
          node.py,
          radius * 0.4,
          node.px,
          node.py,
          radius * 2.5
        );

        if (isSelected) {
          gradient.addColorStop(0, 'rgba(56, 189, 248, 0.9)');
          gradient.addColorStop(0.5, 'rgba(56, 189, 248, 0.35)');
          gradient.addColorStop(1, 'rgba(56, 189, 248, 0)');
        } else if (node.id === 'nexus') {
          gradient.addColorStop(0, 'rgba(168, 85, 247, 0.8)');
          gradient.addColorStop(0.5, 'rgba(168, 85, 247, 0.25)');
          gradient.addColorStop(1, 'rgba(168, 85, 247, 0)');
        } else {
          gradient.addColorStop(0, 'rgba(34, 197, 94, 0.7)');
          gradient.addColorStop(0.5, 'rgba(34, 197, 94, 0.2)');
          gradient.addColorStop(1, 'rgba(34, 197, 94, 0)');
        }

        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(node.px, node.py, radius * 2.5, 0, Math.PI * 2);
        ctx.fill();

        // Núcleo del nodo
        ctx.beginPath();
        ctx.arc(node.px, node.py, radius, 0, Math.PI * 2);
        ctx.fillStyle = isSelected ? '#38bdf8' : node.id === 'nexus' ? '#c084fc' : '#4ade80';
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Etiqueta del motor
        ctx.font = `${Math.round(11 * node.scale)}px sans-serif`;
        ctx.fillStyle = isSelected ? '#ffffff' : 'rgba(255, 255, 255, 0.75)';
        ctx.textAlign = 'center';
        ctx.fillText(node.engine, node.px, node.py + radius + 14 * node.scale);
      });

      animId = requestAnimationFrame(render);
    };

    render();

    return () => cancelAnimationFrame(animId);
  }, [rotation, isAutoRotating, selectedNode]);

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    isDragging.current = true;
    setIsAutoRotating(false);
    lastMousePos.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDragging.current) return;
    const dx = e.clientX - lastMousePos.current.x;
    const dy = e.clientY - lastMousePos.current.y;
    lastMousePos.current = { x: e.clientX, y: e.clientY };

    setRotation((prev) => ({
      x: Math.max(-1.2, Math.min(1.2, prev.x + dy * 0.008)),
      y: prev.y + dx * 0.008,
    }));
  };

  const handleMouseUp = () => {
    isDragging.current = false;
  };

  return (
    <div className="bg-[#0b0f19] border border-slate-800 rounded-xl overflow-hidden shadow-2xl p-6 text-white">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4 border-b border-slate-800/80 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-indigo-400" />
            <h2 className="text-xl font-bold tracking-tight text-white">
              Topología Electro-Gravitacional 3D (Spatial Subagent Mesh)
            </h2>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Visualización tridimensional y mapeo de atracción gravitacional de los 6 Motores de
            Innovación en tiempo real.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsAutoRotating(!isAutoRotating)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border flex items-center gap-1.5 transition ${
              isAutoRotating
                ? 'bg-indigo-950/60 border-indigo-500/50 text-indigo-300'
                : 'bg-slate-900 border-slate-700 text-slate-300'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isAutoRotating ? 'animate-spin' : ''}`} />
            <span>{isAutoRotating ? 'Auto-Orbita Activa' : 'Orbita Manual'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Canvas de Topología 3D */}
        <div className="lg:col-span-2 relative bg-slate-950/70 border border-slate-800 rounded-lg overflow-hidden flex items-center justify-center min-h-[380px] cursor-grab active:cursor-grabbing">
          <canvas
            ref={canvasRef}
            width={600}
            height={420}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            className="w-full h-full block"
          />
          <div className="absolute bottom-3 left-3 text-[11px] text-slate-500 pointer-events-none bg-slate-900/80 px-2.5 py-1 rounded border border-slate-800">
            🖱️ Arrastrá con el mouse para rotar en 3D
          </div>
        </div>

        {/* Panel Lateral de Inspección Cuántica / Gravitacional */}
        <div className="flex flex-col justify-between bg-slate-900/40 border border-slate-800/80 rounded-lg p-5">
          <div>
            <span className="text-[10px] uppercase font-bold tracking-widest text-indigo-400 px-2 py-0.5 rounded bg-indigo-950/60 border border-indigo-800/40">
              Nodo Gravitacional Seleccionado
            </span>

            {selectedNode && (
              <div className="mt-4 space-y-4">
                <div>
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <Zap className="w-4 h-4 text-sky-400" />
                    {selectedNode.engine} — {selectedNode.name}
                  </h3>
                  <p className="text-xs text-slate-300 mt-1">{selectedNode.role}</p>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-slate-800 text-xs">
                  <div className="flex justify-between items-center text-slate-300">
                    <span>Masa de Atracción (Prioridad):</span>
                    <span className="font-mono font-bold text-sky-400">
                      {selectedNode.metrics.gravitationalWeight} / 100
                    </span>
                  </div>
                  <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-gradient-to-r from-sky-500 to-indigo-500 h-full rounded-full"
                      style={{ width: `${selectedNode.metrics.gravitationalWeight}%` }}
                    />
                  </div>

                  <div className="flex justify-between items-center text-slate-300 pt-1">
                    <span>Latencia Mesh P2P:</span>
                    <span className="font-mono text-emerald-400 font-semibold">
                      {selectedNode.metrics.latencyMs} ms
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-slate-300">
                    <span>Tareas Procesadas:</span>
                    <span className="font-mono text-purple-300 font-semibold">
                      {selectedNode.metrics.tasksProcessed.toLocaleString('en-US')}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-slate-300">
                    <span>Enlaces de Malla:</span>
                    <span className="font-mono text-slate-400">
                      {selectedNode.connections.join(' ↔ ')}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-slate-800 space-y-2">
            <span className="text-[11px] font-semibold text-slate-400">Seleccionar Enfoque:</span>
            <div className="grid grid-cols-3 gap-1.5">
              {INITIAL_NODES.map((node) => (
                <button
                  key={node.id}
                  onClick={() => setSelectedNode(node)}
                  className={`px-2 py-1.5 text-[11px] font-mono rounded border transition text-center ${
                    selectedNode?.id === node.id
                      ? 'bg-sky-950/70 border-sky-500/80 text-sky-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {node.engine}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
