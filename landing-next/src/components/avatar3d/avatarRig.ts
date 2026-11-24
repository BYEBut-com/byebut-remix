/**
 * avatarRig — construcción procedural del avatar 3D de ByeBut.
 *
 * Robot mascota premium (grafito + esmeralda + dorado por defecto).
 * Todo es geometría Three.js generada en código: cero assets externos.
 *
 * `spec.palette` permite re-skinnear el rig (avatar forge por seed,
 * host del casino, verticales). Sin spec = paleta ByeBut original.
 *
 * El módulo NO importa `three` directamente: recibe el módulo como parámetro
 * (`T`) para que el componente pueda hacer `await import('three')` y mantener
 * el bundle principal liviano (mismo patrón que CasinoScene3D).
 */

import type * as THREE_TYPE from 'three';

export type ThreeModule = typeof THREE_TYPE;

/** Paleta parametrizable del rig — todos los campos son opcionales. */
export interface AvatarPalette {
  /** Casco/torso principal. Default 0x232a35 (grafito). */
  shell?: number;
  /** Partes oscuras (hombreras, cuello, antebrazo). Default 0x141a22. */
  shellDark?: number;
  /** Cara/visera. Default 0x1a2230. */
  face?: number;
  /** Acento metálico (visor, cejas, manos, hover ring). Default 0xd4af37 (dorado). */
  accent?: number;
  /** Color primario (core, ojos, glow). Default 0x10b981 (esmeralda). */
  primary?: number;
  /** Glow aditivo del suelo. Default = primary. */
  glow?: number;
}

/** Spec visual del avatar — hoy solo paleta; extensible (sombrero, prop). */
export interface AvatarSpec {
  palette?: AvatarPalette;
}

export interface AvatarRig {
  root: THREE_TYPE.Group;
  body: THREE_TYPE.Group;
  head: THREE_TYPE.Group;
  jaw: THREE_TYPE.Group;
  /** Grupos de ojos (white + pupil) para look-at y scale (sorpresa). */
  eyeL: THREE_TYPE.Group;
  eyeR: THREE_TYPE.Group;
  pupilL: THREE_TYPE.Mesh;
  pupilR: THREE_TYPE.Mesh;
  /** Párpados: esfera del color del casco, scale.y anima el parpadeo. */
  lidL: THREE_TYPE.Mesh;
  lidR: THREE_TYPE.Mesh;
  browL: THREE_TYPE.Mesh;
  browR: THREE_TYPE.Mesh;
  /** Cejas: posición Y base para raise/sad. */
  browBaseY: { l: number; r: number };
  shoulderL: THREE_TYPE.Group;
  shoulderR: THREE_TYPE.Group;
  elbowL: THREE_TYPE.Group;
  elbowR: THREE_TYPE.Group;
  /** Posición base del jaw (la apertura traslada hacia abajo). */
  jawBaseY: number;
  /** Core esmeralda del pecho — en soul='code' refleja la salud del
   *  sidecar autónomo (cerebro del sistema). */
  core: THREE_TYPE.Mesh;
  /** Sombra fake (AO) bajo el hover ring. */
  shadow: THREE_TYPE.Mesh;
  /** Anillo de hover dorado. */
  hoverRing: THREE_TYPE.Mesh;
}

