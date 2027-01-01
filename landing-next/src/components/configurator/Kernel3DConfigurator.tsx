'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Box,
  CheckCircle2,
  Cpu,
  Download,
  Factory,
  Fingerprint,
  Leaf,
  Link2,
  Loader2,
  Lock,
  MessageCircle,
  Package,
  Scissors,
  Settings2,
  ShieldCheck,
} from 'lucide-react';
import type { ConfiguratorGeometry, PrimitiveType } from './Kernel3DCanvas';

const Kernel3DCanvas = dynamic(() => import('./Kernel3DCanvas'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[440px] w-full items-center justify-center rounded-2xl border border-slate-800 bg-[#0B0F19] text-sm text-slate-400">
      <Loader2 className="mr-2 h-4 w-4 animate-spin text-sky-400" />
      Cargando visor 3D interactivo...
    </div>
  ),
});

interface MaterialOption {
  id: string;
  label: string;
  category: '3d_print' | 'carpentry' | 'packaging' | 'metal';
  density: number;
  usdPerKg: number;
  co2PerKg: number;
  cm3PerHour: number;
  machineUsdPerHour: number;
  color: string;
  metalness: number;
  roughness: number;
}

const MATERIALS: MaterialOption[] = [
  {
    id: 'melamina',
    label: 'Melamina 18mm (Mueblería)',
    category: 'carpentry',
    density: 0.72,
    usdPerKg: 1.8,
    co2PerKg: 0.85,
    cm3PerHour: 900,
    machineUsdPerHour: 14,
    color: '#d6c3a5',
    metalness: 0.05,
    roughness: 0.65,
  },
  {
    id: 'mdf',
    label: 'MDF (CNC / Carpintería)',
    category: 'carpentry',
    density: 0.75,
    usdPerKg: 1.3,
    co2PerKg: 0.75,
    cm3PerHour: 1100,
    machineUsdPerHour: 12,
    color: '#b89670',
    metalness: 0.0,
    roughness: 0.85,
  },
  {
    id: 'pino',
    label: 'Madera de Pino',
    category: 'carpentry',
    density: 0.55,
    usdPerKg: 2.2,
    co2PerKg: 0.45,
    cm3PerHour: 800,
    machineUsdPerHour: 15,
    color: '#d9a66c',
    metalness: 0.0,
    roughness: 0.78,
  },
  {
    id: 'carton_corrugado',
    label: 'Cartón Corrugado (Packaging)',
    category: 'packaging',
    density: 0.35,
    usdPerKg: 1.4,
    co2PerKg: 0.9,
    cm3PerHour: 2400,
    machineUsdPerHour: 10,
    color: '#c59b6d',
    metalness: 0.0,
    roughness: 0.92,
  },
  {
    id: 'pla',
    label: 'PLA (Impresión 3D FDM)',
    category: '3d_print',
    density: 1.24,
    usdPerKg: 22,
    co2PerKg: 2.8,
    cm3PerHour: 18,
    machineUsdPerHour: 1.8,
    color: '#38bdf8',
    metalness: 0.1,
    roughness: 0.4,
  },
  {
    id: 'petg',
    label: 'PETG (Impresión Técnica)',
    category: '3d_print',
    density: 1.27,
    usdPerKg: 26,
    co2PerKg: 3.1,
    cm3PerHour: 15,
    machineUsdPerHour: 2.0,
    color: '#22d3ee',
    metalness: 0.15,
    roughness: 0.3,
  },
  {
    id: 'abs',
    label: 'ABS (Repuestos Industriales)',
    category: '3d_print',
    density: 1.04,
    usdPerKg: 28,
    co2PerKg: 3.6,
    cm3PerHour: 14,
    machineUsdPerHour: 2.5,
    color: '#475569',
    metalness: 0.1,
    roughness: 0.45,
  },
  {
    id: 'resina',
    label: 'Resina UV (Joyería / Dental)',
    category: '3d_print',
    density: 1.18,
    usdPerKg: 65,
    co2PerKg: 4.5,
    cm3PerHour: 22,
    machineUsdPerHour: 4.0,
    color: '#a78bfa',
    metalness: 0.05,
    roughness: 0.2,
  },
  {
    id: 'acero',
    label: 'Acero al Carbono (CNC)',
    category: 'metal',
    density: 7.85,
    usdPerKg: 3.5,
    co2PerKg: 2.1,
    cm3PerHour: 45,
    machineUsdPerHour: 38,
    color: '#94a3b8',
    metalness: 0.85,
    roughness: 0.3,
  },
  {
    id: 'aluminio',
    label: 'Aluminio 6061 (Robótica)',
    category: 'metal',
    density: 2.7,
    usdPerKg: 7.5,
    co2PerKg: 9.2,
    cm3PerHour: 120,
    machineUsdPerHour: 35,
    color: '#cbd5e1',
    metalness: 0.9,
    roughness: 0.25,
  },
];

interface VolumeTier {
  quantity: number;
  discount_pct: number;
  unit_retail_usd: number;
  total_retail_usd: number;
  total_retail_uyu: number;
}

