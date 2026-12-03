/**
 * avatarRig — construcción procedural de los avatares 3D de ByeBut.
 *
 * Personajes distintos, todos geometría Three.js generada en código
 * (cero assets externos), todos con la MISMA interfaz de animación:
 * ojos + pupilas (look-at), párpados, cejas, mandíbula (jaw sync con
 * TTS), hombros/codos (emotes), core del pecho (soul='code'), sombra
 * fake y hover ring.
 *
 *   robot  → Byte, el robot mascota original (grafito + esmeralda + oro)
 *   fox    → zorro del código (orejas triangulares + cola poblada)
 *   dog    → perro guardián (orejas caídas + lengua + cola que mueve)
 *   ghost  → fantasma del repo (flota, borde ondulado, sin torso)
 *   brain  → cerebro neural (circunvoluciones + antenas de neuronas)
 *   cat    → Michi, el gato (orejas con interior, bigotes, rayas, cola)
 *   owl    → Ululo, el búho (ojos enormes, mechones, pico, alas)
 *   rabbit → Nimbo, el conejo (orejas largas, dientes, cola esponjosa)
 *   alien  → Zyx, el alienígena (ojos juntos, antenas, cuerpo esbelto)
 *   dragon → Brasa, el dragón bebé (cuernos, alas, púas, cola-flecha)
 *   turtle → Capi, la tortuga (caparazón domo, aletas, cabeza asomando)
 *   medusa → Medusa, la medusa (campana, tentáculos, flota)
 *   shark  → Tibu, el tiburón (aleta dorsal, cola, dientes, agallas)
 *   drone  → Volt, el drone (visor, rotores, propulsores, flota)
 *   angel  → Serafín, el ángel (halo, alas, túnica, cachetes)
 *   humanoid → Iria, exploradora de proporciones humanas y rostro expresivo
 *   moth   → Polilla de Cuarzo, alas facetadas y antenas móviles
 *   book   → Archivo Errante, libro con rostro y páginas articuladas
 *
 * `spec.character` elige el cuerpo; `spec.palette` lo re-skinnea
 * (avatar forge por seed, verticales, host del casino).
 *
 * El módulo NO importa `three` directamente: recibe el módulo como
 * parámetro (`T`) para que el componente haga `await import('three')`
 * y mantenga el bundle principal liviano.
 */

import type * as THREE_TYPE from 'three';

export type ThreeModule = typeof THREE_TYPE;

/**
 * Versión del rig procedural. Cambia SOLO cuando la geometría/anatomía de
 * un personaje cambia lo suficiente para que un mint viejo "se vea
 * distinto" con el mismo spec — bump +1 y los ForgeSpec nuevos lo llevan
 * en `rig.rig_version`, lo que cambia el spec_hash (los mints viejos
 * conservan su hash y su look histórico).
 */
export const AVATAR_RIG_VERSION = 3;

export type AvatarCharacterId =
  | 'robot'
  | 'fox'
  | 'dog'
  | 'ghost'
  | 'brain'
  | 'cat'
  | 'owl'
  | 'rabbit'
  | 'alien'
  | 'dragon'
  | 'turtle'
  | 'medusa'
  | 'shark'
  | 'drone'
  | 'angel'
  | 'humanoid'
  | 'moth'
  | 'book';

/** Paleta parametrizable del rig — todos los campos son opcionales. */
export interface AvatarPalette {
  /** Piel/cuerpo principal (robot: casco, fox: pelaje, dog: pelaje,
   *  ghost: sábana, brain: corteza). Default 0x232a35. */
  shell?: number;
  /** Partes secundarias (robot: sombras, fox: orejas, dog: orejas,
   *  brain: surcos). Default 0x141a22. */
  shellDark?: number;
  /** Muzzle/panza/frente clara. Default 0x1a2230. */
  face?: number;
  /** Acento (robot: visor/manos, fox: nariz, dog: nariz/lengua,
   *  brain: puntas de antena). Default 0xd4af37. */
  accent?: number;
  /** Color primario (ojos, core, glow). Default 0x10b981. */
  primary?: number;
  /** Glow aditivo del suelo. Default = primary. */
  glow?: number;
  /** Detalles (rayas, orejas internas, púas, alas). Default = shellDark. */
  detail?: number;
}

/** Spec visual del avatar — personaje + paleta (ambos opcionales). */
export interface AvatarSpec {
  character?: AvatarCharacterId;
  appearance_variant?: 0 | 1 | 2;
  palette?: AvatarPalette;
  /** Versión del rig que generó/interpretó este spec (ver AVATAR_RIG_VERSION). */
  rig_version?: number;
}

/** Métricas de animación — cada personaje tiene proporciones propias. */
export interface AvatarAnimMetrics {
  /** position.y local del head dentro de body (el tick le suma bob). */
  headBaseY: number;
  /** position.y de body en reposo (emotes suman deltas absolutos). */
  bodyBaseY: number;
  /** Escala general del root. */
  rootScale: number;
  /** Velocidad del wag de cola (0 = sin cola o quieta). */
  tailWag?: number;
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
  /** Párpados: esfera del color de la cabeza, scale.y anima el parpadeo. */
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
  /** Core del pecho — en soul='code' refleja la salud del sidecar. */
  core: THREE_TYPE.Mesh;
  /** Sombra fake (AO) bajo el hover ring. */
  shadow: THREE_TYPE.Mesh;
  /** Anillo de hover. */
  hoverRing: THREE_TYPE.Mesh;
  /** Métricas de animación del personaje. */
  anim: AvatarAnimMetrics;
  /** Cola opcional — el tick le da wag si existe. */
  tail?: THREE_TYPE.Object3D;
}

// ─── Helpers compartidos ─────────────────────────────────────────────

interface Mats {
  rigVersion: number;
  shell: THREE_TYPE.MeshStandardMaterial;
  shellDark: THREE_TYPE.MeshStandardMaterial;
  face: THREE_TYPE.MeshStandardMaterial;
  accent: THREE_TYPE.MeshStandardMaterial;
  primary: THREE_TYPE.MeshStandardMaterial;
  detail: THREE_TYPE.MeshStandardMaterial;
  eyeWhite: THREE_TYPE.MeshStandardMaterial;
  iris: THREE_TYPE.MeshStandardMaterial;
  pupil: THREE_TYPE.MeshStandardMaterial;
  eyeHighlight: THREE_TYPE.MeshBasicMaterial;
  lip: THREE_TYPE.MeshStandardMaterial;
  tooth: THREE_TYPE.MeshStandardMaterial;
  mouth: THREE_TYPE.MeshStandardMaterial;
  shadow: THREE_TYPE.MeshBasicMaterial;
  glow: THREE_TYPE.MeshBasicMaterial;
}

function makeMats(T: ThreeModule, spec: AvatarSpec | undefined, finish: 'metal' | 'soft'): Mats {
  const pal = spec?.palette ?? {};
  const col = {
    shell: pal.shell ?? 0x232a35,
    shellDark: pal.shellDark ?? 0x141a22,
    face: pal.face ?? 0x1a2230,
    accent: pal.accent ?? 0xd4af37,
    primary: pal.primary ?? 0x10b981,
    glow: pal.glow ?? pal.primary ?? 0x10b981,
    detail: pal.detail ?? pal.shellDark ?? 0x141a22,
  };
  const metal = finish === 'metal';
  return {
    rigVersion: spec?.rig_version ?? AVATAR_RIG_VERSION,
    shell: new T.MeshStandardMaterial({
      color: col.shell,
      metalness: metal ? 0.55 : 0.05,
      roughness: metal ? 0.32 : 0.75,
    }),
    shellDark: new T.MeshStandardMaterial({
      color: col.shellDark,
      metalness: metal ? 0.6 : 0.05,
      roughness: metal ? 0.4 : 0.8,
    }),
    face: new T.MeshStandardMaterial({
      color: col.face,
      metalness: metal ? 0.7 : 0.05,
      roughness: metal ? 0.18 : 0.7,
    }),
    accent: new T.MeshStandardMaterial({
      color: col.accent,
      metalness: metal ? 0.92 : 0.25,
      roughness: metal ? 0.24 : 0.5,
      emissive: metal ? 0x3a2c05 : 0x000000,
      emissiveIntensity: metal ? 0.45 : 0,
    }),
    primary: new T.MeshStandardMaterial({
      color: col.primary,
      metalness: 0.5,
      roughness: 0.3,
      emissive: col.primary,
      emissiveIntensity: 0.55,
    }),
    detail: new T.MeshStandardMaterial({
      color: col.detail,
      metalness: metal ? 0.55 : 0.08,
      roughness: metal ? 0.4 : 0.72,
    }),
    eyeWhite: new T.MeshStandardMaterial({
      color: 0xf4f7fb,
      metalness: 0.1,
      roughness: 0.15,
      emissive: 0x8899aa,
      emissiveIntensity: 0.12,
    }),
    iris: new T.MeshStandardMaterial({
      color: col.primary,
      metalness: 0.12,
      roughness: 0.24,
      emissive: col.primary,
      emissiveIntensity: 0.16,
    }),
    pupil: new T.MeshStandardMaterial({
      color: 0x080c12,
      metalness: 0.05,
      roughness: 0.18,
    }),
    eyeHighlight: new T.MeshBasicMaterial({ color: 0xffffff }),
    lip: new T.MeshStandardMaterial({
      color: metal ? 0x263344 : 0x744955,
      metalness: metal ? 0.35 : 0.03,
      roughness: 0.55,
    }),
    tooth: new T.MeshStandardMaterial({ color: 0xe8edf4, metalness: 0.05, roughness: 0.35 }),
    mouth: new T.MeshStandardMaterial({
      color: 0x05070d,
      metalness: 0.2,
      roughness: 0.6,
      emissive: 0x03130c,
      emissiveIntensity: 0.6,
    }),
    shadow: new T.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    }),
    glow: new T.MeshBasicMaterial({
      color: col.glow,
      transparent: true,
      opacity: 0.28,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  };
}

function mkMesh(
  T: ThreeModule,
  geo: THREE_TYPE.BufferGeometry,
  mat: THREE_TYPE.Material,
  x = 0,
  y = 0,
  z = 0
) {
  const m = new T.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}

/** Base común: root + sombra fake + hover ring + glow de suelo. */
function buildBase(
  T: ThreeModule,
  mats: Mats
): {
  root: THREE_TYPE.Group;
  shadow: THREE_TYPE.Mesh;
  hoverRing: THREE_TYPE.Mesh;
} {
  const root = new T.Group();
  const shadow = mkMesh(T, new T.CircleGeometry(0.85, 40), mats.shadow, 0, 0.02, 0);
  shadow.rotation.x = -Math.PI / 2;
  root.add(shadow);
  const hoverRing = mkMesh(T, new T.TorusGeometry(0.5, 0.045, 12, 48), mats.accent, 0, 0.3, 0);
  hoverRing.rotation.x = Math.PI / 2;
  root.add(hoverRing);
  const glow = mkMesh(T, new T.CircleGeometry(0.42, 32), mats.glow, 0, 0.29, 0);
  glow.rotation.x = -Math.PI / 2;
  root.add(glow);
  return { root, shadow, hoverRing };
}

interface FaceOpts {
  eyeY: number;
  eyeZ: number;
  spread: number;
  eyeR: number;
  mouthY: number;
  mouthZ: number;
  jawY: number;
  jawZ: number;
  /** Material de párpados (default: cara). Para animales = color cabeza. */
  lidMat?: THREE_TYPE.Material;
  /** Escala del ojo blanco (default 1 = robot). */
  eyeScale?: number;
  /** Sin dientes (animales/fantasmas). */
  noTeeth?: boolean;
  /** Dientes visibles solo cuando el diseño los requiere. */
  showTeeth?: boolean;
}

interface FaceParts {
  eyeL: THREE_TYPE.Group;
  eyeR: THREE_TYPE.Group;
  pupilL: THREE_TYPE.Mesh;
  pupilR: THREE_TYPE.Mesh;
  lidL: THREE_TYPE.Mesh;
  lidR: THREE_TYPE.Mesh;
  browL: THREE_TYPE.Mesh;
  browR: THREE_TYPE.Mesh;
  browBaseY: { l: number; r: number };
  jaw: THREE_TYPE.Group;
  jawBaseY: number;
}

/** Cara completa: ojos+pupilas, párpados, cejas, boca con dientes y
 *  mandíbula articulada. Todo en coordenadas LOCALES del head. */
