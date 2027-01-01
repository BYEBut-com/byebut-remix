import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type MaterialPreset = 'glossy' | 'matte' | 'metallic' | 'wireframe';

export interface Vec3Tuple extends Array<number> {
  0: number;
  1: number;
  2: number;
}

export type PrimitiveSpec =
  | { type: 'box3d'; width: number; depth: number; height: number }
  | { type: 'hollow_box'; width: number; depth: number; height: number; wall_thickness: number }
  | { type: 'cylinder'; radius: number; height: number; segments?: number }
  | { type: 'cone'; r_base: number; r_tip: number; height: number; segments?: number }
  | { type: 'sphere'; radius: number; stacks?: number; slices?: number }
  | { type: 'torus'; r_major: number; r_minor: number; u_seg?: number; v_seg?: number }
  | { type: 'extruded_polygon'; points: [number, number][]; height: number }
  | { type: 'gear'; teeth: number; module_mm: number; height: number; bore_radius?: number }
  | { type: 'composite'; parts: CompositePart[] };

export interface CompositePart {
  name?: string;
  primitive: PrimitiveSpec;
  translate: [number, number, number];
  rotate_deg: [number, number, number];
  scale: [number, number, number];
}

export interface EditablePart extends CompositePart {
  id: string;
  color: string;
  materialPreset: MaterialPreset;
  roughness: number;
  metalness: number;
  textureUrl?: string;
}

export interface BoundingBoxMM {
  min: [number, number, number];
  max: [number, number, number];
  size: [number, number, number];
  center: [number, number, number];
}

export interface ParsedModel {
  name: string;
  bbox: BoundingBoxMM;
  parts: EditablePart[];
  spec: PrimitiveSpec;
}

export const DEFAULT_PART_COLOR = '#38bdf8';

export const MATERIAL_PRESETS: Record<
  MaterialPreset,
  { roughness: number; metalness: number; wireframe: boolean }
> = {
  glossy: { roughness: 0.12, metalness: 0.1, wireframe: false },
  matte: { roughness: 0.88, metalness: 0.0, wireframe: false },
  metallic: { roughness: 0.25, metalness: 0.92, wireframe: false },
  wireframe: { roughness: 0.5, metalness: 0.1, wireframe: true },
};

function radToDeg(rad: number): number {
  const deg = (rad * 180) / Math.PI;
  return Number((((deg % 360) + 360) % 360).toFixed(2));
}

function roundMm(val: number): number {
  return Number(val.toFixed(2));
}

/**
 * Parses a GLB binary buffer into an editable spec with per-mesh TRS, color,
 * material properties, and overall bounding box in mm.
 */
export async function parseGlbToSpec(
  buffer: ArrayBuffer,
  modelName = 'modelo_lab'
): Promise<{ parsed: ParsedModel; scene: THREE.Group }> {
  const loader = new GLTFLoader();

  // parse() directo sobre el buffer: solo necesitamos geometría + materiales
  // (las texturas del GLB no se usan — cada mesh se convierte en primitiva
  // editable con color/material plano). Evita fetch(blob:) que falla en
  // entornos con blob URLs restringidas (preview proxies, algunos webviews).
  const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
    loader.parse(
      buffer,
      '',
      (result) => resolve(result),
      (err) => reject(err instanceof Error ? err : new Error('Error al parsear GLB'))
    );
  });

  const scene = gltf.scene;
  scene.updateMatrixWorld(true);

  const globalBox = new THREE.Box3().setFromObject(scene);
  if (globalBox.isEmpty()) {
    globalBox.set(new THREE.Vector3(-50, -50, -50), new THREE.Vector3(50, 50, 50));
  }

  const sizeVec = new THREE.Vector3();
  const centerVec = new THREE.Vector3();
  globalBox.getSize(sizeVec);
  globalBox.getCenter(centerVec);

  const bbox: BoundingBoxMM = {
    min: [roundMm(globalBox.min.x), roundMm(globalBox.min.y), roundMm(globalBox.min.z)],
    max: [roundMm(globalBox.max.x), roundMm(globalBox.max.y), roundMm(globalBox.max.z)],
    size: [roundMm(sizeVec.x), roundMm(sizeVec.y), roundMm(sizeVec.z)],
    center: [roundMm(centerVec.x), roundMm(centerVec.y), roundMm(centerVec.z)],
  };

  const parts: EditablePart[] = [];
  let meshIndex = 0;

  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    meshIndex += 1;

    const localBox = new THREE.Box3().setFromBufferAttribute(
      obj.geometry.attributes.position as THREE.BufferAttribute
    );
    const localSize = new THREE.Vector3();
    localBox.getSize(localSize);

    const w = Math.max(1, roundMm(localSize.x || 40));
    const h = Math.max(1, roundMm(localSize.y || 40));
    const d = Math.max(1, roundMm(localSize.z || 40));

    const pos = obj.position;
    const rot = obj.rotation;
    const scl = obj.scale;

    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    let color = DEFAULT_PART_COLOR;
    let roughness = 0.45;
    let metalness = 0.1;
    let materialPreset: MaterialPreset = 'glossy';

    if (mat instanceof THREE.MeshStandardMaterial) {
      color = `#${mat.color.getHexString()}`;
      roughness = Number(mat.roughness.toFixed(2));
      metalness = Number(mat.metalness.toFixed(2));
      if (mat.wireframe) {
        materialPreset = 'wireframe';
      } else if (metalness >= 0.65) {
        materialPreset = 'metallic';
      } else if (roughness >= 0.7) {
        materialPreset = 'matte';
      } else {
        materialPreset = 'glossy';
      }
    }

    parts.push({
      id: `part-${meshIndex}`,
      name: obj.name || `Parte ${meshIndex}`,
      primitive: { type: 'box3d', width: w, depth: d, height: h },
      translate: [roundMm(pos.x), roundMm(pos.y), roundMm(pos.z)],
      rotate_deg: [radToDeg(rot.x), radToDeg(rot.y), radToDeg(rot.z)],
      scale: [roundMm(scl.x || 1), roundMm(scl.y || 1), roundMm(scl.z || 1)],
      color,
      materialPreset,
      roughness,
      metalness,
    });
  });

  if (parts.length === 0) {
    parts.push({
      id: 'part-1',
      name: modelName,
      primitive: {
        type: 'box3d',
        width: Math.max(10, bbox.size[0]),
        depth: Math.max(10, bbox.size[2]),
        height: Math.max(10, bbox.size[1]),
      },
      translate: [0, 0, 0],
      rotate_deg: [0, 0, 0],
      scale: [1, 1, 1],
      color: DEFAULT_PART_COLOR,
      materialPreset: 'glossy',
      roughness: 0.45,
      metalness: 0.1,
    });
  }

  const spec: PrimitiveSpec = {
    type: 'composite',
    parts: parts.map(({ name, primitive, translate, rotate_deg, scale }) => ({
      name,
      primitive,
      translate,
      rotate_deg,
      scale,
    })),
  };

  return { parsed: { name: modelName, bbox, parts, spec }, scene };
}

/**
 * Converts EditablePart[] into a PrimitiveSpec::Composite payload compatible with byebut-kernel3d.
 */
export function partsToCompositeSpec(parts: EditablePart[]): PrimitiveSpec {
  return {
    type: 'composite',
    parts: parts.map((p) => ({
      name: p.name,
      primitive: p.primitive,
      translate: p.translate,
      rotate_deg: p.rotate_deg,
      scale: p.scale,
    })),
  };
}