interface DfmSummary {
  score: number;
  grade: 'verde' | 'amarillo' | 'rojo';
  fitsBambu256: boolean;
  fitsPrusa220: boolean;
  fitsLarge300: boolean;
  warnings: string[];
}

interface CutListSummary {
  sheetsRequired: number;
  utilizationPct: number;
  wastePct: number;
  csv?: string;
  fullUnlocked: boolean;
}

interface QuoteResult {
  volumeCm3: number;
  massGramsTotal: number;
  machineTimeMinUnit: number;
  totalCostUsd: number;
  totalRetailUsd: number;
  totalRetailUyu: number;
  co2GramsTotal: number;
  isWatertight: boolean;
  volumeTiers: VolumeTier[];
  dfm: DfmSummary;
  geometrySha256?: string;
  latencyUs?: number;
  source: 'rust-kernel3d' | 'browser-preview-estimate';
}

const DEFAULT_GEO: ConfiguratorGeometry = {
  type: 'hollow_box',
  width: 800,
  depth: 550,
  height: 750,
  wallThickness: 18,
  radius: 30,
  rBase: 35,
  rTip: 10,
  rMajor: 40,
  rMinor: 10,
  teeth: 18,
  moduleMm: 2.5,
  boreRadius: 6,
};

const PRESETS = [
  {
    id: 'mueble',
    label: 'Módulo Melamina',
    material: 'melamina',
    quantity: 1,
    icon: <Box className="h-4 w-4" />,
    geometry: {
      ...DEFAULT_GEO,
      type: 'hollow_box' as PrimitiveType,
      width: 800,
      depth: 550,
      height: 750,
      wallThickness: 18,
    },
  },
  {
    id: 'packaging',
    label: 'Caja Packaging',
    material: 'carton_corrugado',
    quantity: 100,
    icon: <Package className="h-4 w-4" />,
    geometry: {
      ...DEFAULT_GEO,
      type: 'hollow_box' as PrimitiveType,
      width: 320,
      depth: 240,
      height: 140,
      wallThickness: 4,
    },
  },
  {
    id: 'engranaje',
    label: 'Engranaje Repuesto',
    material: 'abs',
    quantity: 5,
    icon: <Settings2 className="h-4 w-4" />,
    geometry: {
      ...DEFAULT_GEO,
      type: 'gear' as PrimitiveType,
      teeth: 20,
      moduleMm: 2.5,
      height: 14,
      boreRadius: 6,
    },
  },
  {
    id: 'pieza_cnc',
    label: 'Cilindro Aluminio',
    material: 'aluminio',
    quantity: 4,
    icon: <Factory className="h-4 w-4" />,
    geometry: { ...DEFAULT_GEO, type: 'cylinder' as PrimitiveType, radius: 35, height: 90 },
  },
];

const EXPORT_FORMATS: {
  id: 'glb' | 'stl' | 'obj' | 'svg' | '3mf' | 'dxf';
  label: string;
  proOnly: boolean;
}[] = [
  { id: 'glb', label: '.glb', proOnly: false },
  { id: 'stl', label: '.stl', proOnly: false },
  { id: 'obj', label: '.obj', proOnly: false },
  { id: 'svg', label: '.svg', proOnly: false },
  { id: '3mf', label: '.3mf', proOnly: true },
  { id: 'dxf', label: '.dxf', proOnly: true },
];

function buildPrimitivePayload(g: ConfiguratorGeometry) {
  switch (g.type) {
    case 'box3d':
      return { type: 'box3d', width: g.width, depth: g.depth, height: g.height };
    case 'hollow_box':
      return {
        type: 'hollow_box',
        width: g.width,
        depth: g.depth,
        height: g.height,
        wall_thickness: Math.min(g.wallThickness, g.width * 0.4, g.depth * 0.4, g.height * 0.8),
      };
    case 'cylinder':
      return { type: 'cylinder', radius: g.radius, height: g.height, segments: 32 };
    case 'cone':
      return { type: 'cone', r_base: g.rBase, r_tip: g.rTip, height: g.height, segments: 32 };
    case 'sphere':
      return { type: 'sphere', radius: g.radius, stacks: 16, slices: 32 };
    case 'torus':
      return {
        type: 'torus',
        r_major: g.rMajor,
        r_minor: Math.min(g.rMinor, g.rMajor * 0.8),
        u_seg: 32,
        v_seg: 16,
      };
    case 'gear':
      return {
        type: 'gear',
        teeth: g.teeth,
        module_mm: g.moduleMm,
        height: g.height,
        bore_radius: Math.min(g.boreRadius, (0.5 * g.moduleMm * g.teeth - 1.25 * g.moduleMm) * 0.7),
      };
  }
}