function buildFace(T: ThreeModule, mats: Mats, head: THREE_TYPE.Group, o: FaceOpts): FaceParts {
  const lidMat = o.lidMat ?? mats.face;
  const es = o.eyeScale ?? 1;
  const legacy = mats.rigVersion < 3;
  const eyeGeo = new T.SphereGeometry(o.eyeR, 24, 18);
  const pupilGeo = new T.SphereGeometry(o.eyeR * (legacy ? 0.47 : 0.27), 16, 12);

  const eyeL = new T.Group();
  eyeL.position.set(-o.spread, o.eyeY, o.eyeZ);
  const eyeLWhite = mkMesh(T, eyeGeo, mats.eyeWhite);
  eyeLWhite.scale.set(1 * es, 1.15 * es, 0.5);
  const pupilL = mkMesh(T, pupilGeo, mats.pupil, 0, 0, o.eyeR * (legacy ? 0.45 : 0.67));
  if (legacy) {
    pupilL.scale.set(1 * es, 1.15 * es, 1.6);
    eyeL.add(eyeLWhite, pupilL);
  } else {
    const irisGeo = new T.SphereGeometry(o.eyeR * 0.62, 20, 16);
    const glintGeo = new T.SphereGeometry(o.eyeR * 0.13, 10, 8);
    const irisL = mkMesh(T, irisGeo, mats.iris, 0, 0, o.eyeR * 0.42);
    irisL.scale.set(1 * es, 1.15 * es, 0.68);
    const glintL = mkMesh(
      T,
      glintGeo,
      mats.eyeHighlight,
      -o.eyeR * 0.2,
      o.eyeR * 0.22,
      o.eyeR * 0.78
    );
    eyeL.add(eyeLWhite, irisL, pupilL, glintL);
  }
  head.add(eyeL);

  const eyeR = new T.Group();
  eyeR.position.set(o.spread, o.eyeY, o.eyeZ);
  const eyeRWhite = mkMesh(T, eyeGeo, mats.eyeWhite);
  eyeRWhite.scale.set(1 * es, 1.15 * es, 0.5);
  const pupilR = mkMesh(T, pupilGeo, mats.pupil, 0, 0, o.eyeR * (legacy ? 0.45 : 0.67));
  if (legacy) {
    pupilR.scale.set(1 * es, 1.15 * es, 1.6);
    eyeR.add(eyeRWhite, pupilR);
  } else {
    const irisGeo = new T.SphereGeometry(o.eyeR * 0.62, 20, 16);
    const glintGeo = new T.SphereGeometry(o.eyeR * 0.13, 10, 8);
    const irisR = mkMesh(T, irisGeo, mats.iris, 0, 0, o.eyeR * 0.42);
    irisR.scale.set(1 * es, 1.15 * es, 0.68);
    const glintR = mkMesh(
      T,
      glintGeo,
      mats.eyeHighlight,
      -o.eyeR * 0.2,
      o.eyeR * 0.22,
      o.eyeR * 0.78
    );
    eyeR.add(eyeRWhite, irisR, pupilR, glintR);
  }
  head.add(eyeR);

  const lidGeo = new T.SphereGeometry(o.eyeR * 1.16, 20, 14);
  const lidL = mkMesh(T, lidGeo, lidMat, -o.spread, o.eyeY, o.eyeZ + 0.01);
  lidL.scale.set(1 * es, 0.001, 0.6);
  head.add(lidL);
  const lidR = mkMesh(T, lidGeo, lidMat, o.spread, o.eyeY, o.eyeZ + 0.01);
  lidR.scale.set(1 * es, 0.001, 0.6);
  head.add(lidR);

  const browGeo = new T.CapsuleGeometry(0.045, o.spread * 0.75, 6, 12);
  const browY = o.eyeY + o.eyeR * 1.5 + 0.08;
  const browL = mkMesh(T, browGeo, mats.accent, -o.spread, browY, o.eyeZ + 0.02);
  browL.rotation.z = 0.28;
  head.add(browL);
  const browR = mkMesh(T, browGeo, mats.accent, o.spread, browY, o.eyeZ + 0.02);
  browR.rotation.z = -0.28;
  head.add(browR);

  const jaw = new T.Group();
  jaw.position.set(0, o.jawY, o.jawZ);
  if (legacy) {
    const mouth = mkMesh(T, new T.CircleGeometry(0.2, 28), mats.mouth, 0, o.mouthY, o.mouthZ);
    mouth.scale.set(1.7, 0.85, 1);
    head.add(mouth);
    if (!o.noTeeth) {
      const toothGeo = new T.BoxGeometry(0.11, 0.1, 0.05);
      for (const tx of [-0.21, -0.07, 0.07, 0.21]) {
        head.add(mkMesh(T, toothGeo, mats.tooth, tx, o.mouthY + 0.045, o.mouthZ + 0.01));
      }
    }
  } else {
    const mouthInner = mkMesh(T, new T.SphereGeometry(0.12, 20, 14), mats.mouth);
    mouthInner.scale.set(1.25, 0.18, 0.35);
    if (o.showTeeth && !o.noTeeth) {
      const toothGeo = new T.BoxGeometry(0.11, 0.1, 0.05);
      for (const tx of [-0.21, -0.07, 0.07, 0.21]) {
        mouthInner.add(mkMesh(T, toothGeo, mats.tooth, tx, 0.045, 0.01));
      }
    }
    const smileWidth = Math.max(0.09, Math.min(0.2, o.spread * 0.7));
    const smileCurve = new T.CatmullRomCurve3([
      new T.Vector3(-smileWidth, o.mouthY + 0.025, o.mouthZ + 0.025),
      new T.Vector3(0, o.mouthY - 0.025, o.mouthZ + 0.035),
      new T.Vector3(smileWidth, o.mouthY + 0.025, o.mouthZ + 0.025),
    ]);
    head.add(new T.Mesh(new T.TubeGeometry(smileCurve, 12, 0.012, 6, false), mats.lip));
    mouthInner.position.set(0, o.mouthY - o.jawY, o.mouthZ - o.jawZ);
    jaw.add(mouthInner);
  }
  head.add(jaw);
  const jawBaseY = jaw.position.y;
  return {
    eyeL,
    eyeR,
    pupilL,
    pupilR,
    lidL,
    lidR,
    browL,
    browR,
    browBaseY: { l: browL.position.y, r: browR.position.y },
    jaw,
    jawBaseY,
  };
}

/** Brazos articulados genéricos (hombro + codo). */
function mkArm(
  T: ThreeModule,
  mats: Mats,
  side: 1 | -1,
  opts: { shoulderY: number; len?: number; mat?: THREE_TYPE.Material }
): { shoulder: THREE_TYPE.Group; elbow: THREE_TYPE.Group } {
  const len = opts.len ?? 1;
  const shoulder = new T.Group();
  shoulder.position.set(0.68 * side, opts.shoulderY, 0);
  shoulder.rotation.set(0.18, 0, 0.42 * side);
  const upper = mkMesh(
    T,
    new T.CapsuleGeometry(0.13 * len, 0.5 * len, 6, 14),
    mats.shell,
    0,
    -0.32 * len,
    0
  );
  shoulder.add(upper);
  const elbow = new T.Group();
  elbow.position.y = -0.68 * len;
  elbow.rotation.x = 0.35;
  const fore = mkMesh(
    T,
    new T.CapsuleGeometry(0.11 * len, 0.42 * len, 6, 14),
    opts.mat ?? mats.face,
    0,
    -0.26 * len,
    0
  );
  const hand = mkMesh(T, new T.SphereGeometry(0.15 * len, 18, 14), mats.accent, 0, -0.55 * len, 0);
  elbow.add(fore, hand);
  shoulder.add(elbow);
  return { shoulder, elbow };
}

// ─── Personajes ──────────────────────────────────────────────────────

/** Byte — el robot mascota original (sin cambios de diseño). */
function buildRobotRig(T: ThreeModule, spec?: AvatarSpec): AvatarRig {
  const mats = makeMats(T, spec, 'metal');
  const { root, shadow, hoverRing } = buildBase(T, mats);

  const body = new T.Group();
  body.position.y = 0.55;
  root.add(body);

  body.add(mkMesh(T, new T.CapsuleGeometry(0.55, 0.7, 8, 24), mats.shell, 0, 1.0, 0));
  const core = mkMesh(T, new T.OctahedronGeometry(0.16), mats.primary, 0, 1.12, 0.48);
  body.add(core);
  const belt = mkMesh(T, new T.TorusGeometry(0.52, 0.04, 10, 40), mats.accent, 0, 0.52, 0);
  belt.rotation.x = Math.PI / 2;
  body.add(belt);
  const padGeo = new T.SphereGeometry(0.2, 20, 16);
  body.add(mkMesh(T, padGeo, mats.shellDark, -0.62, 1.52, 0));
  body.add(mkMesh(T, padGeo, mats.shellDark, 0.62, 1.52, 0));
  body.add(mkMesh(T, new T.CylinderGeometry(0.16, 0.2, 0.35, 20), mats.shellDark, 0, 1.95, 0));

  const head = new T.Group();
  head.position.y = 2.25;
  body.add(head);

  const skull = mkMesh(T, new T.SphereGeometry(0.8, 48, 32), mats.face, 0, 0.35, 0);
  skull.scale.set(1, 1.05, 0.95);
  head.add(skull);
  const band = mkMesh(T, new T.TorusGeometry(0.74, 0.045, 10, 48), mats.accent, 0, 0.72, 0);
  band.rotation.x = Math.PI / 2 - 0.18;
  head.add(band);
  head.add(mkMesh(T, new T.CylinderGeometry(0.018, 0.018, 0.3, 10), mats.accent, 0.35, 1.28, 0));
  head.add(mkMesh(T, new T.SphereGeometry(0.06, 16, 12), mats.primary, 0.35, 1.46, 0));

  // Mandíbula robot: esfera shell debajo de la boca.
  const jaw = new T.Group();
  jaw.position.set(0, -0.24, 0.58);
  head.add(jaw);
  const jawMesh = mkMesh(T, new T.SphereGeometry(0.4, 28, 18), mats.shell, 0, -0.14, 0.12);
  jawMesh.scale.set(0.85, 0.55, 0.7);
  jaw.add(jawMesh);
  const lowerToothGeo = new T.BoxGeometry(0.11, 0.09, 0.05);
  for (const tx of [-0.21, -0.07, 0.07, 0.21]) {
    jaw.add(mkMesh(T, lowerToothGeo, mats.tooth, tx, 0.02, 0.3));
  }
  const jawBaseY = jaw.position.y;

  const face = buildFace(T, mats, head, {
    eyeY: 0.32,
    eyeZ: 0.62,
    spread: 0.3,
    eyeR: 0.16,
    mouthY: -0.16,
    mouthZ: 0.71,
    jawY: 0,
    jawZ: 0,
  });
  // jaw del robot ya existe arriba (mandíbula completa) — buildFace
  // devolvió otra; usamos la del robot para el jaw sync real.
  head.remove(face.jaw);

  const armL = mkArm(T, mats, -1, { shoulderY: 1.55 });
  const armR = mkArm(T, mats, 1, { shoulderY: 1.55 });
  body.add(armL.shoulder, armR.shoulder);

  root.scale.setScalar(0.92);
  return {
    root,
    body,
    head,
    jaw,
    jawBaseY,
    eyeL: face.eyeL,
    eyeR: face.eyeR,
    pupilL: face.pupilL,
    pupilR: face.pupilR,
    lidL: face.lidL,
    lidR: face.lidR,
    browL: face.browL,
    browR: face.browR,
    browBaseY: face.browBaseY,
    shoulderL: armL.shoulder,
    shoulderR: armR.shoulder,
    elbowL: armL.elbow,
    elbowR: armR.elbow,
    core,
    shadow,
    hoverRing,
    anim: { headBaseY: 2.25, bodyBaseY: 0.55, rootScale: 0.92 },
  };
}

/** Zorro — pelaje, orejas triangulares, hocico y cola poblada. */
function buildFoxRig(T: ThreeModule, spec?: AvatarSpec): AvatarRig {
  const mats = makeMats(T, spec, 'soft');
  const { root, shadow, hoverRing } = buildBase(T, mats);

  const body = new T.Group();
  body.position.y = 0.55;
  root.add(body);

  // Torso esbelto y alargado — silueta de acechador, no de mascota erguida.
  body.add(mkMesh(T, new T.CapsuleGeometry(0.44, 0.78, 8, 24), mats.shell, 0, 1.0, 0));
  const belly = mkMesh(T, new T.SphereGeometry(0.42, 24, 18), mats.face, 0, 0.95, 0.18);
  belly.scale.set(0.75, 1.0, 0.5);
  body.add(belly);
  const core = mkMesh(T, new T.OctahedronGeometry(0.14), mats.primary, 0, 1.15, 0.42);
  body.add(core);

  // Cola poblada detrás (3 esferas decrecientes + punta clara).
  const tail = new T.Group();
  tail.position.set(0, 0.8, -0.6);
  tail.rotation.x = -0.55;
  const t1 = mkMesh(T, new T.SphereGeometry(0.22, 18, 14), mats.shell, 0, 0.1, -0.15);
  const t2 = mkMesh(T, new T.SphereGeometry(0.17, 16, 12), mats.shell, 0, 0.28, -0.38);
  const t3 = mkMesh(T, new T.SphereGeometry(0.11, 14, 10), mats.face, 0, 0.44, -0.55);
  tail.add(t1, t2, t3);
  body.add(tail);

  const head = new T.Group();
  head.position.y = 1.75;
  head.position.z = 0.18;
  body.add(head);

  // Cráneo + hocico cónico (zorro = punta, no bolita).
  const skull = mkMesh(T, new T.SphereGeometry(0.62, 40, 28), mats.shell, 0, 0.3, 0);
  skull.scale.set(0.95, 0.9, 1.0);
  head.add(skull);
  const muzzle = mkMesh(T, new T.ConeGeometry(0.17, 0.45, 12), mats.face, 0, 0.02, 0.55);
  muzzle.rotation.x = Math.PI / 2;
  muzzle.scale.set(1, 1, 0.8);
  head.add(muzzle);
  head.add(mkMesh(T, new T.SphereGeometry(0.07, 14, 10), mats.accent, 0, 0.1, 0.82));

  // Orejas triangulares grandes y echadas hacia atrás.
  const earGeo = new T.ConeGeometry(0.18, 0.52, 4);
  const earL = mkMesh(T, earGeo, mats.shellDark, -0.4, 0.92, -0.05);
  earL.rotation.z = 0.3;
  earL.rotation.x = -0.4;
  head.add(earL);
  const earR = mkMesh(T, earGeo, mats.shellDark, 0.4, 0.92, -0.05);
  earR.rotation.z = -0.3;
  earR.rotation.x = -0.4;
  head.add(earR);

  const face = buildFace(T, mats, head, {
    eyeY: 0.32,
    eyeZ: 0.5,
    spread: 0.26,
    eyeR: 0.14,
    mouthY: -0.12,
    mouthZ: 0.72,
    jawY: -0.18,
    jawZ: 0.45,
    lidMat: mats.shell,
    noTeeth: true,
    eyeScale: 1.1,
  });
  // Mandíbula del zorro: hocico inferior que baja al hablar.
  const jawMesh = mkMesh(T, new T.SphereGeometry(0.26, 20, 14), mats.face, 0, -0.05, 0.15);
  jawMesh.scale.set(0.85, 0.5, 0.9);
  face.jaw.add(jawMesh);
  const jawBaseY = face.jawBaseY;

  const armL = mkArm(T, mats, -1, { shoulderY: 1.5, len: 0.85, mat: mats.shell });
  const armR = mkArm(T, mats, 1, { shoulderY: 1.5, len: 0.85, mat: mats.shell });
  body.add(armL.shoulder, armR.shoulder);

  root.scale.setScalar(0.95);
  return {
    root,
    body,
    head,
    jaw: face.jaw,
    jawBaseY,
    eyeL: face.eyeL,
    eyeR: face.eyeR,
    pupilL: face.pupilL,
    pupilR: face.pupilR,
    lidL: face.lidL,
    lidR: face.lidR,
    browL: face.browL,
    browR: face.browR,
    browBaseY: face.browBaseY,
    shoulderL: armL.shoulder,
    shoulderR: armR.shoulder,
    elbowL: armL.elbow,
    elbowR: armR.elbow,
    core,
    shadow,
    hoverRing,
    tail,
    anim: { headBaseY: 1.75, bodyBaseY: 0.55, rootScale: 0.95, tailWag: 5 },
  };
}

