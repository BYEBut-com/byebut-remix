import * as THREE from 'three';
import { type ChassisMaterialId, type SimulationAction } from '../robotics/physics';
import type { AritaEmotion } from '../robotics/commands';
import { type AritaRobotRig } from './aritaRobot';
import {
  createBangsAlphaTexture,
  createHairStrandTexture,
  createHumanFaceController,
} from './humanFaceTexture';

interface AttachedNervePulse {
  mesh: THREE.Mesh;
  curve: THREE.CatmullRomCurve3;
  offset: number;
  speed: number;
}

const _tmpVec = new THREE.Vector3();

/** Creates a smooth anatomical lathe geometry from [radius, y] control points. */
function makeLathe(
  pts: Array<[number, number]>,
  segments = 28,
  phiStart = 0,
  phiLength = Math.PI * 2
): THREE.LatheGeometry {
  const vecs = pts.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
  return new THREE.LatheGeometry(vecs, segments, phiStart, phiLength);
}

/**
 * Builds Humana ARITA — realistic-stylized sci-fi android woman inspired by the user's reference:
 * short straight chin-length ash-brown/champagne bob haircut with crisp forehead bangs, pale blue-grey
 * expressive eyes, warm porcelain skin with live lip-sync, sculpted matte-black high-collar turtleneck,
 * tailored dark trousers & minimalist ankle boots.
 * In X-Ray mode, her skin & clothing turn translucent revealing her internal titanium skeleton,
 * copper QDD actuators, and flowing cyan nervous-system conduits.
 */
