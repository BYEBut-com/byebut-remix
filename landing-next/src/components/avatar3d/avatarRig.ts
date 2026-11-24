/**
 * avatarRig — construcción procedural de los avatares 3D de ByeBut.
 *
 * 5 personajes distintos, todos geometría Three.js generada en código
 * (cero assets externos), todos con la MISMA interfaz de animación:
 * ojos + pupilas (look-at), párpados, cejas, mandíbula (jaw sync con
 * TTS), hombros/codos (emotes), core del pecho (soul='code'), sombra
 * fake y hover ring.
 *
 *   robot → Byte, el robot mascota original (grafito + esmeralda + oro)
 *   fox   → zorro del código (orejas triangulares + cola poblada)
 *   dog   → perro guardián (orejas caídas + lengua + cola que mueve)
 *   ghost → fantasma del repo (flota, borde ondulado, sin torso)
 *   brain → cerebro neural (circunvoluciones + antenas de neuronas)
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

export type AvatarCharacterId = 'robot' | 'fox' | 'dog' | 'ghost' | 'brain';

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
}

/** Spec visual del avatar — personaje + paleta (ambos opcionales). */
export interface AvatarSpec {
  character?: AvatarCharacterId;
  palette?: AvatarPalette;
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
  shell: THREE_TYPE.MeshStandardMaterial;
  shellDark: THREE_TYPE.MeshStandardMaterial;
  face: THREE_TYPE.MeshStandardMaterial;
  accent: THREE_TYPE.MeshStandardMaterial;
  primary: THREE_TYPE.MeshStandardMaterial;
  eyeWhite: THREE_TYPE.MeshStandardMaterial;
  pupil: THREE_TYPE.MeshStandardMaterial;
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
  };
  const metal = finish === 'metal';
  return {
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
    eyeWhite: new T.MeshStandardMaterial({
      color: 0xf4f7fb,
      metalness: 0.1,
      roughness: 0.15,
      emissive: 0x8899aa,
      emissiveIntensity: 0.12,
    }),
    pupil: new T.MeshStandardMaterial({
      color: 0x0a0f16,
      metalness: 0.4,
      roughness: 0.2,
      emissive: col.primary,
      emissiveIntensity: 0.35,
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
  const eyeGeo = new T.SphereGeometry(o.eyeR, 24, 18);
  const pupilGeo = new T.SphereGeometry(o.eyeR * 0.47, 16, 12);

  const eyeL = new T.Group();
  eyeL.position.set(-o.spread, o.eyeY, o.eyeZ);
  const eyeLWhite = mkMesh(T, eyeGeo, mats.eyeWhite);
  eyeLWhite.scale.set(1 * es, 1.15 * es, 0.5);
  const pupilL = mkMesh(T, pupilGeo, mats.pupil, 0, 0, o.eyeR * 0.45);
  pupilL.scale.set(1 * es, 1.15 * es, 1.6);
  eyeL.add(eyeLWhite, pupilL);
  head.add(eyeL);

  const eyeR = new T.Group();
  eyeR.position.set(o.spread, o.eyeY, o.eyeZ);
  const eyeRWhite = mkMesh(T, eyeGeo, mats.eyeWhite);
  eyeRWhite.scale.set(1 * es, 1.15 * es, 0.5);
  const pupilR = mkMesh(T, pupilGeo, mats.pupil, 0, 0, o.eyeR * 0.45);
  pupilR.scale.set(1 * es, 1.15 * es, 1.6);
  eyeR.add(eyeRWhite, pupilR);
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

  // Boca: interior + dientes superiores (si el personaje tiene).
  const mouthInner = mkMesh(T, new T.CircleGeometry(0.2, 28), mats.mouth, 0, o.mouthY, o.mouthZ);
  mouthInner.scale.set(1.7, 0.85, 1);
  head.add(mouthInner);
  if (!o.noTeeth) {
    const toothGeo = new T.BoxGeometry(0.11, 0.1, 0.05);
    for (const tx of [-0.21, -0.07, 0.07, 0.21]) {
      head.add(mkMesh(T, toothGeo, mats.tooth, tx, o.mouthY + 0.045, o.mouthZ + 0.01));
    }
  }

  const jaw = new T.Group();
  jaw.position.set(0, o.jawY, o.jawZ);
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

  // Torso + panza clara.
  body.add(mkMesh(T, new T.CapsuleGeometry(0.5, 0.6, 8, 24), mats.shell, 0, 1.0, 0));
  const belly = mkMesh(T, new T.SphereGeometry(0.42, 24, 18), mats.face, 0, 0.95, 0.18);
  belly.scale.set(0.8, 1.05, 0.55);
  body.add(belly);
  const core = mkMesh(T, new T.OctahedronGeometry(0.14), mats.primary, 0, 1.15, 0.42);
  body.add(core);

  // Cola poblada detrás (3 esferas decrecientes + punta clara).
  const tail = new T.Group();
  tail.position.set(0, 0.85, -0.55);
  tail.rotation.x = -0.5;
  const t1 = mkMesh(T, new T.SphereGeometry(0.22, 18, 14), mats.shell, 0, 0.1, -0.15);
  const t2 = mkMesh(T, new T.SphereGeometry(0.17, 16, 12), mats.shell, 0, 0.28, -0.38);
  const t3 = mkMesh(T, new T.SphereGeometry(0.11, 14, 10), mats.face, 0, 0.44, -0.55);
  tail.add(t1, t2, t3);
  body.add(tail);

  const head = new T.Group();
  head.position.y = 2.0;
  body.add(head);

  // Cráneo + hocico + nariz.
  const skull = mkMesh(T, new T.SphereGeometry(0.62, 40, 28), mats.shell, 0, 0.3, 0);
  skull.scale.set(1, 0.95, 0.9);
  head.add(skull);
  const muzzle = mkMesh(T, new T.SphereGeometry(0.3, 24, 18), mats.face, 0, 0.05, 0.5);
  muzzle.scale.set(0.9, 0.75, 1.1);
  head.add(muzzle);
  head.add(mkMesh(T, new T.SphereGeometry(0.07, 14, 10), mats.accent, 0, 0.12, 0.78));

  // Orejas triangulares.
  const earGeo = new T.ConeGeometry(0.16, 0.42, 4);
  const earL = mkMesh(T, earGeo, mats.shellDark, -0.38, 0.85, 0);
  earL.rotation.z = 0.25;
  head.add(earL);
  const earR = mkMesh(T, earGeo, mats.shellDark, 0.38, 0.85, 0);
  earR.rotation.z = -0.25;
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
    anim: { headBaseY: 2.0, bodyBaseY: 0.55, rootScale: 0.95, tailWag: 5 },
  };
}

/** Perro — orejas caídas, hocico redondo, lengua y cola que mueve. */
function buildDogRig(T: ThreeModule, spec?: AvatarSpec): AvatarRig {
  const mats = makeMats(T, spec, 'soft');
  const { root, shadow, hoverRing } = buildBase(T, mats);

  const body = new T.Group();
  body.position.y = 0.55;
  root.add(body);

  body.add(mkMesh(T, new T.CapsuleGeometry(0.52, 0.62, 8, 24), mats.shell, 0, 1.0, 0));
  const belly = mkMesh(T, new T.SphereGeometry(0.44, 24, 18), mats.face, 0, 0.95, 0.16);
  belly.scale.set(0.8, 1.0, 0.55);
  body.add(belly);
  const core = mkMesh(T, new T.OctahedronGeometry(0.14), mats.primary, 0, 1.15, 0.44);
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

  const skull = mkMesh(T, new T.SphereGeometry(0.6, 40, 28), mats.shell, 0, 0.32, 0);
  skull.scale.set(1, 0.95, 0.92);
  head.add(skull);
  const muzzle = mkMesh(T, new T.SphereGeometry(0.28, 24, 18), mats.face, 0, 0.02, 0.5);
  muzzle.scale.set(0.95, 0.8, 1.0);
  head.add(muzzle);
  head.add(mkMesh(T, new T.SphereGeometry(0.07, 14, 10), mats.accent, 0, 0.1, 0.74));

  // Orejas caídas (esferas aplastadas a los costados).
  const earGeo = new T.SphereGeometry(0.2, 18, 14);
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

// ─── Dispatcher ──────────────────────────────────────────────────────

export function buildAvatarRig(T: ThreeModule, spec?: AvatarSpec): AvatarRig {
  switch (spec?.character ?? 'robot') {
    case 'fox':
      return buildFoxRig(T, spec);
    case 'dog':
      return buildDogRig(T, spec);
    case 'ghost':
      return buildGhostRig(T, spec);
    case 'brain':
      return buildBrainRig(T, spec);
    default:
      return buildRobotRig(T, spec);
  }
}