export function buildAvatarRig(T: ThreeModule, spec?: AvatarSpec): AvatarRig {
  // ---------- Paleta (spec o defaults ByeBut) ----------
  const pal = spec?.palette ?? {};
  const col = {
    shell: pal.shell ?? 0x232a35,
    shellDark: pal.shellDark ?? 0x141a22,
    face: pal.face ?? 0x1a2230,
    accent: pal.accent ?? 0xd4af37,
    primary: pal.primary ?? 0x10b981,
    glow: pal.glow ?? pal.primary ?? 0x10b981,
  };

  // ---------- Materiales ----------
  const shellMat = new T.MeshStandardMaterial({
    color: col.shell,
    metalness: 0.55,
    roughness: 0.32,
  });
  const shellDarkMat = new T.MeshStandardMaterial({
    color: col.shellDark,
    metalness: 0.6,
    roughness: 0.4,
  });
  const faceMat = new T.MeshStandardMaterial({
    color: col.face,
    metalness: 0.7,
    roughness: 0.18,
  });
  const goldMat = new T.MeshStandardMaterial({
    color: col.accent,
    metalness: 0.92,
    roughness: 0.24,
    emissive: 0x3a2c05,
    emissiveIntensity: 0.45,
  });
  const emeraldMat = new T.MeshStandardMaterial({
    color: col.primary,
    metalness: 0.5,
    roughness: 0.3,
    emissive: 0x065f46,
    emissiveIntensity: 0.7,
  });
  const eyeWhiteMat = new T.MeshStandardMaterial({
    color: 0xf4f7fb,
    metalness: 0.1,
    roughness: 0.15,
    emissive: 0x8899aa,
    emissiveIntensity: 0.12,
  });
  const pupilMat = new T.MeshStandardMaterial({
    color: 0x0a0f16,
    metalness: 0.4,
    roughness: 0.2,
    emissive: col.primary,
    emissiveIntensity: 0.35,
  });
  const toothMat = new T.MeshStandardMaterial({
    color: 0xe8edf4,
    metalness: 0.05,
    roughness: 0.35,
  });
  const mouthMat = new T.MeshStandardMaterial({
    color: 0x05070d,
    metalness: 0.2,
    roughness: 0.6,
    emissive: 0x03130c,
    emissiveIntensity: 0.6,
  });
  const shadowMat = new T.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  const glowMat = new T.MeshBasicMaterial({
    color: col.glow,
    transparent: true,
    opacity: 0.28,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });

  const mesh = (geo: THREE_TYPE.BufferGeometry, mat: THREE_TYPE.Material, x = 0, y = 0, z = 0) => {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    return m;
  };

  // ---------- Root / hover base ----------
  const root = new T.Group();

  const shadow = mesh(new T.CircleGeometry(0.85, 40), shadowMat, 0, 0.02, 0);
  shadow.rotation.x = -Math.PI / 2;
  root.add(shadow);

  const hoverRing = mesh(new T.TorusGeometry(0.5, 0.045, 12, 48), goldMat, 0, 0.3, 0);
  hoverRing.rotation.x = Math.PI / 2;
  root.add(hoverRing);
  const glow = mesh(new T.CircleGeometry(0.42, 32), glowMat, 0, 0.29, 0);
  glow.rotation.x = -Math.PI / 2;
  root.add(glow);

  // ---------- Body ----------
  const body = new T.Group();
  body.position.y = 0.55;
  root.add(body);

  // Torso cápsula.
  const torso = mesh(new T.CapsuleGeometry(0.55, 0.7, 8, 24), shellMat, 0, 1.0, 0);
  body.add(torso);

  // Placa pectoral / core esmeralda.
  const core = mesh(new T.OctahedronGeometry(0.16), emeraldMat, 0, 1.12, 0.48);
  body.add(core);

  // Cinturón dorado.
  const belt = mesh(new T.TorusGeometry(0.52, 0.04, 10, 40), goldMat, 0, 0.52, 0);
  belt.rotation.x = Math.PI / 2;
  body.add(belt);

  // Hombreras.
  const padGeo = new T.SphereGeometry(0.2, 20, 16);
  body.add(mesh(padGeo, shellDarkMat, -0.62, 1.52, 0));
  body.add(mesh(padGeo, shellDarkMat, 0.62, 1.52, 0));

  // Cuello.
  body.add(mesh(new T.CylinderGeometry(0.16, 0.2, 0.35, 20), shellDarkMat, 0, 1.95, 0));

  // ---------- Head ----------
  const head = new T.Group();
  head.position.y = 2.25;
  body.add(head);

  // Cráneo.
  const skull = mesh(new T.SphereGeometry(0.8, 48, 32), faceMat, 0, 0.35, 0);
  skull.scale.set(1, 1.05, 0.95);
  head.add(skull);

  // Frente / visor dorado (headband).
  const band = mesh(new T.TorusGeometry(0.74, 0.045, 10, 48), goldMat, 0, 0.72, 0);
  band.rotation.x = Math.PI / 2 - 0.18;
  head.add(band);

  // Antena con punta esmeralda.
  head.add(mesh(new T.CylinderGeometry(0.018, 0.018, 0.3, 10), goldMat, 0.35, 1.28, 0));
  head.add(mesh(new T.SphereGeometry(0.06, 16, 12), emeraldMat, 0.35, 1.46, 0));

  // ---------- Ojos ----------
  const eyeGeo = new T.SphereGeometry(0.16, 24, 18);
  const pupilGeo = new T.SphereGeometry(0.075, 16, 12);

  const eyeL = new T.Group();
  eyeL.position.set(-0.3, 0.32, 0.62);
  const eyeLWhite = mesh(eyeGeo, eyeWhiteMat);
  eyeLWhite.scale.set(1, 1.15, 0.5);
  const pupilL = mesh(pupilGeo, pupilMat, 0, 0, 0.07);
  pupilL.scale.set(1, 1.15, 1.6);
  eyeL.add(eyeLWhite, pupilL);
  head.add(eyeL);

  const eyeR = new T.Group();
  eyeR.position.set(0.3, 0.32, 0.62);
  const eyeRWhite = mesh(eyeGeo, eyeWhiteMat);
  eyeRWhite.scale.set(1, 1.15, 0.5);
  const pupilR = mesh(pupilGeo, pupilMat, 0, 0, 0.07);
  pupilR.scale.set(1, 1.15, 1.6);
  eyeR.add(eyeRWhite, pupilR);
  head.add(eyeR);

  // ---------- Párpados (blink) ----------
  const lidGeo = new T.SphereGeometry(0.185, 20, 14);
  const lidL = mesh(lidGeo, faceMat, -0.3, 0.32, 0.63);
  lidL.scale.set(1, 0.001, 0.6);
  head.add(lidL);
  const lidR = mesh(lidGeo, faceMat, 0.3, 0.32, 0.63);
  lidR.scale.set(1, 0.001, 0.6);
  head.add(lidR);

  // ---------- Cejas ----------
  const browGeo = new T.CapsuleGeometry(0.045, 0.22, 6, 12);
  const browL = mesh(browGeo, goldMat, -0.3, 0.62, 0.64);
  browL.rotation.z = 0.28;
  head.add(browL);
  const browR = mesh(browGeo, goldMat, 0.3, 0.62, 0.64);
  browR.rotation.z = -0.28;
  head.add(browR);
  const browBaseY = { l: browL.position.y, r: browR.position.y };

  // ---------- Boca: interior + dientes superiores ----------
  const mouthInner = mesh(new T.CircleGeometry(0.2, 28), mouthMat, 0, -0.16, 0.71);
  mouthInner.scale.set(1.7, 0.85, 1);
  head.add(mouthInner);

  const toothGeo = new T.BoxGeometry(0.11, 0.1, 0.05);
  for (const tx of [-0.21, -0.07, 0.07, 0.21]) {
    head.add(mesh(toothGeo, toothMat, tx, -0.115, 0.72));
  }

  // ---------- Mandíbula articulada ----------
  const jaw = new T.Group();
  jaw.position.set(0, -0.24, 0.58);
  head.add(jaw);
  const jawMesh = mesh(new T.SphereGeometry(0.4, 28, 18), shellMat, 0, -0.14, 0.12);
  jawMesh.scale.set(0.85, 0.55, 0.7);
  jaw.add(jawMesh);
  const lowerToothGeo = new T.BoxGeometry(0.11, 0.09, 0.05);
  for (const tx of [-0.21, -0.07, 0.07, 0.21]) {
    jaw.add(mesh(lowerToothGeo, toothMat, tx, 0.02, 0.3));
  }
  const jawBaseY = jaw.position.y;

  // ---------- Brazos articulados ----------
  const upperArmGeo = new T.CapsuleGeometry(0.13, 0.5, 6, 14);
  const foreArmGeo = new T.CapsuleGeometry(0.11, 0.42, 6, 14);
  const handGeo = new T.SphereGeometry(0.15, 18, 14);

  const mkArm = (side: 1 | -1) => {
    const shoulder = new T.Group();
    shoulder.position.set(0.68 * side, 1.55, 0);
    // Pose de descanso: brazos levemente abiertos y adelante.
    shoulder.rotation.set(0.18, 0, 0.42 * side);
    const upper = mesh(upperArmGeo, shellMat, 0, -0.32, 0);
    shoulder.add(upper);
    const elbow = new T.Group();
    elbow.position.y = -0.68;
    elbow.rotation.x = 0.35;
    const fore = mesh(foreArmGeo, faceMat, 0, -0.26, 0);
    const hand = mesh(handGeo, goldMat, 0, -0.55, 0);
    elbow.add(fore, hand);
    shoulder.add(elbow);
    body.add(shoulder);
    return { shoulder, elbow };
  };

  const armL = mkArm(-1);
  const armR = mkArm(1);

  // Escala general para que entre cómodo en el encuadre ortográfico.
  root.scale.setScalar(0.92);

  return {
    root,
    body,
    head,
    jaw,
    eyeL,
    eyeR,
    pupilL,
    pupilR,
    lidL,
    lidR,
    browL,
    browR,
    browBaseY,
    shoulderL: armL.shoulder,
    shoulderR: armR.shoulder,
    elbowL: armL.elbow,
    elbowR: armR.elbow,
    jawBaseY,
    core,
    shadow,
    hoverRing,
  };
}