/** Perro — orejas caídas, hocico redondo, lengua y cola que mueve. */
function buildDogRig(T: ThreeModule, spec?: AvatarSpec): AvatarRig {
  const mats = makeMats(T, spec, 'soft');
  const { root, shadow, hoverRing } = buildBase(T, mats);

  const body = new T.Group();
  body.position.y = 0.55;
  root.add(body);

  // Torso ancho y bajo — silueta de cachorro fornido.
  body.add(mkMesh(T, new T.CapsuleGeometry(0.58, 0.55, 8, 24), mats.shell, 0, 1.0, 0));
  const belly = mkMesh(T, new T.SphereGeometry(0.48, 24, 18), mats.face, 0, 0.95, 0.16);
  belly.scale.set(0.85, 1.0, 0.55);
  body.add(belly);
  const core = mkMesh(T, new T.OctahedronGeometry(0.15), mats.primary, 0, 1.15, 0.46);
  body.add(core);

  // Cola fina levantada detrás.
  const tail = new T.Group();
  tail.position.set(0, 1.15, -0.5);
  tail.rotation.x = -0.9;
  tail.add(mkMesh(T, new T.CapsuleGeometry(0.07, 0.4, 6, 12), mats.shell, 0, 0.2, 0));
  tail.add(mkMesh(T, new T.SphereGeometry(0.08, 12, 10), mats.face, 0, 0.44, 0));
  body.add(tail);

  const head = new T.Group();
  head.position.y = 2.05;
  body.add(head);

  const skull = mkMesh(T, new T.SphereGeometry(0.68, 40, 28), mats.shell, 0, 0.32, 0);
  skull.scale.set(1.05, 1.0, 0.95);
  head.add(skull);
  const muzzle = mkMesh(T, new T.SphereGeometry(0.3, 24, 18), mats.face, 0, 0.02, 0.5);
  muzzle.scale.set(0.95, 0.8, 0.8);
  head.add(muzzle);
  head.add(mkMesh(T, new T.SphereGeometry(0.08, 14, 10), mats.accent, 0, 0.1, 0.78));

  // Orejas caídas (esferas aplastadas a los costados) — más grandes.
  const earGeo = new T.SphereGeometry(0.24, 18, 14);
  const earL = mkMesh(T, earGeo, mats.shellDark, -0.55, 0.45, 0.05);
  earL.scale.set(0.45, 1.3, 0.7);
  earL.rotation.z = 0.35;
  head.add(earL);
  const earR = mkMesh(T, earGeo, mats.shellDark, 0.55, 0.45, 0.05);
  earR.scale.set(0.45, 1.3, 0.7);
  earR.rotation.z = -0.35;
  head.add(earR);

  const face = buildFace(T, mats, head, {
    eyeY: 0.38,
    eyeZ: 0.48,
    spread: 0.27,
    eyeR: 0.15,
    mouthY: -0.1,
    mouthZ: 0.7,
    jawY: -0.15,
    jawZ: 0.45,
    lidMat: mats.shell,
    noTeeth: true,
    eyeScale: 1.15,
  });
  const jawMesh = mkMesh(T, new T.SphereGeometry(0.24, 20, 14), mats.face, 0, -0.04, 0.12);
  jawMesh.scale.set(0.9, 0.5, 0.9);
  face.jaw.add(jawMesh);

  // Lengua que asoma.
  const tongue = mkMesh(T, new T.BoxGeometry(0.12, 0.2, 0.04), mats.accent, 0, -0.22, 0.68);
  tongue.rotation.x = 0.3;
  head.add(tongue);

  const armL = mkArm(T, mats, -1, { shoulderY: 1.5, len: 0.85, mat: mats.shell });
  const armR = mkArm(T, mats, 1, { shoulderY: 1.5, len: 0.85, mat: mats.shell });
  body.add(armL.shoulder, armR.shoulder);

  root.scale.setScalar(0.95);
  return {
    root,
    body,
    head,
    jaw: face.jaw,
    jawBaseY: face.jawBaseY,
    eyeL: face.eyeL,
    eyeR: face.eyeR,
    pupilL: face.pupilL,
    pupilR: face.pupilR,
    lidL: face.lidL,
    lidR: face.lidR,
    browL: face.browL,
    browR: face.browR,
    browBaseY: face.browBaseY,
    shoulderL: armL.shoulder,
    shoulderR: armR.shoulder,
    elbowL: armL.elbow,
    elbowR: armR.elbow,
    core,
    shadow,
    hoverRing,
    tail,
    anim: { headBaseY: 2.05, bodyBaseY: 0.55, rootScale: 0.95, tailWag: 10 },
  };
}

/** Fantasma — sábana con borde ondulado, flota, sin torso ni piernas. */
function buildGhostRig(T: ThreeModule, spec?: AvatarSpec): AvatarRig {
  const mats = makeMats(T, spec, 'soft');
  const { root, shadow, hoverRing } = buildBase(T, mats);

  const body = new T.Group();
  body.position.y = 0.75;
  root.add(body);

  // Borde inferior ondulado: fila de esferas decrecientes.
  for (let i = 0; i < 5; i++) {
    const x = -0.6 + i * 0.3;
    const r = 0.18 - Math.abs(i - 2) * 0.02;
    body.add(mkMesh(T, new T.SphereGeometry(r, 16, 12), mats.shell, x, 0.15, 0));
  }

  const head = new T.Group();
  head.position.y = 1.5;
  body.add(head);

  // Domo de la sábana.
  const dome = mkMesh(T, new T.SphereGeometry(0.78, 40, 28), mats.shell, 0, 0.25, 0);
  dome.scale.set(1, 1.1, 0.92);
  head.add(dome);

  const face = buildFace(T, mats, head, {
    eyeY: 0.35,
    eyeZ: 0.62,
    spread: 0.28,
    eyeR: 0.17,
    mouthY: -0.18,
    mouthZ: 0.68,
    jawY: -0.2,
    jawZ: 0.5,
    lidMat: mats.shell,
    noTeeth: true,
    eyeScale: 1.25,
  });
  // Boca del fantasma: óvalo oscuro que se abre al hablar.
  const jawMesh = mkMesh(T, new T.SphereGeometry(0.2, 18, 12), mats.mouth, 0, -0.04, 0.1);
  jawMesh.scale.set(1.1, 0.6, 0.8);
  face.jaw.add(jawMesh);

  // Brazos cortos de sábana a los costados.
  const armGeo = new T.CapsuleGeometry(0.11, 0.4, 6, 12);
  const armL = new T.Group();
  armL.position.set(-0.72, 0.7, 0);
  armL.add(mkMesh(T, armGeo, mats.shell, 0, -0.22, 0));
  const elbowL = new T.Group();
  elbowL.position.y = -0.45;
  elbowL.add(mkMesh(T, new T.SphereGeometry(0.12, 14, 10), mats.face, 0, -0.05, 0));
  armL.add(elbowL);
  const armR = new T.Group();
  armR.position.set(0.72, 0.7, 0);
  armR.add(mkMesh(T, armGeo, mats.shell, 0, -0.22, 0));
  const elbowR = new T.Group();
  elbowR.position.y = -0.45;
  elbowR.add(mkMesh(T, new T.SphereGeometry(0.12, 14, 10), mats.face, 0, -0.05, 0));
  armR.add(elbowR);
  body.add(armL, armR);

  // Core flotante dentro del domo.
  const core = mkMesh(T, new T.OctahedronGeometry(0.15), mats.primary, 0, 0.25, 0.45);
  head.add(core);

  root.scale.setScalar(1.0);
  return {
    root,
    body,
    head,
    jaw: face.jaw,
    jawBaseY: face.jawBaseY,
    eyeL: face.eyeL,
    eyeR: face.eyeR,
    pupilL: face.pupilL,
    pupilR: face.pupilR,
    lidL: face.lidL,
    lidR: face.lidR,
    browL: face.browL,
    browR: face.browR,
    browBaseY: face.browBaseY,
    shoulderL: armL,
    shoulderR: armR,
    elbowL,
    elbowR,
    core,
    shadow,
    hoverRing,
    anim: { headBaseY: 1.5, bodyBaseY: 0.75, rootScale: 1.0 },
  };
}

/** Cerebro — corteza con surcos, antenas de neuronas, ojos arriba. */
function buildBrainRig(T: ThreeModule, spec?: AvatarSpec): AvatarRig {
  const mats = makeMats(T, spec, 'soft');
  const { root, shadow, hoverRing } = buildBase(T, mats);

  const body = new T.Group();
  body.position.y = 0.55;
  root.add(body);

  const head = new T.Group();
  head.position.y = 1.45;
  body.add(head);

  // Corteza: esfera + surcos (toroides finos en distintas rotaciones).
  const brain = mkMesh(T, new T.SphereGeometry(0.82, 48, 32), mats.shell, 0, 0.15, 0);
  brain.scale.set(1.05, 0.95, 1.0);
  head.add(brain);
  const sulcusGeo = new T.TorusGeometry(0.55, 0.035, 8, 40);
  const s1 = mkMesh(T, sulcusGeo, mats.shellDark, 0, 0.35, 0);
  s1.rotation.x = Math.PI / 2 - 0.35;
  head.add(s1);
  const s2 = mkMesh(T, sulcusGeo, mats.shellDark, 0, 0.1, 0);
  s2.rotation.x = Math.PI / 2 + 0.3;
  s2.rotation.z = 0.5;
  head.add(s2);
  const s3 = mkMesh(T, sulcusGeo, mats.shellDark, 0, -0.12, 0);
  s3.rotation.x = Math.PI / 2;
  s3.rotation.z = -0.6;
  head.add(s3);

  // Antenas de neuronas con puntas luminosas.
  const antGeo = new T.CylinderGeometry(0.02, 0.02, 0.4, 8);
  const tipGeo = new T.SphereGeometry(0.07, 14, 10);
  for (const [ax, tilt] of [
    [-0.3, 0.2],
    [0.3, -0.2],
    [0, 0],
  ] as const) {
    const ant = mkMesh(T, antGeo, mats.shellDark, ax, 1.05, 0);
    ant.rotation.z = tilt;
    head.add(ant);
    head.add(mkMesh(T, tipGeo, mats.primary, ax + tilt * 0.35, 1.26, 0));
  }

  const face = buildFace(T, mats, head, {
    eyeY: 0.3,
    eyeZ: 0.68,
    spread: 0.26,
    eyeR: 0.13,
    mouthY: -0.28,
    mouthZ: 0.72,
    jawY: -0.22,
    jawZ: 0.55,
    lidMat: mats.shell,
    noTeeth: true,
    eyeScale: 1.2,
  });
  const jawMesh = mkMesh(T, new T.SphereGeometry(0.18, 16, 12), mats.face, 0, -0.03, 0.08);
  jawMesh.scale.set(1.1, 0.55, 0.8);
  face.jaw.add(jawMesh);

  const armL = mkArm(T, mats, -1, { shoulderY: 1.15, len: 0.6, mat: mats.shellDark });
  const armR = mkArm(T, mats, 1, { shoulderY: 1.15, len: 0.6, mat: mats.shellDark });
  body.add(armL.shoulder, armR.shoulder);

  // Core = neurona central luminosa al frente del cerebro.
  const core = mkMesh(T, new T.OctahedronGeometry(0.15), mats.primary, 0, 0.2, 0.72);
  head.add(core);

  root.scale.setScalar(0.95);
  return {
    root,
    body,
    head,
    jaw: face.jaw,
    jawBaseY: face.jawBaseY,
    eyeL: face.eyeL,
    eyeR: face.eyeR,
    pupilL: face.pupilL,
    pupilR: face.pupilR,
    lidL: face.lidL,
    lidR: face.lidR,
    browL: face.browL,
    browR: face.browR,
    browBaseY: face.browBaseY,
    shoulderL: armL.shoulder,
    shoulderR: armR.shoulder,
    elbowL: armL.elbow,
    elbowR: armR.elbow,
    core,
    shadow,
    hoverRing,
    anim: { headBaseY: 1.45, bodyBaseY: 0.55, rootScale: 0.95 },
  };
}

/** Michi — el gato: orejas con interior de color, bigotes, rayas en la
 *  frente y cola enroscada que se mueve. Postura baja y ancha. */