function estimateVolumeCm3(g: ConfiguratorGeometry): number {
  switch (g.type) {
    case 'box3d':
      return (g.width * g.depth * g.height) / 1000;
    case 'hollow_box': {
      const t = Math.min(g.wallThickness, g.width * 0.4, g.depth * 0.4, g.height * 0.8);
      return (
        Math.max(
          1,
          g.width * g.depth * g.height -
            Math.max(0, g.width - 2 * t) * Math.max(0, g.depth - 2 * t) * Math.max(0, g.height - t)
        ) / 1000
      );
    }
    case 'cylinder':
      return (Math.PI * g.radius * g.radius * g.height) / 1000;
    case 'cone':
      return (
        (((Math.PI * g.height) / 3) * (g.rBase * g.rBase + g.rBase * g.rTip + g.rTip * g.rTip)) /
        1000
      );
    case 'sphere':
      return ((4 / 3) * Math.PI * g.radius * g.radius * g.radius) / 1000;
    case 'torus':
      return (2 * Math.PI * Math.PI * g.rMajor * g.rMinor * g.rMinor) / 1000;
    case 'gear': {
      const pitchR = 0.5 * g.moduleMm * g.teeth;
      const bore = Math.min(g.boreRadius, Math.max(0, pitchR - 1.25 * g.moduleMm) * 0.7);
      return (Math.PI * (pitchR * pitchR - bore * bore) * g.height) / 1000;
    }
  }
}

function bboxOf(g: ConfiguratorGeometry): [number, number, number] {
  switch (g.type) {
    case 'box3d':
    case 'hollow_box':
      return [g.width, g.depth, g.height];
    case 'cylinder':
      return [g.radius * 2, g.radius * 2, g.height];
    case 'cone': {
      const m = Math.max(g.rBase, g.rTip) * 2;
      return [m, m, g.height];
    }
    case 'sphere':
      return [g.radius * 2, g.radius * 2, g.radius * 2];
    case 'torus': {
      const d = (g.rMajor + g.rMinor) * 2;
      return [d, d, g.rMinor * 2];
    }
    case 'gear': {
      const d = g.teeth * g.moduleMm + g.moduleMm * 2;
      return [d, d, g.height];
    }
  }
}

