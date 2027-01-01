'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Grid, OrbitControls, TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import {
  DEFAULT_PART_COLOR,
  EditablePart,
  MATERIAL_PRESETS,
  MaterialPreset,
  BoundingBoxMM,
  PrimitiveSpec,
  parseGlbToSpec,
} from '@/lib/3d/modelParser';
import {
  SavedModelVersion,
  buildGlbFromParts,
  downloadGlb,
  generateProceduralTexture,
  loadModelHistory,
  saveModelVersion,
} from '@/lib/3d/modelBuilder';
import {
  Menu,
  MousePointer2,
  Paintbrush,
  Box,
  Sticker,
  Type,
  Sparkles,
  Frame,
  Library,
  Undo2,
  Redo2,
  ClipboardPaste,
  Scissors,
  Copy,
  Trash2,
  RotateCcw,
  RotateCw,
  FlipHorizontal2,
  FlipVertical2,
  ZoomIn,
  ZoomOut,
  Camera,
  SlidersHorizontal,
  MoreHorizontal,
  Crop,
  Wand2,
  Pipette,
  Eraser,
  Pencil,
  Highlighter,
  PenTool,
  SprayCan,
  PaintBucket,
  Grid3x3,
  Printer,
  FolderOpen,
  FilePlus2,
  Save,
  Share2,
  HelpCircle,
  Settings,
  Eye,
  Plus,
  Download,
  RefreshCw,
  ChevronUp,
  ChevronDown,
  Group,
  Ungroup,
  CheckSquare,
  Layers,
} from 'lucide-react';

type GizmoMode = 'translate' | 'rotate' | 'scale';

type ActiveTool =
  'select' | 'brushes' | 'shapes' | 'stickers' | 'text' | 'effects' | 'canvas' | 'library';

type BrushType =
  'marker' | 'pen' | 'oil' | 'watercolor' | 'spray' | 'pencil' | 'pixel' | 'eraser' | 'fill';

type SceneEffect = 'studio' | 'sunset' | 'night' | 'neon' | 'neutral' | 'blueprint';

const COLOR_PRESETS = [
  '#38bdf8',
  '#f97316',
  '#10b981',
  '#a855f7',
  '#eab308',
  '#ef4444',
  '#ec4899',
  '#06b6d4',
  '#e2e8f0',
  '#0f172a',
];

const BRUSH_LIST: {
  id: BrushType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'marker', label: 'Marcador', icon: Highlighter },
  { id: 'pen', label: 'Bolígrafo', icon: PenTool },
  { id: 'oil', label: 'Pincel de óleo', icon: Paintbrush },
  { id: 'watercolor', label: 'Acuarela', icon: Sparkles },
  { id: 'spray', label: 'Aerosol', icon: SprayCan },
  { id: 'pencil', label: 'Lápiz', icon: Pencil },
  { id: 'pixel', label: 'Bolígrafo de píxeles', icon: Grid3x3 },
  { id: 'fill', label: 'Rellenar', icon: PaintBucket },
  { id: 'eraser', label: 'Borrador', icon: Eraser },
];

const EFFECT_CONFIG: Record<
  SceneEffect,
  {
    label: string;
    bg: string;
    ambient: number;
    dir: string;
    dirIntensity: number;
    gridCell: string;
    gridSection: string;
    hudTheme: 'dark' | 'light';
  }
> = {
  studio: {
    label: 'Estudio',
    bg: '#0b101b',
    ambient: 0.7,
    dir: '#ffffff',
    dirIntensity: 1.2,
    gridCell: '#1e293b',
    gridSection: '#334155',
    hudTheme: 'dark',
  },
  sunset: {
    label: 'Atardecer',
    bg: '#1e1318',
    ambient: 0.5,
    dir: '#fdba74',
    dirIntensity: 1.4,
    gridCell: '#3f2d33',
    gridSection: '#5c4350',
    hudTheme: 'dark',
  },
  night: {
    label: 'Noche',
    bg: '#05070e',
    ambient: 0.3,
    dir: '#93c5fd',
    dirIntensity: 0.9,
    gridCell: '#111a2e',
    gridSection: '#1e2b47',
    hudTheme: 'dark',
  },
  neon: {
    label: 'Neón',
    bg: '#0c0618',
    ambient: 0.45,
    dir: '#e879f9',
    dirIntensity: 1.3,
    gridCell: '#241640',
    gridSection: '#3d2566',
    hudTheme: 'dark',
  },
  neutral: {
    label: 'Neutro',
    bg: '#1e293b',
    ambient: 0.9,
    dir: '#f8fafc',
    dirIntensity: 0.8,
    gridCell: '#334155',
    gridSection: '#475569',
    hudTheme: 'dark',
  },
  blueprint: {
    label: 'Plano',
    bg: '#dfe7f2',
    ambient: 1.15,
    dir: '#ffffff',
    dirIntensity: 1.1,
    gridCell: '#9db4d0',
    gridSection: '#5f7ea6',
    hudTheme: 'light',
  },
};

const LIBRARY_PRESETS: { id: string; label: string; parts: EditablePart[] }[] = [
  {
    id: 'base-cilindro',
    label: 'Base + Cilindro',
    parts: defaultParts(),
  },
  {
    id: 'caja-simple',
    label: 'Caja 3D',
    parts: [
      {
        id: 'lib-box-1',
        name: 'Caja',
        primitive: { type: 'box3d', width: 80, depth: 60, height: 35 },
        translate: [0, 17.5, 0],
        rotate_deg: [0, 0, 0],
        scale: [1, 1, 1],
        color: '#38bdf8',
        materialPreset: 'glossy',
        roughness: 0.18,
        metalness: 0.15,
      },
    ],
  },
  {
    id: 'engranaje',
    label: 'Engranaje',
    parts: [
      {
        id: 'lib-gear-1',
        name: 'Engranaje',
        primitive: { type: 'gear', teeth: 16, module_mm: 2.5, height: 12, bore_radius: 6 },
        translate: [0, 6, 0],
        rotate_deg: [0, 0, 0],
        scale: [1, 1, 1],
        color: '#eab308',
        materialPreset: 'metallic',
        roughness: 0.25,
        metalness: 0.9,
      },
    ],
  },
  {
    id: 'toroide',
    label: 'Anillo / Toroide',
    parts: [
      {
        id: 'lib-torus-1',
        name: 'Anillo',
        primitive: { type: 'torus', r_major: 28, r_minor: 8, u_seg: 32, v_seg: 16 },
        translate: [0, 20, 0],
        rotate_deg: [90, 0, 0],
        scale: [1, 1, 1],
        color: '#a855f7',
        materialPreset: 'glossy',
        roughness: 0.12,
        metalness: 0.25,
      },
    ],
  },
  {
    id: 'mesa',
    label: 'Mesa',
    parts: [
      {
        id: 'mesa-top',
        name: 'Tapa',
        primitive: { type: 'box3d', width: 120, depth: 70, height: 8 },
        translate: [0, 56, 0],
        rotate_deg: [0, 0, 0],
        scale: [1, 1, 1],
        color: '#f97316',
        materialPreset: 'matte',
        roughness: 0.85,
        metalness: 0.0,
      },
      {
        id: 'mesa-l1',
        name: 'Pata 1',
        primitive: { type: 'box3d', width: 8, depth: 8, height: 52 },
        translate: [-48, 26, -24],
        rotate_deg: [0, 0, 0],
        scale: [1, 1, 1],
        color: '#e2e8f0',
        materialPreset: 'metallic',
        roughness: 0.3,
        metalness: 0.8,
      },
      {
        id: 'mesa-l2',
        name: 'Pata 2',
        primitive: { type: 'box3d', width: 8, depth: 8, height: 52 },
        translate: [48, 26, -24],
        rotate_deg: [0, 0, 0],
        scale: [1, 1, 1],
        color: '#e2e8f0',
        materialPreset: 'metallic',
        roughness: 0.3,
        metalness: 0.8,
      },
      {
        id: 'mesa-l3',
        name: 'Pata 3',
        primitive: { type: 'box3d', width: 8, depth: 8, height: 52 },
        translate: [-48, 26, 24],
        rotate_deg: [0, 0, 0],
        scale: [1, 1, 1],
        color: '#e2e8f0',
        materialPreset: 'metallic',
        roughness: 0.3,
        metalness: 0.8,
      },
      {
        id: 'mesa-l4',
        name: 'Pata 4',
        primitive: { type: 'box3d', width: 8, depth: 8, height: 52 },
        translate: [48, 26, 24],
        rotate_deg: [0, 0, 0],
        scale: [1, 1, 1],
        color: '#e2e8f0',
        materialPreset: 'metallic',
        roughness: 0.3,
        metalness: 0.8,
      },
    ],
  },
];