function buildCatRig(T: ThreeModule, spec?: AvatarSpec): AvatarRig {
  const mats = makeMats(T, spec, 'soft');
  const { root, shadow, hoverRing } = buildBase(T, mats);

  const body = new T.Group();
  body.position.y = 0.5;
  root.add(body);

  // Torso esbelto y alto — gato más fino que el resto de los peludos.
  body.add(mkMesh(T, new T.CapsuleGeometry(0.46, 0.62, 8, 24), mats.shell, 0, 0.9, 0));
  const belly = mkMesh(T, new T.SphereGeometry(0.4, 24, 18), mats.face, 0, 0.85, 0.2);
  belly.scale.set(0.75, 1.1, 0.5);
  body.add(belly);
  const core = mkMesh(T, new T.OctahedronGeometry(0.14), mats.primary, 0, 1.05, 0.45);
  body.add(core);

  // Cola enroscada: esferas decrecientes subiendo por la espalda.
  const tail = new T.Group();
  tail.position.set(0, 0.75, -0.55);
  tail.rotation.x = -0.9;
  const tc1 = mkMesh(T, new T.SphereGeometry(0.16, 16, 12), mats.shell, 0, 0.12, -0.1);
  const tc2 = mkMesh(T, new T.SphereGeometry(0.13, 14, 10), mats.shell, 0.05, 0.3, -0.05);
  const tc3 = mkMesh(T, new T.SphereGeometry(0.1, 14, 10), mats.face, 0.1, 0.44, 0.02);
  tail.add(tc1, tc2, tc3);
  body.add(tail);

  const head = new T.Group();
  head.position.y = 1.8;
  body.add(head);

  // Cráneo + hocico corto.
  const skull = mkMesh(T, new T.SphereGeometry(0.6, 40, 28), mats.shell, 0, 0.3, 0);
  skull.scale.set(1.0, 1.0, 0.95);
  head.add(skull);
  const muzzle = mkMesh(T, new T.SphereGeometry(0.28, 24, 18), mats.face, 0, 0.02, 0.48);
  muzzle.scale.set(1.0, 0.7, 0.95);
  head.add(muzzle);
  head.add(mkMesh(T, new T.SphereGeometry(0.06, 14, 10), mats.accent, 0, 0.09, 0.72));

  // Orejas triangulares con interior de color (detail) — más puntiagudas.
  const earGeo = new T.ConeGeometry(0.22, 0.56, 4);
  const earL = mkMesh(T, earGeo, mats.shell, -0.42, 0.82, 0);
  earL.rotation.z = 0.3;
  head.add(earL);
  const earR = mkMesh(T, earGeo, mats.shell, 0.42, 0.82, 0);
  earR.rotation.z = -0.3;
  head.add(earR);
  const innerGeo = new T.ConeGeometry(0.11, 0.3, 4);
  const innerL = mkMesh(T, innerGeo, mats.detail, -0.42, 0.82, 0.06);
  innerL.rotation.z = 0.3;
  innerL.scale.set(0.7, 1, 0.45);
  head.add(innerL);
  const innerR = mkMesh(T, innerGeo, mats.detail, 0.42, 0.82, 0.06);
  innerR.rotation.z = -0.3;
  innerR.scale.set(0.7, 1, 0.45);
  head.add(innerR);

  // Rayas en la frente (3 cajas finas, color detail).
  const stripeGeo = new T.BoxGeometry(0.07, 0.16, 0.03);
  for (const sx of [-0.16, 0, 0.16]) {
    const s = mkMesh(T, stripeGeo, mats.detail, sx, 0.78, 0.52);
    s.rotation.x = -0.25;
    head.add(s);
  }

  const face = buildFace(T, mats, head, {
    eyeY: 0.36,
    eyeZ: 0.52,
    spread: 0.28,
    eyeR: 0.15,
    mouthY: -0.08,
    mouthZ: 0.68,
    jawY: -0.14,
    jawZ: 0.45,
    lidMat: mats.shell,
    noTeeth: true,
    eyeScale: 1.2,
  });
  // Mandíbula: hocico inferior.
  const jawMesh = mkMesh(T, new T.SphereGeometry(0.24, 20, 14), mats.face, 0, -0.04, 0.12);
  jawMesh.scale.set(0.9, 0.5, 0.9);
  face.jaw.add(jawMesh);

  // Bigotes: 3 por lado, cilindros finos color hueso.
  const whiskerGeo = new T.CylinderGeometry(0.006, 0.006, 0.5, 6);
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 3; i++) {
      const w = mkMesh(T, whiskerGeo, mats.tooth, side * 0.3, -0.02 + i * 0.05, 0.62);
      w.rotation.z = side * (Math.PI / 2 - 0.15 - i * 0.12);
      w.rotation.y = side * 0.35;
      head.add(w);
    }
  }

  const armL = mkArm(T, mats, -1, { shoulderY: 1.35, len: 0.8, mat: mats.shell });
  const armR = mkArm(T, mats, 1, { shoulderY: 1.35, len: 0.8, mat: mats.shell });
  body.add(armL.shoulder, armR.shoulder);

  root.scale.setScalar(0.95);
  return {
    root,
    body,
    head,
    jaw: face.jaw,
    jawBaseY: face.jawBaseY,
    eyeL: face.eyeL,
    eyeR: face.eyeR,
    pupilL: face.pupilL,
    pupilR: face.pupilR,
    lidL: face.lidL,
    lidR: face.lidR,
    browL: face.browL,
    browR: face.browR,
    browBaseY: face.browBaseY,
    shoulderL: armL.shoulder,
    shoulderR: armR.shoulder,
    elbowL: armL.elbow,
    elbowR: armR.elbow,
    core,
    shadow,
    hoverRing,
    tail,
    anim: { headBaseY: 1.8, bodyBaseY: 0.5, rootScale: 0.95, tailWag: 6 },
  };
}

/** Ululo — el búho: ojos enormes frontales, mechones de plumas,
 *  pico cónico, disco facial claro y alas en lugar de brazos. */
function buildOwlRig(T: ThreeModule, spec?: AvatarSpec): AvatarRig {
  const mats = makeMats(T, spec, 'soft');
  const { root, shadow, hoverRing } = buildBase(T, mats);

  const body = new T.Group();
  body.position.y = 0.55;
  root.add(body);

  // Cuerpo redondo APLOSTADO — el búho es ancho y bajo, no una bola.
  const owlBody = mkMesh(T, new T.SphereGeometry(0.55, 32, 24), mats.shell, 0, 0.95, 0);
  owlBody.scale.set(1.2, 0.78, 0.9);
  body.add(owlBody);
  const belly = mkMesh(T, new T.SphereGeometry(0.4, 24, 18), mats.face, 0, 0.8, 0.3);
  belly.scale.set(0.8, 0.95, 0.5);
  body.add(belly);
  const core = mkMesh(T, new T.OctahedronGeometry(0.13), mats.primary, 0, 1.0, 0.42);
  body.add(core);

  const head = new T.Group();
  head.position.y = 1.85;
  body.add(head);

  // Cabeza grande en domo.
  const skull = mkMesh(T, new T.SphereGeometry(0.82, 40, 28), mats.shell, 0, 0.28, 0);
  skull.scale.set(1, 1.05, 0.95);
  head.add(skull);

  // Mechones de plumas (orejas) en la coronilla.
  const tuftGeo = new T.ConeGeometry(0.16, 0.45, 4);
  const tuftL = mkMesh(T, tuftGeo, mats.shellDark, -0.4, 1.05, 0);
  tuftL.rotation.z = 0.35;
  head.add(tuftL);
  const tuftR = mkMesh(T, tuftGeo, mats.shellDark, 0.4, 1.05, 0);
  tuftR.rotation.z = -0.35;
  head.add(tuftR);

  // Disco facial claro detrás de los ojos.
  const disc = mkMesh(T, new T.SphereGeometry(0.55, 32, 24), mats.face, 0, 0.3, 0.3);
  disc.scale.set(1.05, 0.9, 0.5);
  head.add(disc);

  // Pico: cono apuntando abajo-adelante.
  const beak = mkMesh(T, new T.ConeGeometry(0.12, 0.3, 4), mats.accent, 0, 0.02, 0.72);
  beak.rotation.x = Math.PI - 0.5;
  head.add(beak);

  const face = buildFace(T, mats, head, {
    eyeY: 0.38,
    eyeZ: 0.68,
    spread: 0.3,
    eyeR: 0.21,
    mouthY: -0.22,
    mouthZ: 0.7,
    jawY: -0.24,
    jawZ: 0.52,
    lidMat: mats.shell,
    noTeeth: true,
    eyeScale: 1.4,
  });
  // Boca del búho: óvalo oscuro bajo el pico.
  const jawMesh = mkMesh(T, new T.SphereGeometry(0.16, 16, 12), mats.mouth, 0, -0.03, 0.08);
  jawMesh.scale.set(1.0, 0.6, 0.8);
  face.jaw.add(jawMesh);

  // Alas: grupos shoulder con "pluma" aplastada + punta.
  const wingGeo = new T.SphereGeometry(0.4, 20, 14);
  const mkWing = (side: 1 | -1) => {
    const shoulder = new T.Group();
    shoulder.position.set(0.62 * side, 1.2, 0);
    shoulder.rotation.set(0.15, 0, 0.5 * side);
    const wing = mkMesh(T, wingGeo, mats.shellDark, 0, -0.25, 0);
    wing.scale.set(0.45, 1.1, 0.9);
    shoulder.add(wing);
    const tip = mkMesh(T, new T.SphereGeometry(0.14, 14, 10), mats.detail, 0, -0.62, 0);
    tip.scale.set(0.5, 1.3, 0.8);
    shoulder.add(tip);
    const elbow = new T.Group();
    elbow.position.y = -0.7;
    shoulder.add(elbow);
    return { shoulder, elbow };
  };
  const wingL = mkWing(-1);
  const wingR = mkWing(1);
  body.add(wingL.shoulder, wingR.shoulder);

  // Cola de plumas corta.
  const tail = new T.Group();
  tail.position.set(0, 0.6, -0.5);
  tail.rotation.x = 0.7;
  tail.add(mkMesh(T, new T.ConeGeometry(0.14, 0.4, 4), mats.shellDark, 0, 0.15, 0));
  body.add(tail);

  root.scale.setScalar(0.95);
  return {
    root,
    body,
    head,
    jaw: face.jaw,
    jawBaseY: face.jawBaseY,
    eyeL: face.eyeL,
    eyeR: face.eyeR,
    pupilL: face.pupilL,
    pupilR: face.pupilR,
    lidL: face.lidL,
    lidR: face.lidR,
    browL: face.browL,
    browR: face.browR,
    browBaseY: face.browBaseY,
    shoulderL: wingL.shoulder,
    shoulderR: wingR.shoulder,
    elbowL: wingL.elbow,
    elbowR: wingR.elbow,
    core,
    shadow,
    hoverRing,
    tail,
    anim: { headBaseY: 1.85, bodyBaseY: 0.55, rootScale: 0.95, tailWag: 3 },
  };
}

/** Nimbo — el conejo: orejas largas con interior, dientes de conejo,
 *  hocico rosa y cola esponjosa. */
function buildRabbitRig(T: ThreeModule, spec?: AvatarSpec): AvatarRig {
  const mats = makeMats(T, spec, 'soft');
  const { root, shadow, hoverRing } = buildBase(T, mats);

  const body = new T.Group();
  body.position.y = 0.5;
  root.add(body);

  // Cuerpo en PERA: esfera alta y redonda en vez de cápsula — la
  // silueta del conejo es compacta, con la cabeza chiquita abajo.
  const pear = mkMesh(T, new T.SphereGeometry(0.5, 28, 22), mats.shell, 0, 0.95, 0);
  pear.scale.set(0.95, 1.25, 0.85);
  body.add(pear);
  const belly = mkMesh(T, new T.SphereGeometry(0.4, 24, 18), mats.face, 0, 0.85, 0.22);
  belly.scale.set(0.8, 1.1, 0.5);
  body.add(belly);
  const core = mkMesh(T, new T.OctahedronGeometry(0.13), mats.primary, 0, 1.1, 0.44);
  body.add(core);

  // Cola esponjosa blanca atrás.
  const tail = new T.Group();
  tail.position.set(0, 0.7, -0.5);
  tail.add(mkMesh(T, new T.SphereGeometry(0.18, 16, 12), mats.face, 0, 0, -0.08));
  body.add(tail);

  const head = new T.Group();
  head.position.y = 1.9;
  body.add(head);

  // Cabeza chiquita — el protagonismo lo tienen las orejas.
  const skull = mkMesh(T, new T.SphereGeometry(0.5, 40, 28), mats.shell, 0, 0.28, 0);
  skull.scale.set(1.0, 0.95, 0.92);
  head.add(skull);
  const muzzle = mkMesh(T, new T.SphereGeometry(0.24, 24, 18), mats.face, 0, 0.0, 0.44);
  muzzle.scale.set(0.95, 0.75, 1.0);
  head.add(muzzle);
  head.add(mkMesh(T, new T.SphereGeometry(0.05, 14, 10), mats.accent, 0, 0.08, 0.66));

  // Orejas largas: cápsulas verticales + interior de color.
  const earGeo = new T.CapsuleGeometry(0.1, 0.9, 6, 12);
  const earL = mkMesh(T, earGeo, mats.shell, -0.24, 1.2, 0);
  earL.rotation.z = 0.15;
  earL.rotation.x = -0.15;
  head.add(earL);
  const earR = mkMesh(T, earGeo, mats.shell, 0.24, 1.2, 0);
  earR.rotation.z = -0.15;
  earR.rotation.x = -0.15;
  head.add(earR);
  const innerGeo = new T.CapsuleGeometry(0.05, 0.72, 6, 10);
  const innerL = mkMesh(T, innerGeo, mats.detail, -0.24, 1.16, 0.06);
  innerL.rotation.z = 0.15;
  innerL.rotation.x = -0.15;
  head.add(innerL);
  const innerR = mkMesh(T, innerGeo, mats.detail, 0.24, 1.16, 0.06);
  innerR.rotation.z = -0.15;
  innerR.rotation.x = -0.15;
  head.add(innerR);

  const face = buildFace(T, mats, head, {
    eyeY: 0.36,
    eyeZ: 0.5,
    spread: 0.24,
    eyeR: 0.14,
    mouthY: -0.1,
    mouthZ: 0.66,
    jawY: -0.16,
    jawZ: 0.44,
    lidMat: mats.shell,
    noTeeth: false,
    eyeScale: 1.25,
  });
  // Dientes de conejo: dos cajitas blancas bajo la boca.
  const toothGeo = new T.BoxGeometry(0.09, 0.12, 0.04);
  face.jaw.add(mkMesh(T, toothGeo, mats.tooth, -0.05, -0.02, 0.14));
  face.jaw.add(mkMesh(T, toothGeo, mats.tooth, 0.05, -0.02, 0.14));

  const armL = mkArm(T, mats, -1, { shoulderY: 1.4, len: 0.75, mat: mats.shell });
  const armR = mkArm(T, mats, 1, { shoulderY: 1.4, len: 0.75, mat: mats.shell });
  body.add(armL.shoulder, armR.shoulder);

  root.scale.setScalar(0.95);
  return {
    root,
    body,
    head,
    jaw: face.jaw,
    jawBaseY: face.jawBaseY,
    eyeL: face.eyeL,
    eyeR: face.eyeR,
    pupilL: face.pupilL,
    pupilR: face.pupilR,
    lidL: face.lidL,
    lidR: face.lidR,
    browL: face.browL,
    browR: face.browR,
    browBaseY: face.browBaseY,
    shoulderL: armL.shoulder,
    shoulderR: armR.shoulder,
    elbowL: armL.elbow,
    elbowR: armR.elbow,
    core,
    shadow,
    hoverRing,
    tail,
    anim: { headBaseY: 1.9, bodyBaseY: 0.5, rootScale: 0.95, tailWag: 4 },
  };
}