function downloadBase64File(base64: string, filename: string) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const blob = new Blob([bytes], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function downloadTextFile(text: string, filename: string, mime = 'text/csv') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Kernel3DConfigurator() {
  const [partName, setPartName] = useState('modulo_byebut');
  const [geometry, setGeometry] = useState<ConfiguratorGeometry>(DEFAULT_GEO);
  const [materialId, setMaterialId] = useState('melamina');
  const [quantity, setQuantity] = useState(1);
  const [infillRatio, setInfillRatio] = useState(0.25);
  const [marginRatio, setMarginRatio] = useState(0.45);
  const [fxUyu, setFxUyu] = useState(40);
  const [planTier, setPlanTier] = useState<'free' | 'pro'>('free');
  const [quote, setQuote] = useState<QuoteResult | null>(null);
  const [cutlist, setCutlist] = useState<CutListSummary | null>(null);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [exportingFmt, setExportingFmt] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Hydrate shareable URL params on first mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const p = new URLSearchParams(window.location.search);
    const t = p.get('t') as PrimitiveType | null;
    if (t && ['hollow_box', 'box3d', 'cylinder', 'cone', 'sphere', 'torus', 'gear'].includes(t)) {
      setGeometry((prev) => ({
        ...prev,
        type: t,
        width: Number(p.get('w')) || prev.width,
        depth: Number(p.get('d')) || prev.depth,
        height: Number(p.get('h')) || prev.height,
        wallThickness: Number(p.get('wall')) || prev.wallThickness,
        teeth: Number(p.get('teeth')) || prev.teeth,
        moduleMm: Number(p.get('mod')) || prev.moduleMm,
        radius: Number(p.get('r')) || prev.radius,
      }));
    }
    const m = p.get('m');
    if (m && MATERIALS.some((x) => x.id === m)) setMaterialId(m);
    const q = Number(p.get('q'));
    if (q > 0) setQuantity(q);
    const n = p.get('n');
    if (n) setPartName(n);
  }, []);

  const selectedMaterial = useMemo(
    () => MATERIALS.find((m) => m.id === materialId) ?? MATERIALS[0],
    [materialId]
  );

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const p = new URLSearchParams({
      n: partName,
      t: geometry.type,
      w: String(geometry.width),
      d: String(geometry.depth),
      h: String(geometry.height),
      wall: String(geometry.wallThickness),
      m: materialId,
      q: String(quantity),
    });
    if (geometry.type === 'gear') {
      p.set('teeth', String(geometry.teeth));
      p.set('mod', String(geometry.moduleMm));
    }
    return `${window.location.origin}${window.location.pathname}?${p.toString()}`;
  }, [partName, geometry, materialId, quantity]);

  const localFallbackQuote = useCallback((): QuoteResult => {
    const rawVol = estimateVolumeCm3(geometry);
    const effVol = selectedMaterial.category === '3d_print' ? rawVol * infillRatio : rawVol;
    const massUnitG = effVol * selectedMaterial.density;
    const massUnitKg = massUnitG / 1000;
    const matCost = massUnitKg * selectedMaterial.usdPerKg;
    const timeHours = Math.max(0.02, effVol / selectedMaterial.cm3PerHour);
    const machineCost = timeHours * selectedMaterial.machineUsdPerHour;
    const unitCost = matCost + machineCost;
    const unitRetail = unitCost / Math.max(0.1, 1 - marginRatio);
    const [sx, sy, sz] = bboxOf(geometry);
    const fitsPrusa220 = sx <= 220 && sy <= 220 && sz <= 250;
    const fitsBambu256 = sx <= 256 && sy <= 256 && sz <= 256;
    const fitsLarge300 = sx <= 300 && sy <= 300 && sz <= 350;
    const warnings: string[] = [];
    let score = 100;
    if (geometry.type === 'hollow_box' && geometry.wallThickness < 1.2) {
      score -= 25;
      warnings.push(`Pared fina (${geometry.wallThickness} mm < 1.2 mm recomendado FDM).`);
    }
    if (!fitsLarge300 && selectedMaterial.category === '3d_print') {
      score -= 15;
      warnings.push('Supera cama de 300×300×350 mm; considerar dividir o CNC.');
    }
    const grade = score >= 85 ? 'verde' : score >= 60 ? 'amarillo' : 'rojo';
    const volumeTiers: VolumeTier[] = (
      [
        [1, 0],
        [10, 0.08],
        [50, 0.16],
        [100, 0.22],
        [500, 0.3],
      ] as [number, number][]
    ).map(([tq, disc]) => {
      const u = unitRetail * (1 - disc);
      const t = u * tq;
      return {
        quantity: tq,
        discount_pct: disc * 100,
        unit_retail_usd: Number(u.toFixed(2)),
        total_retail_usd: Number(t.toFixed(2)),
        total_retail_uyu: Number((t * fxUyu).toFixed(0)),
      };
    });

    return {
      volumeCm3: Number(effVol.toFixed(2)),
      massGramsTotal: Number((massUnitG * quantity).toFixed(1)),
      machineTimeMinUnit: Number((timeHours * 60).toFixed(1)),
      totalCostUsd: Number((unitCost * quantity).toFixed(2)),
      totalRetailUsd: Number((unitRetail * quantity).toFixed(2)),
      totalRetailUyu: Number((unitRetail * quantity * fxUyu).toFixed(0)),
      co2GramsTotal: Number((massUnitKg * quantity * selectedMaterial.co2PerKg * 1000).toFixed(1)),
      isWatertight: true,
      volumeTiers,
      dfm: { score, grade, fitsPrusa220, fitsBambu256, fitsLarge300, warnings },
      source: 'browser-preview-estimate',
    };
  }, [geometry, selectedMaterial, infillRatio, marginRatio, quantity, fxUyu]);

  // Fetch live Rust quote + DFM
  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/kernel3d/quote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: partName || 'byebut_part',
            primitive: buildPrimitivePayload(geometry),
            quote: {
              material: materialId,
              quantity,
              infill_ratio: selectedMaterial.category === '3d_print' ? infillRatio : 1.0,
              margin_ratio: marginRatio,
              fx_uyu_per_usd: fxUyu,
            },
          }),
        });
        if (!res.ok) throw new Error('offline');
        const data = await res.json();
        const q = data.quote;
        const m = data.metrics;
        const dfmRaw = data.dfm;
        const beds: { fits: boolean }[] = dfmRaw?.bed_fits ?? [];
        setQuote({
          volumeCm3: Number((q?.effective_volume_cm3_unit ?? m?.volume_cm3 ?? 0).toFixed(2)),
          massGramsTotal: Number((q?.mass_grams_total ?? 0).toFixed(1)),
          machineTimeMinUnit: Number((q?.machine_time_min_unit ?? 0).toFixed(1)),
          totalCostUsd: Number((q?.total_cost_usd ?? 0).toFixed(2)),
          totalRetailUsd: Number((q?.total_retail_usd ?? 0).toFixed(2)),
          totalRetailUyu: Number((q?.total_retail_uyu ?? 0).toFixed(0)),
          co2GramsTotal: Number((q?.co2_grams_total ?? 0).toFixed(1)),
          isWatertight: Boolean(m?.is_watertight),
          volumeTiers: q?.volume_tiers ?? [],
          dfm: {
            score: dfmRaw?.score ?? 100,
            grade: dfmRaw?.grade ?? 'verde',
            fitsPrusa220: Boolean(beds[0]?.fits),
            fitsBambu256: Boolean(beds[1]?.fits),
            fitsLarge300: Boolean(beds[2]?.fits),
            warnings: (dfmRaw?.checks ?? [])
              .filter((c: { status: string }) => c.status !== 'ok')
              .map((c: { message: string }) => c.message),
          },
          geometrySha256: m?.geometry_sha256,
          latencyUs: data.latency_us,
          source: 'rust-kernel3d',
        });
      } catch {
        setQuote(localFallbackQuote());
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [
    partName,
    geometry,
    materialId,
    quantity,
    infillRatio,
    marginRatio,
    fxUyu,
    selectedMaterial,
    localFallbackQuote,
  ]);

  // Fetch cutlist for sheet-goods (carpentry / packaging)
  useEffect(() => {
    if (geometry.type !== 'hollow_box' && geometry.type !== 'box3d') {
      setCutlist(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/kernel3d/cutlist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-byebut-tier': planTier },
          body: JSON.stringify({ primitive: buildPrimitivePayload(geometry), quantity }),
        });
        if (!res.ok) throw new Error('offline');
        const data = await res.json();
        setCutlist({
          sheetsRequired: data.cutlist?.sheets_required ?? 1,
          utilizationPct: data.cutlist?.utilization_pct ?? 0,
          wastePct: data.cutlist?.waste_pct ?? 0,
          csv: data.cutlist?.csv,
          fullUnlocked: Boolean(data.full_unlocked),
        });
      } catch {
        const areaM2 =
          ((geometry.width * geometry.depth +
            2 * geometry.width * geometry.height +
            2 * geometry.depth * geometry.height) *
            quantity) /
          1_000_000;
        const sheetM2 = (2750 * 1830) / 1_000_000;
        const sheets = Math.max(1, Math.ceil(areaM2 / sheetM2));
        const util = Math.min(98, (areaM2 / (sheets * sheetM2)) * 100);
        setCutlist({
          sheetsRequired: sheets,
          utilizationPct: Number(util.toFixed(1)),
          wastePct: Number((100 - util).toFixed(1)),
          fullUnlocked: planTier === 'pro',
        });
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [geometry, quantity, planTier]);

  const handleExport = async (format: 'glb' | 'stl' | 'obj' | 'dxf' | 'svg' | '3mf') => {
    setExportingFmt(format);
    setExportStatus(null);
    try {
      const res = await fetch('/api/kernel3d/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-byebut-tier': planTier },
        body: JSON.stringify({
          name: partName || 'byebut_part',
          primitive: buildPrimitivePayload(geometry),
          format,
          strict: true,
          metallic: selectedMaterial.metalness,
          roughness: selectedMaterial.roughness,
          quote: {
            material: materialId,
            quantity,
            infill_ratio: selectedMaterial.category === '3d_print' ? infillRatio : 1.0,
            margin_ratio: marginRatio,
            fx_uyu_per_usd: fxUyu,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setExportStatus(
          res.status === 402
            ? `🔒 ${data.message} Cambiá a modo Pro arriba para probar la descarga.`
            : data.error === 'SIDECAR_OFFLINE'
              ? `Para descargar .${format.toUpperCase()} real, levantá rust-media-sidecar en :8083.`
              : data.message || 'Error al exportar.'
        );
      } else {
        if (data.download_base64) {
          downloadBase64File(data.download_base64, `${partName || 'byebut_part'}.${format}`);
        }
        setExportStatus(
          `Descargado .${format.toUpperCase()} (${data.byte_size} bytes, ${data.evaluation?.latency_us} µs).`
        );
      }
    } catch {
      setExportStatus('No se pudo conectar con /api/kernel3d/generate.');
    } finally {
      setExportingFmt(null);
    }
  };

  const activeQuote = quote ?? localFallbackQuote();

  const handleCopyShareLink = async () => {
    if (!shareUrl) return;
    await navigator.clipboard?.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const whatsappHref = useMemo(() => {
    const msg = [
      `Hola! Te paso cotización de *${partName}* (ByeBut Kernel 3D):`,
      `• Material: ${selectedMaterial.label}`,
      `• Cantidad: ${quantity} u.`,
      `• Precio sugerido: USD ${activeQuote.totalRetailUsd.toFixed(2)} (≈ $U ${activeQuote.totalRetailUyu.toLocaleString('es-UY')})`,
      `• Volumen u.: ${activeQuote.volumeCm3} cm³ | Peso total: ${activeQuote.massGramsTotal} g`,
      `• CO₂ estimado: ${activeQuote.co2GramsTotal} g | DFM: ${activeQuote.dfm.score}/100 (${activeQuote.dfm.grade})`,
      activeQuote.geometrySha256
        ? `• Huella SHA-256: ${activeQuote.geometrySha256.slice(0, 12)}`
        : '',
      `• Ver 3D: ${shareUrl}`,
    ]
      .filter(Boolean)
      .join('\n');
    return `https://wa.me/?text=${encodeURIComponent(msg)}`;
  }, [partName, selectedMaterial, quantity, activeQuote, shareUrl]);

  const updateGeo = <K extends keyof ConfiguratorGeometry>(
    key: K,
    value: ConfiguratorGeometry[K]
  ) => {
    setGeometry((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-medium text-sky-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Motor propio clean-room · Cero GPU · Cero GPL
          </span>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Configurador 3D & Cotizador en Vivo
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
            Reemplazá flujos lentos de AutoCAD / SketchUp / Slicers: configurá, verificá
            imprimibilidad (DFM), calculá placas de melamina 2750×1830 mm y cotizá en{' '}
            <span className="font-medium text-slate-200">USD / UYU</span> en segundos.
          </p>
        </div>

        {/* Presets + Tier Toggle */}
        <div className="flex flex-wrap items-center gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => {
                setPartName(p.id);
                setGeometry(p.geometry);
                setMaterialId(p.material);
                setQuantity(p.quantity);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-sky-500/60 hover:bg-slate-800"
            >
              {p.icon}
              {p.label}
            </button>
          ))}
          <div className="ml-1 inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-[11px]">
            <button
              onClick={() => setPlanTier('free')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${planTier === 'free' ? 'bg-slate-700 text-white' : 'text-slate-400'}`}
            >
              Free
            </button>
            <button
              onClick={() => setPlanTier('pro')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${planTier === 'pro' ? 'bg-sky-500 text-slate-950' : 'text-slate-400'}`}
            >
              Pro
            </button>
          </div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: 3D Preview + Export Bar + Cutlist + Volume Table */}
        <div className="space-y-4 lg:col-span-7">
          <Kernel3DCanvas
            geometry={geometry}
            color={selectedMaterial.color}
            metalness={selectedMaterial.metalness}
            roughness={selectedMaterial.roughness}
          />

          {/* Export + Share + WhatsApp */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Exportar producción (Bambu Studio / Prusa / CNC / AutoCAD)
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                <Cpu className="h-3.5 w-3.5" />
                {activeQuote.source === 'rust-kernel3d'
                  ? `Rust live (${activeQuote.latencyUs ?? 0} µs)`
                  : 'Estimación local (sidecar offline)'}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {EXPORT_FORMATS.map(({ id, label, proOnly }) => {
                const locked = proOnly && planTier === 'free';
                return (
                  <button
                    key={id}
                    disabled={exportingFmt !== null}
                    onClick={() => handleExport(id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold uppercase transition disabled:opacity-50 ${
                      locked
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                        : 'border-slate-700 bg-slate-800 text-slate-100 hover:border-sky-500 hover:bg-sky-500/20'
                    }`}
                  >
                    {exportingFmt === id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : locked ? (
                      <Lock className="h-3 w-3 text-amber-400" />
                    ) : (
                      <Download className="h-3.5 w-3.5 text-sky-400" />
                    )}
                    {label}
                    {proOnly && <span className="text-[9px] opacity-80">PRO</span>}
                  </button>
                );
              })}

              <button
                onClick={handleCopyShareLink}
                className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-sky-500"
              >
                <Link2 className="h-3.5 w-3.5 text-sky-400" />
                {copiedLink ? 'Link copiado' : 'Copiar link'}
              </button>

              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp
              </a>
            </div>
            {exportStatus && (
              <p className="mt-3 rounded-lg border border-slate-700/80 bg-slate-950/70 px-3 py-2 font-mono text-[11px] text-sky-300">
                {exportStatus}
              </p>
            )}
          </div>

          {/* Volume Pricing Table + Cutlist Grid */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Precios por volumen
              </div>
              <div className="space-y-1.5 text-xs">
                {activeQuote.volumeTiers.map((t) => (
                  <button
                    key={t.quantity}
                    onClick={() => setQuantity(t.quantity)}
                    className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 transition ${
                      quantity === t.quantity
                        ? 'border-sky-500/60 bg-sky-500/10 text-white'
                        : 'border-slate-800 bg-slate-950/50 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <span className="font-mono">
                      {t.quantity} u.{' '}
                      {t.discount_pct > 0 && (
                        <span className="text-[10px] text-emerald-400">-{t.discount_pct}%</span>
                      )}
                    </span>
                    <span className="font-semibold">
                      USD {t.total_retail_usd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {cutlist && (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <Scissors className="h-3.5 w-3.5 text-sky-400" />
                    Despiece placa 2750×1830 mm
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2">
                    <div className="text-slate-400">Placas</div>
                    <div className="mt-0.5 text-lg font-bold text-white">
                      {cutlist.sheetsRequired}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2">
                    <div className="text-slate-400">Uso</div>
                    <div className="mt-0.5 text-lg font-bold text-emerald-400">
                      {cutlist.utilizationPct}%
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2">
                    <div className="text-slate-400">Merma</div>
                    <div className="mt-0.5 text-lg font-bold text-amber-300">
                      {cutlist.wastePct}%
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => {
                    if (planTier === 'free') {
                      setExportStatus(
                        "🔒 El CSV de escuadradora / nesting requiere plan Pro. Activá 'Pro' arriba."
                      );
                      return;
                    }
                    if (cutlist.csv) downloadTextFile(cutlist.csv, `${partName}_despiece.csv`);
                  }}
                  className={`mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                    planTier === 'free'
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                      : 'border-sky-500/40 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
                  }`}
                >
                  {planTier === 'free' ? (
                    <Lock className="h-3 w-3" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  Exportar CSV de cortes {planTier === 'free' ? '(PRO)' : ''}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right: Quote Hero + DFM + Controls */}
        <div className="space-y-4 lg:col-span-5">
          {/* Quote Hero Card */}
          <div className="rounded-2xl border border-sky-500/30 bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950/40 p-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-xs font-medium uppercase tracking-wider text-sky-400">
                  Precio sugerido ({quantity} {quantity === 1 ? 'unidad' : 'unidades'})
                </div>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
                  <span className="text-3xl font-bold text-white">
                    USD{' '}
                    {activeQuote.totalRetailUsd.toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                    })}
                  </span>
                  <span className="text-sm font-medium text-emerald-300">
                    ≈ $U {activeQuote.totalRetailUyu.toLocaleString('es-UY')}
                  </span>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Watertight
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
              <MetricBox label="Volumen u." value={`${activeQuote.volumeCm3} cm³`} />
              <MetricBox
                label="Peso total"
                value={
                  activeQuote.massGramsTotal >= 1000
                    ? `${(activeQuote.massGramsTotal / 1000).toFixed(2)} kg`
                    : `${activeQuote.massGramsTotal} g`
                }
              />
              <MetricBox label="Máquina u." value={`${activeQuote.machineTimeMinUnit} min`} />
              <MetricBox
                label="CO₂"
                icon={<Leaf className="h-3 w-3 text-emerald-400" />}
                value={
                  activeQuote.co2GramsTotal >= 1000
                    ? `${(activeQuote.co2GramsTotal / 1000).toFixed(2)} kg`
                    : `${activeQuote.co2GramsTotal} g`
                }
              />
            </div>

            {/* DFM / Printability Strip */}
            <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-300">Printability / DFM Score</span>
                <span
                  className={`rounded-full px-2 py-0.5 font-bold uppercase ${
                    activeQuote.dfm.grade === 'verde'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : activeQuote.dfm.grade === 'amarillo'
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {activeQuote.dfm.score}/100 · {activeQuote.dfm.grade}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <BedPill label="Prusa 220" ok={activeQuote.dfm.fitsPrusa220} />
                <BedPill label="Bambu 256" ok={activeQuote.dfm.fitsBambu256} />
                <BedPill label="Gran formato 300" ok={activeQuote.dfm.fitsLarge300} />
              </div>
              {activeQuote.dfm.warnings.map((w, i) => (
                <div key={i} className="mt-1.5 text-amber-300">
                  ⚠ {w}
                </div>
              ))}
            </div>

            {activeQuote.geometrySha256 && (
              <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-1.5 font-mono text-[10px] text-slate-400">
                <Fingerprint className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                <span className="truncate">SHA-256: {activeQuote.geometrySha256}</span>
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="kernel3d-part-name"
                  className="text-[11px] font-medium text-slate-400"
                >
                  Nombre de pieza
                </label>
                <input
                  id="kernel3d-part-name"
                  name="part-name"
                  value={partName}
                  onChange={(e) => setPartName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label
                  htmlFor="kernel3d-geometry-type"
                  className="text-[11px] font-medium text-slate-400"
                >
                  Geometría
                </label>
                <select
                  id="kernel3d-geometry-type"
                  name="geometry-type"
                  value={geometry.type}
                  onChange={(e) => updateGeo('type', e.target.value as PrimitiveType)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-sky-500"
                >
                  <option value="hollow_box">Caja / Módulo Hueco</option>
                  <option value="box3d">Bloque Sólido</option>
                  <option value="gear">Engranaje Paramétrico</option>
                  <option value="cylinder">Cilindro</option>
                  <option value="cone">Cono / Tronco</option>
                  <option value="sphere">Esfera</option>
                  <option value="torus">Toroide / Junta</option>
                </select>
              </div>
            </div>

            <div className="space-y-3 border-t border-slate-800 pt-3">
              {(geometry.type === 'box3d' || geometry.type === 'hollow_box') && (
                <>
                  <Slider
                    label="Ancho (mm)"
                    value={geometry.width}
                    min={40}
                    max={2000}
                    step={10}
                    onChange={(v) => updateGeo('width', v)}
                  />
                  <Slider
                    label="Profundidad (mm)"
                    value={geometry.depth}
                    min={40}
                    max={1200}
                    step={10}
                    onChange={(v) => updateGeo('depth', v)}
                  />
                  <Slider
                    label="Alto (mm)"
                    value={geometry.height}
                    min={40}
                    max={2400}
                    step={10}
                    onChange={(v) => updateGeo('height', v)}
                  />
                  {geometry.type === 'hollow_box' && (
                    <Slider
                      label="Espesor pared (mm)"
                      value={geometry.wallThickness}
                      min={1}
                      max={40}
                      step={0.5}
                      onChange={(v) => updateGeo('wallThickness', v)}
                    />
                  )}
                </>
              )}
              {geometry.type === 'cylinder' && (
                <>
                  <Slider
                    label="Radio (mm)"
                    value={geometry.radius}
                    min={5}
                    max={200}
                    step={1}
                    onChange={(v) => updateGeo('radius', v)}
                  />
                  <Slider
                    label="Alto (mm)"
                    value={geometry.height}
                    min={10}
                    max={500}
                    step={5}
                    onChange={(v) => updateGeo('height', v)}
                  />
                </>
              )}
              {geometry.type === 'cone' && (
                <>
                  <Slider
                    label="Radio base (mm)"
                    value={geometry.rBase}
                    min={5}
                    max={200}
                    step={1}
                    onChange={(v) => updateGeo('rBase', v)}
                  />
                  <Slider
                    label="Radio punta (mm)"
                    value={geometry.rTip}
                    min={0}
                    max={150}
                    step={1}
                    onChange={(v) => updateGeo('rTip', v)}
                  />
                  <Slider
                    label="Alto (mm)"
                    value={geometry.height}
                    min={10}
                    max={400}
                    step={5}
                    onChange={(v) => updateGeo('height', v)}
                  />
                </>
              )}
              {geometry.type === 'sphere' && (
                <Slider
                  label="Radio (mm)"
                  value={geometry.radius}
                  min={5}
                  max={250}
                  step={5}
                  onChange={(v) => updateGeo('radius', v)}
                />
              )}
              {geometry.type === 'torus' && (
                <>
                  <Slider
                    label="Radio mayor (mm)"
                    value={geometry.rMajor}
                    min={15}
                    max={200}
                    step={1}
                    onChange={(v) => updateGeo('rMajor', v)}
                  />
                  <Slider
                    label="Radio menor (mm)"
                    value={geometry.rMinor}
                    min={3}
                    max={60}
                    step={1}
                    onChange={(v) => updateGeo('rMinor', v)}
                  />
                </>
              )}
              {geometry.type === 'gear' && (
                <>
                  <Slider
                    label="Dientes"
                    value={geometry.teeth}
                    min={6}
                    max={48}
                    step={1}
                    onChange={(v) => updateGeo('teeth', v)}
                  />
                  <Slider
                    label="Módulo (mm)"
                    value={geometry.moduleMm}
                    min={1}
                    max={8}
                    step={0.5}
                    onChange={(v) => updateGeo('moduleMm', v)}
                  />
                  <Slider
                    label="Espesor (mm)"
                    value={geometry.height}
                    min={4}
                    max={60}
                    step={1}
                    onChange={(v) => updateGeo('height', v)}
                  />
                  <Slider
                    label="Radio eje (mm)"
                    value={geometry.boreRadius}
                    min={0}
                    max={20}
                    step={1}
                    onChange={(v) => updateGeo('boreRadius', v)}
                  />
                </>
              )}
            </div>

            <div className="space-y-3 border-t border-slate-800 pt-3">
              <div>
                <label
                  htmlFor="kernel3d-material"
                  className="text-[11px] font-medium text-slate-400"
                >
                  Material
                </label>
                <select
                  id="kernel3d-material"
                  name="material"
                  value={materialId}
                  onChange={(e) => setMaterialId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-sky-500"
                >
                  {MATERIALS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} — USD {m.usdPerKg}/kg
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label
                    htmlFor="kernel3d-quantity"
                    className="text-[11px] font-medium text-slate-400"
                  >
                    Cantidad
                  </label>
                  <input
                    id="kernel3d-quantity"
                    name="quantity"
                    type="number"
                    min={1}
                    max={10000}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="kernel3d-margin-pct"
                    className="text-[11px] font-medium text-slate-400"
                  >
                    Margen %
                  </label>
                  <input
                    id="kernel3d-margin-pct"
                    name="margin-pct"
                    type="number"
                    min={0}
                    max={85}
                    value={Math.round(marginRatio * 100)}
                    onChange={(e) =>
                      setMarginRatio(
                        Math.min(0.85, Math.max(0, (Number(e.target.value) || 0) / 100))
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="kernel3d-fx-uyu"
                    className="text-[11px] font-medium text-slate-400"
                  >
                    UYU / USD
                  </label>
                  <input
                    id="kernel3d-fx-uyu"
                    name="fx-uyu"
                    type="number"
                    min={1}
                    value={fxUyu}
                    onChange={(e) => setFxUyu(Math.max(1, Number(e.target.value) || 40))}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
              </div>
              {selectedMaterial.category === '3d_print' && (
                <Slider
                  label="Relleno 3D (%)"
                  value={Math.round(infillRatio * 100)}
                  min={15}
                  max={100}
                  step={5}
                  onChange={(v) => setInfillRatio(v / 100)}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function MetricBox({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
      <div className="flex items-center gap-1 text-slate-400">
        {icon}
        {label}
      </div>
      <div className="mt-0.5 font-semibold text-white">{value}</div>
    </div>
  );
}

function BedPill({ label, ok }: { label: string; ok: boolean }) {
  return (
    <span
      className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${
        ok
          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
          : 'border-slate-700 bg-slate-900 text-slate-500 line-through'
      }`}
    >
      {label}
    </span>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  const slug = label
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return (
    <div>
      <div className="mb-1 flex justify-between text-[11px]">
        <span className="text-slate-400">{label}</span>
        <span className="font-mono font-medium text-slate-100">{value}</span>
      </div>
      <input
        id={`kernel3d-${slug}`}
        name={slug}
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-sky-400"
      />
    </div>
  );
}