// Modelos GLB reales (Khronos glTF-Sample-Models, CC0) servidos desde /public/models3d.
// Se usan como referencia/punto de partida: el usuario puede inspeccionar,
// retexturizar y re-exportar — o combinarlos con primitivas propias.
const MODEL_LIBRARY: { id: string; label: string; url: string }[] = [
  { id: 'damaged-helmet', label: 'Casco dañado', url: '/models3d/DamagedHelmet.glb' },
  { id: 'avocado', label: 'Palta', url: '/models3d/Avocado.glb' },
  { id: 'water-bottle', label: 'Botella', url: '/models3d/WaterBottle.glb' },
  { id: 'fox', label: 'Zorro', url: '/models3d/Fox.glb' },
];

interface LabEditorProps {
  initialModelUrl?: string;
  initialName?: string;
  endpoint?: string;
}

function defaultParts(): EditablePart[] {
  return [
    {
      id: 'part-1',
      name: 'Base',
      primitive: { type: 'box3d', width: 80, depth: 60, height: 14 },
      translate: [0, 7, 0],
      rotate_deg: [0, 0, 0],
      scale: [1, 1, 1],
      color: DEFAULT_PART_COLOR,
      materialPreset: 'glossy',
      roughness: 0.25,
      metalness: 0.2,
    },
    {
      id: 'part-2',
      name: 'Cilindro',
      primitive: { type: 'cylinder', radius: 14, height: 36, segments: 24 },
      translate: [0, 32, 0],
      rotate_deg: [0, 0, 0],
      scale: [1, 1, 1],
      color: '#f97316',
      materialPreset: 'metallic',
      roughness: 0.28,
      metalness: 0.85,
    },
  ];
}

function CameraController({
  zoomAction,
  resetCounter,
  screenshotCounter,
  onScreenshot,
}: {
  zoomAction: { dir: 'in' | 'out'; seq: number } | null;
  resetCounter: number;
  screenshotCounter: number;
  onScreenshot: (dataUrl: string) => void;
}) {
  const { camera, gl, scene } = useThree();

  useEffect(() => {
    if (!zoomAction) return;
    const factor = zoomAction.dir === 'in' ? 0.82 : 1.22;
    camera.position.multiplyScalar(factor);
    camera.updateProjectionMatrix();
  }, [zoomAction, camera]);

  useEffect(() => {
    if (resetCounter === 0) return;
    camera.position.set(140, 110, 160);
    camera.lookAt(0, 15, 0);
    camera.updateProjectionMatrix();
  }, [resetCounter, camera]);

  useEffect(() => {
    if (screenshotCounter === 0) return;
    gl.render(scene, camera);
    const dataUrl = gl.domElement.toDataURL('image/png');
    onScreenshot(dataUrl);
  }, [screenshotCounter, gl, scene, camera, onScreenshot]);

  return null;
}

/**
 * HUD probe: reporta FPS (EMA) al padre ~2 veces por segundo.
 * Estilo overlay de juegos — orienta al usuario mientras transforma.
 */
function FpsProbe({ onFps }: { onFps: (fps: number) => void }) {
  const acc = useRef({ frames: 0, time: 0 });
  useFrame((_, delta) => {
    acc.current.frames += 1;
    acc.current.time += delta;
    if (acc.current.time >= 0.5) {
      onFps(Math.round(acc.current.frames / acc.current.time));
      acc.current.frames = 0;
      acc.current.time = 0;
    }
  });
  return null;
}

function PartMesh({
  part,
  selected,
  onSelect,
  meshRef,
}: {
  part: EditablePart;
  selected: boolean;
  onSelect: (shiftKey: boolean) => void;
  meshRef?: (mesh: THREE.Mesh | null) => void;
}) {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    if (!part.textureUrl) {
      setTexture(null);
      return;
    }
    const loader = new THREE.TextureLoader();
    let active = true;
    loader.load(part.textureUrl, (loaded) => {
      if (!active) {
        loaded.dispose();
        return;
      }
      loaded.colorSpace = THREE.SRGBColorSpace;
      setTexture(loaded);
    });
    return () => {
      active = false;
    };
  }, [part.textureUrl]);

  const rotationRad: [number, number, number] = useMemo(
    () => [
      (part.rotate_deg[0] * Math.PI) / 180,
      (part.rotate_deg[1] * Math.PI) / 180,
      (part.rotate_deg[2] * Math.PI) / 180,
    ],
    [part.rotate_deg]
  );

  const geometry = useMemo(() => {
    const p = part.primitive;
    switch (p.type) {
      case 'box3d':
      case 'hollow_box':
        return <boxGeometry args={[p.width, p.height, p.depth]} />;
      case 'cylinder':
        return <cylinderGeometry args={[p.radius, p.radius, p.height, p.segments || 24]} />;
      case 'cone':
        return <coneGeometry args={[p.r_base, p.height, p.segments || 24]} />;
      case 'sphere':
        return <sphereGeometry args={[p.radius, p.slices || 24, p.stacks || 16]} />;
      case 'torus':
        return <torusGeometry args={[p.r_major, p.r_minor, p.v_seg || 12, p.u_seg || 24]} />;
      case 'gear':
        return (
          <cylinderGeometry
            args={[
              p.teeth * p.module_mm * 0.5,
              p.teeth * p.module_mm * 0.5,
              p.height,
              Math.max(12, p.teeth),
            ]}
          />
        );
      default:
        return <boxGeometry args={[30, 30, 30]} />;
    }
  }, [part.primitive]);

  const preset = MATERIAL_PRESETS[part.materialPreset];

  return (
    <mesh
      ref={meshRef}
      name={part.name}
      position={part.translate}
      rotation={rotationRad}
      scale={part.scale}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(e.shiftKey);
      }}
    >
      {geometry}
      <meshStandardMaterial
        color={texture ? '#ffffff' : part.color}
        map={texture}
        roughness={part.roughness}
        metalness={part.metalness}
        wireframe={preset.wireframe}
        emissive={selected ? '#1e3a5f' : '#000000'}
        emissiveIntensity={selected ? 0.35 : 0}
      />
    </mesh>
  );
}