/** Zyx — el alienígena: ojos enormes juntos, antenas con puntas
 *  luminosas, cuerpo esbelto sin cuello. */
function buildAlienRig(T: ThreeModule, spec?: AvatarSpec): AvatarRig {
  const mats = makeMats(T, spec, 'soft');
  const { root, shadow, hoverRing } = buildBase(T, mats);

  const body = new T.Group();
  body.position.y = 0.55;
  root.add(body);

  // Cuerpo pequeño y esbelto — la cabeza alienígena es lo grande.
  body.add(mkMesh(T, new T.CapsuleGeometry(0.34, 0.6, 8, 24), mats.shell, 0, 1.0, 0));
  const belly = mkMesh(T, new T.SphereGeometry(0.3, 20, 14), mats.face, 0, 0.95, 0.15);
  belly.scale.set(0.8, 1.1, 0.5);
  body.add(belly);
  const core = mkMesh(T, new T.OctahedronGeometry(0.13), mats.primary, 0, 1.15, 0.3);
  body.add(core);

  const head = new T.Group();
  head.position.y = 2.05;
  body.add(head);

  // Cráneo enorme y liso — cabeza más grande que el torso.
  const skull = mkMesh(T, new T.SphereGeometry(0.78, 40, 28), mats.shell, 0, 0.22, 0);
  skull.scale.set(1.0, 1.05, 0.95);
  head.add(skull);

  // Antenas curvadas con puntas luminosas (primary).
  const antGeo = new T.CylinderGeometry(0.018, 0.025, 0.5, 8);
  const tipGeo = new T.SphereGeometry(0.09, 14, 10);
  for (const [ax, tilt] of [
    [-0.28, 0.35],
    [0.28, -0.35],
  ] as const) {
    const ant = mkMesh(T, antGeo, mats.shellDark, ax, 1.0, 0);
    ant.rotation.z = tilt;
    head.add(ant);
    head.add(mkMesh(T, tipGeo, mats.primary, ax + tilt * 0.4, 1.24, 0));
  }

  // Ojos alienígenas: enormes, juntos y altos.
  const face = buildFace(T, mats, head, {
    eyeY: 0.42,
    eyeZ: 0.55,
    spread: 0.2,
    eyeR: 0.19,
    mouthY: -0.18,
    mouthZ: 0.62,
    jawY: -0.2,
    jawZ: 0.48,
    lidMat: mats.shell,
    noTeeth: true,
    eyeScale: 1.35,
  });
  // Boca pequeña: línea de sonrisa (sin mandíbula grande).
  const jawMesh = mkMesh(T, new T.SphereGeometry(0.14, 14, 10), mats.mouth, 0, -0.03, 0.06);
  jawMesh.scale.set(1.3, 0.5, 0.7);
  face.jaw.add(jawMesh);

  // Brazos largos y finos.
  const armL = mkArm(T, mats, -1, { shoulderY: 1.6, len: 0.9, mat: mats.shell });
  const armR = mkArm(T, mats, 1, { shoulderY: 1.6, len: 0.9, mat: mats.shell });
  body.add(armL.shoulder, armR.shoulder);

  root.scale.setScalar(0.95);
  return {
    root,
    body,
    head,
    jaw: face.jaw,
    jawBaseY: face.jawBaseY,
    eyeL: face.eyeL,
    eyeR: face.eyeR,
    pupilL: face.pupilL,
    pupilR: face.pupilR,
    lidL: face.lidL,
    lidR: face.lidR,
    browL: face.browL,
    browR: face.browR,
    browBaseY: face.browBaseY,
    shoulderL: armL.shoulder,
    shoulderR: armR.shoulder,
    elbowL: armL.elbow,
    elbowR: armR.elbow,
    core,
    shadow,
    hoverRing,
    anim: { headBaseY: 2.05, bodyBaseY: 0.55, rootScale: 0.95 },
  };
}

/** Brasa — el dragón bebé: cuernos, alas de membrana, púas en la
 *  espalda, cola con punta de flecha y dientes. */
function buildDragonRig(T: ThreeModule, spec?: AvatarSpec): AvatarRig {
  const mats = makeMats(T, spec, 'soft');
  const { root, shadow, hoverRing } = buildBase(T, mats);

  const body = new T.Group();
  body.position.y = 0.55;
  root.add(body);

  body.add(mkMesh(T, new T.CapsuleGeometry(0.56, 0.65, 8, 24), mats.shell, 0, 1.0, 0));
  const belly = mkMesh(T, new T.SphereGeometry(0.46, 24, 18), mats.face, 0, 0.9, 0.2);
  belly.scale.set(0.85, 1.05, 0.55);
  body.add(belly);
  const core = mkMesh(T, new T.OctahedronGeometry(0.15), mats.primary, 0, 1.15, 0.46);
  body.add(core);

  // Púas en la espalda: conos decrecientes de cuello a cola.
  const spikeGeo = new T.ConeGeometry(0.09, 0.3, 4);
  for (const [sy, sz, ss] of [
    [1.55, -0.15, 1.0],
    [1.35, -0.3, 0.9],
    [1.15, -0.42, 0.8],
  ] as const) {
    const sp = mkMesh(T, spikeGeo, mats.detail, 0, sy, sz);
    sp.scale.setScalar(ss);
    sp.rotation.x = -0.5;
    body.add(sp);
  }

  // Alas de membrana: conos aplanados a los costados, apuntando arriba.
  const wingGeo = new T.ConeGeometry(0.42, 0.85, 4);
  const wingL = mkMesh(T, wingGeo, mats.detail, -0.55, 1.45, -0.25);
  wingL.scale.set(1.3, 1, 0.18);
  wingL.rotation.z = 0.9;
  wingL.rotation.y = 0.4;
  body.add(wingL);
  const wingR = mkMesh(T, wingGeo, mats.detail, 0.55, 1.45, -0.25);
  wingR.scale.set(1.3, 1, 0.18);
  wingR.rotation.z = -0.9;
  wingR.rotation.y = -0.4;
  body.add(wingR);
  // Borde luminoso de las alas.
  const edgeGeo = new T.ConeGeometry(0.06, 0.6, 4);
  const edgeL = mkMesh(T, edgeGeo, mats.accent, -0.82, 1.55, -0.28);
  edgeL.scale.set(1.2, 1, 0.15);
  edgeL.rotation.z = 0.9;
  edgeL.rotation.y = 0.4;
  body.add(edgeL);
  const edgeR = mkMesh(T, edgeGeo, mats.accent, 0.82, 1.55, -0.28);
  edgeR.scale.set(1.2, 1, 0.15);
  edgeR.rotation.z = -0.9;
  edgeR.rotation.y = -0.4;
  body.add(edgeR);

  // Cola con punta de flecha (acento).
  const tail = new T.Group();
  tail.position.set(0, 0.8, -0.55);
  tail.rotation.x = -0.6;
  const td1 = mkMesh(T, new T.SphereGeometry(0.18, 16, 12), mats.shell, 0, 0.1, -0.15);
  const td2 = mkMesh(T, new T.SphereGeometry(0.13, 14, 10), mats.shell, 0, 0.3, -0.35);
  const spade = mkMesh(T, new T.ConeGeometry(0.16, 0.4, 4), mats.accent, 0, 0.52, -0.42);
  spade.rotation.x = -0.4;
  tail.add(td1, td2, spade);
  body.add(tail);

  const head = new T.Group();
  head.position.y = 2.1;
  body.add(head);

  // Cráneo + hocico prominente.
  const skull = mkMesh(T, new T.SphereGeometry(0.62, 40, 28), mats.shell, 0, 0.32, 0);
  skull.scale.set(1, 0.92, 0.95);
  head.add(skull);
  const muzzle = mkMesh(T, new T.SphereGeometry(0.3, 24, 18), mats.face, 0, 0.05, 0.5);
  muzzle.scale.set(0.95, 0.75, 1.15);
  head.add(muzzle);
  head.add(mkMesh(T, new T.SphereGeometry(0.06, 14, 10), mats.accent, 0, 0.12, 0.8));

  // Cuernos curvados hacia atrás (acento).
  const hornGeo = new T.ConeGeometry(0.11, 0.55, 6);
  const hornL = mkMesh(T, hornGeo, mats.accent, -0.4, 0.75, -0.05);
  hornL.rotation.z = 0.55;
  hornL.rotation.x = -0.35;
  head.add(hornL);
  const hornR = mkMesh(T, hornGeo, mats.accent, 0.4, 0.75, -0.05);
  hornR.rotation.z = -0.55;
  hornR.rotation.x = -0.35;
  head.add(hornR);

  const face = buildFace(T, mats, head, {
    eyeY: 0.36,
    eyeZ: 0.55,
    spread: 0.28,
    eyeR: 0.14,
    mouthY: -0.08,
    mouthZ: 0.78,
    jawY: -0.16,
    jawZ: 0.55,
    lidMat: mats.shell,
    noTeeth: false,
    eyeScale: 1.15,
  });
  const jawMesh = mkMesh(T, new T.SphereGeometry(0.24, 20, 14), mats.face, 0, -0.04, 0.15);
  jawMesh.scale.set(0.9, 0.5, 0.95);
  face.jaw.add(jawMesh);

  // Garras en las manos.
  const armL = mkArm(T, mats, -1, { shoulderY: 1.45, len: 0.85, mat: mats.shell });
  const armR = mkArm(T, mats, 1, { shoulderY: 1.45, len: 0.85, mat: mats.shell });
  const clawGeo = new T.ConeGeometry(0.045, 0.16, 4);
  for (const el of [armL.elbow, armR.elbow]) {
    for (const cx of [-0.07, 0, 0.07]) {
      const claw = mkMesh(T, clawGeo, mats.accent, cx, -0.62, 0.06);
      claw.rotation.x = Math.PI;
      el.add(claw);
    }
  }
  body.add(armL.shoulder, armR.shoulder);

  root.scale.setScalar(0.95);
  return {
    root,
    body,
    head,
    jaw: face.jaw,
    jawBaseY: face.jawBaseY,
    eyeL: face.eyeL,
    eyeR: face.eyeR,
    pupilL: face.pupilL,
    pupilR: face.pupilR,
    lidL: face.lidL,
    lidR: face.lidR,
    browL: face.browL,
    browR: face.browR,
    browBaseY: face.browBaseY,
    shoulderL: armL.shoulder,
    shoulderR: armR.shoulder,
    elbowL: armL.elbow,
    elbowR: armR.elbow,
    core,
    shadow,
    hoverRing,
    tail,
    anim: { headBaseY: 2.1, bodyBaseY: 0.55, rootScale: 0.95, tailWag: 5 },
  };
}

/** Capi — la tortuga: caparazón domo con reborde y placas, aletas
 *  laterales y cabeza asomando del frente. */