export function buildAritaHuman(): AritaRobotRig {
  const root = new THREE.Group();
  root.name = 'SuperARITA_Human_Root';

  const face = createHumanFaceController();
  const hairTex = createHairStrandTexture(512, 512);
  const bangsAlphaTex = createBangsAlphaTexture(512, 256);

  // Seamless warm porcelain skin (matches face.texture outer rim #d8ae96)
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: '#d8ae96',
    roughness: 0.62,
    metalness: 0.02,
    sheen: 0.16,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color('#f4c8b2'),
  });

  // Front portrait face material (polygonOffset guarantees zero seam Z-fighting)
  const faceMat = new THREE.MeshPhysicalMaterial({
    map: face.texture,
    roughness: 0.6,
    metalness: 0.02,
    sheen: 0.14,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color('#f4c8b2'),
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  // Silky straight medium ash-brown bob hair with fine strand map
  const hairMat = new THREE.MeshPhysicalMaterial({
    map: hairTex,
    color: '#9c856b',
    roughness: 0.44,
    metalness: 0.06,
    sheen: 0.45,
    sheenRoughness: 0.38,
    sheenColor: new THREE.Color('#d8c2a5'),
    side: THREE.DoubleSide,
  });

  // Dedicated feathered alpha bangs material for wispy silky tips across forehead
  const bangsMat = new THREE.MeshPhysicalMaterial({
    map: hairTex,
    alphaMap: bangsAlphaTex,
    transparent: true,
    alphaTest: 0.08,
    color: '#9c856b',
    roughness: 0.44,
    metalness: 0.06,
    sheen: 0.45,
    sheenRoughness: 0.38,
    sheenColor: new THREE.Color('#d8c2a5'),
    side: THREE.DoubleSide,
  });

  // Fitted matte-black high-collar turtleneck knit
  const turtleneckMat = new THREE.MeshPhysicalMaterial({
    color: '#11161f',
    roughness: 0.84,
    metalness: 0.04,
    sheen: 0.38,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color('#2a364a'),
  });

  // Slim tailored charcoal-black trousers
  const pantsMat = new THREE.MeshPhysicalMaterial({
    color: '#161b26',
    roughness: 0.8,
    metalness: 0.05,
    sheen: 0.2,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color('#253042'),
  });

  // Minimalist matte black leather ankle boots
  const bootMat = new THREE.MeshStandardMaterial({
    color: '#0c0f15',
    roughness: 0.4,
    metalness: 0.16,
  });

  // Internal titanium skeleton & QDD actuators (X-Ray mode)
  const boneMat = new THREE.MeshStandardMaterial({
    color: '#76869b',
    metalness: 0.86,
    roughness: 0.28,
  });

  const qddCopperMat = new THREE.MeshStandardMaterial({
    color: '#d97706',
    emissive: '#b45309',
    emissiveIntensity: 0.45,
    metalness: 0.94,
    roughness: 0.24,
  });

  const energyMat = new THREE.MeshStandardMaterial({
    color: '#06b6d4',
    emissive: '#06b6d4',
    emissiveIntensity: 1.9,
    roughness: 0.18,
    toneMapped: false,
  });

  const xraySkinMat = new THREE.MeshPhysicalMaterial({
    color: '#0ea5e9',
    emissive: '#0284c7',
    emissiveIntensity: 0.22,
    transparent: true,
    opacity: 0.15,
    roughness: 0.2,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const nerveLineMat = new THREE.MeshBasicMaterial({
    color: '#22d3ee',
    transparent: true,
    opacity: 0.85,
    toneMapped: false,
  });

  const nervePulseMat = new THREE.MeshBasicMaterial({
    color: '#a5f3fc',
    toneMapped: false,
  });

  const shellMeshes: Array<{ mesh: THREE.Mesh; orig: THREE.Material }> = [];
  const internalObjects: THREE.Object3D[] = [];
  const nerveGroups: THREE.Group[] = [];
  const nervePulses: AttachedNervePulse[] = [];
  const pulseGeo = new THREE.SphereGeometry(0.011, 10, 10);

  const registerShell = (mesh: THREE.Mesh, orig: THREE.Material) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    shellMeshes.push({ mesh, orig });
    return mesh;
  };

  const registerInternal = (obj: THREE.Object3D) => {
    obj.visible = false;
    internalObjects.push(obj);
    return obj;
  };

  const attachNervePath = (parent: THREE.Object3D, points: THREE.Vector3[], speed = 0.55) => {
    const grp = new THREE.Group();
    grp.visible = false;
    const curve = new THREE.CatmullRomCurve3(points);
    grp.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.0046, 8, false), nerveLineMat));
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(pulseGeo, nervePulseMat);
      grp.add(m);
      nervePulses.push({ mesh: m, curve, offset: i * 0.5, speed });
    }
    parent.add(grp);
    nerveGroups.push(grp);
  };

  const buildInternalQdd = (radius: number, width: number) => {
    const grp = new THREE.Group();
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 18), boneMat);
    const coil = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.78, radius * 0.14, 10, 20),
      qddCopperMat
    );
    housing.rotation.z = Math.PI / 2;
    coil.rotation.y = Math.PI / 2;
    grp.add(housing, coil);
    return registerInternal(grp);
  };

  const NOMINAL_HEIGHT = 1.74;
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.94, 0);
  root.add(pelvis);

  // --- PELVIS / HIPS (smooth sculpted tailored trouser waist & hips) ---
  const hipGeo = makeLathe(
    [
      [0.095, -0.095],
      [0.132, -0.055],
      [0.148, -0.005],
      [0.142, 0.045],
      [0.122, 0.088],
      [0.106, 0.105],
    ],
    32
  );
  const hipShell = registerShell(new THREE.Mesh(hipGeo, pantsMat), pantsMat);
  hipShell.scale.set(1.06, 1, 0.72);
  pelvis.add(hipShell);

  const hipBone = registerInternal(
    new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.25, 12), boneMat)
  );
  hipBone.rotation.z = Math.PI / 2;
  pelvis.add(hipBone);

  // --- WAIST & TORSO (ONE continuous sculpted hourglass matte-black turtleneck!) ---
  const spine = new THREE.Group();
  spine.position.set(0, 0.085, 0);
  pelvis.add(spine);

  const torsoGeo = makeLathe(
    [
      [0.105, -0.015],
      [0.104, 0.04],
      [0.098, 0.1], // natural slender waist
      [0.108, 0.16],
      [0.128, 0.22], // soft ribcage flare
      [0.136, 0.28], // natural bust line (sculpted softly)
      [0.142, 0.34], // upper chest
      [0.138, 0.385], // smooth shoulders/collarbone
      [0.068, 0.41],
      [0.052, 0.425],
    ],
    36
  );
  const torso = registerShell(new THREE.Mesh(torsoGeo, turtleneckMat), turtleneckMat);
  torso.scale.set(1.08, 1, 0.74);
  spine.add(torso);

  // Smooth natural turtleneck chest contour (subtle, no harsh horizontal pill seam)
  const chestGroup = new THREE.Group();
  chestGroup.position.set(0, 0.28, 0);
  spine.add(chestGroup);

  const bustContour = registerShell(
    new THREE.Mesh(new THREE.SphereGeometry(0.088, 24, 18), turtleneckMat),
    turtleneckMat
  );
  bustContour.scale.set(1.36, 1.08, 0.42);
  bustContour.position.set(0, 0.008, 0.066);
  chestGroup.add(bustContour);

  // Smooth trapezius / shoulder cap linking sleeves organically into turtleneck
  const shoulderCap = registerShell(
    new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.255, 10, 20), turtleneckMat),
    turtleneckMat
  );
  shoulderCap.rotation.z = Math.PI / 2;
  shoulderCap.position.set(0, 0.095, -0.006);
  shoulderCap.scale.set(1, 1, 1.08);
  chestGroup.add(shoulderCap);

  // Hidden internal spine & energy core (revealed in X-Ray mode)
  const internalSpine = registerInternal(
    new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.018, 0.42, 12), boneMat)
  );
  internalSpine.position.set(0, 0.21, -0.02);
  spine.add(internalSpine);

  const internalCore = registerInternal(
    new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 1), energyMat)
  );
  internalCore.position.set(0, 0.02, 0.018);
  chestGroup.add(internalCore);

  attachNervePath(
    spine,
    [
      new THREE.Vector3(0, 0.3, 0.018),
      new THREE.Vector3(0, 0.14, -0.01),
      new THREE.Vector3(0, -0.01, 0.0),
    ],
    0.5
  );

  // --- NECK (sleek high black turtleneck collar + warm exposed upper neck) ---
  const neck = new THREE.Group();
  neck.position.set(0, 0.125, -0.002);
  chestGroup.add(neck);

  const collarGeo = makeLathe(
    [
      [0.064, -0.015],
      [0.056, 0.012],
      [0.052, 0.048],
      [0.055, 0.068],
      [0.048, 0.072],
    ],
    28
  );
  const collar = registerShell(new THREE.Mesh(collarGeo, turtleneckMat), turtleneckMat);
  neck.add(collar);

  const neckSkinGeo = makeLathe(
    [
      [0.046, 0.058],
      [0.042, 0.09],
      [0.043, 0.125],
      [0.046, 0.14],
    ],
    24
  );
  const neckSkin = registerShell(new THREE.Mesh(neckSkinGeo, skinMat), skinMat);
  neckSkin.position.set(0, 0, 0.003);
  neck.add(neckSkin);

  attachNervePath(
    neck,
    [
      new THREE.Vector3(0, -0.02, 0),
      new THREE.Vector3(0, 0.06, 0),
      new THREE.Vector3(0, 0.16, 0.01),
    ],
    0.62
  );

  // --- HEAD & SIGNATURE STRAIGHT CHIN-LENGTH BOB HAIR (inspired by Arisa / Mejores que nosotros) ---
  const head = new THREE.Group();
  head.position.set(0, 0.122, 0.01);
  neck.add(head);

  // Sculpted natural oval feminine head (zero boxy look, zero chin lump!)
  const headBase = registerShell(
    new THREE.Mesh(new THREE.SphereGeometry(0.099, 36, 30), skinMat),
    skinMat
  );
  headBase.scale.set(0.84, 1.12, 0.96);
  headBase.position.set(0, 0.102, 0);
  head.add(headBase);

  // Front portrait face patch — phi = PI/2 faces +Z straight forward!
  // theta spans 0.21*PI (forehead y=0.190) -> 0.84*PI (chin y=0.005); eyes sit near y=0.11
  const facePatchGeo = new THREE.SphereGeometry(
    0.0998,
    40,
    30,
    Math.PI / 2 - 0.72,
    1.44,
    Math.PI * 0.21,
    Math.PI * 0.63
  );
  const facePatch = registerShell(new THREE.Mesh(facePatchGeo, faceMat), faceMat);
  facePatch.scale.set(0.84, 1.12, 0.96);
  facePatch.position.set(0, 0.102, 0.0005);
  head.add(facePatch);

  // Very subtle sculpted nose hint (tucked close so it reads naturally from front & 3/4 profile)
  const noseTip = registerShell(
    new THREE.Mesh(new THREE.SphereGeometry(0.0072, 12, 10), skinMat),
    skinMat
  );
  noseTip.scale.set(1.05, 0.8, 0.78);
  noseTip.position.set(0, 0.086, 0.092);
  head.add(noseTip);

  // Hidden internal neural brain core (X-Ray)
  const brainCore = registerInternal(
    new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 1), energyMat)
  );
  brainCore.position.set(0, 0.108, -0.008);
  head.add(brainCore);

  // ONE seamless glossy dome hair crown (stops right at forehead line y ~ 0.152 above eyebrows!)
  const hairCrown = registerShell(
    new THREE.Mesh(
      new THREE.SphereGeometry(0.106, 40, 26, 0, Math.PI * 2, 0, Math.PI * 0.365),
      hairMat
    ),
    hairMat
  );
  hairCrown.scale.set(0.89, 1.07, 0.985);
  hairCrown.position.set(0, 0.114, -0.003);
  head.add(hairCrown);

  // Crisp silky straight feathered FOREHEAD BANGS — ends softly right above eyebrows!
  const bangsGeo = new THREE.SphereGeometry(
    0.1058,
    36,
    14,
    Math.PI / 2 - 0.86,
    1.72,
    Math.PI * 0.16,
    Math.PI * 0.24
  );
  const bangs = registerShell(new THREE.Mesh(bangsGeo, bangsMat), bangsMat);
  bangs.scale.set(0.89, 1.07, 1.0);
  bangs.position.set(0, 0.114, -0.001);
  head.add(bangs);

  // Signature straight chin-length BOB shell wrapping closer around cheekbones & curving gently under chin
  const bobProfile: Array<[number, number]> = [
    [0.088, 0.004],
    [0.101, 0.036],
    [0.105, 0.088],
    [0.105, 0.135],
    [0.101, 0.168],
    [0.09, 0.19],
  ];
  const bobGeo = makeLathe(bobProfile, 44, 0.78, Math.PI * 2 - 1.56);
  const bobHair = registerShell(new THREE.Mesh(bobGeo, hairMat), hairMat);
  bobHair.scale.set(0.9, 1.0, 0.99);
  bobHair.position.set(0, 0.0, -0.004);
  head.add(bobHair);

  // --- ARMS (sleek fitted matte-black turtleneck sleeves + smooth rounded shoulders + natural hands) ---
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.164, 0.092, -0.006);
    chestGroup.add(shoulder);

    // Smooth rounded shoulder joint cap blending sweater sleeve seamlessly into torso
    const deltoid = registerShell(
      new THREE.Mesh(new THREE.SphereGeometry(0.044, 18, 14), turtleneckMat),
      turtleneckMat
    );
    deltoid.scale.set(0.95, 1.05, 0.98);
    deltoid.position.set(side * 0.004, 0.002, 0);
    shoulder.add(deltoid);

    shoulder.add(buildInternalQdd(0.034, 0.05));

    const upperArmGeo = makeLathe(
      [
        [0.029, -0.265],
        [0.032, -0.18],
        [0.036, -0.09],
        [0.041, -0.02],
        [0.036, 0.008],
      ],
      18
    );
    const upperArm = registerShell(new THREE.Mesh(upperArmGeo, turtleneckMat), turtleneckMat);
    upperArm.position.set(side * 0.006, 0, 0);
    shoulder.add(upperArm);

    const upperBone = registerInternal(
      new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.011, 0.26, 10), boneMat)
    );
    upperBone.position.set(side * 0.008, -0.13, 0);
    shoulder.add(upperBone);

    attachNervePath(
      shoulder,
      [
        new THREE.Vector3(-side * 0.05, 0.01, 0),
        new THREE.Vector3(side * 0.008, -0.02, 0),
        new THREE.Vector3(side * 0.008, -0.26, 0),
      ],
      0.56
    );

    const elbow = new THREE.Group();
    elbow.position.set(side * 0.008, -0.265, 0);
    shoulder.add(elbow);

    elbow.add(buildInternalQdd(0.024, 0.04));

    const forearmGeo = makeLathe(
      [
        [0.021, -0.245], // slender wrist cuff
        [0.024, -0.18],
        [0.03, -0.08],
        [0.032, -0.01],
        [0.028, 0.015],
      ],
      18
    );
    const forearm = registerShell(new THREE.Mesh(forearmGeo, turtleneckMat), turtleneckMat);
    elbow.add(forearm);

    const foreBone = registerInternal(
      new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.009, 0.23, 10), boneMat)
    );
    foreBone.position.set(0, -0.12, 0);
    elbow.add(foreBone);

    attachNervePath(
      elbow,
      [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.12, 0), new THREE.Vector3(0, -0.24, 0)],
      0.6
    );

    const hand = new THREE.Group();
    hand.position.set(0, -0.248, 0);
    elbow.add(hand);

    const palm = registerShell(
      new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 12), skinMat),
      skinMat
    );
    palm.scale.set(0.54, 1.28, 0.92);
    palm.position.set(0, -0.028, 0);
    hand.add(palm);

    for (let f = 0; f < 4; f++) {
      const fingerLen = f === 1 || f === 2 ? 0.036 : 0.03;
      const finger = registerShell(
        new THREE.Mesh(new THREE.CapsuleGeometry(0.0046, fingerLen, 4, 8), skinMat),
        skinMat
      );
      finger.position.set(0, -0.072, -0.016 + f * 0.011);
      finger.rotation.z = side * -0.1;
      hand.add(finger);
    }

    return { shoulder, elbow, hand };
  };

  const armL = buildArm(-1);
  const armR = buildArm(1);

  // --- LEGS (sculpted slim dark tailored trousers + minimalist ankle boots grounded at y = 0) ---
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.088, -0.045, 0);
    pelvis.add(hip);

    hip.add(buildInternalQdd(0.046, 0.064));

    const thighGeo = makeLathe(
      [
        [0.048, -0.425], // knee
        [0.056, -0.3],
        [0.066, -0.16],
        [0.074, -0.04],
        [0.07, 0.02],
      ],
      22
    );
    const thigh = registerShell(new THREE.Mesh(thighGeo, pantsMat), pantsMat);
    thigh.scale.set(0.95, 1, 1.02);
    hip.add(thigh);

    const femur = registerInternal(
      new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.015, 0.41, 10), boneMat)
    );
    femur.position.set(0, -0.21, 0);
    hip.add(femur);

    attachNervePath(
      hip,
      [
        new THREE.Vector3(-side * 0.03, 0.01, 0),
        new THREE.Vector3(0, -0.14, 0),
        new THREE.Vector3(0, -0.42, 0),
      ],
      0.48
    );

    const knee = new THREE.Group();
    knee.position.set(0, -0.425, 0);
    hip.add(knee);

    knee.add(buildInternalQdd(0.036, 0.06));

    const calfGeo = makeLathe(
      [
        [0.034, -0.41], // sleek ankle
        [0.038, -0.3],
        [0.049, -0.16], // natural calf curve
        [0.048, -0.05],
        [0.046, 0.015],
      ],
      22
    );
    const calf = registerShell(new THREE.Mesh(calfGeo, pantsMat), pantsMat);
    calf.scale.set(0.92, 1, 1.04);
    knee.add(calf);

    const tibia = registerInternal(
      new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.39, 10), boneMat)
    );
    tibia.position.set(0, -0.205, 0);
    knee.add(tibia);

    attachNervePath(
      knee,
      [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(0, -0.4, 0)],
      0.56
    );

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.41, 0);
    knee.add(ankle);

    ankle.add(buildInternalQdd(0.024, 0.048));

    const bootShaft = registerShell(
      new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.075, 18), bootMat),
      bootMat
    );
    bootShaft.position.set(0, 0.008, 0);
    ankle.add(bootShaft);

    const bootUpper = registerShell(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.135, 8, 16), bootMat),
      bootMat
    );
    bootUpper.rotation.x = Math.PI / 2;
    bootUpper.scale.set(1.0, 1, 0.64);
    bootUpper.position.set(0, -0.03, 0.044);
    ankle.add(bootUpper);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.014, 0.21), bootMat);
    sole.position.set(0, -0.053, 0.044);
    ankle.add(sole);

    return { hip, knee, ankle };
  };

  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  // Subtle floor shockwave ring for jump impact
  const shockRingMat = new THREE.MeshBasicMaterial({
    color: '#22d3ee',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const shockRing = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.28, 48), shockRingMat);
  shockRing.rotation.x = -Math.PI / 2;
  shockRing.position.y = 0.02;
  root.add(shockRing);

  let xrayEnabled = false;
  let jumpTimer = -1;
  let fallTimer = 0;
  let standupTimer = 0;
  let lastActionKey = '';
  let impactFired = false;
  let shockProgress = -1;
  let blinkCooldown = 2.8;
  let blinkTimer = 0;

  function setMaterial(_materialId: ChassisMaterialId) {
    // Human appearance preserves natural skin & dark turtleneck across chassis material simulations
  }

  function setHeightScale(heightM: number) {
    root.scale.setScalar(heightM / NOMINAL_HEIGHT);
  }

  function setXRay(enabled: boolean) {
    xrayEnabled = enabled;
    for (const g of nerveGroups) g.visible = enabled;
    for (const o of internalObjects) o.visible = enabled;
    for (const item of shellMeshes) {
      item.mesh.material = enabled ? xraySkinMat : item.orig;
      item.mesh.castShadow = !enabled;
    }
  }

  function triggerJump() {
    jumpTimer = 0;
    impactFired = false;
  }

  function updateAnimation(params: {
    dt: number;
    time: number;
    action: SimulationAction;
    actionVariant?: string;
    degraded: boolean;
    loadPct: number;
    speaking: boolean;
    lipAmplitude: number;
    strideHz: number;
    jumpApexM: number;
    emotion?: AritaEmotion;
    onJumpImpact?: () => void;
  }) {
    const {
      dt,
      time,
      action,
      actionVariant,
      degraded,
      loadPct,
      speaking,
      lipAmplitude,
      strideHz,
      jumpApexM,
      emotion,
      onJumpImpact,
    } = params;

    if (degraded) {
      energyMat.emissive.set('#f43f5e');
      nerveLineMat.color.set('#f59e0b');
      nervePulseMat.color.set('#fbbf24');
    } else if (loadPct > 76) {
      energyMat.emissive.set('#f59e0b');
      nerveLineMat.color.set('#fbbf24');
      nervePulseMat.color.set('#fde68a');
    } else {
      energyMat.emissive.set('#06b6d4');
      nerveLineMat.color.set('#22d3ee');
      nervePulseMat.color.set('#a5f3fc');
    }

    blinkCooldown -= dt;
    if (blinkCooldown <= 0) {
      blinkTimer = 0.14;
      blinkCooldown = 2.9 + Math.random() * 2.8;
    }
    let blinkAmt = 0;
    if (blinkTimer > 0) {
      blinkTimer = Math.max(0, blinkTimer - dt);
      blinkAmt = Math.sin((blinkTimer / 0.14) * Math.PI);
    }
    face.update({
      time,
      blink: blinkAmt,
      speaking,
      lipAmplitude,
      degraded,
      emotion,
      gazeX: degraded ? 0 : Math.sin(time * 0.55) * 0.52,
      gazeY: degraded ? 0.42 : Math.cos(time * 0.42) * 0.22,
    });

    const actionKey = `${action}:${actionVariant ?? ''}`;
    if (actionKey !== lastActionKey) {
      lastActionKey = actionKey;
      if (action === 'fall') fallTimer = 0;
      if (action === 'standup') standupTimer = 0;
    }

    const dampK =
      1 - Math.exp(-(action === 'fall' || action === 'recover' ? 12 : 9) * Math.min(dt, 0.05));
    let targetPelvisY = 0.94;
    let targetPelvisX = 0;
    let targetPelvisRotX = 0;
    let targetPelvisRotZ = 0;
    let targetSpineX = 0;
    let targetSpineY = 0;
    let targetSpineZ = 0;
    let targetHeadX = 0;
    let targetHeadY = 0;
    let targetHeadZ = 0;
    let targetHipLX = 0,
      targetHipRX = 0;
    let targetHipLZ = 0.02,
      targetHipRZ = -0.02;
    let targetKneeLX = 0,
      targetKneeRX = 0;
    let targetAnkleLX = 0,
      targetAnkleRX = 0;
    let targetShoulderLX = 0,
      targetShoulderRX = 0;
    let targetShoulderLZ = 0.1,
      targetShoulderRZ = -0.1;
    let targetElbowLX = -0.14,
      targetElbowRX = -0.14;

    if (degraded || action === 'fault') {
      targetPelvisY = 0.87;
      targetSpineX = 0.18;
      targetHeadX = 0.24;
      targetHipLX = -0.2;
      targetHipRX = -0.2;
      targetKneeLX = 0.38;
      targetKneeRX = 0.38;
      targetAnkleLX = -0.18;
      targetAnkleRX = -0.18;
      targetShoulderLX = 0.08;
      targetShoulderRX = 0.08;
      targetShoulderLZ = 0.05;
      targetShoulderRZ = -0.05;
    } else if (action === 'jump' && jumpTimer >= 0) {
      jumpTimer += dt;
      const isDrop = actionVariant === 'drop1m';
      const totalDuration = isDrop ? 1.65 : 1.45;
      if (jumpTimer < 0.32) {
        const p = jumpTimer / 0.32;
        const s = Math.sin(p * Math.PI * 0.5);
        targetPelvisY = 0.94 - s * (isDrop ? 0.28 : 0.22);
        targetSpineX = s * 0.24;
        targetHipLX = targetHipRX = -s * 0.58;
        targetKneeLX = targetKneeRX = s * (isDrop ? 1.24 : 1.12);
        targetAnkleLX = targetAnkleRX = -s * 0.54;
        targetShoulderLX = targetShoulderRX = s * 0.65;
        targetElbowLX = targetElbowRX = -0.45;
      } else if (jumpTimer < 0.92) {
        const p = (jumpTimer - 0.32) / 0.6;
        const arc = Math.sin(p * Math.PI);
        targetPelvisY = 0.94 + arc * Math.max(0.28, jumpApexM);
        targetSpineX = 0.05 - arc * 0.1;
        targetHipLX = targetHipRX = -arc * 0.28;
        targetKneeLX = targetKneeRX = arc * 0.52;
        targetAnkleLX = targetAnkleRX = arc * 0.24;
        targetShoulderLX = targetShoulderRX = -arc * 1.2;
        targetShoulderLZ = 0.32;
        targetShoulderRZ = -0.32;
        targetElbowLX = targetElbowRX = -0.5;
      } else if (jumpTimer < totalDuration) {
        if (!impactFired) {
          impactFired = true;
          shockProgress = 0;
          onJumpImpact?.();
        }
        const p = (jumpTimer - 0.92) / (totalDuration - 0.92);
        const abs = Math.sin((1 - p) * Math.PI * 0.5) * (1 - p * 0.5);
        targetPelvisY = 0.94 - abs * (isDrop ? 0.34 : 0.26);
        targetSpineX = abs * (isDrop ? 0.38 : 0.26);
        targetHipLX = targetHipRX = -abs * (isDrop ? 0.78 : 0.6);
        targetKneeLX = targetKneeRX = abs * (isDrop ? 1.42 : 1.18);
        targetAnkleLX = targetAnkleRX = -abs * 0.58;
      } else {
        jumpTimer = -1;
      }
    } else if (action === 'walk') {
      const isJog = actionVariant === 'jog';
      const omega = time * strideHz * Math.PI * 2;
      const stride = Math.sin(omega);
      const liftL = Math.max(0, Math.cos(omega));
      const liftR = Math.max(0, -Math.cos(omega));
      targetPelvisY = (isJog ? 0.91 : 0.925) + Math.abs(Math.sin(omega)) * (isJog ? 0.055 : 0.03);
      targetSpineX = isJog ? 0.16 : 0.07;
      targetSpineY = -stride * (isJog ? 0.16 : 0.12);
      targetHeadY = stride * 0.06;
      targetHipLZ = 0;
      targetHipRZ = 0;
      targetHipLX = stride * (isJog ? 0.62 : 0.46);
      targetHipRX = -stride * (isJog ? 0.62 : 0.46);
      targetKneeLX = liftL * (isJog ? 0.9 : 0.66) + 0.06;
      targetKneeRX = liftR * (isJog ? 0.9 : 0.66) + 0.06;
      targetAnkleLX = -targetHipLX * 0.3 - targetKneeLX * 0.25;
      targetAnkleRX = -targetHipRX * 0.3 - targetKneeRX * 0.25;
      targetShoulderLX = -stride * (isJog ? 0.72 : 0.52);
      targetShoulderRX = stride * (isJog ? 0.72 : 0.52);
      targetElbowLX = (isJog ? -1.1 : -0.36) - Math.max(0, stride) * 0.3;
      targetElbowRX = (isJog ? -1.1 : -0.36) - Math.max(0, -stride) * 0.3;
    } else if (action === 'dance') {
      const bpm = actionVariant === 'energy' ? 148 : actionVariant === 'soft' ? 96 : 122;
      const amp = actionVariant === 'energy' ? 1.24 : actionVariant === 'soft' ? 0.78 : 1.0;
      const beat = time * (bpm / 60) * Math.PI;
      const sway = Math.sin(beat * 0.5) * amp;
      const bounce = Math.abs(Math.sin(beat)) * amp;
      targetPelvisY = 0.9 + bounce * 0.048;
      targetPelvisX = sway * 0.085;
      targetSpineZ = -sway * 0.14;
      targetSpineY = Math.sin(beat * 0.5) * 0.24 * amp;
      targetSpineX = -0.05 + bounce * 0.06;
      targetHeadZ = sway * 0.12;
      targetHeadY = -sway * 0.18;

      targetHipLZ = sway * 0.12;
      targetHipRZ = sway * 0.12;
      targetHipLX = -0.18 * bounce + sway * 0.15;
      targetHipRX = -0.18 * bounce - sway * 0.15;
      targetKneeLX = 0.36 * bounce + 0.05;
      targetKneeRX = 0.36 * bounce + 0.05;
      targetAnkleLX = -0.18 * bounce;
      targetAnkleRX = -0.18 * bounce;

      targetShoulderLX = -1.15 + Math.sin(beat) * 0.72 * amp;
      targetShoulderRX = -1.15 - Math.sin(beat) * 0.72 * amp;
      targetShoulderLZ = 0.55 + Math.cos(beat * 0.5) * 0.32;
      targetShoulderRZ = -0.55 + Math.cos(beat * 0.5) * 0.32;
      targetElbowLX = -0.75 + Math.cos(beat * 1.5) * 0.4;
      targetElbowRX = -0.75 - Math.cos(beat * 1.5) * 0.4;
    } else if (action === 'climb') {
      const climbRate = actionVariant === 'fast' ? 3.55 : actionVariant === 'overhang' ? 2.1 : 2.4;
      const isOverhang = actionVariant === 'overhang';
      const cyc = time * climbRate;
      const phaseL = Math.sin(cyc);
      const phaseR = -phaseL;
      targetPelvisY = 0.98 + Math.sin(cyc * 2) * 0.09;
      targetPelvisRotX = isOverhang ? -0.32 : 0;
      targetSpineX = isOverhang ? 0.26 : 0.14;
      targetSpineY = phaseL * 0.12;
      targetHeadX = isOverhang ? -0.46 : -0.34;

      targetShoulderLX = -2.35 + phaseL * 0.62;
      targetShoulderRX = -2.35 + phaseR * 0.62;
      targetShoulderLZ = 0.24;
      targetShoulderRZ = -0.24;
      targetElbowLX = -0.55 - Math.max(0, -phaseL) * 0.5;
      targetElbowRX = -0.55 - Math.max(0, -phaseR) * 0.5;

      targetHipLX = -0.68 - Math.max(0, phaseR) * 0.65;
      targetHipRX = -0.68 - Math.max(0, phaseL) * 0.65;
      targetKneeLX = 0.95 + Math.max(0, phaseR) * 0.65;
      targetKneeRX = 0.95 + Math.max(0, phaseL) * 0.65;
      targetAnkleLX = -0.22;
      targetAnkleRX = -0.22;
    } else if (action === 'fall') {
      fallTimer += dt;
      const settle = 1 - Math.exp(-fallTimer * 6.5);
      if (actionVariant === 'lateral') {
        targetPelvisY = THREE.MathUtils.lerp(0.94, 0.28, settle);
        targetPelvisRotZ = settle * -1.32;
        targetSpineZ = settle * 0.24;
        targetShoulderLZ = -0.95 * settle;
        targetShoulderRZ = 0.22 * settle;
        targetElbowLX = -0.6 * settle;
        targetHipLZ = -0.14 * settle;
        targetHipLX = -0.32 * settle;
        targetKneeLX = 0.68 * settle;
        targetKneeRX = 0.42 * settle;
      } else if (actionVariant === 'back_tuck') {
        targetPelvisY = THREE.MathUtils.lerp(0.94, 0.24, settle);
        targetPelvisRotX = settle * -1.34;
        targetSpineX = settle * 0.36;
        targetHeadX = settle * 0.45;
        targetHipLX = targetHipRX = -0.78 * settle;
        targetKneeLX = targetKneeRX = 1.25 * settle;
        targetShoulderLX = targetShoulderRX = -1.25 * settle;
        targetShoulderLZ = -0.25 * settle;
        targetShoulderRZ = 0.25 * settle;
        targetElbowLX = targetElbowRX = -0.85 * settle;
      } else {
        targetPelvisY = THREE.MathUtils.lerp(0.94, 0.3, settle);
        targetPelvisRotX = settle * 1.28;
        targetSpineX = settle * 0.45;
        targetHeadX = settle * 0.32;
        targetShoulderLX = targetShoulderRX = -1.35 * settle;
        targetShoulderLZ = -0.2 * settle;
        targetShoulderRZ = 0.2 * settle;
        targetElbowLX = targetElbowRX = -0.92 * settle;
        targetHipLX = targetHipRX = -0.65 * settle;
        targetKneeLX = targetKneeRX = 1.18 * settle;
      }
    } else if (action === 'standup') {
      const dur = actionVariant === 'assisted' ? 0.9 : actionVariant === 'prone' ? 1.4 : 1.2;
      standupTimer = (standupTimer + dt) % (dur + 1.1);
      const rise = Math.min(1, standupTimer / dur);
      const smooth = rise * rise * (3 - 2 * rise);
      if (actionVariant === 'prone') {
        targetPelvisY = THREE.MathUtils.lerp(0.28, 0.94, smooth);
        targetPelvisRotX = (1 - smooth) * 1.18;
        targetSpineX = (1 - smooth) * 0.38;
        targetHipLX = targetHipRX = -(1 - smooth) * 0.95;
        targetKneeLX = targetKneeRX = (1 - smooth) * 1.35;
        targetShoulderLX = targetShoulderRX = -(1 - smooth) * 1.25;
        targetElbowLX = targetElbowRX = -(1 - smooth) * 0.85;
      } else {
        targetPelvisY = THREE.MathUtils.lerp(0.26, 0.94, smooth);
        targetPelvisRotX = (1 - smooth) * -1.16;
        targetSpineX = Math.sin(smooth * Math.PI) * 0.42;
        targetHipLX = targetHipRX = -(1 - smooth) * 0.82;
        targetKneeLX = targetKneeRX = (1 - smooth) * 1.28;
        targetShoulderLX = targetShoulderRX = -Math.sin(smooth * Math.PI) * 1.2;
        targetElbowLX = targetElbowRX = -0.45;
      }
    } else if (action === 'balance') {
      if (actionVariant === 'unipodal') {
        const sway = Math.sin(time * 2.1) * 0.08;
        targetPelvisY = 0.95;
        targetPelvisRotZ = sway * 0.7;
        targetSpineZ = -sway * 1.1;
        targetHipRX = -0.92;
        targetKneeRX = 1.48;
        targetAnkleRX = -0.35;
        targetHipLZ = -0.04;
        targetShoulderLZ = -1.05;
        targetShoulderRZ = 1.05;
        targetElbowLX = targetElbowRX = -0.22;
      } else if (actionVariant === 'perturbation') {
        const sway = Math.sin(time * 3.4) * 0.24;
        targetPelvisY = 0.88;
        targetPelvisX = sway * 0.26;
        targetPelvisRotZ = -sway * 0.42;
        targetSpineZ = sway * 0.55;
        targetHeadZ = -sway * 0.35;
        targetHipLX = targetHipRX = -0.38;
        targetHipLZ = -0.14;
        targetHipRZ = 0.14;
        targetKneeLX = targetKneeRX = 0.72;
        targetAnkleLX = targetAnkleRX = -0.34;
        targetShoulderLZ = -0.78 + sway * 0.4;
        targetShoulderRZ = 0.78 + sway * 0.4;
        targetElbowLX = targetElbowRX = -0.42;
      } else {
        const cyc = 0.5 + 0.5 * Math.sin(time * 1.35);
        targetPelvisY = 0.94 - cyc * 0.27;
        targetSpineX = cyc * 0.34;
        targetHeadX = -cyc * 0.18;
        targetHipLX = targetHipRX = -cyc * 0.92;
        targetKneeLX = targetKneeRX = cyc * 1.52;
        targetAnkleLX = targetAnkleRX = -cyc * 0.6;
        targetShoulderLX = targetShoulderRX = -cyc * 1.15;
        targetShoulderLZ = -0.14;
        targetShoulderRZ = 0.14;
        targetElbowLX = targetElbowRX = -0.28;
      }
    } else if (action === 'recover') {
      const pulse = 0.45 + 0.55 * Math.abs(Math.sin(time * 2.8));
      if (actionVariant === 'push_side') {
        targetPelvisY = 0.87 - pulse * 0.06;
        targetPelvisX = pulse * 0.16;
        targetPelvisRotZ = -pulse * 0.22;
        targetSpineZ = pulse * 0.32;
        targetHipLZ = -0.14 - pulse * 0.22;
        targetHipRZ = 0.14 + pulse * 0.28;
        targetKneeLX = 0.38 + pulse * 0.28;
        targetKneeRX = 0.28 + pulse * 0.42;
        targetShoulderLZ = -0.92;
        targetShoulderRZ = 0.92;
        targetElbowLX = targetElbowRX = -0.38;
      } else if (actionVariant === 'trip') {
        targetPelvisY = 0.84 - pulse * 0.09;
        targetPelvisRotX = 0.22 * pulse;
        targetSpineX = 0.34 + pulse * 0.2;
        targetHipLX = -0.82 * pulse;
        targetHipRX = 0.46 * pulse;
        targetKneeLX = 1.18 * pulse + 0.15;
        targetKneeRX = 0.24;
        targetShoulderLX = -1.15 * pulse;
        targetShoulderRX = -0.58 * pulse;
        targetShoulderLZ = -0.24;
        targetShoulderRZ = 0.24;
        targetElbowLX = targetElbowRX = -0.78;
      } else {
        targetPelvisY = 0.89 - pulse * 0.06;
        targetPelvisRotX = 0.14 * pulse;
        targetSpineX = 0.28 * pulse;
        targetHipLX = -0.62 * pulse;
        targetHipRX = 0.42 * pulse;
        targetKneeLX = 0.95 * pulse + 0.08;
        targetKneeRX = 0.22;
        targetShoulderLX = -0.85 * pulse;
        targetShoulderRX = -0.85 * pulse;
        targetShoulderLZ = -0.22;
        targetShoulderRZ = 0.22;
        targetElbowLX = targetElbowRX = -0.55;
      }
    } else {
      const breathe = Math.sin(time * 1.55);
      targetPelvisY = 0.94 + breathe * 0.007;
      targetSpineX = breathe * 0.012;
      targetHeadY = Math.sin(time * 0.5) * 0.06;
      targetHeadX =
        (speaking ? Math.sin(time * 3.4) * 0.04 : 0) +
        breathe * 0.012 +
        (emotion === 'happy' ? -0.04 : 0);
      targetHeadZ =
        emotion === 'curious' ? 0.11 : emotion === 'happy' ? Math.sin(time * 1.4) * 0.04 : 0;
      targetShoulderLZ = 0.095 + breathe * 0.01;
      targetShoulderRZ = -0.095 - breathe * 0.01;
      if (speaking) {
        targetElbowLX = -0.34 + Math.sin(time * 2.6) * 0.08;
        targetElbowRX = -0.36 + Math.cos(time * 2.2) * 0.09;
      }
    }

    pelvis.position.x = THREE.MathUtils.lerp(pelvis.position.x, targetPelvisX, dampK);
    pelvis.position.y = THREE.MathUtils.lerp(pelvis.position.y, targetPelvisY, dampK);
    pelvis.rotation.x = THREE.MathUtils.lerp(pelvis.rotation.x, targetPelvisRotX, dampK);
    pelvis.rotation.z = THREE.MathUtils.lerp(pelvis.rotation.z, targetPelvisRotZ, dampK);
    spine.rotation.x = THREE.MathUtils.lerp(spine.rotation.x, targetSpineX, dampK);
    spine.rotation.y = THREE.MathUtils.lerp(spine.rotation.y, targetSpineY, dampK);
    spine.rotation.z = THREE.MathUtils.lerp(spine.rotation.z, targetSpineZ, dampK);
    head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, targetHeadX, dampK);
    head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, targetHeadY, dampK);
    head.rotation.z = THREE.MathUtils.lerp(head.rotation.z, targetHeadZ, dampK);

    legL.hip.rotation.x = THREE.MathUtils.lerp(legL.hip.rotation.x, targetHipLX, dampK);
    legR.hip.rotation.x = THREE.MathUtils.lerp(legR.hip.rotation.x, targetHipRX, dampK);
    legL.hip.rotation.z = THREE.MathUtils.lerp(legL.hip.rotation.z, targetHipLZ, dampK);
    legR.hip.rotation.z = THREE.MathUtils.lerp(legR.hip.rotation.z, targetHipRZ, dampK);
    legL.knee.rotation.x = THREE.MathUtils.lerp(legL.knee.rotation.x, targetKneeLX, dampK);
    legR.knee.rotation.x = THREE.MathUtils.lerp(legR.knee.rotation.x, targetKneeRX, dampK);
    legL.ankle.rotation.x = THREE.MathUtils.lerp(legL.ankle.rotation.x, targetAnkleLX, dampK);
    legR.ankle.rotation.x = THREE.MathUtils.lerp(legR.ankle.rotation.x, targetAnkleRX, dampK);

    armL.shoulder.rotation.x = THREE.MathUtils.lerp(
      armL.shoulder.rotation.x,
      targetShoulderLX,
      dampK
    );
    armR.shoulder.rotation.x = THREE.MathUtils.lerp(
      armR.shoulder.rotation.x,
      targetShoulderRX,
      dampK
    );
    armL.shoulder.rotation.z = THREE.MathUtils.lerp(
      armL.shoulder.rotation.z,
      targetShoulderLZ,
      dampK
    );
    armR.shoulder.rotation.z = THREE.MathUtils.lerp(
      armR.shoulder.rotation.z,
      targetShoulderRZ,
      dampK
    );
    armL.elbow.rotation.x = THREE.MathUtils.lerp(armL.elbow.rotation.x, targetElbowLX, dampK);
    armR.elbow.rotation.x = THREE.MathUtils.lerp(armR.elbow.rotation.x, targetElbowRX, dampK);

    if (xrayEnabled) {
      const speedMult = degraded ? 0.25 : 0.75 + (loadPct / 100) * 1.4;
      for (const p of nervePulses) {
        const u = (time * p.speed * speedMult + p.offset) % 1;
        p.curve.getPoint(u, _tmpVec);
        p.mesh.position.copy(_tmpVec);
      }
    }

    if (shockProgress >= 0) {
      shockProgress += dt * 1.45;
      if (shockProgress >= 1) {
        shockProgress = -1;
        shockRingMat.opacity = 0;
      } else {
        shockRing.scale.setScalar(1 + shockProgress * 4.5);
        shockRingMat.opacity = (1 - shockProgress) * 0.72;
      }
    }
  }

  function getHeadWorldPosition(out: THREE.Vector3): THREE.Vector3 {
    head.updateWorldMatrix(true, false);
    out.set(0, 0.102, 0.01).applyMatrix4(head.matrixWorld);
    return out;
  }

  function dispose() {
    face.dispose();
    hairTex.dispose();
    bangsAlphaTex.dispose();
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry?.dispose();
      }
    });
    skinMat.dispose();
    faceMat.dispose();
    hairMat.dispose();
    bangsMat.dispose();
    turtleneckMat.dispose();
    pantsMat.dispose();
    bootMat.dispose();
    boneMat.dispose();
    qddCopperMat.dispose();
    energyMat.dispose();
    xraySkinMat.dispose();
    nerveLineMat.dispose();
    nervePulseMat.dispose();
    shockRingMat.dispose();
  }

  return {
    root,
    setMaterial,
    setHeightScale,
    setXRay,
    updateAnimation,
    triggerJump,
    getHeadWorldPosition,
    dispose,
  };
}