export function LabEditor({
  initialModelUrl,
  initialName = 'modelo_lab',
  endpoint = '/api/kernel3d/generate',
}: LabEditorProps) {
  const [modelName, setModelName] = useState(initialName);
  const [parts, setParts] = useState<EditablePart[]>(defaultParts);
  const [selectedIds, setSelectedIds] = useState<string[]>(['part-1']);
  const [multiSelect, setMultiSelect] = useState(false);
  const [clipboard, setClipboard] = useState<EditablePart[] | null>(null);
  const [bbox, setBbox] = useState<BoundingBoxMM>({
    min: [-80, -40, -80],
    max: [80, 80, 80],
    size: [160, 120, 160],
    center: [0, 20, 0],
  });

  const [glbBuffer, setGlbBuffer] = useState<ArrayBuffer | null>(null);
  const [gizmoMode, setGizmoMode] = useState<GizmoMode>('translate');
  const [showControls, setShowControls] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [snapToGrid, setSnapToGrid] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [headerExpanded, setHeaderExpanded] = useState(true);

  const [activeTool, setActiveTool] = useState<ActiveTool>('select');
  const [activeBrush, setActiveBrush] = useState<BrushType>('marker');
  const [brushThickness, setBrushThickness] = useState(12);
  const [activeColor, setActiveColor] = useState(DEFAULT_PART_COLOR);
  const [sceneEffect, setSceneEffect] = useState<SceneEffect>('studio');
  const [fps, setFps] = useState(0);
  const [textLabel, setTextLabel] = useState('BYE');

  const [status, setStatus] = useState<string>('Listo');
  const [isBusy, setIsBusy] = useState(false);
  const [texturePrompt, setTexturePrompt] = useState('space metal texture');
  const [history, setHistory] = useState<SavedModelVersion[]>([]);

  const [undoStack, setUndoStack] = useState<EditablePart[][]>([]);
  const [redoStack, setRedoStack] = useState<EditablePart[][]>([]);

  const [zoomAction, setZoomAction] = useState<{ dir: 'in' | 'out'; seq: number } | null>(null);
  const [resetCounter, setResetCounter] = useState(0);
  const [screenshotCounter, setScreenshotCounter] = useState(0);

  const selectedMeshRef = useRef<THREE.Mesh | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stickerInputRef = useRef<HTMLInputElement | null>(null);

  const selectedId = selectedIds[0] || parts[0]?.id || '';
  const selectedPart = useMemo(
    () => parts.find((p) => p.id === selectedId) || parts[0] || null,
    [parts, selectedId]
  );

  useEffect(() => {
    setHistory(loadModelHistory());
  }, []);

  const loadGlbBuffer = useCallback(async (buffer: ArrayBuffer, name: string) => {
    const { parsed } = await parseGlbToSpec(buffer, name);
    setGlbBuffer(buffer);
    setBbox(parsed.bbox);
    setParts(parsed.parts);
    if (parsed.parts[0]) setSelectedIds([parsed.parts[0].id]);
    setStatus(`GLB cargado (${parsed.parts.length} partes)`);
  }, []);

  useEffect(() => {
    if (!initialModelUrl) return;
    let cancelled = false;
    (async () => {
      try {
        setStatus('Cargando modelo inicial...');
        const res = await fetch(initialModelUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = await res.arrayBuffer();
        if (!cancelled) await loadGlbBuffer(buf, initialName);
      } catch (e) {
        if (!cancelled) {
          setStatus(`Error cargando GLB: ${e instanceof Error ? e.message : 'desconocido'}`);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialModelUrl, initialName, loadGlbBuffer]);

  const commitParts = useCallback((updater: (prev: EditablePart[]) => EditablePart[]) => {
    setParts((prev) => {
      setUndoStack((s) => [...s.slice(-24), prev]);
      setRedoStack([]);
      return updater(prev);
    });
  }, []);

  const updateSelectedPart = useCallback(
    (patch: Partial<EditablePart>) => {
      if (!selectedPart) return;
      commitParts((prev) => prev.map((p) => (selectedIds.includes(p.id) ? { ...p, ...patch } : p)));
    },
    [selectedPart, selectedIds, commitParts]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setRedoStack((r) => [...r, parts]);
      setParts(last);
      setStatus('Deshecho');
      return prev.slice(0, -1);
    });
  }, [parts]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      setUndoStack((u) => [...u, parts]);
      setParts(next);
      setStatus('Rehecho');
      return prev.slice(0, -1);
    });
  }, [parts]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'a') {
        e.preventDefault();
        setSelectedIds(parts.map((p) => p.id));
        setStatus('Todo seleccionado');
        return;
      }
      if (key === 'g') setGizmoMode('translate');
      if (key === 'r') setGizmoMode('rotate');
      if (key === 's') setGizmoMode('scale');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, parts]);

  const handleSelectPart = useCallback(
    (id: string, shiftKey: boolean) => {
      if (multiSelect || shiftKey) {
        setSelectedIds((prev) =>
          prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
        );
      } else {
        setSelectedIds([id]);
      }
    },
    [multiSelect]
  );

  const handleSelectAll = useCallback(() => {
    setSelectedIds(parts.map((p) => p.id));
    setStatus(`${parts.length} parte(s) seleccionada(s)`);
  }, [parts]);

  const handleCopy = useCallback(() => {
    const items = parts.filter((p) => selectedIds.includes(p.id));
    if (items.length === 0) return;
    setClipboard(items);
    setStatus(`Copiado (${items.length})`);
  }, [parts, selectedIds]);

  const handleCut = useCallback(() => {
    const items = parts.filter((p) => selectedIds.includes(p.id));
    if (items.length === 0) return;
    setClipboard(items);
    commitParts((prev) => prev.filter((p) => !selectedIds.includes(p.id)));
    setSelectedIds([]);
    setStatus(`Cortado (${items.length})`);
  }, [parts, selectedIds, commitParts]);

  const handlePaste = useCallback(() => {
    if (!clipboard || clipboard.length === 0) {
      setStatus('Portapapeles vacío');
      return;
    }
    const clones: EditablePart[] = clipboard.map((p, idx) => ({
      ...p,
      id: `part-${Date.now()}-${idx}`,
      name: `${p.name || 'Parte'} copia`,
      translate: [p.translate[0] + 15, p.translate[1], p.translate[2] + 15],
    }));
    commitParts((prev) => [...prev, ...clones]);
    setSelectedIds(clones.map((c) => c.id));
    setStatus(`Pegado (${clones.length})`);
  }, [clipboard, commitParts]);

  const handleDelete = useCallback(() => {
    if (selectedIds.length === 0) return;
    commitParts((prev) => prev.filter((p) => !selectedIds.includes(p.id)));
    setSelectedIds([]);
    setStatus('Eliminado');
  }, [selectedIds, commitParts]);

  const handleRotateStep = useCallback(
    (axisIdx: 0 | 1 | 2, degDelta: number) => {
      if (!selectedPart) return;
      commitParts((prev) =>
        prev.map((p) => {
          if (!selectedIds.includes(p.id)) return p;
          const nextRot: [number, number, number] = [...p.rotate_deg];
          nextRot[axisIdx] = (((nextRot[axisIdx] + degDelta) % 360) + 360) % 360;
          return { ...p, rotate_deg: nextRot };
        })
      );
      setStatus(`Rotado ${degDelta}°`);
    },
    [selectedPart, selectedIds, commitParts]
  );

  const handleFlip = useCallback(
    (axisIdx: 0 | 2) => {
      if (!selectedPart) return;
      commitParts((prev) =>
        prev.map((p) => {
          if (!selectedIds.includes(p.id)) return p;
          const nextScale: [number, number, number] = [...p.scale];
          nextScale[axisIdx] = Number((-nextScale[axisIdx]).toFixed(2));
          return { ...p, scale: nextScale };
        })
      );
      setStatus(axisIdx === 0 ? 'Volteado horizontal' : 'Volteado vertical');
    },
    [selectedPart, selectedIds, commitParts]
  );

  const handleAddShape = useCallback(
    (label: string, primitive: PrimitiveSpec) => {
      const id = `part-${Date.now()}`;
      const newPart: EditablePart = {
        id,
        name: label,
        primitive,
        translate: [0, 20, 0],
        rotate_deg: [0, 0, 0],
        scale: [1, 1, 1],
        color: activeColor,
        materialPreset: 'glossy',
        roughness: 0.25,
        metalness: 0.15,
      };
      commitParts((prev) => [...prev, newPart]);
      setSelectedIds([id]);
      setStatus(`Agregado: ${label}`);
    },
    [activeColor, commitParts]
  );

  const handleApplyChanges = useCallback(async () => {
    setIsBusy(true);
    setStatus('Regenerando GLB en kernel3d...');
    try {
      const result = await buildGlbFromParts(modelName, parts, { endpoint });
      setGlbBuffer(result.glbBuffer);
      setStatus(`GLB regenerado en ${result.latencyMs}ms (${result.source})`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Error regenerando GLB');
    } finally {
      setIsBusy(false);
    }
  }, [modelName, parts, endpoint]);

  const handleGenerateTexture = useCallback(async () => {
    if (!selectedPart) return;
    setIsBusy(true);
    setStatus(`Generando textura "${texturePrompt}"...`);
    try {
      const textureUrl = await generateProceduralTexture(texturePrompt);
      updateSelectedPart({ textureUrl });
      setStatus('Textura aplicada como diffuse map');
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Error generando textura');
    } finally {
      setIsBusy(false);
    }
  }, [selectedPart, texturePrompt, updateSelectedPart]);

  const handleSaveModel = useCallback(() => {
    const next = saveModelVersion(modelName, parts);
    setHistory(next);
    setStatus(`Guardado "${modelName}" (${next.length}/10 versiones)`);
  }, [modelName, parts]);

  const handleExportGlb = useCallback(() => {
    if (!glbBuffer) {
      setStatus('Primero aplicá cambios o cargá un GLB para exportar');
      return;
    }
    downloadGlb(glbBuffer, `${modelName || 'modelo-lab'}.glb`);
    setStatus(`Exportado ${modelName || 'modelo-lab'}.glb`);
  }, [glbBuffer, modelName]);

  const handlePrint = useCallback(() => {
    setStatus('Preparando impresión 3D / vista previa...');
    window.print();
  }, []);

  const handleShare = useCallback(async () => {
    const specJson = JSON.stringify({ name: modelName, parts });
    try {
      await navigator.clipboard.writeText(specJson);
      setStatus('Spec JSON copiado al portapapeles');
    } catch {
      setStatus('No se pudo copiar al portapapeles');
    }
  }, [modelName, parts]);

  const handleScreenshot = useCallback(
    (dataUrl: string) => {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${modelName || 'captura-3d'}.png`;
      a.click();
      setStatus('Captura de pantalla guardada (PNG)');
    },
    [modelName]
  );

  const handleFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const buf = await file.arrayBuffer();
        const name = file.name.replace(/\.(glb|gltf)$/i, '');
        setModelName(name);
        await loadGlbBuffer(buf, name);
      } catch (err) {
        setStatus(err instanceof Error ? err.message : 'Error leyendo archivo GLB');
      }
    },
    [loadGlbBuffer]
  );

  const handleStickerUpload = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file || !selectedPart) return;
      const url = URL.createObjectURL(file);
      updateSelectedPart({ textureUrl: url });
      setStatus(`Adhesivo aplicado: ${file.name}`);
    },
    [selectedPart, updateSelectedPart]
  );

  const handleTransformEnd = useCallback(() => {
    const mesh = selectedMeshRef.current;
    if (!mesh || !selectedPart) return;
    const radToDeg = (r: number) => Number(((((r * 180) / Math.PI) % 360) + 360) % 360);
    updateSelectedPart({
      translate: [
        Number(mesh.position.x.toFixed(2)),
        Number(mesh.position.y.toFixed(2)),
        Number(mesh.position.z.toFixed(2)),
      ],
      rotate_deg: [
        Number(radToDeg(mesh.rotation.x).toFixed(2)),
        Number(radToDeg(mesh.rotation.y).toFixed(2)),
        Number(radToDeg(mesh.rotation.z).toFixed(2)),
      ],
      scale: [
        Number(Math.max(0.1, mesh.scale.x).toFixed(2)),
        Number(Math.max(0.1, mesh.scale.y).toFixed(2)),
        Number(Math.max(0.1, mesh.scale.z).toFixed(2)),
      ],
    });
  }, [selectedPart, updateSelectedPart]);

  const posMin = Math.min(-150, bbox.min[0] - bbox.size[0]);
  const posMax = Math.max(150, bbox.max[0] + bbox.size[0]);
  const effect = EFFECT_CONFIG[sceneEffect];

  const mainTools: {
    id: ActiveTool;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'select', label: 'Seleccionar', icon: MousePointer2 },
    { id: 'brushes', label: 'Pinceles', icon: Paintbrush },
    { id: 'shapes', label: 'Formas 3D', icon: Box },
    { id: 'stickers', label: 'Adhesivos', icon: Sticker },
    { id: 'text', label: 'Texto', icon: Type },
    { id: 'effects', label: 'Efectos', icon: Sparkles },
    { id: 'canvas', label: 'Lienzo', icon: Frame },
    { id: 'library', label: 'Biblioteca 3D', icon: Library },
  ];

  return (
    <div
      className="flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100"
      data-testid="lab-editor"
    >
      {/* Hidden file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".glb,.gltf"
        className="hidden"
        onChange={handleFileChange}
      />
      <input
        ref={stickerInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleStickerUpload}
      />

      {/* Top Paint 3D–style Ribbon */}
      <header className="relative z-30 border-b border-slate-800 bg-slate-900">
        <div className="flex items-center justify-between gap-2 px-3 py-1.5">
          {/* Left: Menu + Tools */}
          <div className="flex items-center gap-1 overflow-x-auto">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className={`flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium ${
                menuOpen ? 'bg-sky-600 text-white' : 'hover:bg-slate-800 text-slate-200'
              }`}
              title="Menú"
            >
              <Menu className="h-4 w-4" />
              <span className="hidden sm:inline">Menú</span>
            </button>

            <div className="mx-1 h-5 w-px bg-slate-700" />

            {mainTools.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTool(id);
                  setSidebarOpen(true);
                }}
                className={`flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs whitespace-nowrap transition-colors ${
                  activeTool === id
                    ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/50'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
                title={label}
              >
                <Icon className="h-4 w-4" />
                {headerExpanded && <span className="hidden lg:inline">{label}</span>}
              </button>
            ))}
          </div>

          {/* Right: Quick actions */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePaste}
              className="rounded p-1.5 hover:bg-slate-800"
              title="Pegar"
            >
              <ClipboardPaste className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              className="rounded p-1.5 hover:bg-slate-800 disabled:opacity-35"
              title="Deshacer (Ctrl+Z)"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              className="rounded p-1.5 hover:bg-slate-800 disabled:opacity-35"
              title="Rehacer (Ctrl+Y)"
            >
              <Redo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setHeaderExpanded((v) => !v)}
              className="rounded p-1.5 hover:bg-slate-800"
              title="Expandir/contraer menú"
            >
              {headerExpanded ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Sub-bar (Paint 3D secondary bar) */}
        {headerExpanded && (
          <div className="flex flex-wrap items-center gap-1 border-t border-slate-800/80 bg-slate-900/90 px-3 py-1 text-xs">
            <button
              type="button"
              onClick={() => setGizmoMode('translate')}
              className={`rounded px-2 py-1 ${gizmoMode === 'translate' ? 'bg-sky-500 text-slate-950 font-medium' : 'hover:bg-slate-800'}`}
              title="Mover (G)"
            >
              G Mover
            </button>
            <button
              type="button"
              onClick={() => setGizmoMode('rotate')}
              className={`rounded px-2 py-1 ${gizmoMode === 'rotate' ? 'bg-sky-500 text-slate-950 font-medium' : 'hover:bg-slate-800'}`}
              title="Rotar (R)"
            >
              R Rotar
            </button>
            <button
              type="button"
              onClick={() => setGizmoMode('scale')}
              className={`rounded px-2 py-1 ${gizmoMode === 'scale' ? 'bg-sky-500 text-slate-950 font-medium' : 'hover:bg-slate-800'}`}
              title="Escalar (S)"
            >
              S Escalar
            </button>

            <div className="mx-1 h-4 w-px bg-slate-700" />

            <button
              type="button"
              onClick={() => setStatus('Selección mágica activada (elegí una parte)')}
              className="flex items-center gap-1 rounded px-2 py-1 hover:bg-slate-800"
              title="Selección mágica"
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Selección mágica</span>
            </button>
            <button
              type="button"
              onClick={() => setStatus('Recortar: ajustá escala en el panel derecho')}
              className="flex items-center gap-1 rounded px-2 py-1 hover:bg-slate-800"
              title="Recortar"
            >
              <Crop className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Recortar</span>
            </button>

            <div className="mx-1 h-4 w-px bg-slate-700" />

            <button
              type="button"
              onClick={() => setZoomAction({ dir: 'out', seq: Date.now() })}
              className="rounded p-1 hover:bg-slate-800"
              title="Reducir"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoomAction({ dir: 'in', seq: Date.now() })}
              className="rounded p-1 hover:bg-slate-800"
              title="Aumentar"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setResetCounter((c) => c + 1)}
              className="rounded p-1 hover:bg-slate-800"
              title="Restablecer vista"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setScreenshotCounter((c) => c + 1)}
              className="rounded p-1 hover:bg-slate-800"
              title="Tomar captura de pantalla"
            >
              <Camera className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowControls((v) => !v)}
              className={`rounded p-1 ${showControls ? 'bg-slate-800 text-sky-400' : 'hover:bg-slate-800'}`}
              title="Mostrar controles de interacción"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTool('canvas');
                setSidebarOpen(true);
              }}
              className="rounded p-1 hover:bg-slate-800"
              title="Opciones de lienzo"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Dropdown Menu (Paint 3D Menu) */}
        {menuOpen && (
          <div className="absolute left-3 top-12 z-40 w-64 rounded-lg border border-slate-700 bg-slate-900 p-2 shadow-2xl">
            <div className="flex flex-col gap-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  commitParts(() => defaultParts());
                  setModelName('nuevo_modelo');
                  setMenuOpen(false);
                  setStatus('Nuevo lienzo creado');
                }}
                className="flex items-center gap-2.5 rounded px-2.5 py-2 hover:bg-slate-800"
              >
                <FilePlus2 className="h-4 w-4 text-sky-400" /> Nuevo
              </button>
              <button
                type="button"
                onClick={() => {
                  fileInputRef.current?.click();
                  setMenuOpen(false);
                }}
                className="flex items-center gap-2.5 rounded px-2.5 py-2 hover:bg-slate-800"
              >
                <FolderOpen className="h-4 w-4 text-sky-400" /> Abrir GLB / GLTF
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTool('shapes');
                  setSidebarOpen(true);
                  setMenuOpen(false);
                }}
                className="flex items-center gap-2.5 rounded px-2.5 py-2 hover:bg-slate-800"
              >
                <Plus className="h-4 w-4 text-sky-400" /> Insertar forma
              </button>
              <button
                type="button"
                onClick={() => {
                  handleSaveModel();
                  setMenuOpen(false);
                }}
                className="flex items-center gap-2.5 rounded px-2.5 py-2 hover:bg-slate-800"
              >
                <Save className="h-4 w-4 text-emerald-400" /> Guardar
              </button>
              <button
                type="button"
                onClick={() => {
                  handleExportGlb();
                  setMenuOpen(false);
                }}
                className="flex items-center gap-2.5 rounded px-2.5 py-2 hover:bg-slate-800"
              >
                <Download className="h-4 w-4 text-emerald-400" /> Guardar como (GLB)
              </button>
              <div className="my-1 h-px bg-slate-800" />
              <button
                type="button"
                onClick={() => {
                  handlePrint();
                  setMenuOpen(false);
                }}
                className="flex items-center gap-2.5 rounded px-2.5 py-2 hover:bg-slate-800"
              >
                <Printer className="h-4 w-4 text-amber-400" /> Imprimir
              </button>
              <button
                type="button"
                onClick={() => {
                  setStatus('Realidad mixta: exportá el GLB para verlo en AR/WebXR');
                  setMenuOpen(false);
                }}
                className="flex items-center gap-2.5 rounded px-2.5 py-2 hover:bg-slate-800"
              >
                <Eye className="h-4 w-4 text-purple-400" /> Ver en realidad mixta
              </button>
              <button
                type="button"
                onClick={() => {
                  handleShare();
                  setMenuOpen(false);
                }}
                className="flex items-center gap-2.5 rounded px-2.5 py-2 hover:bg-slate-800"
              >
                <Share2 className="h-4 w-4 text-slate-300" /> Compartir spec
              </button>
              <div className="my-1 h-px bg-slate-800" />
              <button
                type="button"
                onClick={() => {
                  setActiveTool('canvas');
                  setSidebarOpen(true);
                  setMenuOpen(false);
                }}
                className="flex items-center gap-2.5 rounded px-2.5 py-2 hover:bg-slate-800"
              >
                <Settings className="h-4 w-4 text-slate-400" /> Configuración
              </button>
              <button
                type="button"
                onClick={() => {
                  setStatus('Atajos: G Mover · R Rotar · S Escalar · Ctrl+Z/Y · Ctrl+A');
                  setMenuOpen(false);
                }}
                className="flex items-center gap-2.5 rounded px-2.5 py-2 hover:bg-slate-800"
              >
                <HelpCircle className="h-4 w-4 text-slate-400" /> Aprendizaje y comentarios
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main workspace: Canvas + Right Paint 3D Panel */}
      <div className="flex flex-1 flex-col overflow-hidden md:flex-row">
        {/* 3D Viewport */}
        <div className="relative flex-1 min-h-[45vh]">
          <Canvas camera={{ position: [140, 110, 160], fov: 42 }}>
            <color attach="background" args={[effect.bg]} />
            <ambientLight intensity={effect.ambient} />
            <directionalLight
              position={[120, 180, 100]}
              intensity={effect.dirIntensity}
              color={effect.dir}
            />
            {showGrid && (
              <Grid
                infiniteGrid
                cellSize={10}
                sectionSize={50}
                cellColor={effect.gridCell}
                sectionColor={effect.gridSection}
                fadeDistance={effect.hudTheme === 'light' ? 400 : 220}
              />
            )}

            {parts.map((part) => (
              <PartMesh
                key={part.id}
                part={part}
                selected={selectedIds.includes(part.id)}
                onSelect={(shiftKey) => handleSelectPart(part.id, shiftKey)}
                meshRef={
                  part.id === selectedPart?.id
                    ? (m) => {
                        selectedMeshRef.current = m;
                      }
                    : undefined
                }
              />
            ))}

            {showControls && selectedMeshRef.current && (
              <TransformControls
                object={selectedMeshRef.current}
                mode={gizmoMode}
                translationSnap={snapToGrid ? 5 : null}
                rotationSnap={snapToGrid ? Math.PI / 12 : null}
                scaleSnap={snapToGrid ? 0.1 : null}
                onMouseUp={handleTransformEnd}
              />
            )}

            <CameraController
              zoomAction={zoomAction}
              resetCounter={resetCounter}
              screenshotCounter={screenshotCounter}
              onScreenshot={handleScreenshot}
            />
            <FpsProbe onFps={setFps} />
            <OrbitControls makeDefault />
          </Canvas>

          <div
            className="absolute bottom-3 left-3 z-10 rounded bg-slate-900/85 px-2.5 py-1 text-xs text-slate-300 backdrop-blur"
            data-testid="lab-editor-status"
          >
            {status}
          </div>

          {/* HUD de estadísticas (tipo overlay de FPS de juegos) */}
          <div
            className={`absolute left-3 top-3 z-10 rounded-md px-3 py-2 font-mono text-[11px] leading-relaxed shadow-lg backdrop-blur ${
              effect.hudTheme === 'light'
                ? 'bg-slate-900/80 text-emerald-300'
                : 'bg-black/70 text-emerald-400'
            }`}
            data-testid="lab-editor-hud"
          >
            <div className="flex items-center gap-2">
              <span className="font-bold">{fps || '—'} FPS</span>
              <span className="text-slate-400">·</span>
              <span>
                {parts.length} parte{parts.length === 1 ? '' : 's'}
              </span>
              <span className="text-slate-400">·</span>
              <span>{snapToGrid ? 'snap 5mm' : 'snap off'}</span>
            </div>
            {selectedPart && (
              <div className="mt-1 space-y-0.5">
                <div>
                  POS{' '}
                  <span className="text-sky-300">
                    X{selectedPart.translate[0]} Y{selectedPart.translate[1]} Z
                    {selectedPart.translate[2]}
                  </span>{' '}
                  mm
                </div>
                <div>
                  ROT{' '}
                  <span className="text-amber-300">
                    X{selectedPart.rotate_deg[0]}° Y{selectedPart.rotate_deg[1]}° Z
                    {selectedPart.rotate_deg[2]}°
                  </span>
                </div>
                <div>
                  SCALE{' '}
                  <span className="text-fuchsia-300">
                    ×{selectedPart.scale[0].toFixed(2)} ×{selectedPart.scale[1].toFixed(2)} ×
                    {selectedPart.scale[2].toFixed(2)}
                  </span>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            className="absolute bottom-3 right-3 z-10 rounded bg-slate-900/85 px-2.5 py-1 text-xs text-slate-200 md:hidden"
          >
            {sidebarOpen ? 'Ocultar panel' : 'Mostrar panel'}
          </button>
        </div>

        {/* Right Contextual Panel (Paint 3D style) */}
        {sidebarOpen && (
          <aside className="flex w-full flex-col gap-3 overflow-y-auto border-t border-slate-800 bg-slate-900 p-4 md:w-80 md:border-l md:border-t-0">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-sky-400">
                {activeTool === 'select' && 'Selección 3D'}
                {activeTool === 'brushes' && 'Pinceles'}
                {activeTool === 'shapes' && 'Formas 3D'}
                {activeTool === 'stickers' && 'Adhesivos'}
                {activeTool === 'text' && 'Texto 3D'}
                {activeTool === 'effects' && 'Efectos'}
                {activeTool === 'canvas' && 'Lienzo'}
                {activeTool === 'library' && 'Biblioteca 3D'}
              </h2>
              <span className="text-[11px] text-slate-400">{parts.length} parte(s)</span>
            </div>

            <input
              type="text"
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
              placeholder="Nombre del modelo"
              className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs"
              data-testid="lab-model-name"
            />

            {/* ===== SELECT / SELECCIÓN 3D ===== */}
            {activeTool === 'select' && (
              <div className="flex flex-col gap-3 text-xs">
                {/* Part pills */}
                <div className="flex flex-wrap gap-1">
                  {parts.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={(e) => handleSelectPart(p.id, e.shiftKey)}
                      className={`rounded px-2 py-1 text-[11px] ${
                        selectedIds.includes(p.id)
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {p.name || p.id}
                    </button>
                  ))}
                </div>

                {/* Edit color quick button */}
                {selectedPart && (
                  <div className="flex items-center gap-2 rounded border border-slate-800 bg-slate-950/60 p-2">
                    <input
                      type="color"
                      value={selectedPart.color}
                      onChange={(e) => {
                        setActiveColor(e.target.value);
                        updateSelectedPart({ color: e.target.value });
                      }}
                      className="h-7 w-10 cursor-pointer rounded border border-slate-700 bg-transparent"
                    />
                    <span className="flex-1 text-xs text-slate-200">Editar color</span>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveColor(selectedPart.color);
                        setStatus(`Color tomado: ${selectedPart.color}`);
                      }}
                      className="rounded p-1 hover:bg-slate-800"
                      title="Cuentagotas"
                    >
                      <Pipette className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {/* Select buttons */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={handleSelectAll}
                    className="flex flex-col items-center gap-1 rounded border border-slate-800 bg-slate-800/60 py-2 hover:bg-slate-800"
                  >
                    <CheckSquare className="h-4 w-4" />
                    <span>Seleccionar todo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMultiSelect((v) => !v)}
                    className={`flex flex-col items-center gap-1 rounded border py-2 ${
                      multiSelect
                        ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                        : 'border-slate-800 bg-slate-800/60 hover:bg-slate-800'
                    }`}
                  >
                    <Layers className="h-4 w-4" />
                    <span>Selección múltiple</span>
                  </button>
                </div>

                {/* Group / Ungroup */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStatus('Agrupado como CompositePart (kernel3d)')}
                    className="flex items-center justify-center gap-1.5 rounded bg-slate-800 py-1.5 hover:bg-slate-700"
                  >
                    <Group className="h-3.5 w-3.5" /> Grupo
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus('Partes listas para editar individualmente')}
                    className="flex items-center justify-center gap-1.5 rounded bg-slate-800 py-1.5 hover:bg-slate-700"
                  >
                    <Ungroup className="h-3.5 w-3.5" /> Desagrupar
                  </button>
                </div>

                {/* Edit: Cut, Copy, Paste, Delete */}
                <section className="space-y-1">
                  <p className="text-[11px] font-medium text-slate-400">Editar</p>
                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={handleCut}
                      className="flex items-center justify-center rounded bg-slate-800 py-2 hover:bg-slate-700"
                      title="Cortar"
                    >
                      <Scissors className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="flex items-center justify-center rounded bg-slate-800 py-2 hover:bg-slate-700"
                      title="Copiar"
                    >
                      <Copy className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handlePaste}
                      className="flex items-center justify-center rounded bg-slate-800 py-2 hover:bg-slate-700"
                      title="Pegar"
                    >
                      <ClipboardPaste className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleDelete}
                      className="flex items-center justify-center rounded bg-slate-800 py-2 text-red-400 hover:bg-red-950/60"
                      title="Eliminar"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </section>

                {/* Rotate & Flip */}
                <section className="space-y-1">
                  <p className="text-[11px] font-medium text-slate-400">Girar y voltear</p>
                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleRotateStep(1, -90)}
                      className="flex items-center justify-center rounded bg-slate-800 py-2 hover:bg-slate-700"
                      title="Girar -90°"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRotateStep(1, 90)}
                      className="flex items-center justify-center rounded bg-slate-800 py-2 hover:bg-slate-700"
                      title="Girar +90°"
                    >
                      <RotateCw className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFlip(0)}
                      className="flex items-center justify-center rounded bg-slate-800 py-2 hover:bg-slate-700"
                      title="Voltear horizontal"
                    >
                      <FlipHorizontal2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFlip(2)}
                      className="flex items-center justify-center rounded bg-slate-800 py-2 hover:bg-slate-700"
                      title="Voltear vertical"
                    >
                      <FlipVertical2 className="h-4 w-4" />
                    </button>
                  </div>
                </section>

                {/* TRS sliders */}
                {selectedPart && (
                  <>
                    <section className="space-y-1.5 border-t border-slate-800 pt-2">
                      <p className="font-medium text-slate-300">Posición (mm)</p>
                      {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                        <label key={axis} className="flex items-center gap-2">
                          <span className="w-4 text-slate-400">{axis}</span>
                          <input
                            type="range"
                            min={posMin}
                            max={posMax}
                            step={1}
                            value={selectedPart.translate[idx]}
                            onChange={(e) => {
                              const next: [number, number, number] = [...selectedPart.translate];
                              next[idx] = Number(e.target.value);
                              updateSelectedPart({ translate: next });
                            }}
                            className="flex-1"
                            data-testid={`pos-${axis.toLowerCase()}`}
                          />
                          <span className="w-12 text-right font-mono">
                            {selectedPart.translate[idx]}
                          </span>
                        </label>
                      ))}
                    </section>

                    <section className="space-y-1.5">
                      <p className="font-medium text-slate-300">Rotación (°)</p>
                      {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                        <label key={axis} className="flex items-center gap-2">
                          <span className="w-4 text-slate-400">{axis}</span>
                          <input
                            type="range"
                            min={0}
                            max={360}
                            step={1}
                            value={selectedPart.rotate_deg[idx]}
                            onChange={(e) => {
                              const next: [number, number, number] = [...selectedPart.rotate_deg];
                              next[idx] = Number(e.target.value);
                              updateSelectedPart({ rotate_deg: next });
                            }}
                            className="flex-1"
                            data-testid={`rot-${axis.toLowerCase()}`}
                          />
                          <span className="w-12 text-right font-mono">
                            {selectedPart.rotate_deg[idx]}
                          </span>
                        </label>
                      ))}
                    </section>

                    <section className="space-y-1.5">
                      <p className="font-medium text-slate-300">Escala (x)</p>
                      {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                        <label key={axis} className="flex items-center gap-2">
                          <span className="w-4 text-slate-400">{axis}</span>
                          <input
                            type="range"
                            min={0.1}
                            max={5}
                            step={0.1}
                            value={selectedPart.scale[idx]}
                            onChange={(e) => {
                              const next: [number, number, number] = [...selectedPart.scale];
                              next[idx] = Number(e.target.value);
                              updateSelectedPart({ scale: next });
                            }}
                            className="flex-1"
                            data-testid={`scale-${axis.toLowerCase()}`}
                          />
                          <span className="w-12 text-right font-mono">
                            {selectedPart.scale[idx]}
                          </span>
                        </label>
                      ))}
                    </section>
                  </>
                )}
              </div>
            )}

            {/* ===== BRUSHES / PINCELES ===== */}
            {activeTool === 'brushes' && (
              <div className="flex flex-col gap-3 text-xs">
                <div className="grid grid-cols-3 gap-1.5">
                  {BRUSH_LIST.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setActiveBrush(id);
                        if (id === 'fill' && selectedPart) {
                          updateSelectedPart({ color: activeColor });
                          setStatus(`Relleno aplicado: ${activeColor}`);
                        }
                      }}
                      className={`flex flex-col items-center gap-1 rounded border p-2 text-[10px] ${
                        activeBrush === id
                          ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                          : 'border-slate-800 bg-slate-800/50 hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span className="text-center leading-tight">{label}</span>
                    </button>
                  ))}
                </div>

                <label className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-300">Grosor</span>
                    <span className="font-mono">{brushThickness}px</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={100}
                    value={brushThickness}
                    onChange={(e) => setBrushThickness(Number(e.target.value))}
                    className="w-full"
                  />
                </label>

                <section className="space-y-1.5">
                  <p className="font-medium text-slate-300">Material</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['matte', 'glossy', 'metallic', 'wireframe'] as MaterialPreset[]).map(
                      (preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            const cfg = MATERIAL_PRESETS[preset];
                            updateSelectedPart({
                              materialPreset: preset,
                              roughness: cfg.roughness,
                              metalness: cfg.metalness,
                            });
                          }}
                          className={`rounded px-2 py-1.5 capitalize ${
                            selectedPart?.materialPreset === preset
                              ? 'bg-sky-600 text-white'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {preset}
                        </button>
                      )
                    )}
                  </div>
                </section>

                <section className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <p className="font-medium text-slate-300">Colores</p>
                    <button
                      type="button"
                      onClick={() => selectedPart && setActiveColor(selectedPart.color)}
                      className="flex items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5 text-[11px]"
                    >
                      <Pipette className="h-3 w-3" /> Cuentagotas
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {COLOR_PRESETS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => {
                          setActiveColor(hex);
                          updateSelectedPart({ color: hex });
                        }}
                        className={`h-6 w-6 rounded border ${
                          activeColor === hex ? 'border-white scale-110' : 'border-slate-700'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  <input
                    type="color"
                    value={activeColor}
                    onChange={(e) => {
                      setActiveColor(e.target.value);
                      updateSelectedPart({ color: e.target.value });
                    }}
                    className="h-8 w-full cursor-pointer rounded border border-slate-700 bg-transparent"
                  />
                </section>

                <section className="space-y-1.5 border-t border-slate-800 pt-2">
                  <p className="font-medium text-slate-300">Textura procedural (BSRE Scenes)</p>
                  <input
                    type="text"
                    value={texturePrompt}
                    onChange={(e) => setTexturePrompt(e.target.value)}
                    className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleGenerateTexture}
                    disabled={isBusy}
                    className="w-full rounded bg-indigo-600 py-1.5 font-medium hover:bg-indigo-500 disabled:opacity-50"
                  >
                    Generar textura
                  </button>
                </section>
              </div>
            )}

            {/* ===== SHAPES / FORMAS 3D ===== */}
            {activeTool === 'shapes' && (
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    handleAddShape('Caja', { type: 'box3d', width: 40, depth: 40, height: 40 })
                  }
                  className="rounded bg-slate-800 p-3 hover:bg-slate-700"
                >
                  Caja
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleAddShape('Caja hueca', {
                      type: 'hollow_box',
                      width: 50,
                      depth: 50,
                      height: 30,
                      wall_thickness: 4,
                    })
                  }
                  className="rounded bg-slate-800 p-3 hover:bg-slate-700"
                >
                  Caja hueca
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleAddShape('Cilindro', {
                      type: 'cylinder',
                      radius: 18,
                      height: 40,
                      segments: 24,
                    })
                  }
                  className="rounded bg-slate-800 p-3 hover:bg-slate-700"
                >
                  Cilindro
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleAddShape('Cono', {
                      type: 'cone',
                      r_base: 22,
                      r_tip: 0,
                      height: 40,
                      segments: 24,
                    })
                  }
                  className="rounded bg-slate-800 p-3 hover:bg-slate-700"
                >
                  Cono
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleAddShape('Esfera', { type: 'sphere', radius: 20, stacks: 16, slices: 24 })
                  }
                  className="rounded bg-slate-800 p-3 hover:bg-slate-700"
                >
                  Esfera
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleAddShape('Toroide', {
                      type: 'torus',
                      r_major: 24,
                      r_minor: 7,
                      u_seg: 24,
                      v_seg: 12,
                    })
                  }
                  className="rounded bg-slate-800 p-3 hover:bg-slate-700"
                >
                  Toroide
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleAddShape('Engranaje', {
                      type: 'gear',
                      teeth: 16,
                      module_mm: 2,
                      height: 10,
                      bore_radius: 5,
                    })
                  }
                  className="col-span-2 rounded bg-slate-800 p-3 hover:bg-slate-700"
                >
                  Engranaje paramétrico
                </button>
              </div>
            )}

            {/* ===== STICKERS / ADHESIVOS ===== */}
            {activeTool === 'stickers' && (
              <div className="flex flex-col gap-2 text-xs">
                <p className="text-slate-400">
                  Aplicá una imagen como adhesivo / textura difusa a la parte seleccionada.
                </p>
                <button
                  type="button"
                  onClick={() => stickerInputRef.current?.click()}
                  className="rounded bg-sky-600 py-2 font-medium hover:bg-sky-500"
                >
                  Subir adhesivo (PNG/JPG)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateSelectedPart({ textureUrl: undefined });
                    setStatus('Adhesivo quitado');
                  }}
                  className="rounded bg-slate-800 py-1.5 hover:bg-slate-700"
                >
                  Quitar textura actual
                </button>
              </div>
            )}

            {/* ===== TEXT / TEXTO ===== */}
            {activeTool === 'text' && (
              <div className="flex flex-col gap-2 text-xs">
                <input
                  type="text"
                  value={textLabel}
                  onChange={(e) => setTextLabel(e.target.value)}
                  className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5"
                  placeholder="Texto 3D"
                />
                <button
                  type="button"
                  onClick={() =>
                    handleAddShape(`Texto "${textLabel}"`, {
                      type: 'box3d',
                      width: Math.max(20, textLabel.length * 10),
                      depth: 6,
                      height: 16,
                    })
                  }
                  className="rounded bg-sky-600 py-2 font-medium hover:bg-sky-500"
                >
                  Insertar bloque de texto
                </button>
              </div>
            )}

            {/* ===== EFFECTS / EFECTOS ===== */}
            {activeTool === 'effects' && (
              <div className="grid grid-cols-2 gap-2 text-xs">
                {(Object.keys(EFFECT_CONFIG) as SceneEffect[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSceneEffect(key)}
                    className={`rounded p-2.5 ${
                      sceneEffect === key
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-800 hover:bg-slate-700'
                    }`}
                  >
                    {EFFECT_CONFIG[key].label}
                  </button>
                ))}
              </div>
            )}

            {/* ===== CANVAS / LIENZO ===== */}
            {activeTool === 'canvas' && (
              <div className="flex flex-col gap-2.5 text-xs">
                <label className="flex items-center justify-between rounded bg-slate-800/60 px-3 py-2">
                  <span>Mostrar grilla</span>
                  <input
                    type="checkbox"
                    checked={showGrid}
                    onChange={(e) => setShowGrid(e.target.checked)}
                  />
                </label>
                <label className="flex items-center justify-between rounded bg-slate-800/60 px-3 py-2">
                  <span>Ajustar a grilla (Snap)</span>
                  <input
                    type="checkbox"
                    checked={snapToGrid}
                    onChange={(e) => setSnapToGrid(e.target.checked)}
                  />
                </label>
                <label className="flex items-center justify-between rounded bg-slate-800/60 px-3 py-2">
                  <span>Controles de interacción</span>
                  <input
                    type="checkbox"
                    checked={showControls}
                    onChange={(e) => setShowControls(e.target.checked)}
                  />
                </label>
                <div className="rounded bg-slate-950/70 p-2.5 text-[11px] text-slate-400">
                  BBox: {bbox.size[0]} × {bbox.size[1]} × {bbox.size[2]} mm
                </div>
              </div>
            )}

            {/* ===== LIBRARY / BIBLIOTECA 3D ===== */}
            {activeTool === 'library' && (
              <div className="flex flex-col gap-2 text-xs">
                <p className="font-medium text-slate-300">Modelos base</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {LIBRARY_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        commitParts(() => preset.parts);
                        setModelName(preset.id);
                        setSelectedIds(preset.parts[0] ? [preset.parts[0].id] : []);
                        setStatus(`Cargado preset: ${preset.label}`);
                      }}
                      className="rounded bg-slate-800 p-2 text-left hover:bg-slate-700"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <p className="mt-1 font-medium text-slate-300">Modelos GLB reales (Khronos CC0)</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {MODEL_LIBRARY.map((model) => (
                    <button
                      key={model.id}
                      type="button"
                      onClick={async () => {
                        try {
                          setStatus(`Cargando ${model.label}...`);
                          const res = await fetch(model.url);
                          if (!res.ok) throw new Error(`HTTP ${res.status}`);
                          const buf = await res.arrayBuffer();
                          await loadGlbBuffer(buf, model.id);
                        } catch (e) {
                          setStatus(
                            `Error cargando ${model.label}: ${e instanceof Error ? e.message : 'desconocido'}`
                          );
                        }
                      }}
                      className="rounded bg-slate-800/70 p-2 text-left text-[11px] hover:bg-slate-700"
                    >
                      {model.label}
                    </button>
                  ))}
                </div>
                {history.length > 0 && (
                  <section className="space-y-1.5 border-t border-slate-800 pt-2">
                    <p className="font-medium text-slate-300">Guardados ({history.length}/10)</p>
                    <div className="flex max-h-40 flex-col gap-1 overflow-y-auto">
                      {history.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setModelName(item.name);
                            commitParts(() => item.parts);
                            setStatus(`Revertido a "${item.name}"`);
                          }}
                          className="flex items-center justify-between rounded bg-slate-800 px-2 py-1.5 text-[11px] hover:bg-slate-700"
                        >
                          <span className="truncate">{item.name}</span>
                          <span className="text-slate-400">
                            {new Date(item.timestamp).toLocaleTimeString('es-UY', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}

            {/* Bottom Sticky Actions */}
            <div className="mt-auto flex flex-col gap-2 border-t border-slate-800 pt-3">
              <button
                type="button"
                onClick={handleApplyChanges}
                disabled={isBusy}
                className="rounded bg-sky-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                data-testid="btn-apply-changes"
              >
                Aplicar cambios (kernel3d)
              </button>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={handleSaveModel}
                  className="rounded bg-emerald-600 px-2 py-1.5 text-[11px] font-medium hover:bg-emerald-500"
                  data-testid="btn-save-model"
                >
                  Guardar
                </button>
                <button
                  type="button"
                  onClick={handleExportGlb}
                  className="rounded bg-slate-700 px-2 py-1.5 text-[11px] font-medium hover:bg-slate-600"
                  data-testid="btn-export-glb"
                >
                  Exportar
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="rounded bg-amber-600 px-2 py-1.5 text-[11px] font-medium hover:bg-amber-500"
                >
                  Imprimir
                </button>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

export default LabEditor;