function buildTurtleRig(T: ThreeModule, spec?: AvatarSpec): AvatarRig {
  const mats = makeMats(T, spec, 'soft');
  const { root, shadow, hoverRing } = buildBase(T, mats);

  const body = new T.Group();
  body.position.y = 0.5;
  root.add(body);

  // Patas cortas abajo.
  const footGeo = new T.SphereGeometry(0.14, 14, 10);
  for (const [fx, fz] of [
    [-0.3, 0.25],
    [0.3, 0.25],
    [-0.3, -0.3],
    [0.3, -0.3],
  ] as const) {
    const f = mkMesh(T, footGeo, mats.detail, fx, 0.15, fz);
    f.scale.set(1.1, 0.6, 1.3);
    body.add(f);
  }

  // Caparazón domo + reborde.
  const shell = mkMesh(
    T,
    new T.SphereGeometry(0.72, 36, 24, 0, Math.PI * 2, 0, Math.PI / 2),
    mats.shell,
    0,
    0.55,
    -0.05
  );
  shell.scale.set(1.15, 0.95, 1.1);
  body.add(shell);
  const rim = mkMesh(T, new T.TorusGeometry(0.78, 0.07, 10, 40), mats.detail, 0, 0.58, -0.05);
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(1.15, 1.1, 1);
  body.add(rim);
  // Placas del caparazón (discos detail sobre el domo).
  const plateGeo = new T.SphereGeometry(0.16, 14, 10);
  for (const [px, py, pz] of [
    [0, 1.15, -0.1],
    [-0.3, 1.0, -0.15],
    [0.3, 1.0, -0.15],
    [-0.15, 0.95, 0.35],
    [0.15, 0.95, 0.35],
  ] as const) {
    const p = mkMesh(T, plateGeo, mats.detail, px, py, pz);
    p.scale.set(1, 0.4, 1);
    body.add(p);
  }
  const core = mkMesh(T, new T.OctahedronGeometry(0.13), mats.primary, 0, 0.95, 0.5);
  body.add(core);

  const head = new T.Group();
  head.position.y = 1.35;
  head.position.z = 0.35;
  body.add(head);

  // Cabeza que asoma del caparazón.
  const skull = mkMesh(T, new T.SphereGeometry(0.42, 32, 22), mats.shell, 0, 0.1, 0);
  skull.scale.set(1, 0.95, 0.95);
  head.add(skull);
  const snout = mkMesh(T, new T.SphereGeometry(0.2, 18, 12), mats.face, 0, -0.02, 0.32);
  snout.scale.set(0.9, 0.7, 1.0);
  head.add(snout);
  head.add(mkMesh(T, new T.SphereGeometry(0.045, 12, 8), mats.accent, 0, 0.03, 0.48));

  // Ojos pequeños y juntos arriba del hocico.
  const face = buildFace(T, mats, head, {
    eyeY: 0.3,
    eyeZ: 0.32,
    spread: 0.18,
    eyeR: 0.11,
    mouthY: -0.14,
    mouthZ: 0.4,
    jawY: -0.18,
    jawZ: 0.28,
    lidMat: mats.shell,
    noTeeth: true,
    eyeScale: 1.0,
  });
  const jawMesh = mkMesh(T, new T.SphereGeometry(0.14, 14, 10), mats.face, 0, -0.03, 0.1);
  jawMesh.scale.set(0.9, 0.55, 0.8);
  face.jaw.add(jawMesh);

  // Aletas: grupos shoulder con "remo" aplastado (como el búho).
  const mkFlipper = (side: 1 | -1) => {
    const shoulder = new T.Group();
    shoulder.position.set(0.72 * side, 0.85, 0.05);
    shoulder.rotation.set(0.2, 0, 0.9 * side);
    const paddle = mkMesh(T, new T.SphereGeometry(0.32, 18, 12), mats.shell, 0, -0.3, 0);
    paddle.scale.set(0.4, 1.4, 0.9);
    shoulder.add(paddle);
    const tip = mkMesh(T, new T.SphereGeometry(0.12, 12, 8), mats.detail, 0, -0.68, 0);
    tip.scale.set(0.5, 1.4, 0.8);
    shoulder.add(tip);
    const elbow = new T.Group();
    elbow.position.y = -0.75;
    shoulder.add(elbow);
    return { shoulder, elbow };
  };
  const flL = mkFlipper(-1);
  const flR = mkFlipper(1);
  body.add(flL.shoulder, flR.shoulder);

  root.scale.setScalar(0.95);
  return {
    root,
    body,
    head,
    jaw: face.jaw,
    jawBaseY: face.jawBaseY,
    eyeL: face.eyeL,
    eyeR: face.eyeR,
    pupilL: face.pupilL,
    pupilR: face.pupilR,
    lidL: face.lidL,
    lidR: face.lidR,
    browL: face.browL,
    browR: face.browR,
    browBaseY: face.browBaseY,
    shoulderL: flL.shoulder,
    shoulderR: flR.shoulder,
    elbowL: flL.elbow,
    elbowR: flR.elbow,
    core,
    shadow,
    hoverRing,
    anim: { headBaseY: 1.35, bodyBaseY: 0.5, rootScale: 0.95 },
  };
}

/** Cadena de esferas colgante — tentáculo de medusa. `matFn` elige
 *  material por segmento ( punta de color). */
function mkTentacle(T: ThreeModule, mats: Mats, segments = 4, spread = 0.06): THREE_TYPE.Group {
  const g = new T.Group();
  for (let i = 0; i < segments; i++) {
    const r = 0.1 * (1 - i * 0.16);
    const s = mkMesh(
      T,
      new T.SphereGeometry(r, 12, 10),
      i === segments - 1 ? mats.accent : mats.shell,
      Math.sin(i * 1.4 + spread * 10) * 0.06,
      -i * 0.17,
      Math.cos(i * 1.1) * 0.04
    );
    g.add(s);
  }
  return g;
}

/** Medusa — campana Translúcida con núcleo luminoso y 5 tentáculos
 *  colgando; flota (sin patas). Los tentáculos laterales van en los
 *  grupos shoulder/elbow para que los emotes los balanceen. */
function buildMedusaRig(T: ThreeModule, spec?: AvatarSpec): AvatarRig {
  const mats = makeMats(T, spec, 'soft');
  const { root, shadow, hoverRing } = buildBase(T, mats);

  const body = new T.Group();
  body.position.y = 0.85;
  root.add(body);

  // Falda interna de la campana (bajo el domo).
  const skirt = mkMesh(
    T,
    new T.CylinderGeometry(0.42, 0.62, 0.5, 24, 1, true),
    mats.shellDark,
    0,
    1.15,
    0
  );
  body.add(skirt);

  const head = new T.Group();
  head.position.y = 1.55;
  body.add(head);

  // Campana: domo aplanado + reborde.
  const bell = mkMesh(T, new T.SphereGeometry(0.78, 40, 28), mats.shell, 0, 0.4, 0);
  bell.scale.set(1.08, 0.82, 0.95);
  head.add(bell);
  const rim = mkMesh(T, new T.TorusGeometry(0.72, 0.05, 10, 44), mats.accent, 0, 0.12, 0);
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(1.05, 0.95, 1);
  head.add(rim);

  // Núcleo luminoso dentro de la campana.
  const core = mkMesh(T, new T.OctahedronGeometry(0.17), mats.primary, 0, 0.28, 0.5);
  head.add(core);
  const coreGlow = mkMesh(T, new T.SphereGeometry(0.1, 14, 10), mats.primary, 0, 0.28, 0.52);
  head.add(coreGlow);

  const face = buildFace(T, mats, head, {
    eyeY: 0.48,
    eyeZ: 0.6,
    spread: 0.28,
    eyeR: 0.14,
    mouthY: 0.18,
    mouthZ: 0.66,
    jawY: 0.1,
    jawZ: 0.5,
    lidMat: mats.shellDark,
    noTeeth: true,
    eyeScale: 1.15,
  });
  // Sonrisa de medusa: línea corta.
  const jawMesh = mkMesh(T, new T.SphereGeometry(0.13, 14, 10), mats.mouth, 0, -0.02, 0.06);
  jawMesh.scale.set(1.2, 0.5, 0.7);
  face.jaw.add(jawMesh);

  // Tentáculos: 2 laterales articulados (shoulder+elbow) + 3 estáticos.
  const tentL = mkTentacle(T, mats, 5);
  const shoulderL = new T.Group();
  shoulderL.position.set(-0.6, 1.15, 0);
  shoulderL.rotation.set(0.1, 0, 0.5);
  tentL.position.y = 0;
  shoulderL.add(tentL);
  const elbowL = new T.Group();
  elbowL.position.y = -0.7;
  const tentL2 = mkTentacle(T, mats, 4);
  elbowL.add(tentL2);
  shoulderL.add(elbowL);

  const tentR = mkTentacle(T, mats, 5, 2);
  const shoulderR = new T.Group();
  shoulderR.position.set(0.6, 1.15, 0);
  shoulderR.rotation.set(0.1, 0, -0.5);
  shoulderR.add(tentR);
  const elbowR = new T.Group();
  elbowR.position.y = -0.7;
  const tentR2 = mkTentacle(T, mats, 4, 5);
  elbowR.add(tentR2);
  shoulderR.add(elbowR);

  body.add(shoulderL, shoulderR);

  // Tentáculos estáticos bajo la falda.
  for (const tx of [-0.35, 0, 0.35]) {
    const t = mkTentacle(T, mats, 4, tx * 8);
    t.position.set(tx, 1.0, tx * 0.3);
    body.add(t);
  }

  // Cola-tentáculo central con wag.
  const tail = new T.Group();
  tail.position.set(0, 0.95, -0.45);
  tail.rotation.x = 0.9;
  tail.add(mkTentacle(T, mats, 5));
  body.add(tail);

  root.scale.setScalar(0.95);
  return {
    root,
    body,
    head,
    jaw: face.jaw,
    jawBaseY: face.jawBaseY,
    eyeL: face.eyeL,
    eyeR: face.eyeR,
    pupilL: face.pupilL,
    pupilR: face.pupilR,
    lidL: face.lidL,
    lidR: face.lidR,
    browL: face.browL,
    browR: face.browR,
    browBaseY: face.browBaseY,
    shoulderL,
    shoulderR,
    elbowL,
    elbowR,
    core,
    shadow,
    hoverRing,
    tail,
    anim: { headBaseY: 1.55, bodyBaseY: 0.85, rootScale: 0.95, tailWag: 4 },
  };
}

/** Tibu — el tiburón: hocico redondo, aleta dorsal, cola doble,
 *  sonrisa con dientes y agallas laterales. */
function buildSharkRig(T: ThreeModule, spec?: AvatarSpec): AvatarRig {
  const mats = makeMats(T, spec, 'soft');
  const { root, shadow, hoverRing } = buildBase(T, mats);

  const body = new T.Group();
  body.position.y = 0.55;
  root.add(body);

  // Cuerpo TORPEDO: esfera alargada horizontal — nada que ver con las
  // mascotas redondas; la cabeza va adelantada.
  const torpedo = mkMesh(T, new T.SphereGeometry(0.55, 32, 24), mats.shell, 0, 0.95, -0.05);
  torpedo.scale.set(1.45, 0.72, 0.9);
  body.add(torpedo);
  const belly = mkMesh(T, new T.SphereGeometry(0.42, 24, 18), mats.face, 0, 0.85, 0.2);
  belly.scale.set(1.3, 0.85, 0.55);
  body.add(belly);
  const core = mkMesh(T, new T.OctahedronGeometry(0.14), mats.primary, 0, 1.05, 0.42);
  body.add(core);

  // Cola: aleta caudal doble (arriba y abajo, detalle).
  const tail = new T.Group();
  tail.position.set(0, 0.9, -0.5);
  tail.rotation.x = -0.4;
  const up = mkMesh(T, new T.ConeGeometry(0.16, 0.55, 4), mats.detail, 0, 0.35, -0.15);
  up.rotation.x = -0.5;
  up.scale.set(0.6, 1, 1.4);
  const down = mkMesh(T, new T.ConeGeometry(0.14, 0.45, 4), mats.detail, 0, -0.3, -0.15);
  down.rotation.x = Math.PI + 0.5;
  down.scale.set(0.6, 1, 1.4);
  tail.add(up, down);
  body.add(tail);

  const head = new T.Group();
  head.position.y = 1.75;
  body.add(head);

  // Cráneo + hocico.
  const skull = mkMesh(T, new T.SphereGeometry(0.62, 40, 28), mats.shell, 0, 0.3, 0);
  skull.scale.set(1.05, 0.9, 0.95);
  head.add(skull);
  const muzzle = mkMesh(T, new T.SphereGeometry(0.3, 24, 18), mats.face, 0, 0.0, 0.5);
  muzzle.scale.set(1.0, 0.65, 1.0);
  head.add(muzzle);

  // Aleta dorsal en la coronilla.
  const dorsal = mkMesh(T, new T.ConeGeometry(0.2, 0.5, 4), mats.detail, 0, 0.85, -0.15);
  dorsal.rotation.x = -0.35;
  dorsal.scale.set(0.7, 1, 1.6);
  head.add(dorsal);

  // Agallas: 3 líneas curvas por lado (toroides finos).
  const gillGeo = new T.TorusGeometry(0.14, 0.015, 6, 16, Math.PI * 0.8);
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 3; i++) {
      const g = mkMesh(T, gillGeo, mats.detail, side * 0.58, 0.15 - i * 0.14, 0.15);
      g.rotation.y = side * Math.PI * 0.5;
      g.rotation.z = side * (Math.PI * 0.1);
      head.add(g);
    }
  }

  const face = buildFace(T, mats, head, {
    eyeY: 0.42,
    eyeZ: 0.52,
    spread: 0.3,
    eyeR: 0.13,
    mouthY: -0.12,
    mouthZ: 0.72,
    jawY: -0.16,
    jawZ: 0.5,
    lidMat: mats.shell,
    noTeeth: true,
    eyeScale: 1.1,
  });
  // Sonrisa de tiburón: fila de dientes blancos alrededor de la boca.
  const toothGeo = new T.ConeGeometry(0.05, 0.12, 4);
  for (const tx of [-0.3, -0.15, 0, 0.15, 0.3]) {
    const up2 = mkMesh(T, toothGeo, mats.tooth, tx, -0.06, 0.78);
    up2.rotation.x = Math.PI;
    head.add(up2);
    const lo = mkMesh(T, toothGeo, mats.tooth, tx, -0.2, 0.74);
    head.add(lo);
  }
  const jawMesh = mkMesh(T, new T.SphereGeometry(0.22, 18, 12), mats.face, 0, -0.04, 0.14);
  jawMesh.scale.set(0.95, 0.5, 0.9);
  face.jaw.add(jawMesh);

  // Aletas pectorales pequeñas a los costados.
  const mkFin = (side: 1 | -1) => {
    const shoulder = new T.Group();
    shoulder.position.set(0.6 * side, 1.15, 0.1);
    shoulder.rotation.set(0.3, 0, 0.7 * side);
    const fin = mkMesh(T, new T.SphereGeometry(0.26, 16, 12), mats.detail, 0, -0.25, 0);
    fin.scale.set(0.4, 1.2, 0.8);
    shoulder.add(fin);
    const elbow = new T.Group();
    elbow.position.y = -0.55;
    shoulder.add(elbow);
    return { shoulder, elbow };
  };
  const finL = mkFin(-1);
  const finR = mkFin(1);
  body.add(finL.shoulder, finR.shoulder);

  root.scale.setScalar(0.95);
  return {
    root,
    body,
    head,
    jaw: face.jaw,
    jawBaseY: face.jawBaseY,
    eyeL: face.eyeL,
    eyeR: face.eyeR,
    pupilL: face.pupilL,
    pupilR: face.pupilR,
    lidL: face.lidL,
    lidR: face.lidR,
    browL: face.browL,
    browR: face.browR,
    browBaseY: face.browBaseY,
    shoulderL: finL.shoulder,
    shoulderR: finR.shoulder,
    elbowL: finL.elbow,
    elbowR: finR.elbow,
    core,
    shadow,
    hoverRing,
    tail,
    anim: { headBaseY: 1.75, bodyBaseY: 0.55, rootScale: 0.95, tailWag: 7 },
  };
}

/** Volt — el drone: cuerpo metálico con visor oscuro, dos rotores en
 *  brazos articulados y propulsores luminosos. Flota. */
function buildDroneRig(T: ThreeModule, spec?: AvatarSpec): AvatarRig {
  const mats = makeMats(T, spec, 'metal');
  const { root, shadow, hoverRing } = buildBase(T, mats);

  const body = new T.Group();
  body.position.y = 0.9;
  root.add(body);

  // Casco ANCHO y bajo — el drone es un disco volante, no una cápsula.
  const hull = mkMesh(T, new T.CapsuleGeometry(0.42, 0.45, 8, 24), mats.shell, 0, 1.0, 0);
  hull.scale.set(1.45, 0.75, 1.1);
  body.add(hull);
  const belly = mkMesh(T, new T.SphereGeometry(0.36, 20, 14), mats.face, 0, 0.9, 0.2);
  belly.scale.set(0.9, 0.7, 0.5);
  body.add(belly);
  const core = mkMesh(T, new T.CylinderGeometry(0.18, 0.18, 0.08, 20), mats.primary, 0, 1.0, 0.4);
  core.rotation.x = Math.PI / 2;
  body.add(core);

  // Propulsores: conos invertidos con punta luminosa abajo.
  for (const px of [-0.22, 0.22]) {
    const thr = mkMesh(T, new T.ConeGeometry(0.12, 0.35, 10), mats.shellDark, px, 0.45, 0);
    thr.rotation.x = Math.PI;
    body.add(thr);
    body.add(mkMesh(T, new T.SphereGeometry(0.07, 12, 10), mats.primary, px, 0.28, 0));
  }

  const head = new T.Group();
  head.position.y = 1.95;
  body.add(head);

  // Domo del casco + visor oscuro.
  const dome = mkMesh(
    T,
    new T.SphereGeometry(0.6, 36, 24, 0, Math.PI * 2, 0, Math.PI / 2),
    mats.shell,
    0,
    0.15,
    0
  );
  dome.scale.set(1.05, 0.9, 0.95);
  head.add(dome);
  const visor = mkMesh(T, new T.BoxGeometry(0.85, 0.22, 0.1), mats.shellDark, 0, 0.28, 0.42);
  visor.rotation.x = -0.15;
  head.add(visor);

  const face = buildFace(T, mats, head, {
    eyeY: 0.32,
    eyeZ: 0.5,
    spread: 0.26,
    eyeR: 0.13,
    mouthY: -0.12,
    mouthZ: 0.55,
    jawY: -0.15,
    jawZ: 0.4,
    lidMat: mats.shell,
    noTeeth: true,
    eyeScale: 1.1,
  });
  // Boca del drone: ranura de ventilación (3 líneas).
  for (let i = 0; i < 3; i++) {
    const vent = mkMesh(
      T,
      new T.BoxGeometry(0.3 - i * 0.06, 0.02, 0.02),
      mats.accent,
      0,
      -0.18 - i * 0.05,
      0.52
    );
    face.jaw.add(vent);
  }

  // Brazos con rotores: shoulder = brazo, elbow = mástil + rotor.
  const mkRotorArm = (side: 1 | -1) => {
    const shoulder = new T.Group();
    shoulder.position.set(0.62 * side, 1.55, 0);
    shoulder.rotation.set(0.1, 0, 0.5 * side);
    shoulder.add(mkMesh(T, new T.CapsuleGeometry(0.09, 0.4, 6, 12), mats.shellDark, 0, -0.2, 0));
    const elbow = new T.Group();
    elbow.position.y = -0.45;
    // Mástil + disco de rotor (aro accent + 2 aspas detail).
    elbow.add(mkMesh(T, new T.CylinderGeometry(0.03, 0.03, 0.3, 8), mats.shellDark, 0, 0.15, 0));
    const ring = mkMesh(T, new T.TorusGeometry(0.3, 0.025, 8, 28), mats.accent, 0, 0.32, 0);
    ring.rotation.x = Math.PI / 2;
    elbow.add(ring);
    const bladeGeo = new T.BoxGeometry(0.55, 0.015, 0.06);
    const b1 = mkMesh(T, bladeGeo, mats.detail, 0, 0.33, 0);
    const b2 = mkMesh(T, bladeGeo, mats.detail, 0, 0.33, 0);
    b2.rotation.y = Math.PI / 2;
    elbow.add(b1, b2);
    shoulder.add(elbow);
    return { shoulder, elbow };
  };
  const armL = mkRotorArm(-1);
  const armR = mkRotorArm(1);
  body.add(armL.shoulder, armR.shoulder);

  // Antena con luz.
  head.add(mkMesh(T, new T.CylinderGeometry(0.015, 0.015, 0.35, 8), mats.shellDark, 0.3, 0.85, 0));
  head.add(mkMesh(T, new T.SphereGeometry(0.05, 12, 10), mats.primary, 0.3, 1.05, 0));

  root.scale.setScalar(0.95);
  return {
    root,
    body,
    head,
    jaw: face.jaw,
    jawBaseY: face.jawBaseY,
    eyeL: face.eyeL,
    eyeR: face.eyeR,
    pupilL: face.pupilL,
    pupilR: face.pupilR,
    lidL: face.lidL,
    lidR: face.lidR,
    browL: face.browL,
    browR: face.browR,
    browBaseY: face.browBaseY,
    shoulderL: armL.shoulder,
    shoulderR: armR.shoulder,
    elbowL: armL.elbow,
    elbowR: armR.elbow,
    core,
    shadow,
    hoverRing,
    anim: { headBaseY: 1.95, bodyBaseY: 0.9, rootScale: 0.95 },
  };
}

/** Serafín — el ángel: túnica acampanada, alas de plumas en la
 *  espalda, halo luminoso sobre la cabeza y cachetes. */
function buildAngelRig(T: ThreeModule, spec?: AvatarSpec): AvatarRig {
  const mats = makeMats(T, spec, 'soft');
  const { root, shadow, hoverRing } = buildBase(T, mats);

  const body = new T.Group();
  body.position.y = 0.5;
  root.add(body);

  // Túnica acampanada (cilindro que ensancha abajo) + fajín.
  body.add(mkMesh(T, new T.CylinderGeometry(0.34, 0.62, 1.25, 28), mats.shell, 0, 0.95, 0));
  const sash = mkMesh(T, new T.TorusGeometry(0.5, 0.05, 8, 32), mats.accent, 0, 0.6, 0);
  sash.rotation.x = Math.PI / 2;
  body.add(sash);
  // Panza de la túnica.
  const belly = mkMesh(T, new T.SphereGeometry(0.36, 20, 14), mats.face, 0, 0.95, 0.22);
  belly.scale.set(0.85, 1.0, 0.55);
  body.add(belly);
  const core = mkMesh(T, new T.OctahedronGeometry(0.14), mats.primary, 0, 1.1, 0.4);
  body.add(core);

  // Alas: dos capas de plumas aplanadas en la espalda.
  for (const side of [-1, 1] as const) {
    const wing = new T.Group();
    wing.position.set(0.45 * side, 1.45, -0.3);
    wing.rotation.z = side * 0.5;
    wing.rotation.y = side * -0.4;
    const inner = mkMesh(
      T,
      new T.SphereGeometry(0.34, 18, 12),
      mats.shellDark,
      0.15 * side,
      0.15,
      0
    );
    inner.scale.set(1.4, 0.5, 0.7);
    wing.add(inner);
    for (let i = 0; i < 3; i++) {
      const feather = mkMesh(
        T,
        new T.SphereGeometry(0.12 - i * 0.02, 12, 10),
        mats.detail,
        0.4 * side + i * 0.12 * side,
        0.05 - i * 0.16,
        0.05
      );
      feather.scale.set(1.6, 0.5, 0.6);
      wing.add(feather);
    }
    body.add(wing);
  }

  const head = new T.Group();
  head.position.y = 2.0;
  body.add(head);

  // Cabeza + cabello rizado (esferas detail en la coronilla).
  const skull = mkMesh(T, new T.SphereGeometry(0.56, 40, 28), mats.face, 0, 0.28, 0);
  skull.scale.set(1, 0.95, 0.95);
  head.add(skull);
  for (const [hx, hy] of [
    [-0.35, 0.75],
    [0, 0.82],
    [0.35, 0.75],
  ] as const) {
    head.add(mkMesh(T, new T.SphereGeometry(0.13, 14, 10), mats.detail, hx, hy, -0.05));
  }

  // Halo luminoso sobre la cabeza.
  const halo = mkMesh(T, new T.TorusGeometry(0.3, 0.035, 10, 40), mats.accent, 0, 1.05, 0);
  halo.rotation.x = Math.PI / 2 - 0.15;
  head.add(halo);

  const face = buildFace(T, mats, head, {
    eyeY: 0.34,
    eyeZ: 0.5,
    spread: 0.27,
    eyeR: 0.14,
    mouthY: -0.1,
    mouthZ: 0.62,
    jawY: -0.15,
    jawZ: 0.45,
    lidMat: mats.face,
    noTeeth: true,
    eyeScale: 1.15,
  });
  // Cachetes rosados.
  const cheekGeo = new T.SphereGeometry(0.07, 12, 10);
  const cheekL = mkMesh(T, cheekGeo, mats.accent, -0.38, -0.02, 0.48);
  cheekL.scale.set(1, 0.7, 0.5);
  head.add(cheekL);
  const cheekR = mkMesh(T, cheekGeo, mats.accent, 0.38, -0.02, 0.48);
  cheekR.scale.set(1, 0.7, 0.5);
  head.add(cheekR);

  const armL = mkArm(T, mats, -1, { shoulderY: 1.5, len: 0.8, mat: mats.face });
  const armR = mkArm(T, mats, 1, { shoulderY: 1.5, len: 0.8, mat: mats.face });
  body.add(armL.shoulder, armR.shoulder);

  root.scale.setScalar(0.95);
  return {
    root,
    body,
    head,
    jaw: face.jaw,
    jawBaseY: face.jawBaseY,
    eyeL: face.eyeL,
    eyeR: face.eyeR,
    pupilL: face.pupilL,
    pupilR: face.pupilR,
    lidL: face.lidL,
    lidR: face.lidR,
    browL: face.browL,
    browR: face.browR,
    browBaseY: face.browBaseY,
    shoulderL: armL.shoulder,
    shoulderR: armR.shoulder,
    elbowL: armL.elbow,
    elbowR: armR.elbow,
    core,
    shadow,
    hoverRing,
    anim: { headBaseY: 2.0, bodyBaseY: 0.5, rootScale: 0.95 },
  };
}

/** Iria — exploradora humana estilizada con rasgos y ropa propios. */
function buildHumanoidRig(T: ThreeModule, spec?: AvatarSpec): AvatarRig {
  const mats = makeMats(T, spec, 'soft');
  const { root, shadow, hoverRing } = buildBase(T, mats);
  const body = new T.Group();
  body.position.y = 0.55;
  root.add(body);

  const torso = mkMesh(T, new T.CapsuleGeometry(0.43, 0.7, 8, 24), mats.shell, 0, 1.12, 0);
  torso.scale.set(1.05, 1, 0.82);
  body.add(torso);
  body.add(mkMesh(T, new T.CylinderGeometry(0.18, 0.21, 0.32, 20), mats.face, 0, 1.72, 0));
  body.add(mkMesh(T, new T.TorusGeometry(0.29, 0.055, 10, 32), mats.accent, 0, 1.63, 0.02));
  const core = mkMesh(T, new T.OctahedronGeometry(0.12), mats.primary, 0, 1.14, 0.39);
  body.add(core);

  for (const side of [-1, 1] as const) {
    const leg = mkMesh(
      T,
      new T.CapsuleGeometry(0.14, 0.52, 6, 14),
      mats.shellDark,
      side * 0.22,
      0.29,
      0
    );
    body.add(leg);
    const boot = mkMesh(
      T,
      new T.SphereGeometry(0.17, 16, 12),
      mats.accent,
      side * 0.22,
      0.06,
      0.12
    );
    boot.scale.set(1.2, 0.62, 1.45);
    body.add(boot);
  }

  const head = new T.Group();
  head.position.y = 1.95;
  body.add(head);
  const variant = spec?.appearance_variant ?? 0;
  const skull = mkMesh(T, new T.SphereGeometry(0.59, 40, 28), mats.face, 0, 0.22, 0);
  skull.scale.set(0.88, 1.06, 0.82);
  head.add(skull);
  const hairCap = mkMesh(
    T,
    new T.SphereGeometry(0.62, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.56),
    mats.shellDark,
    0,
    0.34,
    0
  );
  hairCap.scale.set(variant === 1 ? 0.9 : 1, variant === 2 ? 1.04 : 0.92, 0.94);
  hairCap.rotation.z = variant === 1 ? -0.12 : variant === 2 ? 0.1 : 0;
  head.add(hairCap);
  for (const side of [-1, 1] as const) {
    const lock = mkMesh(
      T,
      new T.CapsuleGeometry(0.13, variant === 2 ? 0.58 : 0.48, 6, 12),
      mats.shellDark,
      side * (variant === 1 ? 0.45 : 0.48),
      0.06,
      0.02
    );
    lock.rotation.z = side * (variant === 1 ? -0.28 : -0.12);
    head.add(lock);
    const ear = mkMesh(T, new T.SphereGeometry(0.12, 16, 12), mats.face, side * 0.5, 0.08, 0.02);
    ear.scale.set(0.65, 1.1, 0.5);
    head.add(ear);
  }

  const face = buildFace(T, mats, head, {
    eyeY: 0.23,
    eyeZ: 0.47,
    spread: 0.22,
    eyeR: 0.105,
    mouthY: -0.22,
    mouthZ: 0.49,
    jawY: -0.24,
    jawZ: 0.42,
    lidMat: mats.face,
    eyeScale: 0.96,
  });
  const nose = mkMesh(T, new T.ConeGeometry(0.06, 0.15, 8), mats.face, 0, -0.01, 0.55);
  nose.rotation.x = Math.PI / 2;
  head.add(nose);
  const cheekMat = new T.MeshStandardMaterial({
    color: 0xd88783,
    transparent: true,
    opacity: 0.28,
    roughness: 0.8,
    depthWrite: false,
  });
  for (const side of [-1, 1] as const) {
    const cheek = mkMesh(T, new T.SphereGeometry(0.1, 14, 10), cheekMat, side * 0.3, -0.09, 0.43);
    cheek.scale.set(1.35, 0.48, 0.22);
    head.add(cheek);
  }
  head.add(mkMesh(T, new T.TorusGeometry(0.57, 0.025, 8, 36), mats.accent, 0, 0.43, 0));

  const armL = mkArm(T, mats, -1, { shoulderY: 1.48, len: 0.9, mat: mats.shell });
  const armR = mkArm(T, mats, 1, { shoulderY: 1.48, len: 0.9, mat: mats.shell });
  body.add(armL.shoulder, armR.shoulder);

  root.scale.setScalar(0.95);
  return {
    root,
    body,
    head,
    jaw: face.jaw,
    jawBaseY: face.jawBaseY,
    eyeL: face.eyeL,
    eyeR: face.eyeR,
    pupilL: face.pupilL,
    pupilR: face.pupilR,
    lidL: face.lidL,
    lidR: face.lidR,
    browL: face.browL,
    browR: face.browR,
    browBaseY: face.browBaseY,
    shoulderL: armL.shoulder,
    shoulderR: armR.shoulder,
    elbowL: armL.elbow,
    elbowR: armR.elbow,
    core,
    shadow,
    hoverRing,
    anim: { headBaseY: 1.95, bodyBaseY: 0.55, rootScale: 0.95 },
  };
}

/** Polilla de Cuarzo — cuerpo leve, antenas y alas facetadas que aletean. */
function buildMothRig(T: ThreeModule, spec?: AvatarSpec): AvatarRig {
  const mats = makeMats(T, spec, 'soft');
  const { root, shadow, hoverRing } = buildBase(T, mats);
  const body = new T.Group();
  body.position.y = 0.55;
  root.add(body);

  const abdomen = mkMesh(T, new T.SphereGeometry(0.35, 28, 20), mats.shell, 0, 0.92, 0);
  abdomen.scale.set(0.78, 1.35, 0.82);
  body.add(abdomen);
  const thorax = mkMesh(T, new T.SphereGeometry(0.38, 28, 20), mats.shellDark, 0, 1.38, 0.04);
  thorax.scale.set(1, 1.05, 0.82);
  body.add(thorax);
  const core = mkMesh(T, new T.OctahedronGeometry(0.13), mats.primary, 0, 1.13, 0.34);
  body.add(core);

  const head = new T.Group();
  head.position.y = 1.7;
  body.add(head);
  const skull = mkMesh(T, new T.SphereGeometry(0.48, 36, 24), mats.face, 0, 0.12, 0);
  skull.scale.set(1.05, 0.94, 0.82);
  head.add(skull);
  const face = buildFace(T, mats, head, {
    eyeY: 0.17,
    eyeZ: 0.38,
    spread: 0.2,
    eyeR: 0.12,
    mouthY: -0.16,
    mouthZ: 0.4,
    jawY: -0.17,
    jawZ: 0.33,
    lidMat: mats.face,
    noTeeth: true,
    eyeScale: 1.15,
  });

  for (const side of [-1, 1] as const) {
    const antennaCurve = new T.CatmullRomCurve3([
      new T.Vector3(side * 0.12, 0.47, 0),
      new T.Vector3(side * 0.2, 0.76, 0),
      new T.Vector3(side * 0.42, 0.92, 0),
      new T.Vector3(side * 0.5, 0.78, 0),
    ]);
    head.add(new T.Mesh(new T.TubeGeometry(antennaCurve, 16, 0.025, 8, false), mats.accent));
    const tip = mkMesh(T, new T.SphereGeometry(0.075, 14, 10), mats.primary, side * 0.5, 0.78, 0);
    head.add(tip);
  }

  const wingShape = new T.Shape();
  wingShape.moveTo(0, 0);
  wingShape.bezierCurveTo(0.28, 0.52, 0.78, 1.02, 1.02, 0.9);
  wingShape.bezierCurveTo(1.1, 0.62, 0.72, 0.24, 0.12, -0.1);
  wingShape.bezierCurveTo(0.1, 0.24, 0.06, 0.32, 0, 0);
  const wingGeo = new T.ExtrudeGeometry(wingShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.025,
    bevelThickness: 0.025,
  });
  const variant = spec?.appearance_variant ?? 0;

  const makeWing = (side: -1 | 1) => {
    const shoulder = new T.Group();
    shoulder.position.set(side * (variant === 2 ? 0.24 : 0.18), 1.25, -0.08);
    shoulder.rotation.z = -side * 0.12;
    const wing = mkMesh(T, wingGeo, mats.shell, 0, 0, 0);
    wing.scale.set(side * (variant === 1 ? 0.88 : 1), variant === 2 ? 1.12 : 1, 1);
    shoulder.add(wing);
    const spot = mkMesh(
      T,
      new T.SphereGeometry(0.14, 16, 12),
      mats.accent,
      side * 0.62,
      0.54,
      0.07
    );
    spot.scale.set(1, 0.82, 0.28);
    shoulder.add(spot);
    const vein = new T.CatmullRomCurve3([
      new T.Vector3(side * 0.08, 0.08, 0.09),
      new T.Vector3(side * 0.35, 0.4, 0.09),
      new T.Vector3(side * 0.82, 0.8, 0.09),
    ]);
    shoulder.add(new T.Mesh(new T.TubeGeometry(vein, 12, 0.012, 6, false), mats.primary));
    const elbow = new T.Group();
    elbow.position.set(side * 0.58, 0.36, 0);
    shoulder.add(elbow);
    return { shoulder, elbow };
  };
  const wingL = makeWing(-1);
  const wingR = makeWing(1);
  body.add(wingL.shoulder, wingR.shoulder);

  root.scale.setScalar(0.88);
  return {
    root,
    body,
    head,
    jaw: face.jaw,
    jawBaseY: face.jawBaseY,
    eyeL: face.eyeL,
    eyeR: face.eyeR,
    pupilL: face.pupilL,
    pupilR: face.pupilR,
    lidL: face.lidL,
    lidR: face.lidR,
    browL: face.browL,
    browR: face.browR,
    browBaseY: face.browBaseY,
    shoulderL: wingL.shoulder,
    shoulderR: wingR.shoulder,
    elbowL: wingL.elbow,
    elbowR: wingR.elbow,
    core,
    shadow,
    hoverRing,
    anim: { headBaseY: 1.7, bodyBaseY: 0.55, rootScale: 0.88 },
  };
}

/** Archivo Errante — libro de tapa dura con cara, lomo y páginas móviles. */
function buildBookRig(T: ThreeModule, spec?: AvatarSpec): AvatarRig {
  const mats = makeMats(T, spec, 'soft');
  const { root, shadow, hoverRing } = buildBase(T, mats);
  const body = new T.Group();
  body.position.y = 0.55;
  root.add(body);

  const coverShape = new T.Shape();
  coverShape.moveTo(-0.63, -0.78);
  coverShape.quadraticCurveTo(-0.69, -0.78, -0.69, -0.7);
  coverShape.lineTo(-0.69, 0.7);
  coverShape.quadraticCurveTo(-0.68, 0.78, -0.6, 0.78);
  coverShape.lineTo(0.63, 0.7);
  coverShape.lineTo(0.63, -0.69);
  coverShape.quadraticCurveTo(0.62, -0.78, 0.54, -0.78);
  coverShape.closePath();
  const cover = mkMesh(
    T,
    new T.ExtrudeGeometry(coverShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.035,
      bevelThickness: 0.035,
    }),
    mats.shell,
    0,
    1.1,
    0
  );
  const variant = spec?.appearance_variant ?? 0;
  cover.rotation.y = variant === 1 ? -0.06 : variant === 2 ? 0.06 : 0;
  body.add(cover);
  const pages = mkMesh(
    T,
    new T.BoxGeometry(variant === 2 ? 1.06 : 1.12, 1.42, 0.08),
    mats.face,
    variant === 1 ? 0.06 : 0.02,
    1.1,
    0.18
  );
  body.add(pages);
  const spine = mkMesh(T, new T.CapsuleGeometry(0.1, 1.36, 6, 12), mats.accent, -0.62, 1.1, 0.17);
  spine.scale.set(0.72, 1, 0.42);
  body.add(spine);
  for (const y of [0.58, 0.78, 0.98]) {
    body.add(mkMesh(T, new T.BoxGeometry(0.16, 0.022, 0.02), mats.accent, 0.48, y, 0.24));
  }
  const core = mkMesh(T, new T.OctahedronGeometry(0.1), mats.primary, 0, 0.55, 0.24);
  body.add(core);

  const head = new T.Group();
  head.position.set(0, 1.1, 0.24);
  body.add(head);
  const face = buildFace(T, mats, head, {
    eyeY: 0.2,
    eyeZ: 0.09,
    spread: 0.2,
    eyeR: 0.09,
    mouthY: -0.12,
    mouthZ: 0.13,
    jawY: -0.14,
    jawZ: 0.08,
    lidMat: mats.face,
    noTeeth: true,
    eyeScale: 1.05,
  });
  const bookmark = mkMesh(
    T,
    new T.BoxGeometry(0.12, variant === 2 ? 0.62 : 0.5, 0.05),
    mats.primary,
    variant === 1 ? -0.38 : 0.38,
    1.86,
    0.25
  );
  bookmark.rotation.z = -0.08;
  body.add(bookmark);

  const armL = mkArm(T, mats, -1, { shoulderY: 1.48, len: 0.78, mat: mats.face });
  const armR = mkArm(T, mats, 1, { shoulderY: 1.48, len: 0.78, mat: mats.face });
  body.add(armL.shoulder, armR.shoulder);

  root.scale.setScalar(0.88);
  return {
    root,
    body,
    head,
    jaw: face.jaw,
    jawBaseY: face.jawBaseY,
    eyeL: face.eyeL,
    eyeR: face.eyeR,
    pupilL: face.pupilL,
    pupilR: face.pupilR,
    lidL: face.lidL,
    lidR: face.lidR,
    browL: face.browL,
    browR: face.browR,
    browBaseY: face.browBaseY,
    shoulderL: armL.shoulder,
    shoulderR: armR.shoulder,
    elbowL: armL.elbow,
    elbowR: armR.elbow,
    core,
    shadow,
    hoverRing,
    anim: { headBaseY: 1.1, bodyBaseY: 0.55, rootScale: 0.88 },
  };
}

// ─── Dispatcher ──────────────────────────────────────────────────────

export function buildAvatarRig(T: ThreeModule, spec?: AvatarSpec): AvatarRig {
  switch (spec?.character ?? 'robot') {
    case 'humanoid':
      return buildHumanoidRig(T, spec);
    case 'moth':
      return buildMothRig(T, spec);
    case 'book':
      return buildBookRig(T, spec);
    case 'fox':
      return buildFoxRig(T, spec);
    case 'dog':
      return buildDogRig(T, spec);
    case 'ghost':
      return buildGhostRig(T, spec);
    case 'brain':
      return buildBrainRig(T, spec);
    case 'cat':
      return buildCatRig(T, spec);
    case 'owl':
      return buildOwlRig(T, spec);
    case 'rabbit':
      return buildRabbitRig(T, spec);
    case 'alien':
      return buildAlienRig(T, spec);
    case 'dragon':
      return buildDragonRig(T, spec);
    case 'turtle':
      return buildTurtleRig(T, spec);
    case 'medusa':
      return buildMedusaRig(T, spec);
    case 'shark':
      return buildSharkRig(T, spec);
    case 'drone':
      return buildDroneRig(T, spec);
    case 'angel':
      return buildAngelRig(T, spec);
    default:
      return buildRobotRig(T, spec);
  }
}
